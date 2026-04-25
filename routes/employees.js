const express = require("express");
const multer = require("multer");
const path = require("path");
const os = require("os");
const { pool } = require("../db");
const { saveBase64Photo, saveUploadedFile, deletePhoto } = require("../utils/photo");

const router = express.Router();
const upload = multer({ dest: os.tmpdir() });

// Lấy danh sách nhân viên
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, department, photo, created_at FROM employees ORDER BY name"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy tất cả face descriptors (dùng cho nhận diện)
router.get("/descriptors", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, department, face_descriptor FROM employees"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Đăng ký nhân viên mới (webcam — JSON body với base64 photo)
router.post("/", async (req, res) => {
  const { name, department, face_descriptor, photo } = req.body;

  if (!name || !face_descriptor) {
    return res.status(400).json({ error: "Tên và dữ liệu khuôn mặt là bắt buộc" });
  }

  try {
    let photoPath = null;
    if (photo) {
      photoPath = saveBase64Photo(photo, "employees");
    }

    const result = await pool.query(
      `INSERT INTO employees (name, department, face_descriptor, photo)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, department, photo, created_at`,
      [name, department || null, JSON.stringify(face_descriptor), photoPath]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Import nhân viên bằng ảnh upload (file ảnh + face_descriptor từ client)
router.post("/import", upload.single("photo"), async (req, res) => {
  const { name, department, face_descriptor } = req.body;

  if (!name || !face_descriptor) {
    return res.status(400).json({ error: "Tên và dữ liệu khuôn mặt là bắt buộc" });
  }

  if (!req.file) {
    return res.status(400).json({ error: "Ảnh là bắt buộc" });
  }

  try {
    const photoPath = saveUploadedFile(req.file, "employees");
    const descriptor = JSON.parse(face_descriptor);

    const result = await pool.query(
      `INSERT INTO employees (name, department, face_descriptor, photo)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, department, photo, created_at`,
      [name, department || null, JSON.stringify(descriptor), photoPath]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Xóa nhân viên
router.delete("/:id", async (req, res) => {
  try {
    // Lấy ảnh để xóa file
    const emp = await pool.query("SELECT photo FROM employees WHERE id = $1", [req.params.id]);
    if (emp.rowCount === 0) {
      return res.status(404).json({ error: "Không tìm thấy nhân viên" });
    }

    // Xóa ảnh chấm công liên quan
    const attPhotos = await pool.query(
      "SELECT photo FROM attendance WHERE employee_id = $1 AND photo IS NOT NULL",
      [req.params.id]
    );
    for (const row of attPhotos.rows) {
      deletePhoto(row.photo);
    }

    // Xóa ảnh nhân viên
    deletePhoto(emp.rows[0].photo);

    await pool.query("DELETE FROM employees WHERE id = $1", [req.params.id]);
    res.json({ message: "Đã xóa nhân viên" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

// Đăng nhập bằng mã NV + password
router.post("/login", async (req, res) => {
  var { employee_id, password } = req.body;
  if (!employee_id || !password) {
    return res.status(400).json({ error: "Mã NV và mật khẩu là bắt buộc" });
  }
  try {
    var result = await pool.query(
      "SELECT id, name, department, photo, password, role FROM employees WHERE id = $1",
      [employee_id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Không tìm thấy nhân viên" });
    }
    var emp = result.rows[0];
    if (emp.password !== password) {
      return res.status(401).json({ error: "Mật khẩu không đúng" });
    }
    res.json({ id: emp.id, name: emp.name, department: emp.department, photo: emp.photo, role: emp.role || "employee" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Đổi mật khẩu
router.post("/:id/change-password", async (req, res) => {
  var { old_password, new_password } = req.body;
  if (!old_password || !new_password) {
    return res.status(400).json({ error: "Mật khẩu cũ và mới là bắt buộc" });
  }
  if (new_password.length < 4) {
    return res.status(400).json({ error: "Mật khẩu mới phải ít nhất 4 ký tự" });
  }
  try {
    var result = await pool.query("SELECT password FROM employees WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Không tìm thấy nhân viên" });
    }
    if (result.rows[0].password !== old_password) {
      return res.status(401).json({ error: "Mật khẩu cũ không đúng" });
    }
    await pool.query("UPDATE employees SET password = $1 WHERE id = $2", [new_password, req.params.id]);
    res.json({ message: "Đổi mật khẩu thành công" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy danh sách tài khoản (có role)
router.get("/accounts", async (req, res) => {
  try {
    var result = await pool.query(
      "SELECT id, name, department, photo, role, created_at FROM employees ORDER BY name"
    );
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Cập nhật role
router.put("/:id/role", async (req, res) => {
  var { role } = req.body;
  if (!role || !["employee", "hr_admin", "admin"].includes(role)) {
    return res.status(400).json({ error: "Role phải là employee, hr_admin hoặc admin" });
  }
  try {
    var result = await pool.query(
      "UPDATE employees SET role = $1 WHERE id = $2 RETURNING id, name, role",
      [role, req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: "Không tìm thấy" });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Reset mật khẩu (admin)
router.post("/:id/reset-password", async (req, res) => {
  try {
    await pool.query("UPDATE employees SET password = '123456' WHERE id = $1", [req.params.id]);
    res.json({ message: "Đã reset mật khẩu về 123456" });
  } catch (err) { res.status(500).json({ error: err.message }); }
});
