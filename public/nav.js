function switchPage(pageId) {
  var pages = document.querySelectorAll('[data-role="page"]');
  for (var i = 0; i < pages.length; i++) pages[i].style.display = 'none';
  var target = document.getElementById(pageId);
  if (target) target.style.display = 'flex';

  // Bottom nav (mobile)
  var links = document.querySelectorAll('.bottom-nav a');
  for (var j = 0; j < links.length; j++) { links[j].style.color = '#94a3b8'; links[j].style.fontWeight = 'normal'; }
  var navLink = document.querySelector('.bottom-nav a[data-page="' + pageId + '"]');
  if (navLink) { navLink.style.color = '#1d4ed8'; navLink.style.fontWeight = '700'; }

  // Sidebar nav (desktop)
  var sideItems = document.querySelectorAll('.side-nav-item');
  for (var k = 0; k < sideItems.length; k++) {
    sideItems[k].className = 'side-nav-item flex items-center gap-3 px-3 py-2.5 text-slate-500 hover:bg-slate-200/50 rounded-lg text-sm';
  }
  var sideMap = { pageScan:'sideNavScan', pageDashboard:'sideNavDashboard', pageHistory:'sideNavHistory', pageProfile:'sideNavProfile' };
  var activeItem = document.getElementById(sideMap[pageId]);
  if (activeItem) activeItem.className = 'side-nav-item flex items-center gap-3 px-3 py-2.5 bg-blue-50 text-blue-700 border-r-[3px] border-blue-700 rounded-l-lg text-sm';

  if (pageId === 'pageDashboard' && typeof loadDashboard === 'function') loadDashboard();
  if (pageId === 'pageHistory' && typeof loadHistory === 'function') loadHistory();
  if (pageId === 'pageProfile' && typeof loadProfile === 'function') loadProfile();
}

function showExtraTabs() {
  // Mobile bottom nav
  var tabs = document.querySelectorAll('.bottom-nav .hidden-tab');
  for (var i = 0; i < tabs.length; i++) { tabs[i].style.display = 'flex'; tabs[i].classList.remove('hidden-tab'); }
  // Desktop sidebar
  var ids = ['sideNavDashboard','sideNavHistory','sideNavProfile'];
  for (var j = 0; j < ids.length; j++) {
    var el = document.getElementById(ids[j]);
    if (el) el.style.display = 'flex';
  }
}

function openRegister() {
  var m = document.getElementById('registerModal');
  if (m) m.style.display = 'flex';
  if (typeof ensureRegisterCamera === 'function') ensureRegisterCamera();
}

function closeRegister() {
  var m = document.getElementById('registerModal');
  if (m) m.style.display = 'none';
}

function showCameraWarning() {
  var w = document.getElementById('cameraWarning');
  if (w) w.style.display = 'flex';
}

function closeCameraWarning() {
  var w = document.getElementById('cameraWarning');
  if (w) w.style.display = 'none';
}

function retryCameraConnect() {
  closeCameraWarning();
  if (typeof retryCamera === 'function') retryCamera();
}

function openLogin() {
  var m = document.getElementById('loginModal');
  if (m) m.style.display = 'flex';
  var err = document.getElementById('loginError');
  if (err) err.style.display = 'none';
}

function closeLogin() {
  var m = document.getElementById('loginModal');
  if (m) m.style.display = 'none';
}
