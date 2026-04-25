const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const http = require("http");
const https = require("https");
require("dotenv").config();

const { initDB } = require("./db");
const { ensureDirs } = require("./utils/photo");
const employeeRoutes = require("./routes/employees");
const attendanceRoutes = require("./routes/attendance");
const configRoutes = require("./routes/config");

const app = express();
const PORT = process.env.PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public"), {
  etag: false,
  maxAge: 0,
  setHeaders: function(res) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
  }
}));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/employees", employeeRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/config", configRoutes);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

async function start() {
  try {
    ensureDirs();
    await initDB();

    // HTTP server
    http.createServer(app).listen(PORT, () => {
      console.log(`HTTP  running at http://localhost:${PORT}`);
    });

    // HTTPS server (self-signed cert cho camera trên LAN)
    const certPath = path.join(__dirname, "certs");
    if (fs.existsSync(path.join(certPath, "key.pem"))) {
      const sslOptions = {
        key: fs.readFileSync(path.join(certPath, "key.pem")),
        cert: fs.readFileSync(path.join(certPath, "cert.pem")),
      };
      https.createServer(sslOptions, app).listen(HTTPS_PORT, () => {
        console.log(`HTTPS running at https://localhost:${HTTPS_PORT}`);
      });
    }
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();
