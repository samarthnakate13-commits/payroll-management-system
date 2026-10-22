const db = require('../config/db');

/**
 * Common SELECT projection for Employee with joined Department and Team
 */
const EMPLOYEE_SELECT_FIELDS = `
  e.employee_id,
  e.full_name,
  e.date_of_birth,
  e.date_of_joining,
  e.department_id,
  d.department_name,
  e.team_id,
  t.team_name,
  e.designation,
  e.contact_number,
  e.address,
  e.bank_account_number,
  e.bank_ifsc,
  e.employment_status
`;

const EMPLOYEE_SELECT_FIELDS_WITH_USER = `
  e.employee_id,
  e.full_name,
  e.date_of_birth,
  e.date_of_joining,
  e.department_id,
  d.department_name,
  e.team_id,
  t.team_name,
  e.designation,
  e.contact_number,
  e.address,
  e.bank_account_number,
  e.bank_ifsc,
  e.employment_status,
  u.role,
  u.email
`;

const EMPLOYEE_SELECT_FIELDS_NO_BANK = `
  e.employee_id,
  e.full_name,
  e.date_of_joining,
  e.department_id,
  d.department_name,
  e.team_id,
  t.team_name,
  e.designation,
  e.contact_number,
  e.employment_status
`;

/**
 * GET /api/employees
 * Role-scoped list:
 * - admin_manager / hr: see ALL employees with bank details + role & email (joined User)
 * - leader: see ONLY employees in their own team (no bank, no email/role)
 * - employee: see ONLY their own record
 */
const getAllEmployees = async (req, res) => {
  try {
    const { employee_id, role } = req.user;
    let query = '';
    let params = [];

    if (role === 'admin_manager') {
      query = `
        SELECT ${EMPLOYEE_SELECT_FIELDS_WITH_USER}
        FROM Employee e
        LEFT JOIN Department d ON e.department_id = d.department_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        LEFT JOIN User u ON e.employee_id = u.employee_id
        ORDER BY e.employee_id ASC
      `;
    } else if (role === 'hr') {
      query = `
        SELECT ${EMPLOYEE_SELECT_FIELDS_WITH_USER}
        FROM Employee e
        LEFT JOIN Department d ON e.department_id = d.department_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        LEFT JOIN User u ON e.employee_id = u.employee_id
        WHERE NOT EXISTS (
          SELECT 1 FROM User u2 WHERE u2.employee_id = e.employee_id AND u2.role = 'admin_manager'
        )
        ORDER BY e.employee_id ASC
      `;
    } else if (role === 'leader') {
      query = `
        SELECT ${EMPLOYEE_SELECT_FIELDS_NO_BANK}
        FROM Employee e
        LEFT JOIN Department d ON e.department_id = d.department_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        WHERE e.team_id = (SELECT team_id FROM Employee WHERE employee_id = ?)
        ORDER BY e.employee_id ASC
      `;
      params = [employee_id];
    } else if (role === 'employee') {
      query = `
        SELECT ${EMPLOYEE_SELECT_FIELDS}
        FROM Employee e
        LEFT JOIN Department d ON e.department_id = d.department_id
        LEFT JOIN Team t ON e.team_id = t.team_id
        WHERE e.employee_id = ?
      `;
      params = [employee_id];
    } else {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Unrecognized role '${role}'`
      });
    }

    const [rows] = await db.query(query, params);

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching employees:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch employees',
      error: error.message
    });
  }
};

/**
 * GET /api/employees/:id
 * Role-scoped single employee lookup:
 * - admin_manager / hr: can view any employee (includes role & email)
 * - leader: can view only employees within their own team (403 if outside team, bank stripped)
 * - employee: can view only their own record (403 if requesting different employee)
 */
const getEmployeeById = async (req, res) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (isNaN(targetId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID: must be an integer'
      });
    }

    const { employee_id, role } = req.user;

    // First check role scoping for regular employee before hitting DB query
    if (role === 'employee') {
      if (targetId !== employee_id) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Access denied: You can only view your own record'
        });
      }
    }

    let selectFields = EMPLOYEE_SELECT_FIELDS;
    let joinUser = '';
    if (role === 'admin_manager' || role === 'hr') {
      selectFields = EMPLOYEE_SELECT_FIELDS_WITH_USER;
      joinUser = 'LEFT JOIN User u ON e.employee_id = u.employee_id';
    }

    const [rows] = await db.query(
      `SELECT ${selectFields}
       FROM Employee e
       LEFT JOIN Department d ON e.department_id = d.department_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       ${joinUser}
       WHERE e.employee_id = ?`,
      [targetId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Employee with ID ${targetId} not found`
      });
    }

    const employee = rows[0];

    // For leader, verify the employee belongs to the leader's team
    if (role === 'leader') {
      const [leaderRows] = await db.query(
        `SELECT team_id FROM Employee WHERE employee_id = ?`,
        [employee_id]
      );

      const leaderTeamId = leaderRows.length > 0 ? leaderRows[0].team_id : null;

      if (!leaderTeamId || employee.team_id !== leaderTeamId) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Access denied: Employee does not belong to your team'
        });
      }

      delete employee.bank_account_number;
      delete employee.bank_ifsc;
      delete employee.date_of_birth;
      delete employee.address;
    }

    return res.status(200).json({
      success: true,
      data: employee
    });
  } catch (error) {
    console.error('Error fetching employee by ID:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch employee details',
      error: error.message
    });
  }
};

/**
 * GET /api/employees/me
 * Self-scoped current employee profile:
 * - full_name, email, role, team_id, team_name, department_name, date_of_joining,
 *   designation, contact_number, employment_status, bank_account_masked (last 4 digits only).
 * - Never returns full bank_account_number or bank_ifsc.
 */
const getMe = async (req, res) => {
  try {
    const { employee_id, role, email } = req.user;

    let emp;
    if (employee_id) {
      const [rows] = await db.query(
        `SELECT 
           e.employee_id,
           e.full_name,
           u.email,
           u.role,
           e.team_id,
           t.team_name,
           e.department_id,
           d.department_name,
           e.date_of_joining,
           e.designation,
           e.contact_number,
           e.employment_status,
           e.bank_account_number
         FROM Employee e
         JOIN User u ON e.employee_id = u.employee_id
         LEFT JOIN Team t ON e.team_id = t.team_id
         LEFT JOIN Department d ON e.department_id = d.department_id
         WHERE e.employee_id = ?`,
        [employee_id]
      );
      if (rows.length > 0) {
        emp = rows[0];
      }
    }

    if (!emp) {
      if (role === 'admin_manager') {
        const [uRows] = await db.query(
          `SELECT email, role FROM User WHERE user_id = ?`,
          [req.user.user_id]
        );
        let adminEmail = email;
        if (uRows.length > 0 && uRows[0].email) {
          adminEmail = uRows[0].email;
        }
        return res.status(200).json({
          success: true,
          data: {
            employee_id: null,
            full_name: 'Admin',
            email: adminEmail,
            role: 'admin_manager',
            team_id: null,
            team_name: null,
            department_id: null,
            department_name: null,
            date_of_joining: null,
            designation: 'Administrator',
            contact_number: null,
            employment_status: 'active',
            bank_account_masked: null
          }
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Employee profile not found'
      });
    }

    const rawBank = emp.bank_account_number ? String(emp.bank_account_number).trim() : '';
    let bank_account_masked = null;
    if (rawBank.length >= 4) {
      bank_account_masked = `•••• •••• ${rawBank.slice(-4)}`;
    } else if (rawBank.length > 0) {
      bank_account_masked = rawBank;
    }

    let resolvedEmail = emp.email;
    if (!resolvedEmail) {
      resolvedEmail = email;
    }

    let resolvedRole = emp.role;
    if (!resolvedRole) {
      resolvedRole = role;
    }

    return res.status(200).json({
      success: true,
      data: {
        employee_id: emp.employee_id,
        full_name: emp.full_name,
        email: resolvedEmail,
        role: resolvedRole,
        team_id: emp.team_id,
        team_name: emp.team_name,
        department_id: emp.department_id,
        department_name: emp.department_name,
        date_of_joining: emp.date_of_joining,
        designation: emp.designation,
        contact_number: emp.contact_number,
        employment_status: emp.employment_status,
        bank_account_masked
      }
    });
  } catch (error) {
    console.error('Error fetching employee /me:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch employee profile',
      error: error.message
    });
  }
};

/**
 * PATCH /api/employees/:id
 * Privileged employee updates (hr, admin_manager)
 * Editable: full_name, date_of_birth, department_id, team_id, designation,
 *           contact_number, address, bank_account_number, bank_ifsc, employment_status.
 * NOT editable: employee_id, date_of_joining.
 * HR cannot edit their own record (403); admin can.
 * Changing team_id of a user whose role is not 'employee' is admin_manager only (403 for HR).
 * In ONE transaction: update Employee, and insert one EmployeeAudit row per changed field.
 * 400 if nothing changed.
 */
const updateEmployee = async (req, res) => {
  let connection;
  try {
    const targetId = parseInt(req.params.id, 10);
    if (isNaN(targetId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID: must be an integer'
      });
    }

    // HR cannot edit their own record (403); admin can
    if (req.user.role === 'hr' && targetId === req.user.employee_id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: HR cannot edit their own employee record'
      });
    }

    // Check employee existence
    const [empRows] = await db.query(
      `SELECT * FROM Employee WHERE employee_id = ?`,
      [targetId]
    );

    if (empRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Employee with ID ${targetId} not found`
      });
    }

    // Check if target is admin and requester is not admin
    if (req.user.role !== 'admin_manager') {
      const [adminCheck] = await db.query(
        `SELECT 1 FROM User WHERE employee_id = ? AND role = 'admin_manager'`,
        [targetId]
      );
      if (adminCheck.length > 0) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You cannot modify the Admin account'
        });
      }
    }

    const currentEmp = empRows[0];
    const body = req.body || {};

    // Last-Admin guard: cannot deactivate or change status of the only admin account
    const [targetAdminCheck] = await db.query(
      `SELECT 1 FROM User WHERE employee_id = ? AND role = 'admin_manager'`,
      [targetId]
    );
    if (targetAdminCheck.length > 0) {
      if (body.employment_status !== undefined && body.employment_status !== 'active') {
        const [adminCountRows] = await db.query(
          `SELECT COUNT(*) AS adminCount FROM User WHERE role = 'admin_manager'`
        );
        if (adminCountRows[0].adminCount <= 1) {
          return res.status(409).json({
            success: false,
            message: 'Conflict: Cannot deactivate or change status of the only admin account'
          });
        }
      }
    }

    const updates = {};
    const auditEntries = [];

    // Helper for auditing and collecting updates
    const recordChange = (field, newVal, oldVal, isMaskedBank = false) => {
      const strOld = oldVal !== null && oldVal !== undefined ? String(oldVal).trim() : null;
      const strNew = newVal !== null && newVal !== undefined ? String(newVal).trim() : null;
      if (strOld !== strNew) {
        updates[field] = newVal;
        let auditOld = strOld;
        let auditNew = strNew;
        if (isMaskedBank) {
          auditOld = strOld ? (strOld.length >= 4 ? strOld.slice(-4) : strOld) : null;
          auditNew = strNew ? (strNew.length >= 4 ? strNew.slice(-4) : strNew) : null;
        }
        auditEntries.push({
          field,
          old_value: auditOld,
          new_value: auditNew
        });
      }
    };

    // 1. full_name
    if (body.full_name !== undefined) {
      if (typeof body.full_name !== 'string' || body.full_name.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: 'full_name must be a non-empty string'
        });
      }
      recordChange('full_name', body.full_name.trim(), currentEmp.full_name);
    }

    // 2. date_of_birth
    if (body.date_of_birth !== undefined) {
      if (body.date_of_birth !== null && body.date_of_birth !== '') {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(body.date_of_birth) || isNaN(new Date(body.date_of_birth).getTime())) {
          return res.status(400).json({
            success: false,
            message: 'date_of_birth must be a valid date in YYYY-MM-DD format'
          });
        }
        const currentDobStr = currentEmp.date_of_birth
          ? new Date(currentEmp.date_of_birth).toISOString().slice(0, 10)
          : null;
        recordChange('date_of_birth', body.date_of_birth, currentDobStr);
      } else {
        recordChange('date_of_birth', null, currentEmp.date_of_birth);
      }
    }

    // 3. department_id
    if (body.department_id !== undefined) {
      if (body.department_id !== null && body.department_id !== '') {
        const parsedDeptId = parseInt(body.department_id, 10);
        if (isNaN(parsedDeptId)) {
          return res.status(400).json({
            success: false,
            message: 'department_id must be an integer'
          });
        }
        const [deptRows] = await db.query(
          `SELECT department_id FROM Department WHERE department_id = ?`,
          [parsedDeptId]
        );
        if (deptRows.length === 0) {
          return res.status(404).json({
            success: false,
            message: `Department with ID ${parsedDeptId} not found`
          });
        }
        recordChange('department_id', parsedDeptId, currentEmp.department_id);
      } else {
        recordChange('department_id', null, currentEmp.department_id);
      }
    }

    // 4. team_id
    if (body.team_id !== undefined) {
      if (body.team_id !== null && body.team_id !== '') {
        const parsedTeamId = parseInt(body.team_id, 10);
        if (isNaN(parsedTeamId)) {
          return res.status(400).json({
            success: false,
            message: 'team_id must be an integer'
          });
        }
        const [teamRows] = await db.query(
          `SELECT team_id FROM Team WHERE team_id = ?`,
          [parsedTeamId]
        );
        if (teamRows.length === 0) {
          return res.status(404).json({
            success: false,
            message: `Team with ID ${parsedTeamId} not found`
          });
        }

        // Changing team_id of a user whose role is not 'employee' is admin_manager only
        if (parsedTeamId !== currentEmp.team_id && req.user.role !== 'admin_manager') {
          const [userRows] = await db.query(
            `SELECT role FROM User WHERE employee_id = ?`,
            [targetId]
          );
          if (userRows.length > 0 && userRows[0].role !== 'employee') {
            return res.status(403).json({
              success: false,
              message: 'Forbidden: Changing team_id of a non-employee user is admin_manager only'
            });
          }
        }

        recordChange('team_id', parsedTeamId, currentEmp.team_id);
      } else {
        if (currentEmp.team_id !== null && req.user.role !== 'admin_manager') {
          const [userRows] = await db.query(
            `SELECT role FROM User WHERE employee_id = ?`,
            [targetId]
          );
          if (userRows.length > 0 && userRows[0].role !== 'employee') {
            return res.status(403).json({
              success: false,
              message: 'Forbidden: Changing team_id of a non-employee user is admin_manager only'
            });
          }
        }
        recordChange('team_id', null, currentEmp.team_id);
      }
    }

    // 5. designation
    if (body.designation !== undefined) {
      const cleanDesig = body.designation !== null ? String(body.designation).trim() : null;
      recordChange('designation', cleanDesig, currentEmp.designation);
    }

    // 6. contact_number (7-15 digits, allow + and spaces)
    if (body.contact_number !== undefined) {
      if (body.contact_number !== null && body.contact_number !== '') {
        const contactStr = String(body.contact_number).trim();
        const digits = contactStr.replace(/[\s+]/g, '');
        if (!/^\+?[\d\s]+$/.test(contactStr) || digits.length < 7 || digits.length > 15) {
          return res.status(400).json({
            success: false,
            message: 'contact_number must contain between 7 and 15 digits (plus sign and spaces allowed)'
          });
        }
        recordChange('contact_number', contactStr, currentEmp.contact_number);
      } else {
        recordChange('contact_number', null, currentEmp.contact_number);
      }
    }

    // 7. address
    if (body.address !== undefined) {
      const cleanAddress = body.address !== null ? String(body.address).trim() : null;
      recordChange('address', cleanAddress, currentEmp.address);
    }

    // 8. bank_account_number (9-18 digits)
    if (body.bank_account_number !== undefined) {
      if (body.bank_account_number !== null && body.bank_account_number !== '') {
        const cleanBank = String(body.bank_account_number).trim();
        if (!/^\d{9,18}$/.test(cleanBank)) {
          return res.status(400).json({
            success: false,
            message: 'bank_account_number must be between 9 and 18 digits'
          });
        }
        recordChange('bank_account_number', cleanBank, currentEmp.bank_account_number, true);
      } else {
        recordChange('bank_account_number', null, currentEmp.bank_account_number, true);
      }
    }

    // 9. bank_ifsc (/^[A-Z]{4}0[A-Z0-9]{6}$/)
    if (body.bank_ifsc !== undefined) {
      if (body.bank_ifsc !== null && body.bank_ifsc !== '') {
        const cleanIfsc = String(body.bank_ifsc).trim().toUpperCase();
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
          return res.status(400).json({
            success: false,
            message: 'bank_ifsc is invalid: must match pattern 4 letters, 0, then 6 alphanumeric characters'
          });
        }
        recordChange('bank_ifsc', cleanIfsc, currentEmp.bank_ifsc);
      } else {
        recordChange('bank_ifsc', null, currentEmp.bank_ifsc);
      }
    }

    // 10. employment_status (in active, inactive, on-leave)
    if (body.employment_status !== undefined) {
      const allowedStatus = ['active', 'inactive', 'on-leave'];
      if (!allowedStatus.includes(body.employment_status)) {
        return res.status(400).json({
          success: false,
          message: "employment_status must be one of 'active', 'inactive', 'on-leave'"
        });
      }
      recordChange('employment_status', body.employment_status, currentEmp.employment_status);
    }

    // 400 if nothing changed
    if (auditEntries.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields were changed'
      });
    }

    // In ONE transaction: update Employee and insert EmployeeAudit rows
    connection = await db.getConnection();
    await connection.beginTransaction();

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const setValues = Object.values(updates);

    await connection.query(
      `UPDATE Employee SET ${setClauses} WHERE employee_id = ?`,
      [...setValues, targetId]
    );

    for (const audit of auditEntries) {
      await connection.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [targetId, req.user.user_id, audit.field, audit.old_value, audit.new_value]
      );
    }

    await connection.commit();

    // Fetch updated employee with role & email joined
    const [updatedRows] = await db.query(
      `SELECT ${EMPLOYEE_SELECT_FIELDS_WITH_USER}
       FROM Employee e
       LEFT JOIN Department d ON e.department_id = d.department_id
       LEFT JOIN Team t ON e.team_id = t.team_id
       LEFT JOIN User u ON e.employee_id = u.employee_id
       WHERE e.employee_id = ?`,
      [targetId]
    );

    return res.status(200).json({
      success: true,
      message: 'Employee updated successfully',
      data: updatedRows[0],
      audit: auditEntries
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    console.error('Error in updateEmployee:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update employee details',
      error: error.message
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/employees/:id/audit
 * Audit history for an employee (hr, admin_manager)
 */
const getEmployeeAudit = async (req, res) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (isNaN(targetId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid employee ID: must be an integer'
      });
    }

    const [rows] = await db.query(
      `SELECT 
         a.audit_id,
         a.employee_id,
         a.changed_by,
         u.email AS changed_by_email,
         e.full_name AS changed_by_name,
         a.field,
         a.old_value,
         a.new_value,
         a.changed_at
       FROM EmployeeAudit a
       LEFT JOIN User u ON a.changed_by = u.user_id
       LEFT JOIN Employee e ON u.employee_id = e.employee_id
       WHERE a.employee_id = ?
       ORDER BY a.audit_id DESC`,
      [targetId]
    );

    return res.status(200).json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (error) {
    console.error('Error fetching employee audit:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch employee audit history',
      error: error.message
    });
  }
};

module.exports = {
  getAllEmployees,
  getEmployeeById,
  getMe,
  updateEmployee,
  getEmployeeAudit
};
