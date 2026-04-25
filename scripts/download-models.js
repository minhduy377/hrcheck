const https = require("https");
const fs = require("fs");
const path = require("path");

const MODEL_DIR = path.join(__dirname, "..", "public", "models");

// Dùng model từ justadudewhohacks/face-api.js (khớp với face-api.js@0.22.2)
const BASE = "https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights";

const FILES = [
  // SSD MobileNet v1
  "ssd_mobilenetv1_model-weights_manifest.json",
  "ssd_mobilenetv1_model-shard1",
  "ssd_mobilenetv1_model-shard2",
  // Tiny Face Detector (nhẹ hơn, fallback cho mobile)
  "tiny_face_detector_model-weights_manifest.json",
  "tiny_face_detector_model-shard1",
  // Face Landmark 68
  "face_landmark_68_model-weights_manifest.json",
  "face_landmark_68_model-shard1",
  // Face Landmark 68 Tiny
  "face_landmark_68_tiny_model-weights_manifest.json",
  "face_landmark_68_tiny_model-shard1",
  // Face Recognition
  "face_recognition_model-weights_manifest.json",
  "face_recognition_model-shard1",
  "face_recognition_model-shard2",
];

if (!fs.existsSync(MODEL_DIR)) {
  fs.mkdirSync(MODEL_DIR, { recursive: true });
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest)) {
      console.log(`  ✓ ${path.basename(dest)} (cached)`);
      return resolve();
    }
    console.log(`  ↓ ${path.basename(dest)}...`);

    function doRequest(reqUrl, redirects) {
      if (redirects > 5) return reject(new Error("Too many redirects"));
      https.get(reqUrl, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          doRequest(res.headers.location, redirects + 1);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} for ${path.basename(dest)}`));
          return;
        }
        const file = fs.createWriteStream(dest);
        res.pipe(file);
        file.on("finish", () => {
          file.close();
          const size = fs.statSync(dest).size;
          console.log(`  ✓ ${path.basename(dest)} (${(size / 1024).toFixed(0)} KB)`);
          resolve();
        });
      }).on("error", reject);
    }
    doRequest(url, 0);
  });
}

async function main() {
  console.log("Downloading face-api.js models...\n");
  for (const file of FILES) {
    await download(`${BASE}/${file}`, path.join(MODEL_DIR, file));
  }
  console.log("\nDone!");
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
