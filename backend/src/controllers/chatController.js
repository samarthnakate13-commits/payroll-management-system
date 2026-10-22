const { GoogleGenerativeAI } = require('@google/generative-ai');
const db = require('../config/db');
const { getLeaveBalanceSummary } = require('../utils/leaveCounting');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const CHAT_SELECT_FIELDS = `
  c.query_id,
  c.employee_id,
  e.full_name AS employee_name,
  e.team_id,
  t.team_name,
  c.question_text,
  c.bot_response,
  c.escalated,
  c.escalated_to,
  u.email AS escalated_to_email,
  c.status,
  c.resolved_at
`;

/**
 * Call Gemini model with primary and fallback model names.
 */
const generateChatResponse = async (prompt, systemInstruction) => {
  const modelsToTry = [
    process.env.GEMINI_MODEL,
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-2.0-flash'
  ].filter(Boolean);

  let lastError;
  for (const modelName of modelsToTry) {
    let timerId = null;
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction
      });

      const callPromise = (async () => {
        const result = await model.generateContent(prompt);
        return result.response.text().trim();
      })();

      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          const timeoutErr = new Error(`Timeout after 20s waiting for model ${modelName}`);
          timeoutErr.isTimeout = true;
          reject(timeoutErr);
        }, 20000);
      });

      const text = await Promise.race([callPromise, timeoutPromise]);
      return text;
    } catch (err) {
      lastError = err;
      if (err.isTimeout) {
        continue;
      } else if (err.status === 404) {
        continue;
      } else if (err.status === 429) {
        continue;
      } else if (err.status === 503) {
        continue;
      } else {
        throw err;
      }
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }
  }
  throw lastError;
};

/**
 * GET /api/chat (Piece 3: Role-scoped query history)
 * - admin_manager, hr: see ALL queries company-wide
 * - leader: 403 Forbidden
 * - employee: see ONLY their own queries
 *
 * Optional query filters:
 * - ?status=open or ?status=resolved
 * - ?escalated=1 or ?escalated=0
 */
const getChats = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    const { status, escalated } = req.query;

    if (role === 'leader') {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Leaders do not have access to chat records"
      });
    }

    let query = `
      SELECT ${CHAT_SELECT_FIELDS}
      FROM ChatQuery c
      JOIN Employee e ON c.employee_id = e.employee_id
      LEFT JOIN Team t ON e.team_id = t.team_id
      LEFT JOIN User u ON c.escalated_to = u.user_id
      WHERE 1=1
    `;
    const params = [];

    // Role scoping
    if (role === 'employee') {
      query += ` AND c.employee_id = ?`;
      params.push(employee_id);
    } else if (role !== 'admin_manager' && role !== 'hr') {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Role '${role}' is not authorized to view chat records`
      });
    }

    // Optional status filter
    if (status !== undefined && status !== '') {
      const normalizedStatus = status.trim().toLowerCase();
      if (!['open', 'resolved'].includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status parameter: must be 'open' or 'resolved'"
        });
      }
      query += ` AND c.status = ?`;
      params.push(normalizedStatus);
    }

    // Optional escalated filter
    if (escalated !== undefined && escalated !== '') {
      const normalizedEscalated = String(escalated).trim();
      if (normalizedEscalated !== '0' && normalizedEscalated !== '1') {
        return res.status(400).json({
          success: false,
          message: 'Invalid escalated parameter: must be 0 or 1'
        });
      }
      query += ` AND c.escalated = ?`;
      params.push(parseInt(normalizedEscalated, 10));
    }

    query += ` ORDER BY c.query_id ASC`;

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching chat records:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch chat records',
      error: error.message
    });
  }
};

/**
 * POST /api/chat (Piece 2: Gemini AI Integration & Query Logging)
 * Role: employee ONLY
 */
const handleChat = async (req, res) => {
  try {
    const { employee_id } = req.user;
    const { message } = req.body;

    // 1. Validate message
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'message is required'
      });
    }

    const cleanMessage = message.trim();

    // 2. Fetch latest 3 payroll rows for this employee
    const [recentPayroll] = await db.query(
      `SELECT 
         payroll_id,
         month,
         year,
         gross_pay,
         net_pay
       FROM Payroll
       WHERE employee_id = ?
       ORDER BY year DESC, month DESC
       LIMIT 3`,
      [employee_id]
    );

    // 3. Fetch current (most recent by effective_from) salary structure
    const [salaryRows] = await db.query(
      `SELECT 
         salary_structure_id,
         employee_id,
         basic_pay,
         hra,
         da,
         other_allowances,
         effective_from
       FROM SalaryStructure
       WHERE employee_id = ?
       ORDER BY effective_from DESC, salary_structure_id DESC
       LIMIT 1`,
      [employee_id]
    );
    const currentSalary = salaryRows.length > 0 ? salaryRows[0] : null;

    // 4. Fetch anomaly flags tied to this employee's payrolls
    const [anomalyFlags] = await db.query(
      `SELECT 
         a.flag_id,
         a.payroll_id,
         p.month,
         p.year,
         a.deviation_percent,
         a.status,
         a.resolution_note
       FROM AnomalyFlag a
       JOIN Payroll p ON a.payroll_id = p.payroll_id
       WHERE p.employee_id = ?
       ORDER BY a.flag_id ASC`,
      [employee_id]
    );

    // 5. Fetch leave summary counts
    const [leaveRows] = await db.query(
      `SELECT 
         COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) AS approved,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
         COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected
       FROM Leave_Request
       WHERE employee_id = ?`,
      [employee_id]
    );

    const leaveSummary = {
      approved: Number(leaveRows[0]?.approved || 0),
      pending: Number(leaveRows[0]?.pending || 0),
      rejected: Number(leaveRows[0]?.rejected || 0)
    };

    // Fetch leave balance for current year using shared helper
    const leaveBalance = await getLeaveBalanceSummary(db, employee_id);

    const currentYear = new Date().getFullYear();

    // 6. Build system instruction with scoped context
    const systemInstruction = `You are a payroll assistant chatbot for employees. You must answer ONLY using the data provided below. Do not make up any numbers or information not present in this data. If the employee's question cannot be answered using this data, respond with EXACTLY this format: start your response with 'ESCALATE:' followed by a brief note on what they're asking about, so it can be forwarded to HR.

Employee's data:
- Recent payroll: ${JSON.stringify(recentPayroll)}
- Current salary structure: ${JSON.stringify(currentSalary)}
- Anomaly flags on their payroll: ${JSON.stringify(anomalyFlags)}
- Leave summary: ${JSON.stringify(leaveSummary)}
- Leave balance (${currentYear}): ${JSON.stringify(leaveBalance)}

Answer the employee's question conversationally and clearly, referencing the actual numbers from their data when relevant.`;

    // 7. Invoke Gemini API (with graceful error handling)
    let botResponse;
    try {
      botResponse = await generateChatResponse(cleanMessage, systemInstruction);
    } catch (aiError) {
      console.error('Gemini API call failed:', aiError);
      return res.status(502).json({
        success: false,
        message: 'Chatbot is temporarily unavailable, please try again'
      });
    }

    // 8. Process escalation check
    const isEscalated = botResponse.startsWith('ESCALATE:');

    if (isEscalated) {
      await db.query(
        `INSERT INTO ChatQuery (employee_id, question_text, bot_response, escalated, status, escalated_to, resolved_at)
         VALUES (?, ?, ?, 1, 'open', NULL, NULL)`,
        [employee_id, cleanMessage, botResponse]
      );

      return res.status(200).json({
        success: true,
        escalated: true,
        response: "I wasn't able to answer that from your records — I've forwarded this to HR and they'll follow up with you."
      });
    } else {
      await db.query(
        `INSERT INTO ChatQuery (employee_id, question_text, bot_response, escalated, status, escalated_to, resolved_at)
         VALUES (?, ?, ?, 0, 'resolved', NULL, NOW())`,
        [employee_id, cleanMessage, botResponse]
      );

      return res.status(200).json({
        success: true,
        escalated: false,
        response: botResponse
      });
    }
  } catch (error) {
    console.error('Error in chat controller:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process chat query',
      error: error.message
    });
  }
};

/**
 * PATCH /api/chat/:id (Piece 3: HR / Admin manual resolution of escalated query)
 * Role: hr and admin_manager ONLY
 *
 * Rules:
 * - Query must exist -> 404
 * - Query must have escalated = 1 AND status = 'open' -> 400
 * - response text is required, non-empty -> 400
 * - Appends HR response to bot_response
 * - Sets status = 'resolved', resolved_at = NOW(), escalated_to = req.user.user_id
 */
const resolveChat = async (req, res) => {
  try {
    const queryId = parseInt(req.params.id, 10);
    if (isNaN(queryId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query ID: must be an integer'
      });
    }

    const { response } = req.body;
    if (!response || typeof response !== 'string' || response.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'response is required'
      });
    }

    const cleanResponse = response.trim();

    // Fetch existing query
    const [existing] = await db.query(
      `SELECT query_id, employee_id, bot_response, escalated, status
       FROM ChatQuery
       WHERE query_id = ?`,
      [queryId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Chat query with ID ${queryId} not found`
      });
    }

    const chatRow = existing[0];

    // Rule: only allowed on queries where escalated = 1 AND status = 'open'
    if (chatRow.escalated !== 1 || chatRow.status !== 'open') {
      return res.status(400).json({
        success: false,
        message: 'This query is not open for HR review'
      });
    }

    // Lookup HR/Admin agent's name
    const [empRows] = await db.query(
      `SELECT full_name FROM Employee WHERE employee_id = ?`,
      [req.user.employee_id]
    );
    const resolverName = empRows.length > 0 ? empRows[0].full_name : 'HR Team';
    const rolePrefix = req.user.role === 'admin_manager' ? 'Admin' : 'HR';

    // Format combined response
    const origBot = chatRow.bot_response || '';
    const formattedBot = origBot.startsWith('[Bot]:') ? origBot : `[Bot]: ${origBot}`;
    const combinedResponse = `${formattedBot}\n\n[${rolePrefix} - ${resolverName}]: ${cleanResponse}`;

    // Update ChatQuery
    await db.query(
      `UPDATE ChatQuery
       SET bot_response = ?, status = 'resolved', resolved_at = NOW(), escalated_to = ?
       WHERE query_id = ?`,
      [combinedResponse, req.user.user_id, queryId]
    );

    // Fetch updated row with joins
    const [updatedRows] = await db.query(
      `SELECT ${CHAT_SELECT_FIELDS}
       FROM ChatQuery c
       JOIN Employee e ON c.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u ON c.escalated_to = u.user_id
       WHERE c.query_id = ?`,
      [queryId]
    );

    return res.status(200).json({
      success: true,
      message: 'Chat query resolved successfully',
      data: updatedRows[0]
    });
  } catch (error) {
    console.error('Error resolving chat query:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to resolve chat query',
      error: error.message
    });
  }
};
/**
 * PATCH /api/chat/:id/escalate
 * Role: employee ONLY
 * Escalate an existing chat query by query_id.
 * Sets escalated = 1, escalated_to = NULL, status = 'open'.
 * Does not call Gemini and creates no duplicate rows.
 */
const escalateChat = async (req, res) => {
  let connection;
  try {
    const queryId = parseInt(req.params.id, 10);
    if (isNaN(queryId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid query ID: must be an integer'
      });
    }

    const { employee_id, user_id } = req.user;

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [existing] = await connection.query(
      `SELECT query_id, employee_id, question_text, bot_response, escalated, escalated_to, status
       FROM ChatQuery
       WHERE query_id = ?
       FOR UPDATE`,
      [queryId]
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Chat query with ID ${queryId} not found`
      });
    }

    const chatRow = existing[0];

    if (chatRow.employee_id !== employee_id) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only escalate your own chat queries'
      });
    }

    const wasEscalated = (chatRow.escalated === 1);

    await connection.query(
      `UPDATE ChatQuery
       SET escalated = 1, escalated_to = NULL, status = 'open'
       WHERE query_id = ?`,
      [queryId]
    );

    if (!wasEscalated) {
      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
         VALUES (?, ?, 'chat_escalated', 'not escalated', 'escalated')`,
        [chatRow.employee_id, user_id]
      );
    }

    await connection.commit();

    const [updatedRows] = await db.query(
      `SELECT ${CHAT_SELECT_FIELDS}
       FROM ChatQuery c
       JOIN Employee e ON c.employee_id = e.employee_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u ON c.escalated_to = u.user_id
       WHERE c.query_id = ?`,
      [queryId]
    );

    return res.status(200).json({
      success: true,
      message: 'Chat query escalated to HR successfully',
      data: updatedRows[0]
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error escalating chat query:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to escalate chat query',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

module.exports = {
  getChats,
  handleChat,
  resolveChat,
  escalateChat
};
