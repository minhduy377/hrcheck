const express = require("express");
const { pool } = require("../db");
const router = express.Router();

// Lấy tất cả cấu hình
router.get("/work-days", async (req, res) => {
  try {
    var result = await pool.query("SELECT * FROM work_days_config ORDER BY year DESC");
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Lấy công chuẩn theo năm
router.get("/work-days/:year", async (req, res) => {
  try {
    var result = await pool.query("SELECT * FROM work_days_config WHERE year = $1", [req.params.year]);
    if (result.rowCount === 0) return res.status(404).json({ error: "Chưa cấu hình năm " + req.params.year });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Lấy công chuẩn 1 tháng cụ thể
router.get("/work-days/:year/:month", async (req, res) => {
  try {
    var m = parseInt(req.params.month);
    if (m < 1 || m > 12) return res.status(400).json({ error: "Tháng không hợp lệ" });
    var result = await pool.query("SELECT month_" + m + " as work_days FROM work_days_config WHERE year = $1", [req.params.year]);
    if (result.rowCount === 0) return res.json({ work_days: 22 }); // default
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Tạo hoặc cập nhật cấu hình năm
router.post("/work-days", async (req, res) => {
  var { year, months } = req.body;
  if (!year || !months) return res.status(400).json({ error: "year và months là bắt buộc" });
  try {
    var result = await pool.query(
      "INSERT INTO work_days_config (year, month_1, month_2, month_3, month_4, month_5, month_6, month_7, month_8, month_9, month_10, month_11, month_12) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) " +
      "ON CONFLICT (year) DO UPDATE SET " +
      "month_1=$2, month_2=$3, month_3=$4, month_4=$5, month_5=$6, month_6=$7, month_7=$8, month_8=$9, month_9=$10, month_10=$11, month_11=$12, month_12=$13 " +
      "RETURNING *",
      [year, months[0]||22, months[1]||22, months[2]||22, months[3]||22, months[4]||22, months[5]||22, months[6]||22, months[7]||22, months[8]||22, months[9]||22, months[10]||22, months[11]||22]
    );
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Xóa cấu hình năm
router.delete("/work-days/:year", async (req, res) => {
  try {
    var result = await pool.query("DELETE FROM work_days_config WHERE year = $1 RETURNING id", [req.params.year]);
    if (result.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy" });
    res.json({ message: "Đã xóa" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;

// ── NHÓM QUYỀN ──

// Lấy tất cả nhóm quyền
router.get("/roles", async (req, res) => {
  try {
    var result = await pool.query("SELECT * FROM role_groups ORDER BY id");
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Tạo nhóm quyền mới
router.post("/roles", async (req, res) => {
  var { code, name, note, permissions } = req.body;
  if (!code || !name) return res.status(400).json({ error: "Mã nhóm và tên là bắt buộc" });
  try {
    var result = await pool.query(
      "INSERT INTO role_groups (code, name, note, permissions) VALUES ($1, $2, $3, $4) RETURNING *",
      [code, name, note || null, JSON.stringify(permissions || [])]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === "23505") return res.status(400).json({ error: "Mã nhóm đã tồn tại" });
    res.status(500).json({ error: err.message });
  }
});

// Cập nhật nhóm quyền
router.put("/roles/:id", async (req, res) => {
  var { name, note, permissions } = req.body;
  try {
    var result = await pool.query(
      "UPDATE role_groups SET name = COALESCE($1, name), note = COALESCE($2, note), permissions = COALESCE($3, permissions) WHERE id = $4 RETURNING *",
      [name || null, note || null, permissions ? JSON.stringify(permissions) : null, req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy" });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Xóa nhóm quyền
router.delete("/roles/:id", async (req, res) => {
  try {
    var check = await pool.query("SELECT code FROM role_groups WHERE id = $1", [req.params.id]);
    if (check.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy" });
    if (["employee", "hr_admin", "admin"].includes(check.rows[0].code)) {
      return res.status(400).json({ error: "Không thể xóa nhóm quyền mặc định" });
    }
    await pool.query("DELETE FROM role_groups WHERE id = $1", [req.params.id]);
    res.json({ message: "Đã xóa" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
