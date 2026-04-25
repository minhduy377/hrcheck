var API = "";
var modelsLoaded = false;
var allEmployeeDescriptors = [];
var importedFile = null;
var attendanceCameraReady = false;
var registerCameraReady = false;
var hasCheckedIn = false;
var currentEmployee = null;
var isDesktop = window.innerWidth >= 768;

function qs(s) { return document.querySelector(s); }

// Desktop clock
function updateClock() {
  var el = document.getElementById('desktopClock');
  if (el) {
    var now = new Date();
    el.textContent = now.toLocaleTimeString('vi-VN', {hour:'2-digit',minute:'2-digit'});
  }
  var dateEl = document.getElementById('desktopDate');
  if (dateEl && !dateEl.textContent) {
    dateEl.textContent = new Date().toLocaleDateString('vi-VN', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  }
}
setInterval(updateClock, 1000);
updateClock();
function qsa(s) { return document.querySelectorAll(s); }

// Restore
try {
  var saved = sessionStorage.getItem("currentEmployee");
  if (saved) { currentEmployee = JSON.parse(saved); hasCheckedIn = true; }
} catch(e) {}

// ── NAV ──
// (handled by nav.js)

// ── Register Modal click outside ──
try {
  qs("#registerModal").addEventListener("click", function(e) {
    if (e.target === qs("#registerModal")) closeRegister();
  });
} catch(e) {}

function showSuccessPopup(msg, cb) {
  var popup = qs("#successPopup");
  qs("#popupMessage").textContent = msg;
  popup.style.display = "flex";
  setTimeout(function() { popup.style.display = "none"; if (cb) cb(); }, 2000);
}

// ── MODELS ──
async function loadModels() {
  try {
    var MODEL_URL = "/models";
    var isMobile = window.innerWidth < 768;

    // Mobile: load TinyFaceDetector trước (nhẹ ~200KB), desktop: SSD MobileNet (~5.5MB)
    if (isMobile) {
      try { await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL); }
      catch(e) { await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL); }
    } else {
      try { await faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL); }
      catch(e) { await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL); }
    }
    await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
    await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);

    modelsLoaded = true;
    var lm = qs("#loadingModels"); if (lm) lm.style.display = "none";
    var dl = document.getElementById("desktopLoading"); if (dl) dl.style.display = "none";
    var allBtns = document.querySelectorAll('[id^="btnCheck"]');
    for (var b = 0; b < allBtns.length; b++) allBtns[b].disabled = false;
    var cap = qs("#btnCapture"); if (cap) cap.disabled = false;
    console.log("Models loaded OK");
  } catch (err) {
    console.error("Model load failed:", err);
    var lm = qs("#loadingModels");
    if (lm) lm.innerHTML = '<div class="text-center p-4"><p class="text-red-600 text-sm mb-3">Lỗi tải mô hình: ' + err.message + '</p><button onclick="location.reload()" class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">Tải lại</button></div>';
    var dl = document.getElementById("desktopLoading");
    if (dl) dl.innerHTML = '<span class="material-symbols-outlined text-4xl text-red-400 mb-2">error</span><p class="text-sm text-red-400">Lỗi tải mô hình</p>';
  }
}

// ── CAMERA ──
async function startCamera(videoEl) {
  try {
    // Trên desktop: check thiết bị trước để không treo
    if (window.innerWidth >= 768) {
      var devices = await navigator.mediaDevices.enumerateDevices();
      var hasCamera = devices.some(function(d) { return d.kind === 'videoinput'; });
      if (!hasCamera) { console.log("No camera device"); return false; }
    }
    // Gọi getUserMedia
    var stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false
    });
    videoEl.srcObject = stream;
    videoEl.setAttribute("playsinline", "true");
    await videoEl.play();
    return true;
  } catch (err) { console.error("Camera:", videoEl.id, err.message); return false; }
}

function isCameraActive(v) { return v.srcObject && v.srcObject.active && v.videoWidth > 0; }

async function ensureAttendanceCamera() {
  // Start camera on both mobile and desktop video elements
  var vMobile = qs("#attendanceVideo");
  var vDesktop = qs("#attendanceVideoDesktop");
  var started = false;

  if (vMobile && !isCameraActive(vMobile)) {
    var ok = await startCamera(vMobile);
    if (ok) { started = true; var ph = qs("#cameraPlaceholder"); if (ph) ph.style.display = "none"; }
  } else if (vMobile && isCameraActive(vMobile)) { started = true; }

  if (vDesktop && !isCameraActive(vDesktop)) {
    var okD = await startCamera(vDesktop);
    if (okD) {
      var dl = document.getElementById('desktopLoading'); if (dl) dl.style.display = 'none';
      var nc2 = document.getElementById('desktopNoCamera'); if (nc2) nc2.style.display = 'none';
    }
  }

  attendanceCameraReady = (vMobile && isCameraActive(vMobile)) || (vDesktop && isCameraActive(vDesktop));
  if (!attendanceCameraReady) {
    showCameraWarning();
  }
  return attendanceCameraReady;
}

async function ensureRegisterCamera() {
  var v = qs("#registerVideo");
  if (isCameraActive(v)) return true;
  registerCameraReady = await startCamera(v);
  return registerCameraReady;
}

// ── FACE ──
async function detectFace(src) {
  var d = faceapi.nets.ssdMobilenetv1.isLoaded
    ? await faceapi.detectSingleFace(src).withFaceLandmarks().withFaceDescriptor()
    : await faceapi.detectSingleFace(src, new faceapi.TinyFaceDetectorOptions()).withFaceLandmarks().withFaceDescriptor();
  return d || null;
}

function captureSnapshot(v) {
  var c = document.createElement("canvas");
  c.width = v.videoWidth; c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0);
  return c.toDataURL("image/jpeg", 0.7);
}

function drawDetection(canvas, src, det, label) {
  var w = src.videoWidth || src.naturalWidth;
  var h = src.videoHeight || src.naturalHeight;
  faceapi.matchDimensions(canvas, { width: w, height: h });
  var r = faceapi.resizeResults(det, { width: w, height: h });
  var ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  var b = r.detection.box;
  ctx.strokeStyle = "#0052cc"; ctx.lineWidth = 3;
  ctx.strokeRect(b.x, b.y, b.width, b.height);
  if (label) {
    ctx.font = "bold 13px Inter"; ctx.fillStyle = "#0052cc";
    ctx.fillRect(b.x, b.y - 22, ctx.measureText(label).width + 10, 22);
    ctx.fillStyle = "#fff"; ctx.fillText(label, b.x + 5, b.y - 5);
  }
}

// ── MATCHING ──
async function loadDescriptors() {
  var res = await fetch(API + "/api/employees/descriptors");
  var data = await res.json();
  allEmployeeDescriptors = data.map(function(e) {
    return { id: e.id, name: e.name, department: e.department, descriptor: new Float32Array(e.face_descriptor) };
  });
}

function findMatch(desc) {
  var best = null, bestD = Infinity;
  for (var i = 0; i < allEmployeeDescriptors.length; i++) {
    var e = allEmployeeDescriptors[i];
    var d = faceapi.euclideanDistance(desc, e.descriptor);
    if (d < bestD) { bestD = d; best = e; }
  }
  return bestD < 0.5 ? { id: best.id, name: best.name, department: best.department, confidence: 1 - bestD } : null;
}

// ── UI ──
function showOverlay(type, icon, text) {
  var bg = type === "success" ? "rgba(22,163,74,0.75)" : "rgba(220,38,38,0.75)";
  // Mobile
  var o = qs("#attendanceOverlay");
  if (o) { o.style.background = bg; o.style.opacity = "1"; o.style.pointerEvents = "auto"; }
  var oi = qs("#overlayIcon"); if (oi) oi.textContent = icon;
  var ot = qs("#overlayText"); if (ot) ot.textContent = text;
  // Desktop
  var od = qs("#attendanceOverlayDesktop");
  if (od) { od.style.background = bg; od.style.opacity = "1"; od.style.pointerEvents = "auto"; }
  var oid = qs("#overlayIconDesktop"); if (oid) oid.textContent = icon;
  var otd = qs("#overlayTextDesktop"); if (otd) otd.textContent = text;

  setTimeout(function() {
    if (o) { o.style.opacity = "0"; o.style.pointerEvents = "none"; }
    if (od) { od.style.opacity = "0"; od.style.pointerEvents = "none"; }
  }, 2500);
}

function setScanStatus(text, isError) {
  var el = qs("#scanStatus");
  var txt = qs("#scanStatusText");
  txt.textContent = text;
  el.className = isError ? "flex items-center gap-2 px-4 py-2 bg-red-50 rounded-full" : "flex items-center gap-2 px-4 py-2 bg-blue-50 rounded-full";
  txt.className = isError ? "font-status text-xs text-red-600 uppercase tracking-widest" : "font-status text-xs text-primary-container uppercase tracking-widest";
}

function showStatus(el, type, msg) {
  el.className = "text-sm text-center py-2 rounded-lg " + (type === "error" ? "text-red-600 bg-red-50" : "text-green-700 bg-green-50");
  el.textContent = msg;
  el.style.display = "block";
  setTimeout(function() { el.style.display = "none"; }, 4000);
}

// ── CHẤM CÔNG ──
async function handleAttendance(type) {
  var useDesktop = isDesktop && qs("#attendanceVideoDesktop");
  var v = useDesktop ? qs("#attendanceVideoDesktop") : qs("#attendanceVideo");
  var canvas = useDesktop ? qs("#attendanceCanvasDesktop") : qs("#attendanceCanvas");
  // Disable all check buttons
  var btns = document.querySelectorAll('[id^="btnCheck"]');
  for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
  setScanStatus("Đang bật camera...", false);
  try {
    if (!(await ensureAttendanceCamera())) return;
    await new Promise(function(r) { setTimeout(r, 600); });
    setScanStatus("Đang tìm dữ liệu sinh trắc học...", false);
    await loadDescriptors();
    var det = await detectFace(v);
    if (!det) { showOverlay("error", "😕", "Không thấy khuôn mặt"); setScanStatus("Không phát hiện khuôn mặt", true); return; }
    drawDetection(canvas, v, det);
    var match = findMatch(det.descriptor);
    if (!match) { showOverlay("error", "❓", "Không nhận diện được"); setScanStatus("Khuôn mặt không khớp", true); return; }
    var photo = captureSnapshot(v);
    var label = type === "check_in" ? "Vào ca" : "Tan ca";
    drawDetection(canvas, v, det, match.name);
    var res = await fetch(API + "/api/attendance", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employee_id: match.id, type: type, confidence: match.confidence, photo: photo })
    });
    if (!res.ok) throw new Error("Server error");
    var time = new Date().toLocaleTimeString("vi-VN");
    showOverlay("success", "✅", match.name + " — " + label);
    setScanStatus(label + " thành công lúc " + time, false);
    currentEmployee = { id: match.id, name: match.name, department: match.department };
    try { sessionStorage.setItem("currentEmployee", JSON.stringify(currentEmployee)); } catch(e) {}
    // Update desktop last scan
    var ls = qs("#desktopLastScan");
    if (ls) ls.innerHTML = '<p class="text-xs text-white/60 mb-1">Nhận diện cuối</p><p class="font-bold">' + match.name + '</p><p class="text-xs text-white/60">' + label + ' lúc ' + time + '</p>';
    var ds = qs("#desktopDetectStatus");
    if (ds) ds.textContent = "VERIFIED ✓";
    if (!hasCheckedIn) { hasCheckedIn = true; showExtraTabs(); }
    // Tự động chuyển sang Tổng quan sau 2.5s (sau khi overlay biến mất)
    setTimeout(function() { switchPage("pageDashboard"); }, 2600);
  } catch (err) {
    showOverlay("error", "⚠️", "Lỗi hệ thống");
    setScanStatus(err.message, true);
  } finally { enableAllCheckButtons(); }
}

function enableAllCheckButtons() {
  var btns = document.querySelectorAll('[id^="btnCheck"]');
  for (var i = 0; i < btns.length; i++) btns[i].disabled = false;
}

qs("#btnCheckIn").addEventListener("click", function() { handleAttendance("check_in"); });
qs("#btnCheckOut").addEventListener("click", function() { handleAttendance("check_out"); });

// ── ĐĂNG KÝ ──
qs("#btnCapture").addEventListener("click", async function() {
  var name = qs("#empName").value.trim(), dept = qs("#empDept").value.trim();
  var st = qs("#registerStatus");
  if (!name) { showStatus(st, "error", "Nhập họ và tên"); return; }
  qs("#btnCapture").disabled = true;
  try {
    if (!(await ensureRegisterCamera())) { showStatus(st, "error", "Không bật được camera"); return; }
    await new Promise(function(r) { setTimeout(r, 500); });
    var det = await detectFace(qs("#registerVideo"));
    if (!det) { showStatus(st, "error", "Không thấy khuôn mặt"); return; }
    drawDetection(qs("#registerCanvas"), qs("#registerVideo"), det, name);
    var photo = captureSnapshot(qs("#registerVideo"));
    var res = await fetch(API + "/api/employees", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name, department: dept || null, face_descriptor: Array.from(det.descriptor), photo: photo })
    });
    if (!res.ok) { var e = await res.json(); throw new Error(e.error); }
    qs("#empName").value = ""; qs("#empDept").value = "";
    closeRegister();
    showSuccessPopup("Đăng ký thành công cho " + name + "!", function() { switchPage("pageScan"); });
  } catch (err) { showStatus(st, "error", err.message); }
  finally { qs("#btnCapture").disabled = false; }
});

// ── IMPORT ──
var dz = qs("#dropZone"), fi = qs("#importFile");
qs("#browseLink").addEventListener("click", function(e) { e.preventDefault(); fi.click(); });
dz.addEventListener("click", function() { fi.click(); });
dz.addEventListener("dragover", function(e) { e.preventDefault(); dz.classList.add("border-blue-400"); });
dz.addEventListener("dragleave", function() { dz.classList.remove("border-blue-400"); });
dz.addEventListener("drop", function(e) { e.preventDefault(); dz.classList.remove("border-blue-400"); var f = e.dataTransfer.files[0]; if (f && f.type.startsWith("image/")) handleImportFile(f); });
fi.addEventListener("change", function() { if (fi.files[0]) handleImportFile(fi.files[0]); });

function handleImportFile(file) {
  importedFile = file;
  var r = new FileReader();
  r.onload = function(e) { qs("#previewImg").src = e.target.result; qs("#importPreview").classList.remove("hidden"); dz.style.display = "none"; qs("#btnImport").disabled = !modelsLoaded; };
  r.readAsDataURL(file);
}

qs("#btnImport").addEventListener("click", async function() {
  var name = qs("#importName").value.trim(), dept = qs("#importDept").value.trim(), st = qs("#importStatus");
  if (!name) { showStatus(st, "error", "Nhập họ và tên"); return; }
  if (!importedFile) { showStatus(st, "error", "Chọn ảnh"); return; }
  qs("#btnImport").disabled = true;
  try {
    var img = qs("#previewImg");
    await new Promise(function(r) { if (img.complete) r(); else img.onload = r; });
    var det = await detectFace(img);
    if (!det) { showStatus(st, "error", "Không thấy khuôn mặt trong ảnh"); return; }
    drawDetection(qs("#importCanvas"), img, det, name);
    var fd = new FormData();
    fd.append("name", name); fd.append("department", dept || "");
    fd.append("face_descriptor", JSON.stringify(Array.from(det.descriptor)));
    fd.append("photo", importedFile);
    var res = await fetch(API + "/api/employees/import", { method: "POST", body: fd });
    if (!res.ok) { var e = await res.json(); throw new Error(e.error); }
    qs("#importName").value = ""; qs("#importDept").value = "";
    importedFile = null; fi.value = ""; qs("#importPreview").classList.add("hidden"); dz.style.display = "";
    closeRegister();
    showSuccessPopup("Đăng ký thành công cho " + name + "!", function() { switchPage("pageScan"); });
  } catch (err) { showStatus(st, "error", err.message); }
  finally { qs("#btnImport").disabled = false; }
});

// ── LỊCH SỬ ── (moved to history.js)
try { qs("#btnFilter").addEventListener("click", loadHistory); } catch(e) {}

// ── TỔNG QUAN ── (moved to dashboard.js)

// ── CÁ NHÂN ──
function loadProfile() {
  var el = qs("#profileContent");
  if (!currentEmployee) { el.innerHTML = '<p class="text-center text-slate-400 py-12">Chấm công hoặc đăng nhập để xem thông tin</p>'; return; }
  el.innerHTML =
    '<div class="flex flex-col items-center py-6">' +
      '<div class="w-20 h-20 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white text-3xl font-bold shadow-lg">' + currentEmployee.name.charAt(0) + '</div>' +
      '<h2 class="text-xl font-bold mt-3">' + currentEmployee.name + '</h2>' +
      '<p class="text-sm text-slate-500">' + (currentEmployee.department || "—") + '</p>' +
    '</div>' +
    '<div class="bg-white rounded-xl divide-y divide-slate-100 shadow-sm">' +
      '<div class="flex justify-between px-4 py-3"><span class="text-sm text-slate-500">Mã NV</span><span class="text-sm font-medium">#' + currentEmployee.id + '</span></div>' +
      '<div class="flex justify-between px-4 py-3"><span class="text-sm text-slate-500">Phòng ban</span><span class="text-sm font-medium">' + (currentEmployee.department || "—") + '</span></div>' +
    '</div>' +
    '<div class="bg-white rounded-xl shadow-sm p-4 mt-4">' +
      '<h3 class="text-sm font-bold mb-3">Đổi mật khẩu</h3>' +
      '<div class="space-y-3">' +
        '<input type="password" id="oldPassword" placeholder="Mật khẩu hiện tại" class="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm" />' +
        '<input type="password" id="newPassword" placeholder="Mật khẩu mới" class="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm" />' +
        '<input type="password" id="confirmPassword" placeholder="Xác nhận mật khẩu mới" class="w-full h-10 px-3 border border-slate-200 rounded-lg text-sm" />' +
        '<div id="changePwMsg" style="display:none"></div>' +
        '<button onclick="changePassword()" class="w-full h-10 bg-primary-container text-white rounded-lg text-sm font-semibold">Đổi mật khẩu</button>' +
      '</div>' +
    '</div>';
}

// ── INIT ──

// Đăng nhập
async function doLogin() {
  var empId = qs("#loginId").value.trim();
  var pass = qs("#loginPass").value;
  var errEl = qs("#loginError");
  if (!empId) { errEl.textContent = "Nhập mã nhân viên"; errEl.style.display = "block"; return; }
  try {
    var res = await fetch(API + "/api/employees/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ employee_id: empId, password: pass })
    });
    var data = await res.json();
    if (!res.ok) { errEl.textContent = data.error; errEl.style.display = "block"; return; }
    currentEmployee = { id: data.id, name: data.name, department: data.department };
    try { sessionStorage.setItem("currentEmployee", JSON.stringify(currentEmployee)); } catch(e) {}
    hasCheckedIn = true;
    showExtraTabs();
    closeLogin();
    switchPage("pageDashboard");
  } catch(err) { errEl.textContent = "Lỗi kết nối"; errEl.style.display = "block"; }
}

// Đổi mật khẩu
async function changePassword() {
  var oldP = qs("#oldPassword").value;
  var newP = qs("#newPassword").value;
  var confirmP = qs("#confirmPassword").value;
  var msgEl = qs("#changePwMsg");
  if (!oldP || !newP) { msgEl.textContent = "Nhập đầy đủ"; msgEl.className = "text-sm text-red-600 text-center"; msgEl.style.display = "block"; return; }
  if (newP !== confirmP) { msgEl.textContent = "Mật khẩu mới không khớp"; msgEl.className = "text-sm text-red-600 text-center"; msgEl.style.display = "block"; return; }
  if (newP.length < 4) { msgEl.textContent = "Mật khẩu mới ít nhất 4 ký tự"; msgEl.className = "text-sm text-red-600 text-center"; msgEl.style.display = "block"; return; }
  try {
    var res = await fetch(API + "/api/employees/" + currentEmployee.id + "/change-password", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ old_password: oldP, new_password: newP })
    });
    var data = await res.json();
    if (!res.ok) { msgEl.textContent = data.error; msgEl.className = "text-sm text-red-600 text-center"; msgEl.style.display = "block"; return; }
    msgEl.textContent = "Đổi mật khẩu thành công!"; msgEl.className = "text-sm text-green-600 text-center"; msgEl.style.display = "block";
    qs("#oldPassword").value = ""; qs("#newPassword").value = ""; qs("#confirmPassword").value = "";
  } catch(err) { msgEl.textContent = "Lỗi kết nối"; msgEl.className = "text-sm text-red-600 text-center"; msgEl.style.display = "block"; }
}

async function retryCamera() {
  var vM = qs("#attendanceVideo");
  var vD = qs("#attendanceVideoDesktop");
  if (vM) {
    var ok = await startCamera(vM);
    if (ok) { attendanceCameraReady = true; var ph = qs("#cameraPlaceholder"); if (ph) ph.style.display = "none"; return; }
  }
  if (vD) {
    var okD = await startCamera(vD);
    if (okD) {
      var dl = document.getElementById('desktopLoading'); if (dl) dl.style.display = 'none';
      var nc = document.getElementById('desktopNoCamera'); if (nc) nc.style.display = 'none';
      return;
    }
  }
  // Vẫn không có camera
  showCameraWarning();
}

async function init() {
  qs("#filterDate").value = new Date().toISOString().split("T")[0];
  isDesktop = window.innerWidth >= 768;
  if (hasCheckedIn && currentEmployee) showExtraTabs();

  // Camera init
  try {
    if (isDesktop) {
      // Desktop: check camera ngay
      var vD = qs("#attendanceVideoDesktop");
      if (vD) {
        var okD = await startCamera(vD);
        var dl = document.getElementById('desktopLoading'); if (dl) dl.style.display = 'none';
        if (okD) {
          var nc = document.getElementById('desktopNoCamera'); if (nc) nc.style.display = 'none';
        } else {
          var nc2 = document.getElementById('desktopNoCamera'); if (nc2) nc2.style.display = 'flex';
          showCameraWarning();
        }
      }
    }
    // Mobile: KHÔNG tự bật camera, chờ user bấm nút Vào ca/Tan ca
  } catch(e) { console.error("Camera init error:", e); }

  // Model load SAU
  await loadModels();
  if (modelsLoaded) {
    var btns = document.querySelectorAll('[id^="btnCheck"]');
    for (var i = 0; i < btns.length; i++) btns[i].disabled = false;
    var cap = qs("#btnCapture"); if (cap) cap.disabled = false;
  }
}
init();
