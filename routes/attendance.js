const express = require("express");
const { pool } = require("../db");
const { saveBase64Photo } = require("../utils/photo");

const router = express.Router();

// Ghi nhận chấm công
router.post("/", async (req, res) => {
  const { employee_id, type, confidence, photo } = req.body;

  if (!employee_id || !type) {
    return res.status(400).json({ error: "employee_id và type là bắt buộc" });
  }

  if (!["check_in", "check_out"].includes(type)) {
    return res.status(400).json({ error: "type phải là check_in hoặc check_out" });
  }

  try {
    let photoPath = null;
    if (photo) {
      photoPath = saveBase64Photo(photo, "attendance");
    }

    // Lấy IP address
    var ip = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || req.connection.remoteAddress || req.ip || "";
    if (ip.includes(",")) ip = ip.split(",")[0].trim();
    if (ip === "::1") ip = "127.0.0.1";
    if (ip.startsWith("::ffff:")) ip = ip.substring(7);

    const result = await pool.query(
      "INSERT INTO attendance (employee_id, type, confidence, photo, ip_address) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [employee_id, type, confidence || null, photoPath, ip]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy lịch sử chấm công
router.get("/", async (req, res) => {
  const { date, employee_id } = req.query;

  try {
    let query = "SELECT a.id, a.type, a.confidence, a.photo, a.created_at, a.ip_address, e.name AS employee_name, e.department FROM attendance a JOIN employees e ON a.employee_id = e.id";
    const params = [];
    const conditions = [];

    if (date) {
      params.push(date);
      conditions.push("DATE(a.created_at) = $" + params.length);
    }

    if (employee_id) {
      params.push(employee_id);
      conditions.push("a.employee_id = $" + params.length);
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    query += " ORDER BY a.created_at DESC LIMIT 200";

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy trạng thái hôm nay của tất cả nhân viên
router.get("/today", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT e.id, e.name, e.department, e.photo, MAX(CASE WHEN a.type = 'check_in' THEN a.created_at END) AS last_check_in, MAX(CASE WHEN a.type = 'check_out' THEN a.created_at END) AS last_check_out FROM employees e LEFT JOIN attendance a ON e.id = a.employee_id AND DATE(a.created_at) = CURRENT_DATE GROUP BY e.id, e.name, e.department, e.photo ORDER BY e.name"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

// HR: Tổng hợp chấm công tất cả nhân viên theo tháng
router.get("/summary", async (req, res) => {
  var month = req.query.month || (new Date().getMonth() + 1);
  var year = req.query.year || new Date().getFullYear();
  try {
    var result = await pool.query(
      "SELECT e.id, e.name, e.department, e.photo, " +
      "COUNT(DISTINCT CASE WHEN a.type='check_in' THEN DATE(a.created_at) END) as days_present, " +
      "COUNT(CASE WHEN a.type='check_in' AND EXTRACT(HOUR FROM a.created_at) > 9 THEN 1 END) as late_count, " +
      "MIN(CASE WHEN a.type='check_in' AND DATE(a.created_at) = CURRENT_DATE THEN a.created_at END) as today_checkin, " +
      "MAX(CASE WHEN a.type='check_out' AND DATE(a.created_at) = CURRENT_DATE THEN a.created_at END) as today_checkout " +
      "FROM employees e " +
      "LEFT JOIN attendance a ON e.id = a.employee_id AND EXTRACT(MONTH FROM a.created_at) = $1 AND EXTRACT(YEAR FROM a.created_at) = $2 " +
      "GROUP BY e.id, e.name, e.department, e.photo ORDER BY e.name",
      [month, year]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// HR: Chi tiết chấm công tất cả nhân viên theo ngày
router.get("/detail", async (req, res) => {
  var date = req.query.date || new Date().toISOString().split("T")[0];
  var employee_id = req.query.employee_id;
  try {
    var query = "SELECT a.id, a.type, a.confidence, a.created_at, a.ip_address, e.id as employee_id, e.name, e.department, e.photo " +
      "FROM attendance a JOIN employees e ON a.employee_id = e.id WHERE DATE(a.created_at) = $1";
    var params = [date];
    if (employee_id) {
      params.push(employee_id);
      query += " AND a.employee_id = $" + params.length;
    }
    query += " ORDER BY a.created_at DESC";
    var result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
