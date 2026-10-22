/**
 * seed_demo.js - Deterministic Demo Data Seeder for Payroll System
 * Uses mulberry32 PRNG (seed 2026).
 */

const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// PRNG: mulberry32
function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(2026);

function randomChoice(arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isWeekday(d) {
  const day = d.getDay();
  return day !== 0 && day !== 6;
}

function getWeekdays(startDate, endDate) {
  const days = [];
  let cur = new Date(startDate);
  const end = new Date(endDate);
  while (cur <= end) {
    if (isWeekday(cur)) {
      days.push(new Date(cur));
    }
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

// First names and Last names for deterministic generation
const FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan',
  'Krishna', 'Ishaan', 'Shaurya', 'Atharv', 'Advik', 'Pranav', 'Kabir', 'Ananya',
  'Diya', 'Gauri', 'Isha', 'Kavya', 'Khushi', 'Meera', 'Navya', 'Pooja',
  'Riya', 'Saanvi', 'Shreya', 'Tanvi', 'Vaidehi', 'Zara', 'Amit', 'Deepak',
  'Kunal', 'Manish', 'Nikhil', 'Pankaj', 'Rajesh', 'Sachin', 'Tushar', 'Varun',
  'Anita', 'Bhavna', 'Deepa', 'Geeta', 'Jyoti', 'Kiran', 'Madhu', 'Neelam',
  'Rekha', 'Sunita', 'Abhishek', 'Gaurav', 'Harish', 'Mayank', 'Prateek', 'Rajat',
  'Siddharth', 'Vikram', 'Anjali', 'Komal', 'Pallavi', 'Rashmi', 'Snehal', 'Swati'
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Deshmukh', 'Kulkarni', 'Joshi', 'Shinde', 'Pawar',
  'Bhosale', 'More', 'Patil', 'Mishra', 'Pandey', 'Gupta', 'Singh', 'Kumar',
  'Nair', 'Menon', 'Pillai', 'Rao', 'Reddy', 'Choudhury', 'Sen', 'Banerjee',
  'Mukherjee', 'Dutta', 'Ghosh', 'Bose', 'Das', 'Roy', 'Mehta', 'Shah',
  'Chauhan', 'Thakur', 'Bhat', 'Kamath', 'Shetty', 'Pai', 'Shenoy', 'Fernandes'
];

async function main() {
  console.log('====================================================');
  console.log('       STARTING DEMO SEED (Deterministic)          ');
  console.log('====================================================');

  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'payroll_system',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: true,
    dateStrings: ['DATE'],
    timezone: '+05:30'
  });

  const [curDateRows] = await pool.query('SELECT CURDATE() as today');
  const todayStr = curDateRows[0].today instanceof Date ? formatDate(curDateRows[0].today) : String(curDateRows[0].today).slice(0, 10);
  console.log(`Current DB Date (Today): ${todayStr}`);

  const todayObj = new Date(todayStr + 'T00:00:00');
  const isTodayWeekday = isWeekday(todayObj);

  const yesterdayObj = new Date(todayObj);
  yesterdayObj.setDate(yesterdayObj.getDate() - 1);
  const yesterdayStr = formatDate(yesterdayObj);

  // STAGE 1: WIPE
  console.log('\n--- STAGE 1: WIPE ---');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query('DELETE FROM Deduction');
    await conn.query('DELETE FROM AnomalyFlag');
    await conn.query('DELETE FROM Payroll');
    await conn.query('DELETE FROM AttendanceAudit');
    await conn.query('DELETE FROM AttendanceCorrectionRequest');
    await conn.query('DELETE FROM Attendance');
    await conn.query('DELETE FROM ChatQuery');
    await conn.query('DELETE FROM Leave_Request');
    await conn.query('DELETE FROM LeaveBalance');
    await conn.query('DELETE FROM EmployeeAudit');
    await conn.query('DELETE FROM SalaryStructure');

    await conn.query('UPDATE Team SET leader_id = NULL');
    await conn.query('UPDATE Department SET department_head_id = NULL');
    await conn.query('UPDATE Employee SET team_id = NULL, department_id = NULL');

    await conn.query('DELETE FROM User WHERE user_id <> 12');
    await conn.query('DELETE FROM Employee WHERE employee_id <> 8');

    // 1. Projects bootstrap
    const [projRows] = await conn.query('SELECT COUNT(*) AS cnt FROM Projects');
    if (projRows[0].cnt === 0) {
      await conn.query(`
        INSERT INTO Projects (project_id, project_name, assigned_budget) VALUES
          (1, 'Campaign Launch', 25070000.00),
          (2, 'Platform Rebuild', 16490000.00),
          (3, 'AI Automation Pipeline', 14230000.00)
      `);
    }

    // 2. Team bootstrap (unlinked leaders initially)
    const [teamRows] = await conn.query('SELECT COUNT(*) AS cnt FROM Team');
    if (teamRows[0].cnt === 0) {
      await conn.query(`
        INSERT INTO Team (team_id, team_name, project_id, leader_id) VALUES
          (1, 'Team A', 1, NULL),
          (2, 'Team B', 2, NULL),
          (3, 'Team C', 3, NULL)
      `);
    }

    // 3. Department bootstrap (unlinked heads initially)
    const [deptRows] = await conn.query('SELECT COUNT(*) AS cnt FROM Department');
    if (deptRows[0].cnt === 0) {
      await conn.query(`
        INSERT INTO Department (department_id, department_name, team_id, department_head_id) VALUES
          (1, 'Marketing', 1, NULL),
          (2, 'Developers', 1, NULL),
          (3, 'Backend', 2, NULL),
          (4, 'QA', 2, NULL),
          (5, 'Frontend', 3, NULL),
          (6, 'DevOps', 3, NULL)
      `);
    }

    // 4. Admin Employee 8 bootstrap
    const [emp8Rows] = await conn.query('SELECT employee_id FROM Employee WHERE employee_id = 8');
    if (emp8Rows.length === 0) {
      await conn.query(`
        INSERT INTO Employee (employee_id, full_name, date_of_birth, date_of_joining, department_id, team_id, designation, contact_number, address, bank_account_number, bank_ifsc, employment_status)
        VALUES (8, 'Manager Ji', '1985-01-01', '2018-01-01', NULL, NULL, 'HR Manager', '9876500008', 'Pune', '111100008888', 'HDFC0001118', 'active')
      `);
    }

    // 5. Admin User 12 bootstrap with placeholder hash
    const [user12Rows] = await conn.query('SELECT user_id FROM User WHERE user_id = 12');
    if (user12Rows.length === 0) {
      await conn.query(`
        INSERT INTO User (user_id, employee_id, email, password_hash, role, created_at)
        VALUES (12, 8, 'manager@payroll.com', 'SET_BY_SEED', 'admin_manager', '2026-09-09 17:42:42')
      `);
    }

    await conn.commit();
    console.log('Wipe transaction committed successfully.');
  } catch (err) {
    await conn.rollback();
    console.error('STAGE 1 FAILED: Rollback executed.', err);
    process.exit(1);
  } finally {
    conn.release();
  }

  // Reset AUTO_INCREMENTs
  const resetTables = [
    'Deduction', 'AnomalyFlag', 'Payroll', 'AttendanceAudit',
    'AttendanceCorrectionRequest', 'Attendance', 'ChatQuery',
    'Leave_Request', 'EmployeeAudit', 'SalaryStructure'
  ];
  for (const t of resetTables) {
    await pool.query(`ALTER TABLE \`${t}\` AUTO_INCREMENT = 1`);
  }
  await pool.query('ALTER TABLE `Employee` AUTO_INCREMENT = 9');
  await pool.query('ALTER TABLE `User` AUTO_INCREMENT = 13');

  // Verify wipe counts
  const tables = [
    'Employee', 'User', 'LeaveBalance', 'Team', 'Department', 'Projects',
    'Payroll', 'Deduction', 'SalaryStructure', 'Attendance', 'AttendanceAudit',
    'AttendanceCorrectionRequest', 'Leave_Request', 'EmployeeAudit', 'ChatQuery', 'AnomalyFlag'
  ];
  console.log('Post-wipe counts:');
  for (const t of tables) {
    const [r] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${t}\``);
    console.log(`  ${t}: ${r[0].cnt}`);
  }

  // STAGE 2: PEOPLE, ORGANISATION, SALARY
  console.log('\n--- STAGE 2: PEOPLE, ORGANISATION, SALARY ---');

  // Passwords
  const leaderPasswordPlain = process.env.LEADER_PW;
  const hrPasswordPlain = process.env.HR_PW;
  const employeePasswordPlain = process.env.EMPLOYEE_PW;
  const adminPasswordPlain = process.env.ADMIN_PW;

  if (!leaderPasswordPlain || !hrPasswordPlain || !employeePasswordPlain || !adminPasswordPlain) {
    console.error('FATAL: Missing required environment variables: LEADER_PW, HR_PW, EMPLOYEE_PW, or ADMIN_PW');
    process.exit(1);
  }

  console.log('Hashing role passwords with bcrypt (10 rounds)...');
  const leaderHash = await bcrypt.hash(leaderPasswordPlain, 10);
  const hrHash = await bcrypt.hash(hrPasswordPlain, 10);
  const empHash = await bcrypt.hash(employeePasswordPlain, 10);
  const adminHash = await bcrypt.hash(adminPasswordPlain, 10);

  // Set real admin password hash
  await pool.query('UPDATE User SET password_hash = ? WHERE user_id = 12', [adminHash]);

  // Reassign Team C to project 3
  await pool.query('UPDATE Team SET project_id = 3 WHERE team_id = 3');

  // Prepare staff specifications
  // Named accounts mapping:
  // HR: Divya Nair (team null, dept null, divya@payroll.com)
  // Leaders: Rahul Verma (Team A/1, dept 2), Sneha Kulkarni (Team B/2, dept 3), Rohan Sharma (Team C/3, dept 5)
  // Team A: 27 employees (including Priya Desai, Samarth Nakate) -> total 28
  // Team B: 26 employees (including Arjun Mehta, Samyak Jain) -> total 27
  // Team C: 25 employees (including Aditi Rao) -> total 26
  // Total non-admin employees = 1 + 28 + 27 + 26 = 82 (+ Admin = 83)

  const usedEmails = new Set(['manager@payroll.com']);
  const staffList = [];

  // HR
  staffList.push({
    full_name: 'Divya Nair',
    email: 'divya@payroll.com',
    role: 'hr',
    team_id: null,
    department_id: null,
    designation: 'HR Manager',
    date_of_joining: '2021-03-01',
    date_of_birth: '1990-08-14',
    contact_number: '+91 98231 45678',
    address: 'Flat 102, Green Glen, Viman Nagar, Pune',
    bank_account_number: '109283746501',
    bank_ifsc: 'HDFC0001001',
    salary_gross: 85000,
    is_hr: true
  });
  usedEmails.add('divya@payroll.com');

  // Leaders
  staffList.push({
    full_name: 'Rahul Verma',
    email: 'rahul@payroll.com',
    role: 'leader',
    team_id: 1,
    department_id: 2, // Developers
    designation: 'Team Lead',
    date_of_joining: '2021-02-15',
    date_of_birth: '1988-05-20',
    contact_number: '+91 98450 11223',
    address: 'B-402, Rohan Mithila, Viman Nagar, Pune',
    bank_account_number: '203948571620',
    bank_ifsc: 'ICIC0000012',
    salary_gross: 120000,
    is_leader: true
  });
  usedEmails.add('rahul@payroll.com');

  staffList.push({
    full_name: 'Sneha Kulkarni',
    email: 'sneha@payroll.com',
    role: 'leader',
    team_id: 2,
    department_id: 3, // Backend
    designation: 'Team Lead',
    date_of_joining: '2020-07-01',
    date_of_birth: '1989-11-12',
    contact_number: '+91 98901 22334',
    address: 'A-301, Marvel Fria, Wagholi, Pune',
    bank_account_number: '304958671829',
    bank_ifsc: 'SBIN0000456',
    salary_gross: 125000,
    is_leader: true
  });
  usedEmails.add('sneha@payroll.com');

  staffList.push({
    full_name: 'Rohan Sharma',
    email: 'rohan@payroll.com',
    role: 'leader',
    team_id: 3,
    department_id: 5, // Frontend
    designation: 'Team Lead',
    date_of_joining: '2021-06-10',
    date_of_birth: '1991-03-25',
    contact_number: '+91 98765 33445',
    address: 'C-702, Amanora Park Town, Hadapsar, Pune',
    bank_account_number: '405968718293',
    bank_ifsc: 'HDFC0001002',
    salary_gross: 115000,
    is_leader: true
  });
  usedEmails.add('rohan@payroll.com');

  // Named employees
  // Team A named
  staffList.push({
    full_name: 'Priya Desai',
    email: 'priya@payroll.com',
    role: 'employee',
    team_id: 1,
    department_id: 1, // Marketing
    designation: 'Senior Marketing Executive',
    date_of_joining: '2022-03-15',
    date_of_birth: '1994-06-18',
    contact_number: '+91 98220 44556',
    address: 'Flat 204, Ganga Skies, Pimpri, Pune',
    bank_account_number: '501928374650',
    bank_ifsc: 'HDFC0001003',
    salary_gross: 55000,
    is_dept_head: 1 // Head of Marketing
  });
  usedEmails.add('priya@payroll.com');

  staffList.push({
    full_name: 'Samarth Nakate',
    email: 'samarthnakate13@gmail.com',
    role: 'employee',
    team_id: 1,
    department_id: 2, // Developers
    designation: 'Senior Software Engineer',
    date_of_joining: '2023-08-16',
    date_of_birth: '1998-07-21',
    contact_number: '+91 98201 54321',
    address: 'Flat 402, Green View Apts, Baner, Pune',
    bank_account_number: '601928374651',
    bank_ifsc: 'ICIC0000045',
    salary_gross: 75000
  });
  usedEmails.add('samarthnakate13@gmail.com');

  // Team B named
  staffList.push({
    full_name: 'Arjun Mehta',
    email: 'arjun@payroll.com',
    role: 'employee',
    team_id: 2,
    department_id: 3, // Backend
    designation: 'Senior Backend Engineer',
    date_of_joining: '2021-09-01',
    date_of_birth: '1992-09-05',
    contact_number: '+91 98111 66778',
    address: 'Penthouse 12, Blue Ridge, Hinjawadi, Pune',
    bank_account_number: '701928374652',
    bank_ifsc: 'SBIN0000789',
    salary_gross: 85000,
    is_dept_head: 3 // Head of Backend
  });
  usedEmails.add('arjun@payroll.com');

  staffList.push({
    full_name: 'Samyak Jain',
    email: 'samyak123@gmail.com',
    role: 'employee',
    team_id: 2,
    department_id: 3, // Backend
    designation: 'Backend Software Engineer',
    date_of_joining: '2023-10-01',
    date_of_birth: '1999-04-12',
    contact_number: '+91 98345 67812',
    address: 'Flat 301, Silver Oak, Wakad, Pune',
    bank_account_number: '501004928173',
    bank_ifsc: 'HDFC0000240',
    salary_gross: 70000
  });
  usedEmails.add('samyak123@gmail.com');

  // Team C named
  staffList.push({
    full_name: 'Aditi Rao',
    email: 'aditi@payroll.com',
    role: 'employee',
    team_id: 3,
    department_id: 5, // Frontend
    designation: 'Senior Frontend Engineer',
    date_of_joining: '2022-01-10',
    date_of_birth: '1995-12-02',
    contact_number: '+91 98666 77889',
    address: 'Flat 505, Kumar Primavera, Wadgaon Sheri, Pune',
    bank_account_number: '801928374653',
    bank_ifsc: 'ICIC0000078',
    salary_gross: 65000,
    is_dept_head: 5 // Head of Frontend
  });
  usedEmails.add('aditi@payroll.com');

  // Special joiners & leavers schedule:
  // Exactly 5 joiners on first weekdays of Jun, Jul, Aug, Aug, Sep 2026
  // Two leavers: one leaves 2026-06-30, one leaves 2026-08-31
  const specialJoiners = [
    { team: 1, dept: 2, doj: '2026-06-01' },
    { team: 2, dept: 4, doj: '2026-07-01' },
    { team: 1, dept: 1, doj: '2026-08-03' },
    { team: 3, dept: 6, doj: '2026-08-03' },
    { team: 2, dept: 3, doj: '2026-09-01' }
  ];

  // Helper for generating unique email
  function makeEmail(fullName) {
    const parts = fullName.toLowerCase().split(' ');
    let base = `${parts[0]}.${parts[1]}@payroll.com`;
    let email = base;
    let counter = 1;
    while (usedEmails.has(email)) {
      email = `${parts[0]}.${parts[1]}${counter}@payroll.com`;
      counter++;
    }
    usedEmails.add(email);
    return email;
  }

  // Generate remainder of staff
  // Current count: Team A = 1 (leader) + 2 (Priya, Samarth) = 3 -> need 25 more
  // Current count: Team B = 1 (leader) + 2 (Arjun, Samyak) = 3 -> need 24 more
  // Current count: Team C = 1 (leader) + 1 (Aditi) = 2 -> need 24 more
  const targetCounts = { 1: 25, 2: 24, 3: 24 };

  const deptDesignations = {
    1: 'Marketing Specialist',
    2: 'Software Engineer',
    3: 'Backend Engineer',
    4: 'QA Engineer',
    5: 'Frontend Engineer',
    6: 'DevOps Engineer'
  };

  const deptTeams = { 1: [1, 2], 2: [3, 4], 3: [5, 6] };

  let specialJoinerIdx = 0;
  for (let teamId = 1; teamId <= 3; teamId++) {
    const needed = targetCounts[teamId];
    for (let i = 0; i < needed; i++) {
      let doj;
      if (specialJoinerIdx < specialJoiners.length && specialJoiners[specialJoinerIdx].team === teamId) {
        doj = specialJoiners[specialJoinerIdx].doj;
        specialJoinerIdx++;
      } else {
        const joinYear = randomInt(2021, 2025);
        const joinMonth = String(randomInt(1, 12)).padStart(2, '0');
        const joinDay = String(randomInt(1, 28)).padStart(2, '0');
        doj = `${joinYear}-${joinMonth}-${joinDay}`;
      }

      const birthYear = randomInt(1987, 2001);
      const birthMonth = String(randomInt(1, 12)).padStart(2, '0');
      const birthDay = String(randomInt(1, 28)).padStart(2, '0');
      const dob = `${birthYear}-${birthMonth}-${birthDay}`;

      const deptId = (i % 2 === 0) ? deptTeams[teamId][0] : deptTeams[teamId][1];
      const fn = randomChoice(FIRST_NAMES);
      const ln = randomChoice(LAST_NAMES);
      const fullName = `${fn} ${ln}`;
      const email = makeEmail(fullName);

      const contact = `+91 98${randomInt(10, 99)} ${randomInt(10000, 99999)}`;
      const bankAcc = `${randomInt(100000, 999999)}${randomInt(100000, 999999)}`;
      const bankIfsc = `HDFC000${randomInt(1000, 9999)}`;

      const gross = Math.round(randomInt(38, 92) * 1000);

      staffList.push({
        full_name: fullName,
        email: email,
        role: 'employee',
        team_id: teamId,
        department_id: deptId,
        designation: deptDesignations[deptId],
        date_of_joining: doj,
        date_of_birth: dob,
        contact_number: contact,
        address: `Flat ${randomInt(101, 909)}, Pride World City, Charholi, Pune`,
        bank_account_number: bankAcc,
        bank_ifsc: bankIfsc,
        salary_gross: gross
      });
    }
  }

  // Handle any remaining special joiners
  while (specialJoinerIdx < specialJoiners.length) {
    const sj = specialJoiners[specialJoinerIdx];
    // Find an employee in that team and set doj
    const cand = staffList.find(s => s.team_id === sj.team && !s.is_leader && !s.is_dept_head && s.date_of_joining.startsWith('202'));
    if (cand) {
      cand.date_of_joining = sj.doj;
    }
    specialJoinerIdx++;
  }

  // Designate two leavers:
  // 1 leaver in Team A leaving 2026-06-30
  // 1 leaver in Team B leaving 2026-08-31
  const leaver1 = staffList.find(s => s.team_id === 1 && !s.is_leader && !s.is_dept_head && s.date_of_joining <= '2023-01-01');
  leaver1.leaving_date = '2026-06-30';
  console.log(`Designated Leaver 1 (June 30): ${leaver1.full_name} (${leaver1.email})`);

  const leaver2 = staffList.find(s => s.team_id === 2 && !s.is_leader && !s.is_dept_head && s.date_of_joining <= '2023-01-01' && s !== leaver1);
  leaver2.leaving_date = '2026-08-31';
  console.log(`Designated Leaver 2 (August 31): ${leaver2.full_name} (${leaver2.email})`);

  // Designate department heads for remaining departments:
  // Dept 1: Priya Desai (already set)
  // Dept 2: Developers (need 1 senior employee)
  const headDept2 = staffList.find(s => s.department_id === 2 && !s.is_leader && s.full_name !== 'Samarth Nakate' && s.date_of_joining <= '2023-01-01');
  headDept2.is_dept_head = 2;

  // Dept 3: Arjun Mehta (already set)
  // Dept 4: QA (need 1 senior employee)
  const headDept4 = staffList.find(s => s.department_id === 4 && !s.is_leader && s.date_of_joining <= '2023-01-01');
  headDept4.is_dept_head = 4;

  // Dept 5: Aditi Rao (already set)
  // Dept 6: DevOps (need 1 senior employee)
  const headDept6 = staffList.find(s => s.department_id === 6 && !s.is_leader && s.date_of_joining <= '2023-01-01');
  headDept6.is_dept_head = 6;

  console.log('Inserting staff into Employee and User tables...');
  let hrUserId = null;
  let hrEmployeeId = null;

  for (const person of staffList) {
    const [empIns] = await pool.query(
      `INSERT INTO Employee (full_name, date_of_birth, date_of_joining, department_id, team_id, designation, contact_number, address, bank_account_number, bank_ifsc, employment_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        person.full_name, person.date_of_birth, person.date_of_joining,
        person.department_id, person.team_id, person.designation,
        person.contact_number, person.address, person.bank_account_number,
        person.bank_ifsc
      ]
    );
    person.employee_id = empIns.insertId;

    let roleHash = empHash;
    if (person.role === 'leader') roleHash = leaderHash;
    else if (person.role === 'hr') roleHash = hrHash;

    const [userIns] = await pool.query(
      `INSERT INTO User (employee_id, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [person.employee_id, person.email, roleHash, person.role]
    );
    person.user_id = userIns.insertId;

    if (person.is_hr) {
      hrUserId = person.user_id;
      hrEmployeeId = person.employee_id;
    }
  }

  // Update Team leaders
  for (const person of staffList) {
    if (person.is_leader) {
      await pool.query('UPDATE Team SET leader_id = ? WHERE team_id = ?', [person.employee_id, person.team_id]);
    }
    if (person.is_dept_head) {
      await pool.query('UPDATE Department SET department_head_id = ? WHERE department_id = ?', [person.employee_id, person.is_dept_head]);
    }
  }



  // LeaveBalance for 2026: 12 days
  console.log('Creating LeaveBalance rows for 2026...');
  for (const person of staffList) {
    await pool.query(
      `INSERT INTO LeaveBalance (employee_id, year, total_days) VALUES (?, 2026, 12)`,
      [person.employee_id]
    );
  }

  // SalaryStructure helper: splits gross into basic 60%, hra 25%, da 8%, other 7%
  function makeSalaryParts(gross) {
    const basic = Math.round(gross * 0.60);
    const hra = Math.round(gross * 0.25);
    const da = Math.round(gross * 0.08);
    const other = gross - (basic + hra + da);
    return { basic, hra, da, other, gross };
  }

  // Raises design:
  // ~12 employees +8% to +12% effective 2026-08-01 (normal)
  // 1 employee +35% effective 2026-07-01 (genuine anomaly in July)
  // 2 employees +45% effective 2026-10-01 (genuine anomalies in October)
  const candidateStaff = staffList.filter(s => !s.is_leader && !s.is_hr && s.date_of_joining <= '2024-01-01' && !s.leaving_date);

  const julyAnomalyStaff = candidateStaff[0];
  const octAnomalyStaff1 = candidateStaff[1];
  const octAnomalyStaff2 = candidateStaff[2];
  const normalRaiseStaff = candidateStaff.slice(3, 15);

  console.log(`Chosen July Anomaly (+35%): ${julyAnomalyStaff.full_name} (${julyAnomalyStaff.email})`);
  console.log(`Chosen October Anomaly 1 (+45%): ${octAnomalyStaff1.full_name} (${octAnomalyStaff1.email})`);
  console.log(`Chosen October Anomaly 2 (+45%): ${octAnomalyStaff2.full_name} (${octAnomalyStaff2.email})`);

  console.log('Inserting initial SalaryStructure rows...');
  for (const person of staffList) {
    const parts = makeSalaryParts(person.salary_gross);
    let eff = person.date_of_joining;
    if (eff < '2026-01-01') {
      eff = '2026-01-01';
    }
    const createdAt = `${eff} 10:00:00`;
    await pool.query(
      `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [person.employee_id, parts.basic, parts.hra, parts.da, parts.other, eff, hrUserId, createdAt]
    );
  }

  // Insert raise rows
  // July anomaly
  const julyNewGross = Math.round(julyAnomalyStaff.salary_gross * 1.35);
  const julyParts = makeSalaryParts(julyNewGross);
  await pool.query(
    `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, '2026-07-01', ?, '2026-07-01 10:00:00')`,
    [julyAnomalyStaff.employee_id, julyParts.basic, julyParts.hra, julyParts.da, julyParts.other, hrUserId]
  );

  // Normal raises effective 2026-08-01
  for (const person of normalRaiseStaff) {
    const raisePct = randomInt(8, 12) / 100;
    const newGross = Math.round(person.salary_gross * (1 + raisePct));
    const parts = makeSalaryParts(newGross);
    await pool.query(
      `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, '2026-08-01', ?, '2026-08-01 10:00:00')`,
      [person.employee_id, parts.basic, parts.hra, parts.da, parts.other, hrUserId]
    );
  }

  // October anomalies
  const octNewGross1 = Math.round(octAnomalyStaff1.salary_gross * 1.45);
  const octParts1 = makeSalaryParts(octNewGross1);
  await pool.query(
    `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, '2026-10-01', ?, '2026-10-01 10:00:00')`,
    [octAnomalyStaff1.employee_id, octParts1.basic, octParts1.hra, octParts1.da, octParts1.other, hrUserId]
  );

  const octNewGross2 = Math.round(octAnomalyStaff2.salary_gross * 1.45);
  const octParts2 = makeSalaryParts(octNewGross2);
  await pool.query(
    `INSERT INTO SalaryStructure (employee_id, basic_pay, hra, da, other_allowances, effective_from, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, '2026-10-01', ?, '2026-10-01 10:00:00')`,
    [octAnomalyStaff2.employee_id, octParts2.basic, octParts2.hra, octParts2.da, octParts2.other, hrUserId]
  );

  // EmployeeAudit: user_created
  console.log('Inserting EmployeeAudit user_created rows...');
  for (const person of staffList) {
    let auditDate = person.date_of_joining < '2026-01-02' ? '2026-01-02 09:00:00' : `${person.date_of_joining} 09:00:00`;
    await pool.query(
      `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
       VALUES (?, 12, 'user_created', NULL, ?, ?)`,
      [person.employee_id, person.email, auditDate]
    );
  }

  // STAGE 3: ATTENDANCE, LEAVE, CORRECTIONS, CHAT
  console.log('\n--- STAGE 3: ATTENDANCE, LEAVE, CORRECTIONS, CHAT ---');

  // Leaders user IDs mapping for quick lookup
  const teamLeaderUserMap = {
    1: staffList.find(s => s.role === 'leader' && s.team_id === 1).user_id,
    2: staffList.find(s => s.role === 'leader' && s.team_id === 2).user_id,
    3: staffList.find(s => s.role === 'leader' && s.team_id === 3).user_id
  };

  // 1. Leave Requests first
  console.log('Generating historical Leave Requests...');
  const approvedLeaveDatesByEmp = new Map(); // empId -> Set of date strings

  for (const person of staffList) {
    approvedLeaveDatesByEmp.set(person.employee_id, new Set());

    // About 0.6 requests per person
    if (rng() < 0.60) {
      const startLimit = person.date_of_joining > '2026-04-01' ? person.date_of_joining : '2026-04-01';
      const endLimit = person.leaving_date && person.leaving_date < yesterdayStr ? person.leaving_date : yesterdayStr;

      const windowWeekdays = getWeekdays(startLimit, endLimit);
      if (windowWeekdays.length > 5) {
        const leaveDate = randomChoice(windowWeekdays.slice(0, windowWeekdays.length - 3));
        const leaveDateStr = formatDate(leaveDate);

        const isHalf = rng() < 0.20;
        const dayType = isHalf ? 'half' : 'full';
        const leaveType = rng() < 0.65 ? 'casual' : 'sick';
        const status = rng() < 0.08 ? 'rejected' : 'approved';

        const approverUserId = person.role === 'employee' ? teamLeaderUserMap[person.team_id] : 12;

        const [lrIns] = await pool.query(
          `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, status, approved_by, reason, day_type, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Personal family commitment', ?, DATE_SUB(?, INTERVAL 3 DAY))`,
          [person.employee_id, leaveType, leaveDateStr, leaveDateStr, status, approverUserId, dayType, leaveDateStr]
        );

        // EmployeeAudit for decided leave
        await pool.query(
          `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
           VALUES (?, ?, 'leave_status', 'pending', ?, DATE_SUB(?, INTERVAL 2 DAY))`,
          [person.employee_id, approverUserId, status, leaveDateStr]
        );

        if (status === 'approved') {
          approvedLeaveDatesByEmp.get(person.employee_id).add(leaveDateStr);
        }
      }
    }
  }

  // Exactly 3 cases where absent overlaps an approved leave (to show excused absence)
  const excusedAbsenceCases = [];
  const activeOlderStaff = staffList.filter(s => s.role === 'employee' && s.date_of_joining <= '2026-04-01' && !s.leaving_date);
  for (let c = 0; c < 3; c++) {
    const emp = activeOlderStaff[c + 5];
    const testDateStr = `2026-05-${String(11 + c).padStart(2, '0')}`;
    const approverUserId = teamLeaderUserMap[emp.team_id];

    await pool.query(
      `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, status, approved_by, reason, day_type, created_at)
       VALUES (?, 'casual', ?, ?, 'approved', ?, 'Excused appointment', 'full', '2026-05-05 10:00:00')`,
      [emp.employee_id, testDateStr, testDateStr, approverUserId]
    );

    await pool.query(
      `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
       VALUES (?, ?, 'absent', ?, '2026-05-15 18:00:00')`,
      [emp.employee_id, testDateStr, approverUserId]
    );

    excusedAbsenceCases.push({ employee_id: emp.employee_id, date: testDateStr });
  }
  console.log(`Created 3 excused absence cases (absent row + approved leave):`, excusedAbsenceCases);

  const lopEmpUnexcused = activeOlderStaff[0];
  const lopEmpHalfDay = activeOlderStaff[1];
  const lopEmpExcused = activeOlderStaff[5];
  console.log(`LOP Proof Employees (May 2026):`);
  console.log(`  Unexcused absent: ${lopEmpUnexcused.full_name} (ID: ${lopEmpUnexcused.employee_id})`);
  console.log(`  Half-day: ${lopEmpHalfDay.full_name} (ID: ${lopEmpHalfDay.employee_id})`);
  console.log(`  Excused absent: ${lopEmpExcused.full_name} (ID: ${lopEmpExcused.employee_id})`);

  // 2. Attendance rows for all other historical working days
  console.log('Generating historical Attendance rows...');
  for (const person of staffList) {
    const startLimit = person.date_of_joining > '2026-04-01' ? person.date_of_joining : '2026-04-01';
    const endLimit = person.leaving_date && person.leaving_date < yesterdayStr ? person.leaving_date : yesterdayStr;

    const personWeekdays = getWeekdays(startLimit, endLimit);
    const approvedDates = approvedLeaveDatesByEmp.get(person.employee_id) || new Set();

    const markerUserId = person.role === 'employee' ? teamLeaderUserMap[person.team_id] : 12;

    for (const d of personWeekdays) {
      const dStr = formatDate(d);

      // Skip if approved leave (already gets no attendance row) or if already inserted as excused absence
      if (approvedDates.has(dStr)) continue;
      if (excusedAbsenceCases.some(e => e.employee_id === person.employee_id && e.date === dStr)) continue;

      let status = 'present';
      let isLate = false;

      // Deterministic overrides for the 3 LOP proof employees in May 2026
      if (dStr.startsWith('2026-05-')) {
        if (person.employee_id === lopEmpUnexcused.employee_id) {
          if (dStr === '2026-05-18') status = 'absent';
          else status = 'present';
        } else if (person.employee_id === lopEmpHalfDay.employee_id) {
          if (dStr === '2026-05-18') status = 'half-day';
          else status = 'present';
        } else if (excusedAbsenceCases.some(e => e.employee_id === person.employee_id)) {
          status = 'present';
        } else {
          const roll = rng();
          if (roll < 0.02) status = 'absent';
          else if (roll < 0.045) status = 'half-day';
          else if (roll < 0.07) { status = 'present'; isLate = true; }
          else { status = 'present'; isLate = rng() < 0.12; }
        }
      } else {
        const roll = rng();
        if (roll < 0.02) {
          status = 'absent';
        } else if (roll < 0.045) {
          status = 'half-day';
        } else if (roll < 0.07) {
          status = 'present';
          isLate = true;
        } else {
          status = 'present';
          isLate = rng() < 0.12; // ~12% random late among normal presents
        }
      }

      if (status === 'absent') {
        await pool.query(
          `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
           VALUES (?, ?, 'absent', ?, CONCAT(?, ' 18:30:00'))`,
          [person.employee_id, dStr, markerUserId, dStr]
        );
      } else if (status === 'half-day') {
        const inMin = randomInt(40, 58);
        const loginTime = `${dStr} 09:${inMin}:00`;
        const logoutTime = `${dStr} 13:30:00`;
        await pool.query(
          `INSERT INTO Attendance (employee_id, date, status, logged_in_at, checked_out_at, marked_by, marked_at)
           VALUES (?, ?, 'half-day', ?, ?, ?, CONCAT(?, ' 18:30:00'))`,
          [person.employee_id, dStr, loginTime, logoutTime, markerUserId, dStr]
        );
      } else {
        let loginTime;
        if (isLate) {
          const lateMin = String(randomInt(6, 45)).padStart(2, '0');
          loginTime = `${dStr} 10:${lateMin}:00`;
        } else {
          const inHour = rng() < 0.3 ? '08' : '09';
          const inMin = String(randomInt(40, 58)).padStart(2, '0');
          loginTime = `${dStr} ${inHour}:${inMin}:00`;
        }
        const outHour = randomChoice(['17', '18', '19']);
        const outMin = String(randomInt(10, 50)).padStart(2, '0');
        const logoutTime = `${dStr} ${outHour}:${outMin}:00`;

        await pool.query(
          `INSERT INTO Attendance (employee_id, date, status, logged_in_at, checked_out_at, marked_by, marked_at)
           VALUES (?, ?, 'present', ?, ?, ?, CONCAT(?, ' 18:30:00'))`,
          [person.employee_id, dStr, loginTime, logoutTime, markerUserId, dStr]
        );
      }
    }
  }

  // 3. TODAY Attendance (only if today is a weekday)
  if (isTodayWeekday) {
    console.log(`Generating Today (${todayStr}) Attendance records...`);
    const rahul = staffList.find(s => s.full_name === 'Rahul Verma');
    const divya = staffList.find(s => s.full_name === 'Divya Nair');
    const sneha = staffList.find(s => s.full_name === 'Sneha Kulkarni');
    const rohan = staffList.find(s => s.full_name === 'Rohan Sharma');

    // Rahul and Divya: logged_in today waiting for Admin
    await pool.query(
      `INSERT INTO Attendance (employee_id, date, status, logged_in_at)
       VALUES (?, ?, 'logged_in', CONCAT(?, ' 09:15:00'))`,
      [rahul.employee_id, todayStr, todayStr]
    );

    await pool.query(
      `INSERT INTO Attendance (employee_id, date, status, logged_in_at)
       VALUES (?, ?, 'logged_in', CONCAT(?, ' 09:20:00'))`,
      [divya.employee_id, todayStr, todayStr]
    );

    // Sneha and Rohan: NO row today (so they can log in during testing)
    // 3 other employees: NO row today
    const noRowStaff = staffList.filter(s => s.role === 'employee' && !s.leaving_date).slice(10, 13);
    const noRowEmpIds = new Set([sneha.employee_id, rohan.employee_id, ...noRowStaff.map(s => s.employee_id)]);

    // 4 employees per team with status 'logged_in' (not yet confirmed)
    const loggedInTodayEmpIds = new Set();
    for (let t = 1; t <= 3; t++) {
      const candidates = staffList.filter(s => s.team_id === t && s.role === 'employee' && !s.leaving_date && !noRowEmpIds.has(s.employee_id));
      for (let i = 0; i < 4 && i < candidates.length; i++) {
        loggedInTodayEmpIds.add(candidates[i].employee_id);
      }
    }

    for (const empId of loggedInTodayEmpIds) {
      await pool.query(
        `INSERT INTO Attendance (employee_id, date, status, logged_in_at)
         VALUES (?, ?, 'logged_in', CONCAT(?, ' 09:25:00'))`,
        [empId, todayStr, todayStr]
      );
    }

    // All remaining active staff: confirmed 'present' today
    for (const person of staffList) {
      if (person.leaving_date && person.leaving_date < todayStr) continue;
      if (person.employee_id === rahul.employee_id || person.employee_id === divya.employee_id) continue;
      if (noRowEmpIds.has(person.employee_id) || loggedInTodayEmpIds.has(person.employee_id)) continue;

      const markerUserId = person.role === 'employee' ? teamLeaderUserMap[person.team_id] : 12;
      await pool.query(
        `INSERT INTO Attendance (employee_id, date, status, logged_in_at, marked_by, marked_at)
         VALUES (?, ?, 'present', CONCAT(?, ' 09:10:00'), ?, CONCAT(?, ' 10:00:00'))`,
        [person.employee_id, todayStr, todayStr, markerUserId, todayStr]
      );
    }
  }

  // 4. Corrections
  console.log('Generating Attendance Correction Requests (decided & pending)...');
  // ~12 historical decided corrections in current/previous month
  const octWeekdays = getWeekdays('2026-10-01', yesterdayStr);
  const sepWeekdays = getWeekdays('2026-09-15', '2026-09-30');
  const corrDates = [...sepWeekdays, ...octWeekdays];

  for (let i = 0; i < 12; i++) {
    const emp = staffList.filter(s => s.role === 'employee' && !s.leaving_date)[i + 2];
    const cDate = corrDates[i % corrDates.length];
    const cDateStr = formatDate(cDate);

    const isApprove = i % 4 !== 0; // 75% approved
    const status = isApprove ? 'approved' : 'rejected';
    const decisionNote = isApprove ? 'Approved after verification' : 'Rejected after verification';

    const [crIns] = await pool.query(
      `INSERT INTO AttendanceCorrectionRequest (employee_id, date, requested_status, status_at_request, reason, status, decided_by, decided_at, decision_note, created_at)
       VALUES (?, ?, 'present', 'absent', 'Missed morning scan due to biometrics reboot', ?, ?, CONCAT(?, ' 16:00:00'), ?, CONCAT(?, ' 10:00:00'))`,
      [emp.employee_id, cDateStr, status, hrUserId, cDateStr, decisionNote, cDateStr]
    );

    if (isApprove) {
      await pool.query(
        `UPDATE Attendance SET status = 'present', marked_by = ? WHERE employee_id = ? AND date = ?`,
        [hrUserId, emp.employee_id, cDateStr]
      );
      await pool.query(
        `INSERT INTO AttendanceAudit (attendance_id, old_status, new_status, changed_by, changed_at, reason)
         SELECT attendance_id, 'absent', 'present', ?, CONCAT(?, ' 16:00:00'), CONCAT('Correction request #', ?, ': Missed morning scan due to biometrics reboot')
         FROM Attendance WHERE employee_id = ? AND date = ?`,
        [hrUserId, cDateStr, crIns.insertId, emp.employee_id, cDateStr]
      );
    }
  }

  // PENDING Corrections:
  // 4 employee requests (to HR) on absent weekdays in current month
  // 1 pending from Rahul Verma, 1 from Divya Nair (each on current-month weekday where their own Attendance is absent)
  console.log('Creating pending AttendanceCorrectionRequests (4 employee, 1 Rahul, 1 Divya)...');
  const pendingCorrDates = octWeekdays.slice(0, 6);

  // 4 employees
  for (let i = 0; i < 4; i++) {
    const emp = staffList.filter(s => s.role === 'employee' && !s.leaving_date)[i + 15];
    const pDateStr = formatDate(pendingCorrDates[i]);

    // Ensure Attendance row exists as absent
    await pool.query(
      `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
       VALUES (?, ?, 'absent', ?, CONCAT(?, ' 18:00:00'))
       ON DUPLICATE KEY UPDATE status = 'absent'`,
      [emp.employee_id, pDateStr, teamLeaderUserMap[emp.team_id], pDateStr]
    );

    await pool.query(
      `INSERT INTO AttendanceCorrectionRequest (employee_id, date, requested_status, status_at_request, reason, status, created_at)
       VALUES (?, ?, 'present', 'absent', 'Forgot badge at home, was present in team room', 'pending', CONCAT(?, ' 10:00:00'))`,
      [emp.employee_id, pDateStr, pDateStr]
    );
  }

  // Rahul Verma pending correction
  const rahul = staffList.find(s => s.full_name === 'Rahul Verma');
  const rahulCorrDateStr = formatDate(pendingCorrDates[4]);
  await pool.query(
    `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
     VALUES (?, ?, 'absent', 12, CONCAT(?, ' 18:00:00'))
     ON DUPLICATE KEY UPDATE status = 'absent'`,
    [rahul.employee_id, rahulCorrDateStr, rahulCorrDateStr]
  );
  await pool.query(
    `INSERT INTO AttendanceCorrectionRequest (employee_id, date, requested_status, status_at_request, reason, status, created_at)
     VALUES (?, ?, 'present', 'absent', 'In client meeting all morning, please mark present', 'pending', CONCAT(?, ' 10:00:00'))`,
    [rahul.employee_id, rahulCorrDateStr, rahulCorrDateStr]
  );

  // Divya Nair pending correction
  const divya = staffList.find(s => s.full_name === 'Divya Nair');
  const divyaCorrDateStr = formatDate(pendingCorrDates[5]);
  await pool.query(
    `INSERT INTO Attendance (employee_id, date, status, marked_by, marked_at)
     VALUES (?, ?, 'absent', 12, CONCAT(?, ' 18:00:00'))
     ON DUPLICATE KEY UPDATE status = 'absent'`,
    [divya.employee_id, divyaCorrDateStr, divyaCorrDateStr]
  );
  await pool.query(
    `INSERT INTO AttendanceCorrectionRequest (employee_id, date, requested_status, status_at_request, reason, status, created_at)
     VALUES (?, ?, 'present', 'absent', 'Campus hiring drive at COEP, was on duty', 'pending', CONCAT(?, ' 10:00:00'))`,
    [divya.employee_id, divyaCorrDateStr, divyaCorrDateStr]
  );

  // 5. PENDING LEAVES:
  // 3 employee requests per team (future weekdays after today)
  // 1 pending from Rahul Verma, 1 pending from Divya Nair (future weekdays)
  console.log('Creating pending Leave_Requests (3 per team + 1 Rahul + 1 Divya)...');
  const futureDays = getWeekdays(new Date(todayObj.getTime() + 24 * 60 * 60 * 1000), '2026-11-20');

  for (let t = 1; t <= 3; t++) {
    const teamEmps = staffList.filter(s => s.team_id === t && s.role === 'employee' && !s.leaving_date).slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const emp = teamEmps[i];
      const startStr = formatDate(futureDays[t * 3 + i]);
      const endStr = formatDate(futureDays[t * 3 + i + 1]);
      await pool.query(
        `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, status, reason, day_type)
         VALUES (?, 'casual', ?, ?, 'pending', 'Family wedding travel', 'full')`,
        [emp.employee_id, startStr, endStr]
      );
    }
  }

  // Rahul pending leave
  const rahulLeaveStart = formatDate(futureDays[1]);
  const rahulLeaveEnd = formatDate(futureDays[2]);
  await pool.query(
    `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, status, reason, day_type)
     VALUES (?, 'casual', ?, ?, 'pending', 'Personal leave for festival', 'full')`,
    [rahul.employee_id, rahulLeaveStart, rahulLeaveEnd]
  );

  // Divya pending leave
  const divyaLeaveStart = formatDate(futureDays[4]);
  const divyaLeaveEnd = formatDate(futureDays[5]);
  await pool.query(
    `INSERT INTO Leave_Request (employee_id, leave_type, start_date, end_date, status, reason, day_type)
     VALUES (?, 'sick', ?, ?, 'pending', 'Medical checkup and rest', 'full')`,
    [divya.employee_id, divyaLeaveStart, divyaLeaveEnd]
  );

  // 6. ChatQuery
  console.log('Generating 28 ChatQuery rows (6 escalated open, 5 escalated resolved, 17 regular)...');
  const chatQuestions = [
    { q: 'What is my current leave balance for this year?', a: 'Your current leave balance for 2026 is 12 days allocated.' },
    { q: 'Why was my net pay lower this month?', a: 'Your net pay reflects standard deductions for PF and Tax plus any Loss of Pay for unexcused absences.' },
    { q: 'How is PF calculated on my salary?', a: 'Provident Fund (PF) is calculated at 12% of basic pay, subject to statutory limits.' },
    { q: 'Can I carry forward my unused casual leaves to next year?', a: 'Casual leaves do not carry forward. Please refer to company policy HR-POL-04.' },
    { q: 'When is the salary credited each month?', a: 'Salary is credited on the last working day of each calendar month.' },
    { q: 'Where can I download my Form 16?', a: 'Form 16 can be downloaded from the HR portal under the Tax & Documents tab.' },
    { q: 'How many days of sick leave am I entitled to?', a: 'Employees are entitled to 12 total leaves per calendar year covering both casual and sick categories.' },
    { q: 'What is the cutoff time for morning attendance login?', a: 'Office hours start at 10:00 AM. Logins after 10:00 AM are marked as late.' }
  ];

  for (let i = 0; i < 28; i++) {
    const emp = randomChoice(staffList.filter(s => !s.leaving_date));
    const pair = chatQuestions[i % chatQuestions.length];

    if (i < 6) {
      // 6 escalated OPEN
      await pool.query(
        `INSERT INTO ChatQuery (employee_id, question_text, bot_response, escalated, escalated_to, status, resolved_at)
         VALUES (?, ?, ?, 1, NULL, 'open', NULL)`,
        [emp.employee_id, pair.q, pair.a]
      );
      await pool.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
         VALUES (?, ?, 'chat_escalated', 'not escalated', 'escalated')`,
        [emp.employee_id, emp.user_id]
      );
    } else if (i < 11) {
      // 5 escalated RESOLVED
      const combined = `[Bot]: ${pair.a}\n\n[HR - Divya Nair]: Checked your payroll profile and resolved. All credits updated correctly.`;
      const resDate = '2026-10-10 14:30:00';
      await pool.query(
        `INSERT INTO ChatQuery (employee_id, question_text, bot_response, escalated, escalated_to, status, resolved_at)
         VALUES (?, ?, ?, 1, ?, 'resolved', ?)`,
        [emp.employee_id, pair.q, combined, hrUserId, resDate]
      );
      await pool.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value)
         VALUES (?, ?, 'chat_escalated', 'not escalated', 'escalated')`,
        [emp.employee_id, emp.user_id]
      );
    } else {
      // 17 regular
      await pool.query(
        `INSERT INTO ChatQuery (employee_id, question_text, bot_response, escalated, escalated_to, status, resolved_at)
         VALUES (?, ?, ?, 0, NULL, 'open', NULL)`,
        [emp.employee_id, pair.q, pair.a]
      );
    }
  }

  // STAGE 4: PAYROLL VIA REAL BACKEND
  console.log('\n--- STAGE 4: PAYROLL VIA REAL BACKEND ---');
  const adminToken = jwt.sign(
    { user_id: 12, employee_id: 8, role: 'admin_manager' },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const monthsToRun = [
    { m: 4, y: 2026 },
    { m: 5, y: 2026 },
    { m: 6, y: 2026 },
    { m: 7, y: 2026 },
    { m: 8, y: 2026 },
    { m: 9, y: 2026 }
  ];

  for (const period of monthsToRun) {
    console.log(`\nExecuting POST /api/payroll/run for ${period.m}/${period.y}...`);
    const resRun = await fetch('http://localhost:5001/api/payroll/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ month: period.m, year: period.y })
    });
    const runJson = await resRun.json();
    console.log(`  Run status: ${resRun.status}, message: ${runJson.message}`);

    // Post-run step: Leaver updates
    if (period.m === 6) {
      console.log(`Setting June leaver (${leaver1.full_name}) to inactive...`);
      await pool.query(`UPDATE Employee SET employment_status = 'inactive' WHERE employee_id = ?`, [leaver1.employee_id]);
      await pool.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, 12, 'employment_status', 'active', 'inactive', '2026-06-30 18:00:00')`,
        [leaver1.employee_id]
      );
    } else if (period.m === 8) {
      console.log(`Setting August leaver (${leaver2.full_name}) to inactive...`);
      await pool.query(`UPDATE Employee SET employment_status = 'inactive' WHERE employee_id = ?`, [leaver2.employee_id]);
      await pool.query(
        `INSERT INTO EmployeeAudit (employee_id, changed_by, field, old_value, new_value, changed_at)
         VALUES (?, 12, 'employment_status', 'active', 'inactive', '2026-08-31 18:00:00')`,
        [leaver2.employee_id]
      );
    }

    // Resolve anomalies for months before October
    const resAnom = await fetch(`http://localhost:5001/api/anomalies`, {
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    const anomJson = await resAnom.json();
    const flags = (anomJson.data || []).filter(f => f.month === period.m && f.year === period.y && f.status === 'pending');

    for (const flag of flags) {
      let dec = 'dismissed';
      let note = 'Verified: expected change';
      if (period.m === 7 && flag.employee_id === julyAnomalyStaff.employee_id) {
        dec = 'approved';
        note = 'Salary revision confirmed with HR';
      }
      console.log(`  Resolving anomaly flag ${flag.flag_id} (${flag.employee_name}, month ${flag.month}) -> ${dec}...`);
      await fetch(`http://localhost:5001/api/anomalies/${flag.flag_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
        body: JSON.stringify({ status: dec, resolution_note: note })
      });
    }

    // Mark paid
    console.log(`Marking payroll as paid for ${period.m}/${period.y}...`);
    const resPaid = await fetch('http://localhost:5001/api/payroll/mark-paid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
      body: JSON.stringify({ month: period.m, year: period.y })
    });
    const paidJson = await resPaid.json();
    console.log(`  Mark paid status: ${resPaid.status}, marked_paid: ${paidJson.data?.marked_paid}, skipped_held: ${paidJson.data?.skipped_held}`);
  }

  // October 2026
  console.log(`\nExecuting POST /api/payroll/run for 10/2026 (confirm_current_month: true)...`);
  const resOct = await fetch('http://localhost:5001/api/payroll/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${adminToken}` },
    body: JSON.stringify({ month: 10, year: 2026, confirm_current_month: true })
  });
  const octJson = await resOct.json();
  console.log(`  October run status: ${resOct.status}, message: ${octJson.message}`);
  console.log('  October remains unpaid. Anomaly flags held for review.');

  // Tidy timestamps of real code generated rows
  console.log('\nTidying timestamps for historical realism...');
  const nextMonthProcessedDates = {
    4: '2026-05-01 10:00:00',
    5: '2026-06-01 10:00:00',
    6: '2026-07-01 10:00:00',
    7: '2026-08-03 10:00:00',
    8: '2026-09-01 10:00:00',
    9: '2026-10-01 10:00:00',
    10: `${todayStr} 10:00:00`
  };

  for (const [m, ts] of Object.entries(nextMonthProcessedDates)) {
    await pool.query(`UPDATE Payroll SET processed_at = ? WHERE month = ? AND year = 2026`, [ts, Number(m)]);
  }

  await pool.query(`UPDATE AnomalyFlag SET reviewed_at = '2026-08-04 15:00:00' WHERE status != 'pending'`);
  await pool.query(`UPDATE EmployeeAudit SET changed_at = '2026-08-04 15:00:00' WHERE field = 'anomaly_decision'`);

  // Projects assigned_budget update based on used amount
  console.log('\nUpdating Project budgets based on real burn...');
  const [budgetRows] = await pool.query(`
    SELECT 
      p.project_id,
      p.project_name,
      COALESCE(SUM(pr.gross_pay), 0) AS used
    FROM Projects p
    LEFT JOIN Team t ON t.project_id = p.project_id
    LEFT JOIN Employee e ON e.team_id = t.team_id
    LEFT JOIN Payroll pr ON pr.employee_id = e.employee_id AND pr.status IN ('processed', 'paid')
    GROUP BY p.project_id, p.project_name
    ORDER BY p.project_id ASC
  `);

  const budgetMultipliers = { 1: 0.50, 2: 0.74, 3: 0.88 };
  for (const b of budgetRows) {
    const used = Number(b.used);
    const mult = budgetMultipliers[b.project_id];
    const rawBudget = used / mult;
    const roundedBudget = Math.round(rawBudget / 10000) * 10000;
    await pool.query(`UPDATE Projects SET assigned_budget = ? WHERE project_id = ?`, [roundedBudget, b.project_id]);
    const pct = Math.round((used / roundedBudget) * 100);
    console.log(`  Project ${b.project_id} (${b.project_name}): used = ${used.toLocaleString()}, assigned_budget = ${roundedBudget.toLocaleString()} (${pct}% used)`);
  }

  console.log('\n====================================================');
  console.log('              SEEDING COMPLETED                     ');
  console.log('====================================================');

  process.exit(0);
}

main().catch(err => {
  console.error('FATAL SEED ERROR:', err);
  process.exit(1);
});
