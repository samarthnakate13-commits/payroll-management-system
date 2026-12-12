# Yori Payroll Management System

A role-based payroll platform built as a DBMS course project. It covers attendance, leave, payroll processing, payslips, audit trails, ML-based anomaly detection, and a payslip chatbot, with access controlled per role.

## Features
- **Four roles:** Employee, Leader, HR, Admin (company owner), with role-based access control
- **Attendance:** employees check in and out, leaders confirm present / half-day / absent, correction requests with an audit trail
- **Leave:** 12 days per year, half-day = 0.5, casual and sick, employee requests go to the leader, leader and HR requests go to Admin
- **Payroll:** PF 7.2% of gross, tax 4.8%, loss of pay = gross / 30 x LOP days
- **Anomaly detection (Python):** flags a payroll that deviates more than 25% from the average of the previous (up to) 3 months, and holds payment until Admin decides
- **Payslips:** PDF download, with server-side ownership checks (employees and leaders can open only their own; HR and Admin can open anyone's)
- **Chatbot:** Gemini-powered payslip assistant that escalates to HR
- **Audit tables** for attendance and employee changes

## Architecture
```mermaid
flowchart LR
    U["Browser: React + Vite + Tailwind"] -->|"REST + JWT"| API["Node.js + Express API"]
    API -->|"SQL via mysql2"| DB[("MySQL: payroll_system, 16 tables")]
    API -->|"runs"| ML["Python anomaly detector"]
    ML -->|"reads payroll, writes flags"| DB
    API -->|"prompts"| G["Google Gemini API"]
```

## Payroll Workflow
```mermaid
flowchart TD
    A["Employee checks in and out"] --> B["Leader confirms: present, half-day, absent"]
    C["Employee applies for leave"] --> D["Leader approves or rejects"]
    B --> E["Attendance and approved leave give LOP days"]
    D --> E
    E --> F["Payroll run: gross, PF 7.2%, tax 4.8%, LOP deduction"]
    F --> G{"Net pay deviates more than 25% from 3-month average?"}
    G -->|"No"| H["Payroll processed"]
    G -->|"Yes"| I["Anomaly flagged: payment on hold"]
    I --> J{"Admin decision"}
    J -->|"Approve"| H
    J -->|"Dismiss or reject"| K["Resolved with note"]
    H --> L["Payslip available as PDF"]
    L --> M["Payslip chatbot, escalates to HR"]
```

## Roles at a Glance
| Role | Can do |
|------|--------|
| Employee | Check in/out, apply for leave, request attendance corrections, view own payslips, use the chatbot |
| Leader | Confirm team attendance, approve team leave, view team totals, own pay and attendance |
| HR | Manage employees and salary structures, view all attendance, handle escalated chatbot queries |
| Admin | Company-wide dashboards, run payroll, review and decide anomalies, approve leader and HR leave |

## Tech Stack
React, Vite, Tailwind CSS v4, Vitest, jsPDF | Node.js, Express, mysql2, JWT | MySQL | Python 3 | Google Gemini API

## Repository Structure
```
backend/    Express API, SQL schema, seed script, Python anomaly detector, docs
frontend/   React web app
```

## Getting Started
Prerequisites: Node 20+, MySQL 8+, Python 3.10+

1. Create the database and load the schema:
```
   mysql -u root -p -e "CREATE DATABASE payroll_system;"
   mysql -u root -p payroll_system < backend/sql/schema.sql
```
2. Backend setup:
```
   cd backend
   npm install
   pip install -r ml/requirements.txt
   cp .env.example .env
```
   Fill in `.env`, then start the API on port 5001:
```
   npm start
```
3. With the backend running, seed demo data in a second terminal. **Warning: the seed deletes existing data in the tables.**
```
   cd backend
   ADMIN_PW=... LEADER_PW=... HR_PW=... EMPLOYEE_PW=... node scripts/seed_demo.js
```
4. Frontend setup in a third terminal:
```
   cd frontend
   npm install
   npm run dev
```
   Open http://localhost:5173

## Demo Logins
Passwords are shared privately by the maintainer.

| Role | Email |
|------|-------|
| Admin | manager@payroll.com |
| HR | divya@payroll.com |
| Leader | rahul@payroll.com, sneha@payroll.com, rohan@payroll.com |
| Employee | priya@payroll.com |

## Testing
```
cd frontend
npm test
```

## Author
Designed and built end to end by **[Samarth Nakate](https://github.com/samarthnakate13-commits)** (DBMS course project, VIT Pune).
