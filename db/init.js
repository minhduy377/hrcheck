const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function initDB() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        employee_code VARCHAR(50) UNIQUE NOT NULL,
        face_descriptor JSONB NOT NULL,
        photo TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS attendance_logs (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER REFERENCES employees(id) ON DELETE CASCADE,
        type VARCHAR(10) NOT NULL CHECK (type IN ('check_in', 'check_out')),
        timestamp TIMESTAMPTZ DEFAULT NOW(),
        confidence REAL
      );

      CREATE INDEX IF NOT EXISTS idx_attendance_employee ON attendance_logs(employee_id);
      CREATE INDEX IF NOT EXISTS idx_attendance_timestamp ON attendance_logs(timestamp);
    `);
    console.log("Database initialized successfully");
  } finally {
    client.release();
  }
}

module.exports = { pool, initDB };
