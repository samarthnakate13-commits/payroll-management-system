# Yori Payroll Management System (Frontend)

React web app for a role-based payroll system (DBMS course project). Four roles: Employee, Leader, HR, Admin.

## Features
- Attendance, leave requests, payslips (PDF download), correction requests
- Dashboards per role, anomaly review for Admin, payslip chatbot

## Tech Stack
React, Vite, Tailwind CSS v4, Vitest, jsPDF

## Setup
```
npm install
npm run dev
```
App runs at http://localhost:5173 and expects the backend on port 5001. See the `backend` folder in this repository for backend setup.

## Scripts
- `npm run dev` start dev server
- `npm run build` production build
- `npm test` run tests
