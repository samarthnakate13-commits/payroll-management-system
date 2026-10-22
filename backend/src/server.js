require('dotenv').config();
const app = require('./app');
const db = require('./config/db');

const PORT = process.env.PORT || 5000;

let serverInstance;

async function startServer() {
  try {
    // Verify DB connection
    const connection = await db.getConnection();
    console.log(`Successfully connected to MySQL database: ${process.env.DB_NAME || 'payroll_system'}`);
    connection.release();

    serverInstance = app.listen(PORT, () => {
      console.log(`Payroll Backend Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Database connection notice:', error.message);
    serverInstance = app.listen(PORT, () => {
      console.log(`Payroll Backend Server started on port ${PORT} (Database connection pending configuration)`);
    });
  }
}

const gracefulShutdown = () => {
  if (serverInstance) {
    if (typeof serverInstance.closeAllConnections === 'function') {
      serverInstance.closeAllConnections();
    }
    serverInstance.close(() => {
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

startServer();

