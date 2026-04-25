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
        name VARCHAR(100) NOT NULL,
        department VARCHAR(100),
        face_descriptor JSONB NOT NULL,
        photo VARCHAR(255),
        password VARCHAR(100) DEFAULT '123456',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS attendance (
        id SERIAL PRIMARY KEY,
        employee_id INTEGER REFERENCES employees(id) ON DELETE CASCADE,
        type VARCHAR(10) NOT NULL CHECK (type IN ('check_in', 'check_out')),
        confidence REAL,
        photo VARCHAR(255),
        ip_address VARCHAR(45),
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await client.query(`
      ALTER TABLE attendance ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45);
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_attendance_employee ON attendance(employee_id);
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(created_at);
    `);

    // Thêm cột password nếu chưa có (migration)
    await client.query(`
      ALTER TABLE employees ADD COLUMN IF NOT EXISTS password VARCHAR(100) DEFAULT '123456';
    `);

    await client.query(`
      ALTER TABLE employees ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'employee';
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS role_groups (
        id SERIAL PRIMARY KEY,
        code VARCHAR(30) NOT NULL UNIQUE,
        name VARCHAR(100) NOT NULL,
        note TEXT,
        permissions JSONB DEFAULT '[]',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Tạo nhóm quyền mặc định nếu chưa có
    await client.query(`
      INSERT INTO role_groups (code, name, note, permissions) VALUES
        ('employee', 'Nhân viên', 'Quyền cơ bản: chấm công, xem lịch sử cá nhân', '["attendance","personal_history","personal_dashboard","change_password"]'),
        ('hr_admin', 'HR Admin', 'Quản lý nhân sự: xem báo cáo, chi tiết chấm công toàn bộ', '["attendance","personal_history","personal_dashboard","change_password","hr_detail","hr_summary","hr_config"]'),
        ('admin', 'Admin', 'Toàn quyền hệ thống', '["attendance","personal_history","personal_dashboard","change_password","hr_detail","hr_summary","hr_config","manage_accounts","manage_roles","manage_employees"]')
      ON CONFLICT (code) DO NOTHING;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS work_days_config (
        id SERIAL PRIMARY KEY,
        year INTEGER NOT NULL UNIQUE,
        month_1 INTEGER DEFAULT 22, month_2 INTEGER DEFAULT 20, month_3 INTEGER DEFAULT 23,
        month_4 INTEGER DEFAULT 22, month_5 INTEGER DEFAULT 22, month_6 INTEGER DEFAULT 22,
        month_7 INTEGER DEFAULT 23, month_8 INTEGER DEFAULT 22, month_9 INTEGER DEFAULT 22,
        month_10 INTEGER DEFAULT 23, month_11 INTEGER DEFAULT 22, month_12 INTEGER DEFAULT 22,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    console.log("Database initialized successfully");
  } finally {
    client.release();
  }
}

module.exports = { pool, initDB };
