/**
 * Shared payroll calculation formulas and salary structure resolution rules.
 * All functions use if-else logic without ternary operators.
 */

/**
 * Calculates gross pay from salary structure components:
 * gross = basic_pay + hra + da + other_allowances
 */
function calculateGrossPay(salaryStructure) {
  if (!salaryStructure) {
    return 0;
  }
  const basic = Number(salaryStructure.basic_pay || 0);
  const hra = Number(salaryStructure.hra || 0);
  const da = Number(salaryStructure.da || 0);
  const other = Number(salaryStructure.other_allowances || 0);
  return Math.round((basic + hra + da + other) * 100) / 100;
}

/**
 * Calculates Provident Fund (PF): 7.2% of gross, rounded to 2 decimal places.
 */
function calculatePF(grossPay) {
  const gross = Number(grossPay || 0);
  return Math.round(gross * 0.072 * 100) / 100;
}

/**
 * Calculates Tax deduction: 4.8% of gross, rounded to 2 decimal places.
 */
function calculateTax(grossPay) {
  const gross = Number(grossPay || 0);
  return Math.round(gross * 0.048 * 100) / 100;
}

/**
 * Calculates Loss of Pay (LOP) deduction:
 * lop_amount = ROUND(gross_pay / 30 * lop_days, 2)
 */
function calculateLOP(grossPay, lopDays) {
  const gross = Number(grossPay || 0);
  const days = parseFloat(lopDays) || 0;
  if (days <= 0) {
    return 0;
  }
  return Math.round((gross / 30 * days) * 100) / 100;
}

/**
 * Calculates lop_days for an employee in a given month and year:
 * lop_days = max(0, absent days minus approved-leave overlap days) + 0.5 * (number of half-day rows)
 *
 * @param {object} connection - MySQL db connection or pool
 * @param {number} employeeId
 * @param {number} month (1-12)
 * @param {number} year
 * @returns {Promise<number>}
 */
async function calculateLopDays(connection, employeeId, month, year) {
  const [rows] = await connection.query(
    `SELECT 
       COUNT(CASE 
         WHEN a.status = 'absent' AND NOT EXISTS (
           SELECT 1 FROM Leave_Request lr
           WHERE lr.employee_id = a.employee_id
             AND lr.status = 'approved'
             AND a.date BETWEEN lr.start_date AND lr.end_date
         ) THEN 1 
       END) AS unexcused_absent_days,
       COUNT(CASE WHEN a.status = 'half-day' THEN 1 END) AS half_day_count
     FROM Attendance a
     WHERE a.employee_id = ?
       AND YEAR(a.date) = ?
       AND MONTH(a.date) = ?`,
    [employeeId, year, month]
  );

  let unexcusedAbsent = 0;
  let halfDays = 0;
  if (rows && rows.length > 0) {
    unexcusedAbsent = parseInt(rows[0].unexcused_absent_days, 10) || 0;
    halfDays = parseInt(rows[0].half_day_count, 10) || 0;
  }

  const lopDays = Math.max(0, unexcusedAbsent) + (0.5 * halfDays);
  return lopDays;
}

/**
 * Sums standard deductions (PF + Tax).
 */
function calculateStandardDeductions(pf, tax) {
  const pfAmount = Number(pf || 0);
  const taxAmount = Number(tax || 0);
  return Math.round((pfAmount + taxAmount) * 100) / 100;
}

/**
 * Calculates net pay: gross_pay - total_deductions
 */
function calculateNetPay(grossPay, totalDeductions) {
  const gross = Number(grossPay || 0);
  const deductions = Number(totalDeductions || 0);
  return Math.round((gross - deductions) * 100) / 100;
}

/**
 * Fetches the effective salary structure for a specific employee in a given month and year.
 * Rule (STEP 2):
 * effective_from <= LAST_DAY(month/year), ORDER BY effective_from DESC, salary_structure_id DESC, LIMIT 1.
 *
 * @param {object} connection - MySQL db connection or pool
 * @param {number} employeeId
 * @param {number} month (1-12)
 * @param {number} year
 * @returns {Promise<object|null>}
 */
async function getEffectiveSalaryStructure(connection, employeeId, month, year) {
  const [rows] = await connection.query(
    `SELECT salary_structure_id, employee_id, basic_pay, hra, da, other_allowances, effective_from
     FROM SalaryStructure
     WHERE employee_id = ?
       AND effective_from <= LAST_DAY(CONCAT(?, '-', LPAD(?, 2, '00'), '-01'))
     ORDER BY effective_from DESC, salary_structure_id DESC
     LIMIT 1`,
    [employeeId, year, month]
  );

  if (rows && rows.length > 0) {
    return rows[0];
  } else {
    return null;
  }
}

module.exports = {
  calculateGrossPay,
  calculatePF,
  calculateTax,
  calculateLOP,
  calculateLopDays,
  calculateStandardDeductions,
  calculateNetPay,
  getEffectiveSalaryStructure
};
