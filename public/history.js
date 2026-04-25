// History rendering - separate file
if (typeof qs === 'undefined') { var qs = function(s) { return document.querySelector(s); }; }

async function loadHistory() {
  var tbody = qs("#historyBody");
  var nameEl = qs("#historyName");
  var sidebar = document.getElementById('sidebar');
  var isDesktopView = sidebar && sidebar.offsetWidth > 0;

  if (!currentEmployee || !currentEmployee.id) {
    if (nameEl) nameEl.textContent = "";
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-slate-400 py-8">Chấm công hoặc đăng nhập để xem lịch sử</td></tr>';
    return;
  }

  if (nameEl) nameEl.textContent = "Lịch sử — " + currentEmployee.name;
  var url = API + "/api/attendance?employee_id=" + currentEmployee.id;
  var d = qs("#filterDate").value;
  if (d) url += "&date=" + d;

  try {
    var res = await fetch(url);
    if (!res.ok) throw new Error("API " + res.status);
    var records = await res.json();

    if (!records.length) {
      tbody.innerHTML = '<tr><td colspan="' + (isDesktopView ? '4' : '3') + '" class="text-center text-slate-400 py-8">Không có dữ liệu</td></tr>';
      return;
    }

    if (isDesktopView) {
      // ═══ DESKTOP TABLE ═══
      if (nameEl) {
        nameEl.innerHTML = '<span class="text-3xl font-bold tracking-tight">Nhật ký chấm công</span><p class="text-slate-500 mt-1">' + currentEmployee.name + ' · ' + (currentEmployee.department || "—") + '</p>';
      }

      // Update table headers for desktop
      var thead = tbody.parentElement.querySelector("thead");
      if (thead) {
        thead.innerHTML =
          '<tr class="bg-white border-b border-slate-100">' +
            '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Ngày</th>' +
            '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Giờ</th>' +
            '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Loại</th>' +
            '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center">Độ tin cậy</th>' +
          '</tr>';
      }

      tbody.innerHTML = records.map(function(r) {
        var isIn = r.type === "check_in";
        var t = new Date(r.created_at);
        var dateStr = t.toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
        var timeStr = t.toLocaleTimeString("vi-VN");
        var conf = r.confidence ? (r.confidence * 100).toFixed(1) : "—";
        var confNum = r.confidence ? (r.confidence * 100) : 0;
        var statusBadge = isIn
          ? '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800"><span class="w-1.5 h-1.5 rounded-full bg-green-500"></span>Vào ca</span>'
          : '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-orange-100 text-orange-800"><span class="w-1.5 h-1.5 rounded-full bg-orange-500"></span>Tan ca</span>';

        return '<tr class="hover:bg-slate-50/50 transition-colors">' +
          '<td class="px-6 py-4"><p class="text-sm font-medium text-slate-900">' + dateStr + '</p></td>' +
          '<td class="px-6 py-4"><p class="text-sm text-slate-600 font-mono">' + timeStr + '</p></td>' +
          '<td class="px-6 py-4">' + statusBadge + '</td>' +
          '<td class="px-6 py-4"><div class="flex items-center justify-center gap-3">' +
            '<span class="text-sm font-bold ' + (confNum >= 80 ? 'text-blue-700' : 'text-amber-600') + '">' + conf + '%</span>' +
            '<div class="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">' +
              '<div class="h-full rounded-full ' + (confNum >= 80 ? 'bg-blue-600' : 'bg-amber-500') + '" style="width:' + conf + '%"></div>' +
            '</div>' +
          '</div></td>' +
        '</tr>';
      }).join("");

    } else {
      // ═══ MOBILE TABLE (giữ nguyên) ═══
      tbody.innerHTML = records.map(function(r) {
        var isIn = r.type === "check_in";
        var t = new Date(r.created_at);
        var conf = r.confidence ? (r.confidence * 100).toFixed(1) + "%" : "—";
        return '<tr>' +
          '<td class="px-4 py-2.5">' + t.toLocaleString("vi-VN") + '</td>' +
          '<td class="px-4 py-2.5"><span class="inline-block px-2 py-0.5 rounded-full text-xs font-semibold ' +
          (isIn ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700') + '">' +
          (isIn ? 'Vào ca' : 'Tan ca') + '</span></td>' +
          '<td class="px-4 py-2.5 text-right">' + conf + '</td></tr>';
      }).join("");
    }
  } catch(err) {
    console.error("History error:", err);
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-red-500 py-8">Lỗi: ' + err.message + '</td></tr>';
  }
}
