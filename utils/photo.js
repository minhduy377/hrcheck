const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const UPLOAD_DIR = path.join(__dirname, "..", "uploads");

// Đảm bảo thư mục uploads tồn tại
function ensureDirs() {
  const dirs = [
    path.join(UPLOAD_DIR, "employees"),
    path.join(UPLOAD_DIR, "attendance"),
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

// Lưu ảnh base64 ra file, trả về đường dẫn tương đối
function saveBase64Photo(base64Data, subfolder) {
  ensureDirs();

  // Xử lý data URL hoặc raw base64
  let buffer;
  let ext = "jpg";
  if (base64Data.startsWith("data:")) {
    const match = base64Data.match(/^data:image\/(\w+);base64,(.+)$/);
    if (!match) throw new Error("Định dạng ảnh không hợp lệ");
    ext = match[1] === "jpeg" ? "jpg" : match[1];
    buffer = Buffer.from(match[2], "base64");
  } else {
    buffer = Buffer.from(base64Data, "base64");
  }

  const filename = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
  const filepath = path.join(UPLOAD_DIR, subfolder, filename);
  fs.writeFileSync(filepath, buffer);

  return `/uploads/${subfolder}/${filename}`;
}

// Lưu file upload (từ multer) vào thư mục đích, trả về đường dẫn tương đối
function saveUploadedFile(file, subfolder) {
  ensureDirs();

  const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
  const filename = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}${ext}`;
  const filepath = path.join(UPLOAD_DIR, subfolder, filename);
  fs.renameSync(file.path, filepath);

  return `/uploads/${subfolder}/${filename}`;
}

// Xóa file ảnh
function deletePhoto(photoPath) {
  if (!photoPath) return;
  const fullPath = path.join(__dirname, "..", photoPath);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

module.exports = { saveBase64Photo, saveUploadedFile, deletePhoto, ensureDirs };
