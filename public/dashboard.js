// Dashboard rendering - separate file for maintainability
if (typeof qs === 'undefined') { var qs = function(s) { return document.querySelector(s); }; }

async function loadDashboard() {
  var el = qs("#dashboardContent");
  if (!currentEmployee || !currentEmployee.id) {
    el.innerHTML = '<p class="text-center text-slate-400 py-12">Chấm công hoặc đăng nhập để xem tổng quan</p>';
    return;
  }
  try {
    var url = API + "/api/attendance?employee_id=" + currentEmployee.id;
    var res = await fetch(url);
    if (!res.ok) throw new Error("API " + res.status);
    var records = await res.json();

    var today = new Date().toDateString();
    var todayRecs = records.filter(function(r) { return new Date(r.created_at).toDateString() === today; });
    var firstIn = todayRecs.find(function(r) { return r.type === "check_in"; });
    var lastOut = null;
    for (var i = todayRecs.length - 1; i >= 0; i--) { if (todayRecs[i].type === "check_out") { lastOut = todayRecs[i]; break; } }

    var ci = firstIn ? new Date(firstIn.created_at).toLocaleTimeString("vi-VN") : "—";
    var co = lastOut ? new Date(lastOut.created_at).toLocaleTimeString("vi-VN") : "—";
    var wh = "—";
    if (firstIn && lastOut) {
      var diff = new Date(lastOut.created_at) - new Date(firstIn.created_at);
      wh = Math.floor(diff/3600000) + "h " + Math.floor((diff%3600000)/60000) + "m";
    }
    var status = lastOut ? "Đã tan ca" : firstIn ? "Đang làm" : "Chưa chấm";
    var statusColor = lastOut ? "text-orange-600 bg-orange-50" : firstIn ? "text-green-600 bg-green-50" : "text-slate-500 bg-slate-50";

    var thisMonth = new Date().getMonth(), thisYear = new Date().getFullYear();
    var monthName = "Tháng " + (thisMonth + 1) + "/" + thisYear;
    var monthRecs = records.filter(function(r) { var d = new Date(r.created_at); return d.getMonth() === thisMonth && d.getFullYear() === thisYear; });
    var presentDays = {};
    monthRecs.forEach(function(r) { if (r.type === "check_in") presentDays[new Date(r.created_at).toDateString()] = true; });
    var daysPresent = Object.keys(presentDays).length;
    var workDays = 22;
    var absentDays = Math.max(0, workDays - daysPresent);
    var attendPct = workDays > 0 ? Math.round((daysPresent / workDays) * 100) : 0;

    var lateCount = 0;
    monthRecs.forEach(function(r) {
      if (r.type !== "check_in") return;
      var h = new Date(r.created_at).getHours(), m = new Date(r.created_at).getMinutes();
      if (h > 9 || (h === 9 && m > 0)) lateCount++;
    });

    // Recent records for table
    var recent = records.slice(0, 10);
    // Check desktop bằng sidebar visibility (sidebar hidden trên mobile)
    var sidebar = document.getElementById('sidebar');
    var isDesktopView = sidebar && sidebar.offsetWidth > 0;

    if (isDesktopView) {
      // ═══ DESKTOP LAYOUT ═══
      var tableRows = "";
      recent.forEach(function(r) {
        var isIn = r.type === "check_in";
        var t = new Date(r.created_at);
        var conf = r.confidence ? (r.confidence * 100).toFixed(1) : "—";
        var statusBadge = isIn
          ? '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Vào ca</span>'
          : '<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">Tan ca</span>';
        tableRows += '<tr class="hover:bg-slate-50/50 transition-colors">' +
          '<td class="px-6 py-4"><p class="text-sm font-medium">' + t.toLocaleDateString("vi-VN") + '</p><p class="text-xs text-slate-500">' + t.toLocaleTimeString("vi-VN") + '</p></td>' +
          '<td class="px-6 py-4">' + statusBadge + '</td>' +
          '<td class="px-6 py-4 text-center"><div class="flex items-center justify-center gap-2"><span class="text-sm font-bold text-blue-700">' + conf + '%</span><div class="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-blue-600 rounded-full" style="width:' + conf + '%"></div></div></div></td>' +
          '</tr>';
      });
      if (!tableRows) tableRows = '<tr><td colspan="3" class="text-center text-slate-400 py-8">Chưa có dữ liệu</td></tr>';

      var statusLabel = attendPct >= 95 ? "Xuất sắc" : attendPct >= 80 ? "Hoàn thành" : "Cần cải thiện";
      var statusBg = attendPct >= 95 ? "bg-blue-100 text-blue-800" : attendPct >= 80 ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800";

      el.innerHTML =
        // Header
        '<div class="mb-8 flex justify-between items-end">' +
          '<div><h1 class="text-3xl font-bold tracking-tight">Tổng hợp Chấm công</h1>' +
          '<p class="text-slate-500 mt-1">Báo cáo chi tiết điểm danh ' + monthName + ' — ' + currentEmployee.name + '</p></div>' +
          '<div class="flex items-center bg-white border border-slate-200 rounded-lg px-4 py-2 gap-2 shadow-sm">' +
            '<span class="material-symbols-outlined text-slate-400">calendar_month</span>' +
            '<span class="text-sm font-medium">' + monthName + '</span></div>' +
        '</div>' +
        // Bento Stats
        '<div class="grid grid-cols-4 gap-6 mb-8">' +
          '<div class="bg-white p-6 rounded-xl shadow-sm border border-slate-100 relative overflow-hidden group">' +
            '<div class="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity"><span class="material-symbols-outlined text-6xl">verified_user</span></div>' +
            '<p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Tỷ lệ chuyên cần</p>' +
            '<h3 class="text-3xl font-bold text-blue-700">' + attendPct + '%</h3>' +
            '<div class="mt-4"><span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ' + statusBg + '">' + statusLabel + '</span></div>' +
          '</div>' +
          '<div class="bg-white p-6 rounded-xl shadow-sm border border-slate-100">' +
            '<p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Ngày có mặt</p>' +
            '<h3 class="text-3xl font-bold text-on-surface">' + daysPresent + ' <span class="text-lg font-normal text-slate-400">/ ' + workDays + '</span></h3>' +
            '<p class="mt-4 text-sm text-slate-500">' + monthName + '</p>' +
          '</div>' +
          '<div class="bg-white p-6 rounded-xl shadow-sm border border-slate-100">' +
            '<p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Đi muộn</p>' +
            '<h3 class="text-3xl font-bold text-amber-600">' + lateCount + '</h3>' +
            '<div class="mt-4 w-full bg-slate-100 h-2 rounded-full overflow-hidden"><div class="bg-amber-500 h-full rounded-full" style="width:' + Math.min(100, lateCount * 10) + '%"></div></div>' +
          '</div>' +
          '<div class="bg-white p-6 rounded-xl shadow-sm border border-slate-100">' +
            '<p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Hôm nay</p>' +
            '<h3 class="text-xl font-bold text-on-surface">' + ci + '</h3>' +
            '<p class="text-sm text-slate-500 mt-1">Vào ca</p>' +
            '<h3 class="text-xl font-bold text-on-surface mt-2">' + co + '</h3>' +
            '<p class="text-sm text-slate-500 mt-1">Tan ca · ' + wh + '</p>' +
          '</div>' +
        '</div>' +
        // Table
        '<div class="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">' +
          '<div class="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">' +
            '<h2 class="text-lg font-bold">Nhật ký chấm công</h2>' +
          '</div>' +
          '<table class="w-full text-left">' +
            '<thead><tr class="bg-white border-b border-slate-100">' +
              '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Thời gian</th>' +
              '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Trạng thái</th>' +
              '<th class="px-6 py-4 text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center">Độ tin cậy</th>' +
            '</tr></thead>' +
            '<tbody class="divide-y divide-slate-50">' + tableRows + '</tbody>' +
          '</table>' +
        '</div>';

    } else {
      // ═══ MOBILE LAYOUT (giữ nguyên) ═══
      var dayNames = ["CN","T2","T3","T4","T5","T6","T7"];
      var barsHtml = "";
      for (var j = 6; j >= 0; j--) {
        var dd = new Date(); dd.setDate(dd.getDate() - j);
        var ds = dd.toDateString();
        var has = records.some(function(r) { return r.type === "check_in" && new Date(r.created_at).toDateString() === ds; });
        var isToday = j === 0;
        barsHtml += '<div class="flex flex-col items-center gap-2 w-full">' +
          '<div class="w-8 ' + (has ? (isToday ? 'bg-blue-700' : 'bg-blue-200') : 'bg-slate-100') + ' rounded-t-md ' + (has ? 'h-[85%]' : 'h-[8%]') + '"></div>' +
          '<span class="text-[10px] font-medium ' + (isToday ? 'text-blue-700 font-bold' : 'text-slate-400') + '">' + dayNames[dd.getDay()] + '</span></div>';
      }

      var mobileRecent = "";
      recent.slice(0, 5).forEach(function(r) {
        var isIn = r.type === "check_in";
        var t = new Date(r.created_at);
        var conf = r.confidence ? (r.confidence * 100).toFixed(1) : "—";
        mobileRecent += '<tr class="hover:bg-slate-50/50">' +
          '<td class="px-4 py-3"><p class="text-sm font-medium">' + t.toLocaleDateString("vi-VN") + '</p><p class="text-xs text-slate-500">' + t.toLocaleTimeString("vi-VN") + '</p></td>' +
          '<td class="px-4 py-3"><span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ' +
          (isIn ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700') + '">' +
          (isIn ? 'Vào ca' : 'Tan ca') + '</span></td>' +
          '<td class="px-4 py-3 text-right"><span class="text-sm font-bold text-blue-700">' + conf + '%</span></td></tr>';
      });
      if (!mobileRecent) mobileRecent = '<tr><td colspan="3" class="text-center text-slate-400 py-6">Chưa có</td></tr>';

      var pPct = Math.min(100, Math.round((daysPresent / workDays) * 100));
      var lPct = Math.min(100, Math.round((lateCount / Math.max(daysPresent, 1)) * 100));

      el.innerHTML =
        '<div class="mb-6"><h1 class="text-xl font-bold">Tổng quan chấm công</h1><p class="text-sm text-slate-500 mt-1">' + currentEmployee.name + ' · ' + (currentEmployee.department || "—") + '</p></div>' +
        '<div class="grid grid-cols-2 gap-3 mb-5">' +
          '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><span class="p-1.5 bg-green-50 text-green-700 rounded-lg material-symbols-outlined text-[20px]">check_circle</span><p class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mt-3">Ngày có mặt</p><h3 class="text-2xl font-bold mt-0.5">' + daysPresent + '</h3><div class="mt-3 w-full bg-slate-100 h-1.5 rounded-full overflow-hidden"><div class="bg-green-500 h-full rounded-full" style="width:' + pPct + '%"></div></div></div>' +
          '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><span class="p-1.5 bg-amber-50 text-amber-700 rounded-lg material-symbols-outlined text-[20px]">schedule</span><p class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mt-3">Đi muộn</p><h3 class="text-2xl font-bold mt-0.5">' + lateCount + '</h3><div class="mt-3 w-full bg-slate-100 h-1.5 rounded-full overflow-hidden"><div class="bg-amber-500 h-full rounded-full" style="width:' + lPct + '%"></div></div></div>' +
          '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><span class="p-1.5 bg-blue-50 text-blue-700 rounded-lg material-symbols-outlined text-[20px]">login</span><p class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mt-3">Vào ca</p><h3 class="text-lg font-bold mt-0.5">' + ci + '</h3></div>' +
          '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm"><span class="p-1.5 bg-orange-50 text-orange-700 rounded-lg material-symbols-outlined text-[20px]">logout</span><p class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mt-3">Tan ca</p><h3 class="text-lg font-bold mt-0.5">' + co + '</h3></div>' +
        '</div>' +
        '<div class="grid grid-cols-2 gap-3 mb-5">' +
          '<div class="bg-gradient-to-br from-blue-600 to-blue-800 text-white p-4 rounded-xl shadow-md"><p class="text-[10px] uppercase tracking-wider text-blue-200">Giờ làm hôm nay</p><h3 class="text-2xl font-bold mt-1">' + wh + '</h3></div>' +
          '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center items-center"><span class="inline-block px-3 py-1 rounded-full text-xs font-semibold ' + statusColor + '">' + status + '</span><p class="text-[10px] text-slate-400 mt-2 uppercase">Trạng thái</p></div>' +
        '</div>' +
        '<div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-5"><div class="flex items-center justify-between mb-4"><h3 class="text-sm font-semibold">7 ngày gần đây</h3></div><div class="flex items-end justify-between h-28 px-1">' + barsHtml + '</div></div>' +
        '<div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"><div class="px-4 py-3 border-b border-slate-100"><h3 class="text-sm font-semibold">Nhật ký gần đây</h3></div><table class="w-full text-left"><thead class="bg-slate-50/80"><tr><th class="px-4 py-2.5 text-[10px] font-semibold text-slate-500 uppercase">Thời gian</th><th class="px-4 py-2.5 text-[10px] font-semibold text-slate-500 uppercase">Trạng thái</th><th class="px-4 py-2.5 text-[10px] font-semibold text-slate-500 uppercase text-right">Độ tin cậy</th></tr></thead><tbody class="divide-y divide-slate-100">' + mobileRecent + '</tbody></table></div>';
    }
  } catch(err) { console.error("Dashboard error:", err); el.innerHTML = '<p class="text-center text-red-500 py-8">Lỗi: ' + err.message + '</p>'; }
}
