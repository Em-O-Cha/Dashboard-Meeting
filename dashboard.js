/**
 * Em-O-Cha — Dashboard client logic.
 *
 * ⚠️ ตั้งค่าก่อนใช้งาน: แก้ CONFIG.API_URL ด้านล่างให้เป็น URL ของ Apps Script Web App
 * (DashboardApi.gs) ที่ deploy แยกต่างหากไว้ใน Google Drive
 */
var CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxjQ2iLlExID0Yqry27F-IFGlBHYEbWN6DK4Y63pv5bZhqkLdlCn3ZuedvTglTRZQBvPQ/exec'
};

var STATE = { password: '', execToken: '', deptToken: '', dateFrom: '', dateTo: '' };
var lastDashboardData = null, lastTargetsData = null, lastCustomersData = null, lastSignupsData = null, lastMembersGenData = null, lastProvinceData = null, lastDecliningData = null, lastMonthlyTrendData = null;
var isLoadingAll = false;
var lastCustomerDetail = {};
var overviewGranularity = 'daily';
var kwState = { context: 'product', groups: [], rawList: [] };
var chartInstances = {};

var PALETTE_ = ['#2e7d32', '#a50d0c', '#1565c0', '#e65100', '#6a1b9a', '#00838f', '#ad1457', '#9e9d24', '#4527a0', '#00695c'];
var THAI_MONTHS_SHORT_ = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

var REPORT_TITLES = {
  overview: 'ยอดขายรวม (รายวัน/สัปดาห์/เดือน + AOV)',
  productGroups: 'สินค้าที่ขายได้ (จัดกลุ่มด้วย Keyword)',
  bestSellers: 'สินค้าขายดี Top 10',
  chiliSize: 'พริกผัดน้ำมัน 120 ก. เทียบ 230 ก. (% จากจำนวนกระปุก)',
  purpose: 'ซื้อครั้งนี้สำหรับ (ลูกค้า LINE Shop)',
  loyaltySurvey: 'แบบสอบถามลูกค้า 7-Eleven (ตอนส่งใบเสร็จสะสมคะแนน)',
  lineFriends: 'เพื่อน LINE OA (ใช้งานล่าสุด / บล็อก)',
  bestSellersByAd: 'สินค้าขายดี Top 10 แยกตาม Ad',
  byAd: 'ยอดขายแต่ละ Ad',
  adShare: 'สัดส่วนการขายแต่ละ Ad',
  timeSlots: 'ช่วงเวลาที่ขายดี',
  targets: 'ยอดขายเทียบเป้าหมายรายเดือน',
  monthlyTrend: 'ยอดขายแต่ละเดือนเทียบกัน (12 เดือนย้อนหลัง)',
  platformMonthly: 'ยอดขายและจำนวนบิล แยกแพลตฟอร์ม รายเดือน (12 เดือนย้อนหลัง)',
  customers: 'ลูกค้าใหม่/ซื้อซ้ำ/ซื้อต่อเนื่อง',
  signups: 'สมาชิกใหม่รายสัปดาห์',
  membersGen: 'สมาชิก LINE แบ่งตาม Gen',
  provinceRegion: 'จังหวัด/ภูมิภาคที่ซื้อเรา',
  decliningProducts: 'สินค้าที่ยอดขายกำลังลดลง Top 10',
  decliningOrders: 'สินค้าที่จำนวนออเดอร์กำลังลดลง Top 10',
  campaigns: 'โปรโมชั่น'
};

var NAV_SECTIONS = [
  ['overview', '1. ยอดขายรวม'], ['targets', '2. เป้าหมาย'], ['monthlyTrend', '3. ยอดขายรายเดือน'], ['platformMonthly', '4. แพลตฟอร์มรายเดือน'], ['productGroups', '5. สินค้าที่ขายได้'], ['bestSellers', '6. สินค้าขายดี'], ['chiliSize', '6.1 พริกผัด 120 ก.'], ['purpose', '6.2 ซื้อครั้งนี้สำหรับ'], ['loyaltySurvey', '6.3 แบบสอบถาม 7-Eleven'],
  ['bestSellersByAd', '7. ขายดีแยก Ad'], ['byAd', '8. ยอดขายแต่ละ Ad'], ['adShare', '9. สัดส่วนการขาย'], ['timeSlots', '10. ช่วงเวลาขายดี'],
  ['customers', '11. ลูกค้าใหม่/ซื้อซ้ำ'],
  ['signups', '12. สมาชิกใหม่'], ['membersGen', '13. Gen สมาชิก'], ['lineFriends', '13.1 เพื่อน LINE OA'], ['provinceRegion', '14. จังหวัด/ภูมิภาค'],
  ['decliningProducts', '15. สินค้าขาลง'], ['decliningOrders', '15.1 ขาลง (ออเดอร์)'], ['campaigns', '16. โปรโมชั่น'], ['aiAll', '17. AI ภาพรวม']
];

// ==================== Utils ====================

function escHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function escAttr(s) { return escHtml(s).replace(/"/g, '&quot;'); }
function fmtMoney(n) { n = Number(n) || 0; return '฿' + Math.round(n).toLocaleString('th-TH'); }
function fmtNum(n) { n = Number(n) || 0; return Math.round(n).toLocaleString('th-TH'); }
function truncateLabel_(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }
function hexToRgba_(hex, alpha) {
  var h = String(hex || '').replace('#', '');
  var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}
function toInputDate_(d) {
  var y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}
function formatThaiDate_(iso) {
  if (!iso) return '';
  var parts = iso.split('-');
  if (parts.length < 3) return iso;
  var y = +parts[0], m = +parts[1] - 1, d = +parts[2];
  return d + ' ' + THAI_MONTHS_SHORT_[m] + ' ' + (y + 543);
}
function addDays_(iso, n) {
  var d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return toInputDate_(d);
}
function formatThaiDateRange_(fromIso, toIso) {
  if (fromIso === toIso) return formatThaiDate_(fromIso);
  var fParts = fromIso.split('-'), tParts = toIso.split('-');
  var sameMonthYear = fParts[0] === tParts[0] && fParts[1] === tParts[1];
  var fromLabel = sameMonthYear
    ? (+fParts[2] + ' ' + THAI_MONTHS_SHORT_[+fParts[1] - 1])
    : formatThaiDate_(fromIso);
  return fromLabel + ' - ' + formatThaiDate_(toIso);
}
function isApiNotConfigured_() { return !CONFIG.API_URL || CONFIG.API_URL.indexOf('PASTE_YOUR') === 0; }

// ==================== API ====================

function parseApiResponse_(res) {
  return res.text().then(function (text) {
    var j; try { j = JSON.parse(text); } catch (e) { throw new Error('ระบบตอบกลับไม่ถูกต้อง (ไม่ใช่ JSON)'); }
    // เปิดในการ์ดฝ่ายขาย: ตั๋วใช้ไม่ได้ → บอกหน้าการ์ดให้ตรวจ / ส่งตั๋วใหม่ (ผู้ใช้ขอ 16/12/69)
    if (j && j.expired && STATE.deptToken && window.parent !== window) { try { window.parent.postMessage({ type: 'meeting-expired' }, location.origin); } catch (e) {} }
    return j;
  });
}
// เปิดจาก Dashboard ผู้บริหาร (ระบบงานองค์กร) = ใช้ตั๋วผู้บริหารแทนรหัสผ่าน
function authParams_(params) {
  if (STATE.deptToken) params.deptToken = STATE.deptToken;
  else if (STATE.execToken) params.execToken = STATE.execToken;
  else params.password = STATE.password;
}
function apiGet(action, params) {
  params = Object.assign({}, params || {});
  params.action = action;
  authParams_(params);
  var qs = Object.keys(params).filter(function (k) { return params[k] !== undefined && params[k] !== null; })
    .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
  return fetch(CONFIG.API_URL + '?' + qs, { method: 'GET' }).then(parseApiResponse_);
}
function apiPost(action, params) {
  params = Object.assign({}, params || {});
  params.action = action;
  authParams_(params);
  return fetch(CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(params) }).then(parseApiResponse_);
}

// ==================== Auth ====================

function setLoginBusy_(on) {
  document.getElementById('loginRing').classList.toggle('spinning', on);
  var btn = document.getElementById('loginBtn');
  btn.disabled = on; btn.textContent = on ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ →';
}
function handleLogin(e) {
  if (e) e.preventDefault();
  var pw = document.getElementById('loginPassword').value;
  if (!pw) { showLoginErr('กรุณากรอกรหัสผ่าน'); return; }
  if (isApiNotConfigured_()) { showLoginErr('ยังไม่ได้ตั้งค่า API_URL ในไฟล์ dashboard.js — ดูวิธีตั้งค่าในเอกสารที่แนบมากับไฟล์ DashboardApi.gs'); return; }
  showLoginErr('');
  setLoginBusy_(true);
  STATE.password = pw;
  apiGet('verifyPassword', {}).then(function (r) {
    if (r && r.success) {
      setLoginBusy_(false);
      try { sessionStorage.setItem('emocha.dashboard.password', pw); } catch (e) {}
      enterApp();
    } else {
      showLoginErr((r && r.error) || 'เข้าสู่ระบบไม่สำเร็จ');
    }
  }).catch(function (e) {
    showLoginErr('เชื่อมต่อไม่สำเร็จ: ' + e.message);
  });
}
function toggleLoginPasswordVisibility() {
  var input = document.getElementById('loginPassword');
  var btn = document.getElementById('loginEyeBtn');
  var show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.setAttribute('aria-label', show ? 'ซ่อนรหัส' : 'แสดงรหัส');
}
function showLoginErr(msg) {
  setLoginBusy_(false);
  document.getElementById('loginErr').textContent = msg || '';
  if (!msg) return;
  var ring = document.getElementById('loginRing');
  ring.classList.remove('shake'); void ring.offsetWidth; ring.classList.add('shake');
}
function handleLogout() {
  try { sessionStorage.removeItem('emocha.dashboard.password'); } catch (e) {}
  location.reload();
}
function enterApp() {
  document.getElementById('loginScreen').classList.add('sh');
  document.getElementById('appShell').classList.add('show');
  buildNavTabs();
  initDateRange();
}

// ==================== Date range ====================

function setPreset(preset) {
  var now = new Date();
  var from, to;
  if (preset === 'today') { from = new Date(now); to = new Date(now); }
  else if (preset === '7d') { to = new Date(now); from = new Date(now); from.setDate(from.getDate() - 6); }
  else if (preset === '30d') { to = new Date(now); from = new Date(now); from.setDate(from.getDate() - 29); }
  else if (preset === 'thisMonth') { from = new Date(now.getFullYear(), now.getMonth(), 1); to = new Date(now); }
  else if (preset === 'lastMonth') { from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 0); }
  else return;
  document.getElementById('dateFromInput').value = toInputDate_(from);
  document.getElementById('dateToInput').value = toInputDate_(to);
  document.querySelectorAll('.preset-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-preset') === preset); });
  applyDateRange();
}
function initDateRange() { setPreset('thisMonth'); }
function applyDateRange() {
  STATE.dateFrom = document.getElementById('dateFromInput').value;
  STATE.dateTo = document.getElementById('dateToInput').value;
  document.getElementById('rangeSummary').textContent = (STATE.dateFrom && STATE.dateTo)
    ? (formatThaiDate_(STATE.dateFrom) + ' – ' + formatThaiDate_(STATE.dateTo)) : '';
  loadAll();
}

// ==================== Nav ====================

function buildNavTabs() {
  var wrap = document.getElementById('navTabs');
  wrap.innerHTML = NAV_SECTIONS.map(function (s) { return '<a class="navtab" href="#sec-' + s[0] + '">' + s[1] + '</a>'; }).join('');
}

// ==================== Load & render all reports ====================

var DATE_DEPENDENT_KEYS_ = ['overview', 'productGroups', 'bestSellers', 'chiliSize', 'purpose', 'bestSellersByAd', 'byAd', 'adShare', 'timeSlots', 'campaigns'];

function setSectionLoading_(keys) { keys.forEach(function (k) { var el = document.getElementById(k + '-body'); if (el) el.innerHTML = '<div class="empty-note">กำลังโหลด...</div>'; }); }
function showSectionError_(keys, msg) { keys.forEach(function (k) { var el = document.getElementById(k + '-body'); if (el) el.innerHTML = '<div class="error-note">โหลดข้อมูลไม่สำเร็จ: ' + escHtml(msg || '') + '</div>'; }); }

function loadAll() {
  isLoadingAll = true;
  setSectionLoading_(DATE_DEPENDENT_KEYS_);
  setSectionLoading_(['targets']);
  setSectionLoading_(['customers']);
  setSectionLoading_(['signups']);
  setSectionLoading_(['membersGen']);
  setSectionLoading_(['provinceRegion']);
  setSectionLoading_(['decliningProducts', 'decliningOrders']);
  setSectionLoading_(['monthlyTrend', 'platformMonthly']);

  // Fire these one at a time, not all at once — Google Apps Script Web Apps can reject
  // or return a non-JSON (HTML) error page for some requests when several hit the same
  // deployment concurrently. Loading each section only after the previous one settles
  // avoids that entirely, at the cost of a slightly slower total load.
  apiGet('getDashboardData', { dateFrom: STATE.dateFrom, dateTo: STATE.dateTo }).then(function (r) {
    if (!r || !r.success) { showSectionError_(DATE_DEPENDENT_KEYS_, r ? r.error : 'โหลดไม่สำเร็จ'); return; }
    lastDashboardData = r;
    renderOverview(r.overview, r.cancelledOrdersExcluded, r.unpaidLineShopExcluded);
    renderProductGroups(r.productGroups);
    renderBestSellers(r.productGroups);
    renderChiliSize(r.chiliSize);
    renderPurpose(r.purpose);
    renderLoyaltySurvey(r.loyaltySurvey);
    renderLineFriends(r.lineFriends);
    renderBestSellersByAd(r.byAd, r.productQtyByAd);
    renderByAd(r.byAd);
    renderAdShare(r.byAd, r.productQtyByAd);
    renderTimeSlots(r.timeSlots);
    renderCampaigns(r.campaigns);
  }).catch(function (e) { showSectionError_(DATE_DEPENDENT_KEYS_, e.message); })
    .then(function () {
      return apiGet('getTargetsReport', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['targets'], r ? r.error : ''); return; }
        lastTargetsData = r; renderTargets(r);
      }).catch(function (e) { showSectionError_(['targets'], e.message); });
    })
    .then(function () {
      return apiGet('getCustomerReport', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['customers'], r ? r.error : ''); return; }
        lastCustomersData = r.result; renderCustomers(r.result);
      }).catch(function (e) { showSectionError_(['customers'], e.message); });
    })
    .then(function () {
      return apiGet('getSignupReport', { dateFrom: STATE.dateFrom, dateTo: STATE.dateTo }).then(function (r) {
        if (!r || !r.success) { showSectionError_(['signups'], r ? r.error : ''); return; }
        lastSignupsData = r; renderSignups(r);
      }).catch(function (e) { showSectionError_(['signups'], e.message); });
    })
    .then(function () {
      return apiGet('getMembersByGen', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['membersGen'], r ? r.error : ''); return; }
        lastMembersGenData = r; renderMembersGen(r);
      }).catch(function (e) { showSectionError_(['membersGen'], e.message); });
    })
    .then(function () {
      return apiGet('getProvinceReport', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['provinceRegion'], r ? r.error : ''); return; }
        lastProvinceData = r; renderProvinceReport(r);
      }).catch(function (e) { showSectionError_(['provinceRegion'], e.message); });
    })
    .then(function () {
      return apiGet('getDecliningProducts', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['decliningProducts', 'decliningOrders'], r ? r.error : ''); return; }
        lastDecliningData = r; renderDecliningProducts(r); renderDecliningOrders(r);
      }).catch(function (e) { showSectionError_(['decliningProducts', 'decliningOrders'], e.message); });
    })
    .then(function () {
      return apiGet('getMonthlyTrend', {}).then(function (r) {
        if (!r || !r.success) { showSectionError_(['monthlyTrend', 'platformMonthly'], r ? r.error : ''); return; }
        lastMonthlyTrendData = r; renderMonthlyTrend(r); renderPlatformMonthly(r);
      }).catch(function (e) { showSectionError_(['monthlyTrend', 'platformMonthly'], e.message); });
    })
    .then(function () { isLoadingAll = false; });
}

// ==================== Chart helpers ====================

function renderChart(canvasId, config) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  if (chartInstances[canvasId]) chartInstances[canvasId].destroy();
  applyValueLabelHeadroom_(config);
  if (window.I18N_CHART) window.I18N_CHART(config);   // ?lang=en: แปลป้ายกราฟเป็นอังกฤษ
  chartInstances[canvasId] = new Chart(canvas.getContext('2d'), config);
}
// Reserves extra room above the tallest labeled bar's value-axis max so valueLabelPlugin_'s
// text doesn't get clipped by the chart area edge. Computed on the plain config object before
// Chart.js ever sees it — mutating chart.options.scales.* after construction (e.g. from a
// plugin lifecycle hook) corrupts Chart.js's internal resolved-options object instead.
function applyValueLabelHeadroom_(config) {
  var plugin = (config.plugins || []).filter(function (p) { return p && p.labelDatasetIndexes; })[0];
  if (!plugin) return;
  var isHorizontal = config.options && config.options.indexAxis === 'y';
  var axisKey = isHorizontal ? 'x' : 'y';
  var maxByScale = {};
  plugin.labelDatasetIndexes.forEach(function (di) {
    var dataset = config.data.datasets[di];
    if (!dataset) return;
    var scaleId = dataset[axisKey + 'AxisID'] || axisKey;
    var max = (dataset.data || []).reduce(function (m, v) { return (v === null || v === undefined) ? m : Math.max(m, v); }, 0);
    maxByScale[scaleId] = Math.max(maxByScale[scaleId] || 0, max);
  });
  config.options = config.options || {};
  config.options.scales = config.options.scales || {};
  Object.keys(maxByScale).forEach(function (scaleId) {
    if (maxByScale[scaleId] <= 0) return;
    config.options.scales[scaleId] = config.options.scales[scaleId] || {};
    var scaleOpt = config.options.scales[scaleId];
    scaleOpt.suggestedMax = Math.max(scaleOpt.suggestedMax || 0, maxByScale[scaleId] * 1.15);
  });
}
function baseChartOptions_(scalesExtra) {
  return {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'bottom', labels: { font: { family: 'Kanit' } } } },
    scales: Object.assign({ x: { ticks: { font: { family: 'Kanit' } } } }, scalesExtra || {})
  };
}
// A small inline Chart.js plugin (no external datalabels library needed) that writes
// each bar's own value next to/above it, for charts where "how many exactly" matters
// more than reading it off the axis. Pass the dataset indexes to label so charts with
// multiple series (e.g. money + headcount) can label only the one that needs it.
function valueLabelPlugin_(datasetIndexes, formatFn) {
  return {
    id: 'valueLabels',
    // Read by applyValueLabelHeadroom_ (in renderChart) to reserve headroom above the
    // tallest labeled bar before Chart.js is constructed, so the label text drawn just
    // outside the bar doesn't get clipped by the chart area edge.
    labelDatasetIndexes: datasetIndexes,
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx;
      var isHorizontal = chart.options.indexAxis === 'y';
      datasetIndexes.forEach(function (di) {
        var meta = chart.getDatasetMeta(di);
        if (!meta || meta.hidden) return;
        var dataset = chart.data.datasets[di];
        meta.data.forEach(function (el, i) {
          var value = dataset.data[i];
          if (value === null || value === undefined) return;
          var label = formatFn ? formatFn(value) : String(value);
          ctx.save();
          ctx.font = "600 11px 'Kanit', sans-serif";
          ctx.fillStyle = '#302121';
          if (isHorizontal) {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, el.x + 6, el.y);
          } else {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(label, el.x, el.y - 4);
          }
          ctx.restore();
        });
      });
    }
  };
}

// ==================== Report 1: Overview ====================

function renderOverview(ov, cancelledCount, unpaidLineShopCount) {
  var body = document.getElementById('overview-body');
  var noteBits = [];
  if (cancelledCount) noteBits.push('ไม่รวมออเดอร์ที่ยกเลิก ' + fmtNum(cancelledCount) + ' รายการ');
  if (unpaidLineShopCount) noteBits.push('ไม่รวมออเดอร์ Line Shop ที่ยังไม่ชำระเงิน ' + fmtNum(unpaidLineShopCount) + ' รายการ');
  var cancelledNote = noteBits.length ? ('<div class="info-note">' + noteBits.join(' · ') + ' ในทุกรายงานของแดชบอร์ดนี้</div>') : '';
  body.innerHTML = cancelledNote
    + '<div class="stat-grid">'
    + '<div class="stat-card"><div class="label">ยอดขายรวม</div><div class="value">' + fmtMoney(ov.totalRevenue) + '</div></div>'
    + '<div class="stat-card"><div class="label">จำนวนออเดอร์</div><div class="value">' + fmtNum(ov.totalOrders) + '</div></div>'
    + '<div class="stat-card"><div class="label">มูลค่าเฉลี่ย/ออเดอร์ (AOV)</div><div class="value">' + fmtMoney(ov.aov) + '</div></div>'
    + '</div>'
    + '<div style="display:flex;gap:8px;margin-bottom:10px">'
    + '<button class="preset-btn ' + (overviewGranularity === 'daily' ? 'active' : '') + '" onclick="setOverviewGranularity(\'daily\')">รายวัน</button>'
    + '<button class="preset-btn ' + (overviewGranularity === 'weekly' ? 'active' : '') + '" onclick="setOverviewGranularity(\'weekly\')">รายสัปดาห์</button>'
    + '<button class="preset-btn ' + (overviewGranularity === 'monthly' ? 'active' : '') + '" onclick="setOverviewGranularity(\'monthly\')">รายเดือน</button>'
    + '</div>'
    + '<div class="chart-wrap"><canvas id="overviewChart"></canvas></div>';
  drawOverviewChart(ov);
}
function setOverviewGranularity(g) { overviewGranularity = g; if (lastDashboardData) renderOverview(lastDashboardData.overview, lastDashboardData.cancelledOrdersExcluded, lastDashboardData.unpaidLineShopExcluded); }
function drawOverviewChart(ov) {
  var series = ov[overviewGranularity] || [];
  var keyName = overviewGranularity === 'daily' ? 'date' : (overviewGranularity === 'weekly' ? 'week' : 'month');
  renderChart('overviewChart', {
    data: {
      labels: series.map(function (s) { return s[keyName]; }),
      datasets: [
        { type: 'line', label: 'ยอดขาย (บาท)', data: series.map(function (s) { return s.revenue; }), borderColor: '#a50d0c', backgroundColor: 'rgba(165,13,12,.08)', yAxisID: 'y', tension: .3, fill: true },
        { type: 'bar', label: 'จำนวนออเดอร์', data: series.map(function (s) { return s.orders; }), backgroundColor: 'rgba(46,125,50,.35)', yAxisID: 'y1' }
      ]
    },
    options: baseChartOptions_({
      y: { position: 'left', title: { display: true, text: 'บาท' } },
      y1: { position: 'right', title: { display: true, text: 'ออเดอร์' }, grid: { drawOnChartArea: false } }
    })
  });
}

// ==================== Report 2: Keyword-grouped products ====================

function renderProductGroups(list) { renderGroupTableWithChart_('productGroups', list, 'productGroupsChart'); }
// Top 3 bars get their own colours (gold / silver / bronze) so the leaders stand out; the rest stay green.
var RANK_COLORS_ = ['#f9a825', '#78909c', '#b26a2e'];
function rankColor_(i) { return RANK_COLORS_[i] || PALETTE_[0]; }
function renderGroupTableWithChart_(sectionKey, list, chartId) {
  var body = document.getElementById(sectionKey + '-body');
  if (!list || !list.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  var top = list.slice(0, 10);
  var rowsHtml = list.map(function (it, i) {
    return '<tr><td>' + (i + 1) + '</td><td>' + escHtml(it.name) + ' ' + (it.grouped ? '<span class="tag tag-grouped">จัดกลุ่มแล้ว</span>' : '<span class="tag tag-ungrouped">ยังไม่จัดกลุ่ม</span>') + '</td>'
      + '<td>' + fmtNum(it.qty) + '</td><td>' + fmtMoney(it.amount) + '</td><td>' + fmtNum(it.orderCount) + '</td></tr>';
  }).join('');
  // Chart.js's canvas-based y-axis text rendering turned out to be unfixably broken on
  // the user's real phone (confirmed on a fresh, cache-cleared load: even a 2-character
  // "#1" was the only thing that survived — real Thai names always got cut down,
  // regardless of length, container width, or canvas sizing). Numbers alone weren't
  // acceptable either (no way to tell which product is which at a glance). So on mobile,
  // skip Chart.js for this chart entirely and draw the bars as plain HTML/CSS instead —
  // ordinary text in a normal element can't suffer the same canvas measurement bug.
  // Desktop keeps the original Chart.js chart, which was never broken.
  var isMobile_ = window.innerWidth <= 640;
  if (isMobile_) {
    var maxAmount_ = Math.max.apply(null, top.map(function (it) { return it.amount; }).concat([1]));
    var hbarHtml = '<div class="hbar-list">' + top.map(function (it, i) {
      var pct = maxAmount_ ? Math.max(2, it.amount / maxAmount_ * 100) : 2;
      return '<div class="hbar-row">'
        + '<div class="hbar-top"><span class="hbar-label">' + escHtml(it.name) + '</span><span class="hbar-value">' + fmtMoney(it.amount) + '</span></div>'
        + '<div class="hbar-track"><div class="hbar-fill" style="width:' + pct.toFixed(1) + '%;background:' + rankColor_(i) + '"></div></div>'
        + '</div>';
    }).join('') + '</div>';
    body.innerHTML = hbarHtml
      + '<div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>สินค้า/กลุ่ม</th><th>จำนวน</th><th>ยอดขาย</th><th>ออเดอร์</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
    return;
  }
  body.innerHTML = '<div class="chart-wrap"><canvas id="' + chartId + '"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>สินค้า/กลุ่ม</th><th>จำนวน</th><th>ยอดขาย</th><th>ออเดอร์</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
  renderChart(chartId, {
    type: 'bar',
    data: { labels: top.map(function (it) { return truncateLabel_(it.name, 20); }), datasets: [{ label: 'ยอดขาย', data: top.map(function (it) { return it.amount; }), backgroundColor: top.map(function (_, i) { return rankColor_(i); }) }] },
    options: Object.assign(baseChartOptions_({ x: { title: { display: true, text: 'บาท' } } }), { indexAxis: 'y', plugins: { legend: { display: false } } })
  });
}

// ==================== Report 3: Best sellers ====================

function renderBestSellers(list) {
  var body = document.getElementById('bestSellers-body');
  if (!list || !list.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  var top = list.slice(0, 10);
  var totalAmount = list.reduce(function (s, it) { return s + it.amount; }, 0);
  var medals = ['🥇', '🥈', '🥉'];
  body.innerHTML = '<div class="table-scroll"><table class="data-table"><thead><tr><th>อันดับ</th><th>สินค้า/กลุ่ม</th><th>ยอดขาย</th><th>สัดส่วน</th><th>จำนวนออเดอร์</th></tr></thead><tbody>'
    + top.map(function (it, i) {
      return '<tr><td class="rank-medal">' + (medals[i] || ('#' + (i + 1))) + '</td><td>' + escHtml(it.name) + '</td><td>' + fmtMoney(it.amount) + '</td><td>' + (totalAmount ? (it.amount / totalAmount * 100).toFixed(1) : '0') + '%</td><td>' + fmtNum(it.orderCount) + '</td></tr>';
    }).join('')
    + '</tbody></table></div>';
}

// ==================== Report 5: Best sellers split by Ad ====================

function renderBestSellersByAd(byAdList, productQtyByAd) {
  var body = document.getElementById('bestSellersByAd-body');
  if (!productQtyByAd || !productQtyByAd.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  var adOrder = (byAdList || []).slice().sort(function (a, b) { return b.revenue - a.revenue; }).map(function (it) { return it.ad; });
  // Same Ad -> color mapping (by revenue rank) as report 8's colorByAd, so the same
  // channel reads as the same color across both reports instead of each picking its own.
  var colorByAd = {};
  adOrder.forEach(function (ad, i) { colorByAd[ad] = PALETTE_[i % PALETTE_.length]; });
  var medals = ['🥇', '🥈', '🥉'];
  var blocksHtml = productQtyByAd.slice()
    .filter(function (adEntry) { return adEntry.products && adEntry.products.length; })
    .sort(function (a, b) { return adOrder.indexOf(a.ad) - adOrder.indexOf(b.ad); })
    .map(function (adEntry) {
      var products = adEntry.products; // already sorted by amount desc (aggregateByKeywordGroups_)
      var totalAmount = products.reduce(function (s, p) { return s + p.amount; }, 0);
      var top = products.slice(0, 10);
      var color = colorByAd[adEntry.ad] || PALETTE_[0];
      var rowsHtml = top.map(function (p, i) {
        return '<tr><td class="rank-medal">' + (medals[i] || ('#' + (i + 1))) + '</td><td>' + escHtml(p.name) + '</td><td>' + fmtMoney(p.amount) + '</td><td>' + (totalAmount ? (p.amount / totalAmount * 100).toFixed(1) : '0') + '%</td><td>' + fmtNum(p.orderCount) + '</td></tr>';
      }).join('');
      return '<div class="ad-block" style="border-left-color:' + color + '">'
        + '<div class="ad-block-hd" style="background:' + hexToRgba_(color, 0.1) + '">'
        + '<span class="ad-name"><span class="legend-dot" style="background:' + color + '"></span><span style="color:' + color + '">' + escHtml(adEntry.ad) + '</span></span>'
        + '<span class="cnt">รวม ' + fmtMoney(totalAmount) + '</span></div>'
        + '<div class="table-scroll"><table class="data-table"><thead><tr><th>อันดับ</th><th>สินค้า/กลุ่ม</th><th>ยอดขาย</th><th>สัดส่วน</th><th>จำนวนออเดอร์</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>';
    }).join('');
  body.innerHTML = blocksHtml || '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>';
}

// ==================== Report 6 & 7: By Ad ====================

function renderByAd(list) {
  var body = document.getElementById('byAd-body');
  if (!list || !list.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  body.innerHTML = '<div class="chart-wrap"><canvas id="byAdChart"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>Ad / ช่องทาง</th><th>ยอดขาย</th><th>ออเดอร์</th><th>AOV</th></tr></thead><tbody>'
    + list.map(function (it) { return '<tr><td>' + escHtml(it.ad) + '</td><td>' + fmtMoney(it.revenue) + '</td><td>' + fmtNum(it.orders) + '</td><td>' + fmtMoney(it.aov) + '</td></tr>'; }).join('')
    + '</tbody></table></div>'
    + renderPaymentsByAd_(list);
  renderChart('byAdChart', {
    type: 'bar',
    data: { labels: list.map(function (it) { return it.ad; }), datasets: [{ label: 'ยอดขาย', data: list.map(function (it) { return it.revenue; }), backgroundColor: list.map(function (_, i) { return PALETTE_[i % PALETTE_.length]; }) }] },
    options: Object.assign(baseChartOptions_({ y: { title: { display: true, text: 'บาท' } } }), { plugins: { legend: { display: false } } })
  });
}
// Payment methods within each Ad (column "Payment"): % is of that Ad's own sales, not the store's.
// Ad colors follow the list order (revenue desc), same as the bar chart above.
function renderPaymentsByAd_(list) {
  var blocks = list.filter(function (it) { return it.payments && it.payments.length; }).map(function (it) {
    var adColor = PALETTE_[list.indexOf(it) % PALETTE_.length];
    var bar = it.payments.map(function (p, j) {
      return '<span style="width:' + p.revenuePct.toFixed(2) + '%;background:' + PALETTE_[j % PALETTE_.length] + '" title="' + escAttr(p.method + ' ' + p.revenuePct.toFixed(1) + '%') + '"></span>';
    }).join('');
    var rows = it.payments.map(function (p, j) {
      return '<tr><td><span class="pay-name"><span class="legend-dot" style="background:' + PALETTE_[j % PALETTE_.length] + '"></span><span>' + escHtml(p.method) + '</span></span></td>'
        + '<td class="num">' + fmtMoney(p.revenue) + '</td><td class="num"><b>' + p.revenuePct.toFixed(1) + '%</b></td><td class="num">' + fmtNum(p.orders) + '</td></tr>';
    }).join('');
    return '<div class="ad-block" style="border-left-color:' + adColor + '">'
      + '<div class="ad-block-hd" style="background:' + hexToRgba_(adColor, 0.1) + '">'
      + '<span class="ad-name"><span class="legend-dot" style="background:' + adColor + '"></span><span style="color:' + adColor + '">' + escHtml(it.ad) + '</span></span>'
      + '<span class="cnt">รวม ' + fmtMoney(it.revenue) + ' · ' + fmtNum(it.orders) + ' ออเดอร์</span></div>'
      + '<div class="pay-bar">' + bar + '</div>'
      + '<div class="table-scroll"><table class="data-table pay-table"><colgroup><col style="width:43%"><col style="width:21%"><col style="width:18%"><col style="width:18%"></colgroup>'
      + '<thead><tr><th>ชำระเงินแบบ</th><th class="num">ยอดขาย</th><th class="num">สัดส่วน</th><th class="num">ออเดอร์</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }).join('');
  if (!blocks) return '';
  return '<div class="pay-section"><p class="share-title">ช่องทางชำระเงินของแต่ละ Ad <span style="font-weight:400;color:var(--g6);font-size:12px">(สัดส่วน = % จากยอดขายของ Ad นั้น)</span></p>' + blocks + '</div>';
}
function renderAdShare(list, productQtyByAd) {
  var body = document.getElementById('adShare-body');
  if (!list || !list.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }

  // Keep each Ad's color consistent across all 3 by-Ad charts regardless of per-chart sort order.
  var colorByAd = {};
  list.forEach(function (it, i) { colorByAd[it.ad] = PALETTE_[i % PALETTE_.length]; });

  function buildRow(title, sortKey, valueKey, pctKey, fmtValue) {
    var sorted = list.slice().sort(function (a, b) { return b[sortKey] - a[sortKey]; });
    var legendHtml = sorted.map(function (it) {
      return '<div class="share-legend-row">'
        + '<span class="share-dot" style="background:' + colorByAd[it.ad] + '"></span>'
        + '<span class="share-name">' + escHtml(it.ad) + '</span>'
        + '<span class="share-pct">' + Math.round(it[pctKey]) + '%</span>'
        + '<span class="share-value">(' + fmtValue(it[valueKey]) + ')</span>'
        + '</div>';
    }).join('');
    return '<div class="share-row">'
      + '<p class="share-title">' + escHtml(title) + '</p>'
      + '<div class="share-flex">'
      + '<div class="chart-wrap share-chart"><canvas id="adShare_' + sortKey + '"></canvas></div>'
      + '<div class="share-legend">' + legendHtml + '</div>'
      + '</div></div>';
  }

  // Product quantity mix WITHIN each Ad channel (keyword-grouped, same grouping as reports
  // 2/3/7): one doughnut per Ad — e.g. "Shopee ขายสินค้าแต่ละตัวได้กี่ชิ้น" — top 8 + "อื่นๆ".
  // % here is relative to that Ad's own total quantity, not the whole store's.
  var PRODUCT_QTY_TOP_N_ = 8;
  var adOrder = list.slice().sort(function (a, b) { return b.revenue - a.revenue; }).map(function (it) { return it.ad; });
  var perAdProductRows = [];
  (productQtyByAd || []).slice().sort(function (a, b) { return adOrder.indexOf(a.ad) - adOrder.indexOf(b.ad); }).forEach(function (adEntry, adx) {
    var groups = adEntry.products || [];
    if (!groups.length) return;
    var totalQty = groups.reduce(function (s, g) { return s + (Number(g.qty) || 0); }, 0);
    var sorted = groups.slice().sort(function (a, b) { return b.qty - a.qty; });
    var top = sorted.slice(0, PRODUCT_QTY_TOP_N_);
    var restQty = sorted.slice(PRODUCT_QTY_TOP_N_).reduce(function (s, g) { return s + (Number(g.qty) || 0); }, 0);
    var rows = top.map(function (g) { return { name: g.name, qty: g.qty, pct: totalQty ? (g.qty / totalQty * 100) : 0 }; });
    if (restQty > 0) rows.push({ name: 'อื่นๆ', qty: restQty, pct: totalQty ? (restQty / totalQty * 100) : 0 });
    var colorByName = {};
    rows.forEach(function (r, i) { colorByName[r.name] = PALETTE_[i % PALETTE_.length]; });
    perAdProductRows.push({ ad: adEntry.ad, canvasId: 'adShare_pq_' + adx, rows: rows, colorByName: colorByName });
  });
  function buildProductQtyByAdRow_(entry) {
    var legendHtml = entry.rows.map(function (r, i) {
      return '<div class="share-legend-row">'
        + '<span class="share-rank" style="background:' + entry.colorByName[r.name] + '">' + (i + 1) + '</span>'
        + '<span class="share-name">' + escHtml(r.name) + '</span>'
        + '<span class="share-pct">' + Math.round(r.pct) + '%</span>'
        + '<span class="share-value">(' + fmtNum(r.qty) + ' ชิ้น)</span>'
        + '</div>';
    }).join('');
    return '<div class="share-row">'
      + '<p class="share-title">สัดส่วนจำนวนชิ้นของสินค้าแต่ละตัว — ' + escHtml(entry.ad) + ' (Top ' + PRODUCT_QTY_TOP_N_ + ' + อื่นๆ)</p>'
      + '<div class="share-flex">'
      + '<div class="chart-wrap share-chart"><canvas id="' + entry.canvasId + '"></canvas></div>'
      + '<div class="share-legend">' + legendHtml + '</div>'
      + '</div></div>';
  }

  body.innerHTML = buildRow('ยอดขาย (บาท)', 'revenue', 'revenue', 'revenueSharePct', fmtMoney)
    + buildRow('จำนวนรายการสั่งซื้อ', 'orders', 'orders', 'orderSharePct', function (n) { return fmtNum(n) + ' ออเดอร์'; })
    + buildRow('สัดส่วนจำนวนชิ้น', 'qty', 'qty', 'qtySharePct', function (n) { return fmtNum(n) + ' ชิ้น'; })
    + perAdProductRows.map(buildProductQtyByAdRow_).join('');

  function drawDoughnut(sortKey, valueKey) {
    var sorted = list.slice().sort(function (a, b) { return b[sortKey] - a[sortKey]; });
    renderChart('adShare_' + sortKey, {
      type: 'doughnut',
      data: { labels: sorted.map(function (it) { return it.ad; }), datasets: [{ data: sorted.map(function (it) { return it[valueKey]; }), backgroundColor: sorted.map(function (it) { return colorByAd[it.ad]; }) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  }
  drawDoughnut('revenue', 'revenue');
  drawDoughnut('orders', 'orders');
  drawDoughnut('qty', 'qty');
  perAdProductRows.forEach(function (entry) {
    renderChart(entry.canvasId, {
      type: 'doughnut',
      data: { labels: entry.rows.map(function (r) { return r.name; }), datasets: [{ data: entry.rows.map(function (r) { return r.qty; }), backgroundColor: entry.rows.map(function (r) { return entry.colorByName[r.name]; }) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  });
}

// ==================== Report 6: Time slots ====================

function renderTimeSlots(ts) {
  var body = document.getElementById('timeSlots-body');
  if (!ts || !ts.heatmap || !ts.heatmap.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  var maxRevenue = Math.max.apply(null, ts.heatmap.map(function (c) { return c.revenue; }).concat([1]));
  var byDow = {};
  ts.heatmap.forEach(function (c) { if (!byDow[c.dow]) byDow[c.dow] = []; byDow[c.dow][c.hour] = c; });

  var topSlots = ts.heatmap.filter(function (c) { return c.revenue > 0; })
    .sort(function (a, b) { return b.revenue - a.revenue; }).slice(0, 3);
  var medals = ['🥇', '🥈', '🥉'];
  var topSlotsHtml = topSlots.length
    ? '<div class="stat-grid">' + topSlots.map(function (c, i) {
        return '<div class="stat-card"><div class="label">' + medals[i] + ' ' + escHtml(c.dowLabel) + ' เวลา ' + c.hour + ':00 น.</div>'
          + '<div class="value" style="font-size:17px">' + fmtMoney(c.revenue) + '</div>'
          + '<div class="delta" style="color:var(--g6)">' + fmtNum(c.orders) + ' ออเดอร์</div></div>';
      }).join('') + '</div>'
    : '';

  var hoursHeader = '<tr><td></td>' + Array.from({ length: 24 }, function (_, h) { return '<th>' + h + '</th>'; }).join('') + '</tr>';
  var rows = ts.dowLabels.map(function (label, dow) {
    var cells = (byDow[dow] || []).map(function (c) {
      var alpha = c && maxRevenue ? Math.max(.06, c.revenue / maxRevenue) : .06;
      var title = label + ' ' + (c ? c.hour : '') + ':00 — ยอดขาย ' + fmtMoney(c ? c.revenue : 0) + ' (' + fmtNum(c ? c.orders : 0) + ' ออเดอร์)';
      return '<td style="background:rgba(46,125,50,' + alpha.toFixed(2) + ')" title="' + escAttr(title) + '"></td>';
    }).join('');
    return '<tr><td class="dowlabel">' + escHtml(label) + '</td>' + cells + '</tr>';
  }).join('');
  body.innerHTML = topSlotsHtml
    + '<p class="heatmap-scroll-hint">← เลื่อนดูช่วงเวลาอื่น (ตารางกว้างกว่าจอมือถือ)</p>'
    + '<div class="heatmap-wrap"><table class="heatmap">' + hoursHeader + rows + '</table></div>'
    + '<p style="font-size:11px;color:var(--g6);margin-top:8px">สีเข้ม = ยอดขายสูง (เอาเมาส์ชี้ที่ช่องเพื่อดูตัวเลข) · แกนนอน = ชั่วโมง (0-23) · แกนตั้ง = วันในสัปดาห์</p>'
    + '<div class="chart-wrap" style="margin-top:16px"><canvas id="hourlyChart"></canvas></div>';
  renderChart('hourlyChart', {
    type: 'bar',
    data: { labels: ts.hourly.map(function (h) { return h.hour + ':00'; }), datasets: [{ label: 'ยอดขายตามชั่วโมง', data: ts.hourly.map(function (h) { return h.revenue; }), backgroundColor: PALETTE_[1] }] },
    options: Object.assign(baseChartOptions_({ y: { title: { display: true, text: 'บาท' } } }), { plugins: { legend: { display: false } } })
  });
}

// ==================== Report 8: Targets ====================

function renderTargets(data) {
  var body = document.getElementById('targets-body');
  var months = data.months || [];
  if (!months.length) { body.innerHTML = '<div class="empty-note">' + escHtml(data.note || 'ไม่มีข้อมูลเป้าหมาย') + '</div>'; return; }
  body.innerHTML = '<div class="chart-wrap"><canvas id="targetsChart"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>เดือน</th><th>เป้าหมาย</th><th>ยอดขายจริง</th><th>% ที่ทำได้</th><th>ออเดอร์</th></tr></thead><tbody>'
    + months.map(function (m) {
      var pctText = m.pct === null ? (m.noTarget ? '<span class="tag tag-ungrouped">ยังไม่ตั้งเป้า</span>' : '-') : m.pct.toFixed(1) + '%';
      return '<tr><td>' + escHtml(thMonthAny_(m.month)) + '</td><td>' + fmtMoney(m.targetTotal) + '</td><td>' + fmtMoney(m.actualTotal) + '</td><td>' + pctText + '</td><td>' + fmtNum(m.actualOrders) + '</td></tr>';
    }).join('')
    + '</tbody></table></div>';
  renderChart('targetsChart', {
    type: 'bar',
    data: {
      labels: months.map(function (m) { return thMonthAny_(m.month); }),
      datasets: [
        { label: 'เป้าหมาย', data: months.map(function (m) { return m.targetTotal; }), backgroundColor: 'rgba(165,13,12,.35)' },
        { label: 'ยอดขายจริง', data: months.map(function (m) { return m.actualTotal; }), backgroundColor: 'rgba(46,125,50,.65)' }
      ]
    },
    options: baseChartOptions_({ y: { title: { display: true, text: 'บาท' } } })
  });
}

// ==================== Report 3: Monthly sales trend (last 12 months, all-time) ====================

function renderMonthlyTrend(data) {
  var body = document.getElementById('monthlyTrend-body');
  var months = (data && data.months) || [];
  if (!months.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูล</div>'; return; }
  var colors = months.map(function (m, i) { return PALETTE_[i % PALETTE_.length]; });
  body.innerHTML = '<div class="chart-wrap"><canvas id="monthlyTrendChart"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>เดือน</th><th>ยอดขาย</th><th>ออเดอร์</th></tr></thead><tbody>'
    + months.map(function (m, i) {
      return '<tr><td><span class="legend-dot" style="background:' + colors[i] + '"></span>' + escHtml(monthKeyToThaiLabel_(m.month))
        + (i === months.length - 1 && m.month === (new Date().getFullYear() + '-' + ('0' + (new Date().getMonth() + 1)).slice(-2)) ? ' <span style="font-size:11px;color:#e65100">(ยังไม่จบเดือน)</span>' : '') + '</td><td>' + fmtMoney(m.revenue) + '</td><td>' + fmtNum(m.orders) + '</td></tr>';
    }).join('')
    + '</tbody></table></div>';
  // ⚡ (10/11/69) กราฟเส้นให้เห็นแนวโน้ม · เดือนปัจจุบัน (ยังไม่จบเดือน) ต่อด้วยเส้นประ
  var nowMk_ = new Date().getFullYear() + '-' + ('0' + (new Date().getMonth() + 1)).slice(-2);
  var lastIdx_ = months.length - 1, partial_ = months[lastIdx_] && months[lastIdx_].month === nowMk_;
  renderChart('monthlyTrendChart', {
    type: 'line',
    data: {
      labels: months.map(function (m, i) { return monthKeyToThaiLabel_(m.month) + (partial_ && i === lastIdx_ ? ' (ยังไม่จบเดือน)' : ''); }),
      datasets: [{ label: 'ยอดขาย', data: months.map(function (m) { return m.revenue; }),
        borderColor: '#a50d0c', backgroundColor: 'rgba(165,13,12,.08)', fill: true, tension: 0.3, cubicInterpolationMode: 'monotone', borderWidth: 3,
        pointRadius: 6, pointHoverRadius: 8, pointBackgroundColor: colors, pointBorderColor: '#fff', pointBorderWidth: 2,
        segment: { borderDash: function (ctx) { return partial_ && ctx.p1DataIndex === lastIdx_ ? [6, 5] : undefined; } } }]
    },
    options: Object.assign(baseChartOptions_({ x: { offset: true, ticks: { font: { family: 'Kanit' } } }, y: { beginAtZero: true, grace: '8%', title: { display: true, text: 'บาท' } } }), { plugins: { legend: { display: false } } }),
    plugins: [valueLabelPlugin_([0], function (v) { return fmtMoney(v); })]
  });
}

// ==================== Report 4: Sales + bills per platform per month (last 12 months, all-time) ====================
// ⚡ (25/11/69) ผู้ใช้ขอ: เทียบยอดขาย + จำนวนบิล แต่ละแพลตฟอร์ม แยกเดือน
// ผู้ใช้เลือก (25/11/69): 2 กราฟแท่งแยก (ยอดขาย / จำนวนบิล) · แกน X = เดือน · แต่ละเดือนมีแท่งของแต่ละแพลตฟอร์มเรียงกัน (ไม่ซ้อน)

var PLATFORM_MAX_ = 7;   // แสดงแยกได้สูงสุด 7 แพลตฟอร์ม ที่เหลือรวมเป็น "อื่น ๆ"
function renderPlatformMonthly(data) {
  var body = document.getElementById('platformMonthly-body');
  if (!body) return;
  var months = (data && data.months) || [];
  if (!months.length || !months.some(function (m) { return m.byAd; })) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูล</div>'; return; }
  var tot = {};
  months.forEach(function (m) { Object.keys(m.byAd || {}).forEach(function (ad) {
    var t = tot[ad] || (tot[ad] = { revenue: 0, orders: 0 }); t.revenue += m.byAd[ad].revenue; t.orders += m.byAd[ad].orders; }); });
  var ads = Object.keys(tot).sort(function (a, b) { return tot[b].revenue - tot[a].revenue || tot[b].orders - tot[a].orders; });
  var OTHER = 'อื่น ๆ', shown = ads.length > PLATFORM_MAX_ ? ads.slice(0, PLATFORM_MAX_ - 1) : ads;
  var keyOf = function (ad) { return shown.indexOf(ad) >= 0 ? ad : OTHER; };
  var cols = shown.concat(ads.length > shown.length ? [OTHER] : []);
  var color = {}; cols.forEach(function (c, i) { color[c] = c === OTHER ? '#9e9e9e' : PALETTE_[i % PALETTE_.length]; });
  var rows = months.map(function (m) {
    var v = {}; cols.forEach(function (c) { v[c] = { revenue: 0, orders: 0 }; });
    Object.keys(m.byAd || {}).forEach(function (ad) { var k = keyOf(ad); v[k].revenue += m.byAd[ad].revenue; v[k].orders += m.byAd[ad].orders; });
    return { month: m.month, revenue: m.revenue, orders: m.orders, v: v };
  });
  var colTot = {}; cols.forEach(function (c) { colTot[c] = { revenue: 0, orders: 0 }; rows.forEach(function (r) { colTot[c].revenue += r.v[c].revenue; colTot[c].orders += r.v[c].orders; }); });
  var allRev = rows.reduce(function (s, r) { return s + r.revenue; }, 0), allOrd = rows.reduce(function (s, r) { return s + r.orders; }, 0);
  var nowMk = new Date().getFullYear() + '-' + ('0' + (new Date().getMonth() + 1)).slice(-2);
  var label = function (mk) { return monthKeyToThaiLabel_(mk); };
  var cell = function (o) {
    return o.orders ? '<td class="pm-cell"><b>' + fmtMoney(o.revenue) + '</b><small>' + fmtNum(o.orders) + ' บิล</small></td>' : '<td class="pm-cell pm-zero">–</td>';
  };
  var partialNow = months[months.length - 1].month === nowMk;
  var legend = '<div class="pm-legend">' + cols.map(function (c) {
    return '<span><span class="legend-dot" style="background:' + color[c] + '"></span>' + escHtml(c) + '</span>';
  }).join('') + (partialNow ? '<span class="pm-key">* = เดือนนี้ ยังไม่จบเดือน</span>' : '') + '</div>';
  var chartBox = function (id, title, aria) {
    return '<div class="pm-chart"><div class="pm-ctitle">' + title + '</div>' + legend
      + '<div class="pm-hint">← เลื่อนซ้าย-ขวาเพื่อดูเดือนอื่น (เปิดมาที่เดือนล่าสุด)</div><div class="pm-scroll"><div class="chart-wrap tall pm-wide"><canvas id="' + id + '" role="img" aria-label="' + aria + '"></canvas></div></div></div>';
  };
  body.innerHTML = chartBox('platformMonthlyRev', '📊 ยอดขาย (บาท) แยกแพลตฟอร์ม รายเดือน', 'กราฟแท่งยอดขายแต่ละแพลตฟอร์ม รายเดือน 12 เดือนย้อนหลัง')
    + chartBox('platformMonthlyBill', '🧾 จำนวนบิล แยกแพลตฟอร์ม รายเดือน', 'กราฟแท่งจำนวนบิลแต่ละแพลตฟอร์ม รายเดือน 12 เดือนย้อนหลัง')
    + (ads.length > shown.length ? '<div class="info-note">แพลตฟอร์มที่ยอดขายน้อย ' + (ads.length - shown.length) + ' ช่องทางรวมไว้ใน "อื่น ๆ": ' + escHtml(ads.slice(shown.length).join(', ')) + '</div>' : '')
    + '<div class="table-scroll"><table class="data-table pm-table"><thead><tr><th>เดือน</th>'
    + cols.map(function (c) { return '<th><span class="legend-dot" style="background:' + color[c] + '"></span>' + escHtml(c) + '</th>'; }).join('')
    + '<th>รวม</th></tr></thead><tbody>'
    + rows.slice().reverse().map(function (r) {
      return '<tr><td class="pm-month">' + escHtml(label(r.month)) + (r.month === nowMk ? ' <span style="font-size:11px;color:#e65100">(ยังไม่จบเดือน)</span>' : '') + '</td>'
        + cols.map(function (c) { return cell(r.v[c]); }).join('') + cell({ revenue: r.revenue, orders: r.orders }) + '</tr>';
    }).join('')
    + '<tr class="row-total"><td class="pm-month">รวม ' + rows.length + ' เดือน</td>'
    + cols.map(function (c) {
      var o = colTot[c];
      return '<td class="pm-cell"><b>' + fmtMoney(o.revenue) + '</b><small>' + fmtNum(o.orders) + ' บิล</small><small class="pm-share">' + (allRev ? (o.revenue / allRev * 100).toFixed(1) : '0') + '% ของยอดขาย</small><small class="pm-share">' + (allOrd ? (o.orders / allOrd * 100).toFixed(1) : '0') + '% ของบิล</small></td>';
    }).join('') + cell({ revenue: allRev, orders: allOrd }) + '</tr>'
    + '</tbody></table></div>';
  var lastIdx = rows.length - 1, partial = rows[lastIdx] && rows[lastIdx].month === nowMk;
  var labels = rows.map(function (r, i) { return label(r.month) + (partial && i === lastIdx ? '*' : ''); });
  var draw = function (id, kind) {
    var isRev = kind === 'revenue';
    var opts = baseChartOptions_({
      x: { ticks: { font: { family: 'Kanit' } } },
      y: { beginAtZero: true, grace: '5%', title: { display: true, text: isRev ? 'ยอดขาย (บาท)' : 'จำนวนบิล' },
        ticks: { callback: function (v) { return isRev && v >= 1000 ? (v / 1000).toLocaleString('th-TH') + 'k' : v.toLocaleString('th-TH'); } } }
    });
    opts.plugins = {
      legend: { display: false },
      tooltip: {
        filter: function (it) { return it.raw > 0; },
        itemSort: function (a, b) { return b.raw - a.raw; },
        callbacks: {
          title: function (items) { var i = items[0].dataIndex; return label(rows[i].month) + (partial && i === lastIdx ? ' (ยังไม่จบเดือน)' : '') + ' · รวม ' + (isRev ? fmtMoney(rows[i].revenue) : fmtNum(rows[i].orders) + ' บิล'); },
          label: function (it) { return ' ' + it.dataset.label + ': ' + (isRev ? fmtMoney(it.raw) : fmtNum(it.raw) + ' บิล'); }
        }
      }
    };
    renderChart(id, {
      type: 'bar',
      data: { labels: labels, datasets: cols.map(function (c) {
        return { label: c, data: rows.map(function (r) { return r.v[c][kind]; }), backgroundColor: color[c], borderRadius: 3, categoryPercentage: 0.82, barPercentage: 0.92 };
      }) },
      options: opts
    });
  };
  draw('platformMonthlyRev', 'revenue');
  draw('platformMonthlyBill', 'orders');
  // จอแคบ (มือถือ) กราฟเลื่อนซ้าย-ขวาได้ → เปิดมาที่เดือนล่าสุด
  Array.prototype.forEach.call(body.querySelectorAll('.pm-scroll'), function (el) { el.scrollLeft = el.scrollWidth; });
}

// ==================== Report 10: Customers ====================

function renderCustomers(result) {
  var body = document.getElementById('customers-body');
  var monthly = (result && result.monthly) || [];
  lastCustomerDetail = (result && result.detail) || {};
  if (!monthly.length) { body.innerHTML = '<div class="empty-note">ยังไม่มีข้อมูลลูกค้า</div>'; return; }
  body.innerHTML = (result.note ? '<div class="info-note">' + escHtml(result.note) + '</div>' : '')
    + '<div class="chart-wrap"><canvas id="customersChart"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>เดือน</th><th>ลูกค้า Active</th><th>ลูกค้าใหม่</th><th>ซื้อซ้ำในเดือนเดียวกัน</th><th>ซื้อต่อเนื่องจากเดือนก่อน</th><th>ออเดอร์รวม</th><th></th></tr></thead><tbody>'
    + monthly.map(function (m) { return '<tr><td>' + escHtml(thMonthAny_(m.month)) + '</td><td>' + fmtNum(m.totalActiveCustomers) + '</td><td>' + fmtNum(m.newCustomers) + '</td><td>' + fmtNum(m.repeatSameMonth) + '</td><td>' + fmtNum(m.continuingFromPrevMonth) + '</td><td>' + fmtNum(m.totalOrders) + '</td><td><button class="btn btn-outline btn-sm" onclick="openCustomerDetail(\'' + m.month + '\')">ดูคนซื้อซ้ำ</button></td></tr>'; }).join('')
    + '</tbody></table></div>';
  renderChart('customersChart', {
    type: 'bar',
    data: {
      labels: monthly.map(function (m) { return thMonthAny_(m.month); }),
      datasets: [
        { label: 'ลูกค้าใหม่', data: monthly.map(function (m) { return m.newCustomers; }), backgroundColor: PALETTE_[0] },
        { label: 'ซื้อซ้ำในเดือนเดียวกัน', data: monthly.map(function (m) { return m.repeatSameMonth; }), backgroundColor: PALETTE_[1] },
        { label: 'ซื้อต่อเนื่องจากเดือนก่อน', data: monthly.map(function (m) { return m.continuingFromPrevMonth; }), backgroundColor: PALETTE_[2] }
      ]
    },
    options: baseChartOptions_({ y: { title: { display: true, text: 'จำนวนลูกค้า' } } })
  });
}

function openCustomerDetail(month) {
  document.getElementById('customerDetailModal').classList.add('show');
  document.getElementById('customerDetailTitle').textContent = 'ลูกค้าที่ซื้อซ้ำ — เดือน ' + month;
  var d = lastCustomerDetail[month] || { newCustomers: [], repeatSameMonth: [], continuingFromPrevMonth: [] };
  function buildSection(title, list) {
    if (!list.length) return '<div class="cd-section"><div class="cd-section-title">' + escHtml(title) + ' (0 คน)</div><div class="empty-note" style="padding:10px 0">ไม่มี</div></div>';
    var rows = list.map(function (c) {
      var ordersHtml = c.orders.map(function (o) {
        var productsLine = (o.products && o.products.length) ? ('<div class="cd-order-products">' + escHtml(o.products.join(', ')) + '</div>') : '';
        return '<div class="cd-order">#' + escHtml(o.orderId) + ' · ' + escHtml(o.date) + ' · ' + fmtMoney(o.amount) + (o.ad ? ' · ' + escHtml(o.ad) : '') + productsLine + '</div>';
      }).join('');
      return '<div class="cd-customer"><div class="cd-customer-label">' + escHtml(c.label) + ' <span class="tag tag-grouped">' + c.orderCount + ' ออเดอร์</span></div>' + ordersHtml + '</div>';
    }).join('');
    return '<div class="cd-section"><div class="cd-section-title">' + escHtml(title) + ' (' + list.length + ' คน)</div>' + rows + '</div>';
  }
  document.getElementById('customerDetailBody').innerHTML = buildSection('ซื้อซ้ำในเดือนเดียวกัน', d.repeatSameMonth)
    + buildSection('ซื้อต่อเนื่องจากเดือนก่อน', d.continuingFromPrevMonth);
}
function closeCustomerDetail() { document.getElementById('customerDetailModal').classList.remove('show'); }

// ==================== Report 10: Signups ====================

function renderSignups(data) {
  var body = document.getElementById('signups-body');
  var weeks = data.weeks || [];
  var wp = data.welcomePromo || {};
  body.innerHTML = '<div class="stat-grid">'
    + '<div class="stat-card"><div class="label">สมาชิกใหม่ในช่วงนี้</div><div class="value">' + fmtNum(data.totalNewMembers) + '</div></div>'
    + '<div class="stat-card"><div class="label">สิทธิ์ต้อนรับ: ยังไม่หมดอายุ/ยังไม่ใช้</div><div class="value">' + fmtNum(wp.stillActive) + '</div></div>'
    + '<div class="stat-card"><div class="label">สิทธิ์ต้อนรับ: ใช้แล้ว (ประมาณ)</div><div class="value">' + fmtNum(wp.used) + '</div></div>'
    + '<div class="stat-card"><div class="label">สิทธิ์ต้อนรับ: หมดอายุแล้ว (ประมาณ)</div><div class="value">' + fmtNum(wp.expired) + '</div></div>'
    + '</div>'
    + (wp.note ? '<div class="info-note">' + escHtml(wp.note) + '</div>' : '')
    + (weeks.length ? '<div class="chart-wrap"><canvas id="signupsChart"></canvas></div>' : '<div class="empty-note">ไม่มีสมาชิกใหม่ในช่วงวันที่นี้</div>');
  if (weeks.length) {
    // Label each bar with the actual date span of data it holds — the week's Mon-Sun
    // range clipped to the selected date filter, not just the week's start date, so a
    // filter narrower than a full week (e.g. 7-11 ก.ย.) reads as "7 ก.ย. - 11 ก.ย." not
    // a bare "week of 7 ก.ย." that looks like it only covers a single day.
    var weekLabels = weeks.map(function (w) {
      var weekEnd = addDays_(w.weekStart, 6);
      var rangeFrom = (STATE.dateFrom && STATE.dateFrom > w.weekStart) ? STATE.dateFrom : w.weekStart;
      var rangeTo = (STATE.dateTo && STATE.dateTo < weekEnd) ? STATE.dateTo : weekEnd;
      return formatThaiDateRange_(rangeFrom, rangeTo);
    });
    renderChart('signupsChart', {
      type: 'bar',
      data: { labels: weekLabels, datasets: [{ label: 'สมาชิกใหม่', data: weeks.map(function (w) { return w.newMembers; }), backgroundColor: PALETTE_[3] }] },
      options: Object.assign(baseChartOptions_({ y: { title: { display: true, text: 'คน' } } }), { plugins: { legend: { display: false } } }),
      plugins: [valueLabelPlugin_([0], function (v) { return fmtNum(v); })]
    });
  }
}

// ==================== Report 10: Members by generation ====================

// Rank 1-3 per % column (highest first). Ranks compare the rounded % shown in the
// table so two cells that read the same share a rank. null/0 values and the
// "ยังไม่มีข้อมูล" row are left unranked — the latter isn't a real Gen and its tiny
// sample (e.g. 2 of 2 bought = 100%) would otherwise always take first place.
function topRanks_(values) {
  return values.map(function (v) {
    if (v === null || v <= 0) return 0;
    var higher = values.filter(function (o) { return o !== null && o > v; }).length;
    return higher < 3 ? higher + 1 : 0;
  });
}

function pctRankCell_(text, rank) {
  if (!rank) return '<td class="pct-cell">' + text + '</td>';
  return '<td class="pct-cell pct-rank-' + rank + '"><span class="pct-rank">' + rank + '</span>' + text + '</td>';
}

function renderMembersGen(data) {
  var body = document.getElementById('membersGen-body');
  var gens = (data && data.gens) || [];
  if (!gens.length) { body.innerHTML = '<div class="empty-note">' + escHtml((data && data.note) || 'ไม่มีข้อมูล Gen ของสมาชิก') + '</div>'; return; }
  var totalCount = gens.reduce(function (s, g) { return s + g.count; }, 0);
  var totalPurchased = gens.reduce(function (s, g) { return s + g.purchasedCount; }, 0);
  var totalSpendSum = gens.reduce(function (s, g) { return s + g.totalSpend; }, 0);
  // Round first so ranks match what the table displays.
  var rankable = function (pick) {
    return topRanks_(gens.map(function (g) { var v = pick(g); return (g.key === 'unknown' || String(g.label).indexOf('ยังไม่มีข้อมูล') === 0 || v === null) ? null : Math.round(v); }));
  };
  var signupRanks = rankable(function (g) { return g.signupSharePct; });
  var spendRanks = rankable(function (g) { return g.spendSharePct; });
  var idxRanks = rankable(function (g) { return g.spendVsSignupIndexPct; });
  var totalRowHtml = '<tr class="row-total"><td>รวม</td><td>-</td><td class="num-cell">' + fmtNum(totalCount) + '</td><td class="pct-cell">-</td><td class="num-cell">'
    + fmtNum(totalPurchased) + '</td><td class="num-cell">' + fmtMoney(totalSpendSum) + '</td><td class="pct-cell">-</td><td class="pct-cell">-</td></tr>';
  body.innerHTML = '<div class="chart-wrap"><canvas id="membersGenChart"></canvas></div>'
    + '<div class="table-scroll"><table class="data-table"><thead><tr><th>Gen</th><th>ช่วงปีเกิด</th><th>จำนวนที่สมัคร</th><th>% ของยอดสมัคร</th><th>จำนวนที่ซื้อ</th><th>ยอดซื้อสะสมรวม</th><th>% ของยอดขาย</th><th>% ที่ซื้อเทียบยอดสมัคร</th></tr></thead><tbody>'
    + gens.map(function (g, i) {
      var idxTxt = g.spendVsSignupIndexPct === null ? '-' : Math.round(g.spendVsSignupIndexPct) + '%';
      return '<tr><td>' + escHtml(g.label) + '</td><td>' + escHtml(g.yearsLabel) + '</td><td class="num-cell">' + fmtNum(g.count) + '</td>'
        + pctRankCell_(Math.round(g.signupSharePct) + '%', signupRanks[i]) + '<td class="num-cell">' + fmtNum(g.purchasedCount) + '</td><td class="num-cell">' + fmtMoney(g.totalSpend) + '</td>'
        + pctRankCell_(Math.round(g.spendSharePct) + '%', spendRanks[i]) + pctRankCell_(idxTxt, idxRanks[i]) + '</tr>';
    }).join('')
    + totalRowHtml
    + '</tbody></table></div>'
    + '<div class="pct-rank-legend"><span class="pct-rank-1"><span class="pct-rank">1</span>อันดับ 1</span><span class="pct-rank-2"><span class="pct-rank">2</span>อันดับ 2</span><span class="pct-rank-3"><span class="pct-rank">3</span>อันดับ 3</span><span>(เรียงในแต่ละคอลัมน์ % ไม่นับแถว "ยังไม่มีข้อมูล")</span></div>';
  renderChart('membersGenChart', {
    type: 'bar',
    data: {
      labels: gens.map(function (g) { return g.label; }),
      datasets: [
        { label: 'ยอดซื้อสะสม (บาท)', data: gens.map(function (g) { return g.totalSpend; }), backgroundColor: PALETTE_[0], yAxisID: 'y' },
        { label: 'จำนวนที่สมัคร (คน)', data: gens.map(function (g) { return g.count; }), backgroundColor: PALETTE_[2], yAxisID: 'y1' }
      ]
    },
    options: baseChartOptions_({
      y: { position: 'left', title: { display: true, text: 'บาท' } },
      y1: { position: 'right', title: { display: true, text: 'คน' }, grid: { drawOnChartArea: false } }
    }),
    plugins: [valueLabelPlugin_([1], function (v) { return fmtNum(v); })]
  });
}

// ==================== Report 11: Province / Region ====================

// เดือนที่มาจากชีตเป็นชื่ออังกฤษ ("November") หรือ "2026-11" → ไทย (ผู้ใช้ขอ 29/11/69: โหมดไทยต้องเป็นวันที่ไทย)
var EN_MONTH_NAMES_ = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
var THAI_MONTHS_FULL_ = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
function thMonthAny_(s) {
  s = String(s == null ? '' : s).trim();
  if (/^\d{4}-\d{2}$/.test(s)) return monthKeyToThaiLabel_(s);
  var m = s.match(/^([A-Za-z]+)\.?(?:\s+(\d{4}))?$/);
  if (m) {
    var k = m[1].toLowerCase(), i = EN_MONTH_NAMES_.indexOf(k);
    if (i < 0) EN_MONTH_NAMES_.forEach(function (n, j) { if (k.length >= 3 && n.indexOf(k) === 0) i = j; });
    if (i >= 0) return THAI_MONTHS_FULL_[i] + (m[2] ? ' ' + (+m[2] < 2400 ? +m[2] + 543 : +m[2]) : '');
  }
  return s;
}
function monthKeyToThaiLabel_(mk) {
  var parts = mk.split('-');
  var y = +parts[0], m = +parts[1] - 1;
  return (THAI_MONTHS_SHORT_[m] || mk) + ' ' + (y + 543);
}

function renderProvinceReport(data) {
  var body = document.getElementById('provinceRegion-body');
  var months = (data && data.months) || [];
  if (!months.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลจังหวัดของออเดอร์</div>'; return; }
  var noteHtml = (data.unmatchedProvinceCount > 0)
    ? '<div class="info-note">มีออเดอร์ ' + fmtNum(data.unmatchedProvinceCount) + ' รายการ (จากทั้งหมด ' + fmtNum(data.totalOrders) + ' รายการ) ที่ไม่มีข้อมูลจังหวัด หรือระบุจังหวัดไม่ตรงกับ 77 จังหวัด เลยไม่ถูกนับในรายงานนี้</div>'
    : '';

  var regionsOverall = data.regionsOverall || [];
  var maxRegionOrders_ = Math.max.apply(null, regionsOverall.map(function (r) { return r.orders; }).concat([1]));
  var overallHtml = '<div class="province-overall"><div class="province-overall-hd">ภาพรวมทั้งหมด (ทุกเดือนรวมกัน) แบ่งตามภูมิภาค</div>'
    + '<div class="hbar-list">' + regionsOverall.map(function (r, i) {
      var pct = maxRegionOrders_ ? Math.max(2, r.orders / maxRegionOrders_ * 100) : 2;
      return '<div class="hbar-row">'
        + '<div class="hbar-top"><span class="hbar-label">' + escHtml(r.name) + '</span><span class="hbar-value">' + fmtNum(r.orders) + ' ออเดอร์ (' + fmtMoney(r.revenue) + ')</span></div>'
        + '<div class="hbar-track"><div class="hbar-fill" style="width:' + pct.toFixed(1) + '%;background:' + PALETTE_[i % PALETTE_.length] + '"></div></div>'
        + '</div>';
    }).join('') + '</div></div>';

  var monthsHtml = '<div class="province-months">' + months.map(function (m) {
    var chips = (m.regions || []).map(function (r) {
      var pct = m.totalOrders ? Math.round(r.orders / m.totalOrders * 100) : 0;
      return '<span class="region-chip">' + escHtml(r.name) + ' ' + pct + '%</span>';
    }).join('');
    var top5 = (m.topProvinces || []).map(function (p, i) {
      return '<li><span class="share-rank" style="background:' + PALETTE_[i % PALETTE_.length] + '">' + (i + 1) + '</span>'
        + '<span class="name">' + escHtml(p.name) + '</span>'
        + '<span class="val">' + fmtNum(p.orders) + ' ออเดอร์ · ' + fmtMoney(p.revenue) + '</span></li>';
    }).join('');
    return '<div class="province-month-card">'
      + '<div class="province-month-hd"><span>' + monthKeyToThaiLabel_(m.month) + '</span><span class="cnt">' + fmtNum(m.totalOrders) + ' ออเดอร์รวม</span></div>'
      + (top5 ? '<ol class="province-top5">' + top5 + '</ol>' : '<div class="empty-note">ไม่มีข้อมูลจังหวัดในเดือนนี้</div>')
      + (chips ? '<div class="province-region-chips">' + chips + '</div>' : '')
      + '</div>';
  }).join('') + '</div>';

  body.innerHTML = noteHtml + overallHtml + monthsHtml;
}

// ==================== Report 12: Declining products ====================

// ข้อ 14 = ยอดขาย (บาท) · ⚡ (5/11/69) ข้อ 14.1 = จำนวนออเดอร์ที่มีสินค้านั้น (ไม่คิดมูลค่า) — ข้อมูลชุดเดียวกัน (getDecliningProducts)
function renderDecliningProducts(data) { renderDeclineTable_(data, 'decliningProducts-body', (data && data.declining) || [], false); }
function renderDecliningOrders(data) {
  if (data && !data.note && !data.decliningOrders) { document.getElementById('decliningOrders-body').innerHTML = '<div class="empty-note">ยังไม่มีข้อมูล (รอ API รุ่นใหม่)</div>'; return; }
  renderDeclineTable_(data, 'decliningOrders-body', (data && data.decliningOrders) || [], true);
}
function renderDeclineTable_(data, bodyId, list, byOrders) {
  var body = document.getElementById(bodyId);
  if (data && data.note) { body.innerHTML = '<div class="info-note">' + escHtml(data.note) + '</div>'; return; }
  var monthKeys = data.completeMonthKeys || [];
  var lastLabel = monthKeyToThaiLabel_(monthKeys[monthKeys.length - 1]);
  var prevLabel = monthKeyToThaiLabel_(monthKeys[monthKeys.length - 2]);
  var cell = function (m) { return byOrders ? fmtNum(m.orders || 0) + ' ออเดอร์' : fmtMoney(m.amount); };
  if (!list.length) { body.innerHTML = '<div class="empty-note">ไม่มีสินค้าที่' + (byOrders ? 'จำนวนออเดอร์' : 'ยอดขาย') + 'ลดลงในตอนนี้ 🎉 (เทียบ ' + escHtml(lastLabel) + ' กับ ' + escHtml(prevLabel) + ')</div>'; return; }
  var headHtml = '<th>สินค้า</th>' + monthKeys.map(function (mk) { return '<th>' + escHtml(monthKeyToThaiLabel_(mk)) + '</th>'; }).join('')
    + '<th>ส่วนต่าง (' + (byOrders ? 'ออเดอร์' : 'บาท') + ')</th><th>% เทียบเดือนก่อน</th>'
    + (data.inProgressMonth ? '<th>' + escHtml(monthKeyToThaiLabel_(data.inProgressMonth)) + ' (เดือนนี้ ยังไม่จบ)</th>' : '');
  var rowsHtml = list.map(function (p) {
    var tag = p.grouped ? '<span class="tag tag-grouped">จัดกลุ่มแล้ว</span>' : '<span class="tag tag-ungrouped">ยังไม่จัดกลุ่ม</span>';
    var monthCells = p.monthly.map(function (m, i) {
      var isLast = i === p.monthly.length - 1;
      return '<td' + (isLast ? ' class="decline-neg"' : '') + '>' + cell(m) + '</td>';
    }).join('');
    var inProgressCell = data.inProgressMonth ? ('<td class="decline-cur">' + cell(p.inProgress || { orders: 0, amount: 0 }) + '</td>') : '';
    return '<tr><td>' + escHtml(p.name) + ' ' + tag + '</td>' + monthCells
      + '<td class="decline-neg">' + (byOrders ? fmtNum(p.diffOrders) + ' ออเดอร์' : fmtMoney(p.diffAmount)) + '</td>'
      + '<td class="decline-neg">' + p.changePct.toFixed(0) + '%</td>'
      + inProgressCell + '</tr>';
  }).join('');
  body.innerHTML = '<div class="table-scroll"><table class="data-table"><thead><tr>' + headHtml + '</tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
}

// ==================== Report 13: Campaigns ====================

// ⚡ (27/10/69) พริกผัดน้ำมัน 120 ก. เทียบ 230 ก. (backend: reportChiliSize_ ใน DashboardApi.gs)
function chiliPct_(a, b) { return a + b ? (Math.round(a * 1000 / (a + b)) / 10) + '%' : '-'; }
// ⚡ (3/11/69) 2 กล่องเพิ่ม: 120 ก. / 230 ก. เฉพาะช่วงวันที่ที่เลือกด้านบน (เช่น สัปดาห์ที่ประชุม)
function chiliRangeBoxes_(r, kpi) {
  if (!r) return '';
  var label = r.from && r.to ? formatThaiDateRange_(r.from, r.to) : 'ช่วงวันที่ที่เลือก';
  var h = '<div style="font-weight:700;margin:14px 0 2px;color:#1565c0">📅 ช่วงวันที่ที่เลือก: ' + escHtml(label) + '</div>';
  if (!(r.q120 + r.q230)) return h + '<div class="empty-note" style="margin-bottom:12px">ไม่มียอดขายพริกผัดในช่วงนี้</div>';
  return h + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:6px 0 14px">'
    + kpi('🆕 120 กรัม', r.q120, r.a120, chiliPct_(r.q120, r.q230), '#fff3e0', '#e65100')
    + kpi('230 กรัม', r.q230, r.a230, chiliPct_(r.q230, r.q120), '#ffebee', '#c62828') + '</div>';
}
function renderChiliSize(cs) {
  var body = document.getElementById('chiliSize-body');
  if (!cs) { body.innerHTML = '<div class="empty-note">ยังไม่มีข้อมูล (รอ API รุ่นใหม่)</div>'; return; }
  if (!(cs.q120 + cs.q230)) { body.innerHTML = '<div class="empty-note">ยังไม่มียอดขายพริกผัด</div>'; return; }
  function kpi(lbl, q, a, p, bg, fg, border) {
    return '<div style="flex:1;min-width:140px;background:' + bg + ';border-radius:12px;padding:12px 14px' + (border ? ';border:' + border : '') + '"><div style="font-weight:700;color:' + fg + ';font-size:14px">' + lbl + '</div>'
      + '<div style="font-size:24px;font-weight:700;color:' + fg + ';margin-top:4px">' + fmtNum(q) + ' กระปุก</div><div style="color:' + fg + ';font-size:14px">' + fmtMoney(a) + '</div>'
      + '<div style="color:' + fg + ';font-size:12.5px;margin-top:2px">' + p + ' ของจำนวน</div></div>';
  }
  // ทุกตารางในรายงานนี้ใช้ 4 คอลัมน์ความกว้างเท่ากัน (แถวตรงกันทุกตาราง)
  // kinds (ถ้ามี) = ชนิดแต่ละแถว period / sub / total · ไม่มี = แถวสุดท้ายเป็นแถวรวม
  function ctable(head, rows, pctCol, kinds) {
    var last = rows.length - 1;
    var cls = function (j) {
      var k = kinds ? kinds[j] : (j === last ? 'total' : '');
      return k === 'total' ? ' class="row-total"' : k === 'period' ? ' class="chili-period"' : k === 'sub' ? ' class="chili-sub"' : '';
    };
    return '<div class="table-scroll"><table class="data-table chili-table"><colgroup><col style="width:22%"><col style="width:28%"><col style="width:28%"><col style="width:22%"></colgroup>'
      + '<thead><tr>' + [0, 1, 2, 3].map(function (i) { return '<th>' + escHtml(head[i] || '') + '</th>'; }).join('') + '</tr></thead><tbody>'
      + rows.map(function (r, j) {
        return '<tr' + cls(j) + '>' + [0, 1, 2, 3].map(function (i) {
          var x = r[i] == null ? '' : r[i];
          return '<td>' + (i === pctCol && x !== '' ? '<b style="color:#e65100">' + escHtml(x) + '</b>' : escHtml(x)) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  // ลำดับคอลัมน์ 230 ก. ก่อน 120 ก. ให้ตรงกับตารางช่วงเปิดตัวด้านล่าง
  function sizeRows(list, key) {
    var t120 = 0, t230 = 0;
    var rows = list.map(function (x) { t120 += x.q120; t230 += x.q230; return [x[key], fmtNum(x.q230), fmtNum(x.q120)]; });
    rows.push(['รวม', fmtNum(t230), fmtNum(t120)]);
    return rows;
  }
  var h = '<div style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">' + kpi('🆕 120 กรัม', cs.q120, cs.a120, chiliPct_(cs.q120, cs.q230), '#fff3e0', '#e65100') + kpi('230 กรัม', cs.q230, cs.a230, chiliPct_(cs.q230, cs.q120), '#ffebee', '#c62828') + '</div>'
    + '<div style="display:flex;height:12px;border-radius:6px;overflow:hidden;margin:6px 0;background:#eee">' + (cs.q120 ? '<div style="flex:' + cs.q120 + ';background:#fb8c00"></div>' : '') + (cs.q230 ? '<div style="flex:' + cs.q230 + ';background:#c62828"></div>' : '') + '</div>'
    + '<div class="report-sub" style="margin-bottom:12px">ยอดเงิน 120 ก. = ' + chiliPct_(cs.a120, cs.a230) + ' ของยอดพริกผัดทั้งหมด</div>'
    + chiliRangeBoxes_(cs.range, kpi)
    + '<div style="font-weight:700;margin:10px 0 6px">แยกตามรส (กระปุก)</div>'
    + ctable(['รส', '230 ก.', '120 ก.'], sizeRows(cs.flavors || [], 'flavor'));
  if ((cs.ads || []).length) {
    h += '<div style="font-weight:700;margin:14px 0 6px">แยกตาม Ad (กระปุก)</div>'
      + ctable(['Ad', '230 ก.', '120 ก.'], sizeRows(cs.ads, 'ad'));
  }
  body.innerHTML = h;
}

// ⚡ (4/11/69) 12.1 เพื่อน LINE OA — ผังเดียวกับแท็บ "👥 เพื่อน LINE OA" ในหน้าจัดการสมาชิก
function renderLineFriends(d) {
  var body = document.getElementById('lineFriends-body');
  if (!body) return;
  if (!d) { body.innerHTML = '<div class="empty-note">ยังไม่มีข้อมูล (รอ API รุ่นใหม่)</div>'; return; }
  if (d.error) { body.innerHTML = '<div class="empty-note">' + escHtml(d.error) + '</div>'; return; }
  var pct = function (x, of) { return of ? Math.round(x * 100 / of) + '%' : ''; };
  var row = function (lv, bar, label, sub, num, color, of) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #eee;' + (lv === 2 ? 'margin-left:14px;border-left:4px solid ' + bar + ';' : 'font-weight:700;') + '">'
      + '<div style="flex:1"><div style="font-size:' + (lv === 1 ? '15' : '14') + 'px">' + label + '</div>' + (sub ? '<div style="font-size:11.5px;color:#888">' + sub + '</div>' : '') + '</div>'
      + '<div style="font-size:18px;font-weight:700;color:' + color + ';min-width:64px;text-align:right">' + fmtNum(num) + '</div>'
      + '<div style="width:44px;text-align:right;font-size:12px;color:#777">' + (of ? pct(num, of) : '') + '</div></div>';
  };
  var G = '#c8e6c9', R = '#ffcdd2';
  var h = '<div class="report-sub" style="margin-bottom:8px">เช็คกับ LINE ล่าสุด ' + escHtml(d.lastCheck || '-') + ' (อัปเดตอัตโนมัติทุกวันตี 3)</div>'
    + '<div style="border:1px solid #eee;border-radius:12px;overflow:hidden">'
    + row(1, '', '✅ ยังเป็นเพื่อน', 'ตรงกับตัวเลขในแอป LINE OA', d.friend, '#2e7d32', 0)
    + row(2, G, '💬 ใช้งานใน 30 วัน', '', d.active, '#1565c0', d.friend)
    + row(2, G, '🕐 ใช้งานล่าสุด 31–90 วัน', '', d.mid, '#1565c0', d.friend)
    + row(2, G, '😴 เงียบเกิน 90 วัน', 'เคยใช้งาน แต่หายไปนาน', d.quiet, '#ef6c00', d.friend)
    + row(2, G, '👀 เพิ่มเพื่อนไว้เฉย ๆ', 'ยังไม่เคยทักแชท (ตั้งแต่ 22 ต.ค. 69) / ซื้อ / ใช้แต้ม', d.none, '#757575', d.friend)
    + row(1, '', '🚫 บล็อกแล้ว', '', d.blocked, '#c62828', 0)
    + row(2, R, '⭐ สมาชิก', '', d.blockedMember, '#c62828', d.blocked)
    + row(2, R, '👤 ไม่ใช่สมาชิก (เคยทักแชท)', '', d.blockedNon, '#c62828', d.blocked)
    + '</div><div class="report-sub" style="margin-top:6px">% คิดจากแถวแม่ · ใช้งาน = ทักแชท / สั่งซื้อ / ใช้แต้ม (ล่าสุด) · บล็อก = เฉพาะคนที่รู้ชื่อ (เริ่มเก็บ 22 ต.ค. 69) · ดูรายชื่อได้ที่หน้าจัดการสมาชิก</div>';
  body.innerHTML = h;
}

// ⚡ (4/11/69) 5.3 แบบสอบถาม 7-Eleven — ยอดรวมทั้งหมด (ไม่ขึ้นกับช่วงวันที่) จากแท็บ Loyalty_Survey_Report ที่ Members LINE อัปเดตทุก ~10 นาที
var SURVEY_COLORS_ = ['#00B894', '#0984E3', '#6C5CE7', '#E17055', '#E84393', '#00838f'];
function renderLoyaltySurvey(d) {
  var body = document.getElementById('loyaltySurvey-body');
  if (!body) return;
  if (!d) { body.innerHTML = '<div class="empty-note">ยังไม่มีข้อมูล (รอ API รุ่นใหม่)</div>'; return; }
  if (d.error) { body.innerHTML = '<div class="empty-note">' + escHtml(d.error) + '</div>'; return; }
  var st = d.stats || {}, n = Number(d.respondents) || 0, summary = d.summary || {};
  var tile = function (v, l) { return '<div style="flex:1;min-width:110px;text-align:center"><div style="font-size:24px;font-weight:700">' + v + '</div><div style="font-size:12.5px;opacity:.9">' + l + '</div></div>'; };
  var h = '<div style="background:linear-gradient(135deg,#00B894,#0984E3);color:#fff;border-radius:14px;padding:14px 16px;margin:6px 0 14px">'
    + '<div style="font-size:13px;opacity:.95;margin-bottom:8px">ข้อมูล ณ ' + escHtml(d.updatedAt || '-') + ' · ผู้ตอบ ' + fmtNum(n) + ' คน</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;background:rgba(255,255,255,.15);border-radius:12px;padding:10px 6px">'
    + tile(fmtNum(st.total || 0), 'ใบเสร็จ') + tile(fmtNum(st.approved || 0), 'อนุมัติ') + tile(fmtNum(st.pointsGiven || 0), 'คะแนนที่ให้') + tile(fmtMoney(st.emochaAmount || 0), 'ยอดเอมโอชา')
    + '</div></div>';
  (d.survey || []).forEach(function (q, qi) {
    var answers = (summary[q.id] || []).slice().sort(function (a, b) { return b.count - a.count; });
    var total = answers.reduce(function (t, a) { return t + a.count; }, 0);
    var multi = q.type === 'multi', base = multi ? n : total, color = SURVEY_COLORS_[qi % SURVEY_COLORS_.length];
    h += '<div style="font-weight:700;margin:14px 0 2px">' + (qi + 1) + '. ' + escHtml(q.q) + '</div>'
      + '<div class="report-sub" style="margin-bottom:8px">' + (multi ? 'ตอบได้หลายข้อ · % ของผู้ตอบ ' + fmtNum(n) + ' คน' : 'ผู้ตอบ ' + fmtNum(total) + ' คน') + '</div>';
    if (!answers.length) { h += '<div class="empty-note">ยังไม่มีคำตอบ</div>'; return; }
    h += '<div class="hbar-list">' + answers.map(function (a) {
      var pct = base ? Math.round(a.count / base * 100) : 0;
      return '<div class="hbar-row"><div class="hbar-top"><span class="hbar-label">' + escHtml(a.answer) + '</span><span class="hbar-value" style="color:' + color + ';font-weight:700">' + fmtNum(a.count) + ' (' + pct + '%)</span></div>'
        + '<div class="hbar-track"><div class="hbar-fill" style="width:' + Math.max(2, pct) + '%;background:' + color + '"></div></div></div>';
    }).join('') + '</div>';
  });
  body.innerHTML = h;
}

// ⚡ (28/10/69) 5.2 ซื้อครั้งนี้สำหรับ — ลูกค้า LINE Shop ตอบตอนสั่งซื้อ (ตามช่วงวันที่ที่เลือก)
function renderPurpose(d) {
  var body = document.getElementById('purpose-body');
  if (!d) { body.innerHTML = '<div class="empty-note">ยังไม่มีข้อมูล (รอ API รุ่นใหม่)</div>'; return; }
  // ⚡ (28/10/69) ไม่แสดงออเดอร์ที่ไม่ได้ระบุ (ไม่ตอบ / ก่อนเริ่มถาม) — นับเฉพาะออเดอร์ที่ลูกค้าตอบ
  var answered = d.rows.filter(function (r) { return r.purpose !== 'ไม่ได้ระบุ'; });
  if (!answered.length) { body.innerHTML = '<div class="empty-note">ยังไม่มีลูกค้า LINE Shop ตอบ</div>'; return; }
  var max = Math.max.apply(null, answered.map(function (r) { return r.orders; }).concat([1]));
  var pct = function (n, t) { return t ? (Math.round(n * 1000 / t) / 10) + '%' : '-'; };
  var h = '<div class="report-sub" style="margin-bottom:8px">ลูกค้าตอบทั้งหมด ' + fmtNum(d.answered) + ' ออเดอร์ (ตั้งแต่ 8 ต.ค. 69)</div>';
  {
    h += '<div class="hbar-list">' + answered.map(function (r, i) {
      return '<div class="hbar-row"><div class="hbar-top"><span class="hbar-label">' + escHtml(r.purpose) + '</span><span class="hbar-value">' + fmtNum(r.orders) + ' ออเดอร์ · ' + pct(r.orders, d.answered) + '</span></div>'
        + '<div class="hbar-track"><div class="hbar-fill" style="width:' + Math.max(2, r.orders / max * 100).toFixed(1) + '%;background:' + PALETTE_[i % PALETTE_.length] + '"></div></div></div>';
    }).join('') + '</div>';
  }
  var tRev = 0;
  answered.forEach(function (r) { tRev += r.revenue; });
  h += '<div class="table-scroll" style="margin-top:12px"><table class="data-table chili-table"><colgroup><col style="width:34%"><col style="width:18%"><col style="width:20%"><col style="width:28%"></colgroup>'
    + '<thead><tr><th>ซื้อสำหรับ</th><th>ออเดอร์</th><th>% ของที่ตอบ</th><th>ยอดขาย</th></tr></thead><tbody>'
    + answered.map(function (r) {
      return '<tr><td>' + escHtml(r.purpose) + '</td><td>' + fmtNum(r.orders) + '</td><td><b style="color:#e65100">' + pct(r.orders, d.answered) + '</b></td><td>' + fmtMoney(r.revenue) + '</td></tr>';
    }).join('')
    + '<tr class="row-total"><td>รวม</td><td>' + fmtNum(d.answered) + '</td><td>100%</td><td>' + fmtMoney(tRev) + '</td></tr>'
    + '</tbody></table></div>';
  // ⚡ (6/12/69) เหตุผลที่ลูกค้าพิมพ์เองเมื่อเลือก "อื่น ๆ"
  answered.forEach(function (r) {
    if (!r.reasons || !r.reasons.length) return;
    h += '<div style="margin-top:12px;padding:10px 12px;border:1px solid #f0e2c8;background:#fffaf0;border-radius:10px">'
      + '<div style="font-weight:600;margin-bottom:6px">เหตุผลที่ลูกค้าระบุ (' + escHtml(r.purpose) + ')</div>'
      + '<ul style="margin:0;padding-left:18px;line-height:1.7">' + r.reasons.map(function (x) {
        return '<li>' + escHtml(x.text) + (x.n > 1 ? ' <span style="color:#6b7280">· ' + fmtNum(x.n) + ' ออเดอร์</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
  });
  body.innerHTML = h;
}

function renderCampaigns(list) {
  var body = document.getElementById('campaigns-body');
  if (!list || !list.length) { body.innerHTML = '<div class="empty-note">ไม่มีข้อมูลในช่วงวันที่นี้</div>'; return; }
  var rowsHtml = list.map(function (it, i) { return '<tr><td>' + (i + 1) + '</td><td>' + escHtml(it.campaign) + '</td><td>' + fmtMoney(it.revenue) + '</td><td>' + fmtNum(it.orders) + '</td></tr>'; }).join('');
  var tableHtml = '<div class="table-scroll"><table class="data-table"><thead><tr><th>#</th><th>แคมเปญ/โปรโมชั่น</th><th>ยอดขาย</th><th>จำนวนออเดอร์</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>';
  // Plain HTML/CSS bars (same hbar-list style as report 13's province chart) instead of a
  // Chart.js canvas — labels wrap/show in full instead of getting truncated by the canvas,
  // and it reads consistently with the rest of the dashboard's "overview" style charts.
  var maxRevenue_ = Math.max.apply(null, list.map(function (it) { return it.revenue; }).concat([1]));
  var hbarHtml = '<div class="hbar-list">' + list.map(function (it, i) {
    var pct = maxRevenue_ ? Math.max(2, it.revenue / maxRevenue_ * 100) : 2;
    return '<div class="hbar-row">'
      + '<div class="hbar-top"><span class="hbar-label">' + escHtml(it.campaign) + '</span><span class="hbar-value">' + fmtMoney(it.revenue) + ' (' + fmtNum(it.orders) + ' ออเดอร์)</span></div>'
      + '<div class="hbar-track"><div class="hbar-fill" style="width:' + pct.toFixed(1) + '%;background:' + PALETTE_[i % PALETTE_.length] + '"></div></div>'
      + '</div>';
  }).join('') + '</div>';
  body.innerHTML = hbarHtml + tableHtml;
}

// ==================== Report 12: AI analysis ====================

function buildAiHtml_(analysis) {
  var looksRaw = (!analysis.insights || !analysis.insights.length) && (!analysis.risks || !analysis.risks.length)
    && (!analysis.recommendations || !analysis.recommendations.length)
    && analysis.summary && /^\s*(```|\{)/.test(analysis.summary);
  if (looksRaw) {
    return '<div class="error-note">AI ตอบกลับมาไม่ตรงรูปแบบที่กำหนด เลยแสดงข้อความดิบแทน ลองกด "วิเคราะห์" ใหม่อีกครั้ง</div>'
      + '<pre class="ai-raw">' + escHtml(analysis.summary) + '</pre>';
  }
  var h = '<div class="ai-summary">' + escHtml(analysis.summary || '') + '</div>';
  if (analysis.insights && analysis.insights.length) {
    h += '<div class="ai-block-title">🔍 ข้อสังเกต/แนวโน้ม</div><ul class="ai-list">' + analysis.insights.map(function (x) { return '<li>' + escHtml(x) + '</li>'; }).join('') + '</ul>';
  }
  if (analysis.risks && analysis.risks.length) {
    h += '<div class="ai-block-title">⚠️ ความเสี่ยง</div><ul class="ai-list">' + analysis.risks.map(function (x) { return '<li>' + escHtml(x) + '</li>'; }).join('') + '</ul>';
  }
  if (analysis.recommendations && analysis.recommendations.length) {
    h += '<div class="ai-block-title">🧭 แนวทางดำเนินการ (' + analysis.recommendations.length + ' แนวทาง)</div>';
    h += analysis.recommendations.map(function (r) {
      return '<div class="ai-reco"><b>' + escHtml(r.title || '') + '</b><div class="rationale">' + escHtml(r.rationale || '') + '</div>'
        + (r.steps && r.steps.length ? '<ul class="steps">' + r.steps.map(function (s) { return '<li>' + escHtml(s) + '</li>'; }).join('') + '</ul>' : '')
        + (r.tradeoffs ? '<div class="tradeoffs">' + escHtml(r.tradeoffs) + '</div>' : '')
        + '</div>';
    }).join('');
  }
  return h;
}
function formatSavedAt_(ts) {
  var d = new Date(ts);
  return formatThaiDate_(toInputDate_(d)) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
}
function aiStorageKey_(key) { return 'emocha.ai.' + key; }
function saveAiResult_(key, analysis, direction) {
  try { localStorage.setItem(aiStorageKey_(key), JSON.stringify({ analysis: analysis, direction: direction || '', savedAt: Date.now() })); } catch (e) {}
}
function restoreAiPanels_() {
  Object.keys(REPORT_TITLES).forEach(function (key) {
    var raw; try { raw = localStorage.getItem(aiStorageKey_(key)); } catch (e) { raw = null; }
    if (!raw) return;
    try {
      var saved = JSON.parse(raw);
      if (saved && saved.analysis) {
        renderAiPanel('ai-' + key, saved.analysis, saved.savedAt);
        var dirEl = document.getElementById('ai-dir-' + key);
        if (dirEl && saved.direction) dirEl.value = saved.direction;
      }
    } catch (e) {}
  });
  var rawAll; try { rawAll = localStorage.getItem(aiStorageKey_('aiAll')); } catch (e) { rawAll = null; }
  if (!rawAll) return;
  try {
    var savedAll = JSON.parse(rawAll);
    if (savedAll && savedAll.analysis) {
      var note = '<div class="ai-saved-note">🕓 บันทึกไว้เมื่อ ' + escHtml(formatSavedAt_(savedAll.savedAt)) + ' — จะแสดงค้างไว้จนกว่าจะกดวิเคราะห์ใหม่</div>';
      var html = note + buildAiHtml_(savedAll.analysis);
      setAiPanelHtml_('ai-aiAll', '🤖 ผลวิเคราะห์ภาพรวมจาก AI', html);
      var dirAllEl = document.getElementById('ai-dir-aiAll');
      if (dirAllEl && savedAll.direction) dirAllEl.value = savedAll.direction;
    }
  } catch (e) {}
}
// ⚡ (10/11/69) ผล AI ซ่อน/แสดงได้ (จำไว้ในเครื่องนี้) — ซ่อนแล้วเหลือแถบเล็ก ๆ กดเปิดดูใหม่ได้
function aiCollapsedSet_(panelId, on) {
  try { var m = JSON.parse(localStorage.getItem('ai_collapsed') || '{}'); if (on) m[panelId] = 1; else delete m[panelId]; localStorage.setItem('ai_collapsed', JSON.stringify(m)); } catch (e) {}
}
function aiCollapsedGet_(panelId) {
  try { return !!JSON.parse(localStorage.getItem('ai_collapsed') || '{}')[panelId]; } catch (e) { return false; }
}
function setAiPanelHtml_(panelId, title, inner) {
  var el = document.getElementById(panelId);
  if (!el) return;
  el.innerHTML = '<div class="ai-panel-hd"><span style="flex:1">' + title + '</span>'
    + '<button type="button" class="ai-toggle" onclick="toggleAiPanel_(\'' + panelId + '\')"></button></div>'
    + '<div class="ai-panel-content">' + inner + '</div>';
  el.classList.add('show');
  el.classList.toggle('collapsed', aiCollapsedGet_(panelId));
}
function toggleAiPanel_(panelId) {
  var el = document.getElementById(panelId);
  if (!el) return;
  var on = !el.classList.contains('collapsed');
  el.classList.toggle('collapsed', on);
  aiCollapsedSet_(panelId, on);
}
function renderAiPanel(panelId, analysis, savedAt) {
  var el = document.getElementById(panelId);
  var note = savedAt ? '<div class="ai-saved-note">🕓 บันทึกไว้เมื่อ ' + escHtml(formatSavedAt_(savedAt)) + ' — จะแสดงค้างไว้จนกว่าจะกดวิเคราะห์ใหม่</div>' : '';
  setAiPanelHtml_(panelId, '🤖 ผลวิเคราะห์จาก AI', note + buildAiHtml_(analysis));
}
function getReportDataFor_(key) {
  if (key === 'targets') return lastTargetsData;
  if (key === 'monthlyTrend') return lastMonthlyTrendData && { months: (lastMonthlyTrendData.months || []).map(function (m) { return { month: m.month, revenue: m.revenue, orders: m.orders }; }) };
  if (key === 'platformMonthly') return lastMonthlyTrendData && { metric: 'ยอดขาย (บาท) และจำนวนบิล แยกแพลตฟอร์ม (Ad) รายเดือน', months: lastMonthlyTrendData.months };
  if (key === 'customers') return lastCustomersData;
  if (key === 'signups') return lastSignupsData;
  if (key === 'membersGen') return lastMembersGenData;
  if (key === 'provinceRegion') return lastProvinceData;
  if (key === 'decliningProducts') return lastDecliningData && { completeMonthKeys: lastDecliningData.completeMonthKeys, inProgressMonth: lastDecliningData.inProgressMonth, metric: 'ยอดขาย (บาท)', declining: lastDecliningData.declining, note: lastDecliningData.note };
  if (key === 'decliningOrders') return lastDecliningData && { completeMonthKeys: lastDecliningData.completeMonthKeys, inProgressMonth: lastDecliningData.inProgressMonth, metric: 'จำนวนออเดอร์ (ไม่คิดมูลค่า)', declining: lastDecliningData.decliningOrders, note: lastDecliningData.note };
  if (!lastDashboardData) return null;
  switch (key) {
    case 'overview': return lastDashboardData.overview;
    case 'productGroups': return lastDashboardData.productGroups;
    case 'bestSellers': return (lastDashboardData.productGroups || []).slice(0, 10);
    case 'bestSellersByAd': return lastDashboardData.productQtyByAd;
    case 'chiliSize': return lastDashboardData.chiliSize;
    case 'purpose': return lastDashboardData.purpose;
    case 'loyaltySurvey': return lastDashboardData.loyaltySurvey;
    case 'lineFriends': return lastDashboardData.lineFriends;
    case 'byAd': return lastDashboardData.byAd;
    case 'adShare': return lastDashboardData.byAd;
    case 'timeSlots': return lastDashboardData.timeSlots;
    case 'campaigns': return lastDashboardData.campaigns;
  }
  return null;
}
function runAiAnalyze(key, btnEl) {
  var data = getReportDataFor_(key);
  if (!data) { alert('ยังไม่มีข้อมูลรายงานนี้ กรุณารอโหลดข้อมูลให้เสร็จก่อน'); return; }
  var dirEl = document.getElementById('ai-dir-' + key);
  var direction = dirEl ? dirEl.value.trim() : '';
  var panel = document.getElementById('ai-' + key);
  panel.classList.add('show');
  panel.classList.remove('collapsed'); aiCollapsedSet_('ai-' + key, false);
  panel.innerHTML = '<div class="ai-loading">🤖 กำลังวิเคราะห์ด้วย AI...</div>';
  btnEl.disabled = true;
  apiPost('aiAnalyze', { reportKey: key, reportTitle: REPORT_TITLES[key] || key, reportData: JSON.stringify(data), dateFrom: STATE.dateFrom, dateTo: STATE.dateTo, direction: direction })
    .then(function (r) {
      btnEl.disabled = false;
      if (r && r.success) { renderAiPanel('ai-' + key, r.analysis); saveAiResult_(key, r.analysis, direction); }
      else panel.innerHTML = '<div class="error-note">วิเคราะห์ไม่สำเร็จ: ' + escHtml(r ? r.error : '') + '</div>';
    })
    .catch(function (e) { btnEl.disabled = false; panel.innerHTML = '<div class="error-note">เรียก AI ไม่สำเร็จ: ' + escHtml(e.message) + '</div>'; });
}
function openOverallAI() {
  document.getElementById('overallAiModal').classList.add('show');
  var modalBody = document.getElementById('overallAiBody');
  if (isLoadingAll || !lastDashboardData || !lastTargetsData || !lastCustomersData || !lastSignupsData || !lastMembersGenData || !lastProvinceData || !lastDecliningData) {
    modalBody.innerHTML = '<div class="error-note">ข้อมูลบางรายงานยังโหลดไม่เสร็จ (รายงานจะโหลดเรียงกันทีละหัวข้อ) กรุณารอสักครู่จนทุกรายงานขึ้นข้อมูลครบ แล้วกด "วิเคราะห์ภาพรวม" ใหม่อีกครั้ง — ไม่งั้น AI จะไม่เห็นข้อมูลของรายงานที่ยังโหลดไม่เสร็จ</div>';
    return;
  }
  modalBody.innerHTML = '<div class="ai-loading">🤖 กำลังวิเคราะห์ข้อมูลทั้งหมด... อาจใช้เวลาสักครู่</div>';
  var dirEl = document.getElementById('ai-dir-aiAll');
  var direction = dirEl ? dirEl.value.trim() : '';
  var bundle = {
    dateFrom: STATE.dateFrom, dateTo: STATE.dateTo,
    overview: lastDashboardData && lastDashboardData.overview,
    productGroups: lastDashboardData && (lastDashboardData.productGroups || []).slice(0, 20),
    byAd: lastDashboardData && lastDashboardData.byAd,
    timeSlots: lastDashboardData && lastDashboardData.timeSlots,
    campaigns: lastDashboardData && lastDashboardData.campaigns,
    targets: lastTargetsData,
    customers: lastCustomersData,
    signups: lastSignupsData,
    membersGen: lastMembersGenData,
    provinceRegion: lastProvinceData,
    decliningProducts: lastDecliningData
  };
  apiPost('aiAnalyzeAll', { bundle: JSON.stringify(bundle), dateFrom: STATE.dateFrom, dateTo: STATE.dateTo, direction: direction })
    .then(function (r) {
      var html = (r && r.success) ? buildAiHtml_(r.analysis) : '<div class="error-note">วิเคราะห์ไม่สำเร็จ: ' + escHtml(r ? r.error : '') + '</div>';
      modalBody.innerHTML = html;
      aiCollapsedSet_('ai-aiAll', false);
      setAiPanelHtml_('ai-aiAll', '🤖 ผลวิเคราะห์ภาพรวมจาก AI', html);
      document.getElementById('aiAll-body').innerHTML = '';
      if (r && r.success) saveAiResult_('aiAll', r.analysis, direction);
    })
    .catch(function (e) {
      var html = '<div class="error-note">เรียก AI ไม่สำเร็จ: ' + escHtml(e.message) + '</div>';
      modalBody.innerHTML = html;
    });
}
// แตะพื้นที่มืดรอบกล่อง = ปิดกล่อง (ทุกกล่อง .mo) · กด Esc ก็ปิดได้
document.addEventListener('click', function (e) { if (e.target && e.target.classList && e.target.classList.contains('mo') && e.target.classList.contains('show')) e.target.classList.remove('show'); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') Array.prototype.forEach.call(document.querySelectorAll('.mo.show'), function (m) { m.classList.remove('show'); }); });
function closeOverallAI() { document.getElementById('overallAiModal').classList.remove('show'); }

// ==================== Keyword group manager ====================

function openKeywordManager(ctx) {
  document.getElementById('keywordModal').classList.add('show');
  switchKeywordContext(ctx || 'product');
}
function closeKeywordManager() { document.getElementById('keywordModal').classList.remove('show'); }
function switchKeywordContext(ctx) {
  kwState.context = ctx;
  document.querySelectorAll('.kw-tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-ctx') === ctx); });
  loadKeywordGroups();
}
function loadKeywordGroups() {
  document.getElementById('kwGroupsList').innerHTML = '<div class="empty-note">กำลังโหลด...</div>';
  document.getElementById('kwRawList').innerHTML = '';
  document.getElementById('kwSaveStatus').textContent = '';
  apiGet('getKeywordGroups', { context: kwState.context, dateFrom: STATE.dateFrom, dateTo: STATE.dateTo })
    .then(function (r) {
      if (!r || !r.success) { document.getElementById('kwGroupsList').innerHTML = '<div class="error-note">โหลดไม่สำเร็จ: ' + escHtml(r ? r.error : '') + '</div>'; return; }
      kwState.groups = r.groups || [];
      kwState.rawList = r.rawProductNames || [];
      renderKeywordGroups();
      renderKeywordRawList();
    })
    .catch(function (e) { document.getElementById('kwGroupsList').innerHTML = '<div class="error-note">' + escHtml(e.message) + '</div>'; });
}
function matchGroupClient_(g, name) { return (g.keywords || []).some(function (k) { return k && String(name).indexOf(k) !== -1; }); }
function renderKeywordGroups() {
  var wrap = document.getElementById('kwGroupsList');
  if (!kwState.groups.length) { wrap.innerHTML = '<div class="empty-note">ยังไม่มีกลุ่ม กด "+ เพิ่มกลุ่มใหม่" เพื่อเริ่มต้น</div>'; return; }
  wrap.innerHTML = kwState.groups.map(function (g, idx) {
    var count = kwState.rawList.filter(function (r) { return matchGroupClient_(g, r.name); }).length;
    return '<div class="kw-group-row">'
      + '<input class="gname" data-idx="' + idx + '" value="' + escAttr(g.name) + '" placeholder="ชื่อกลุ่ม">'
      + '<textarea class="gkw" data-idx="' + idx + '" placeholder="keyword1, keyword2, ...">' + escHtml((g.keywords || []).join(', ')) + '</textarea>'
      + '<div class="row-actions"><span class="preview-count">จับคู่ได้ ' + count + ' รายการ</span><button class="kw-del-btn" data-idx="' + idx + '">ลบกลุ่ม</button></div>'
      + '</div>';
  }).join('');
  wrap.querySelectorAll('.gname').forEach(function (inp) { inp.addEventListener('input', function () { kwState.groups[+this.dataset.idx].name = this.value; }); });
  wrap.querySelectorAll('.gkw').forEach(function (ta) {
    ta.addEventListener('input', function () { kwState.groups[+this.dataset.idx].keywords = this.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean); });
  });
  wrap.querySelectorAll('.kw-del-btn').forEach(function (btn) { btn.addEventListener('click', function () { removeKeywordGroup(+this.dataset.idx); }); });
}
function addKeywordGroup() { kwState.groups.push({ name: 'กลุ่มใหม่', keywords: [] }); renderKeywordGroups(); }
function removeKeywordGroup(idx) { kwState.groups.splice(idx, 1); renderKeywordGroups(); }
function renderKeywordRawList() {
  var q = (document.getElementById('kwSearch').value || '').trim().toLowerCase();
  var list = kwState.rawList.filter(function (r) { return !q || r.name.toLowerCase().indexOf(q) !== -1; });
  var wrap = document.getElementById('kwRawList');
  if (!list.length) { wrap.innerHTML = '<div class="empty-note">ไม่พบสินค้าในช่วงวันที่นี้</div>'; return; }
  var optionsHtml = '<option value="__new__">+ สร้างกลุ่มใหม่จากชื่อนี้</option>' + kwState.groups.map(function (g, idx) { return '<option value="' + idx + '">' + escAttr(g.name) + '</option>'; }).join('');
  wrap.innerHTML = list.map(function (r, i) {
    var matched = r.matchedGroup;
    return '<div class="kw-raw-item">'
      + '<div class="nm" title="' + escAttr(r.name) + '">' + escHtml(r.name) + '</div>'
      + '<div class="amt">' + fmtMoney(r.amount) + '</div>'
      + (matched ? '<span class="tag tag-grouped">' + escHtml(matched) + '</span>' : '<span class="tag tag-ungrouped">ยังไม่จัดกลุ่ม</span>')
      + '<select class="kw-target-select" id="kwtsel_' + i + '">' + optionsHtml + '</select>'
      + '<button class="kw-quickadd" data-i="' + i + '" data-name="' + escAttr(r.name) + '">ใช้</button>'
      + '</div>';
  }).join('');
  wrap.querySelectorAll('.kw-quickadd').forEach(function (btn) { btn.addEventListener('click', function () { quickAddKeyword(+this.dataset.i, this.dataset.name); }); });
}
function quickAddKeyword(i, name) {
  var sel = document.getElementById('kwtsel_' + i);
  var val = sel.value;
  if (val === '__new__') {
    kwState.groups.push({ name: name, keywords: [name] });
  } else {
    var g = kwState.groups[+val];
    if (g.keywords.indexOf(name) === -1) g.keywords.push(name);
  }
  renderKeywordGroups();
  renderKeywordRawList();
}
function saveKeywordGroups() {
  var btn = document.getElementById('kwSaveBtn');
  var status = document.getElementById('kwSaveStatus');
  btn.disabled = true; status.textContent = 'กำลังบันทึก...';
  var groups = kwState.groups.filter(function (g) { return g.name && g.name.trim(); });
  apiPost('saveKeywordGroups', { context: kwState.context, groups: JSON.stringify(groups) })
    .then(function (r) {
      btn.disabled = false;
      if (r && r.success) { status.textContent = '✅ บันทึกแล้ว (' + r.saved + ' กลุ่ม) — กด "แสดงผล" ที่ช่วงวันที่ด้านบนเพื่อให้รายงานอัปเดต'; }
      else { status.textContent = '❌ บันทึกไม่สำเร็จ: ' + (r ? r.error : ''); }
    })
    .catch(function (e) { btn.disabled = false; status.textContent = '❌ ' + e.message; });
}

// ==================== Init ====================

document.addEventListener('DOMContentLoaded', function () {
  if (isApiNotConfigured_()) {
    var hint = document.querySelector('.login-hint');
    if (hint) hint.innerHTML = '⚠️ ยังไม่ได้ตั้งค่า API_URL ในไฟล์ dashboard.js — กรุณาดูวิธีตั้งค่าในเอกสารที่แนบมากับไฟล์ DashboardApi.gs ก่อนใช้งาน';
  }
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
  document.getElementById('loginEyeBtn').addEventListener('click', toggleLoginPasswordVisibility);
  document.querySelectorAll('.preset-btn[data-preset]').forEach(function (btn) { btn.addEventListener('click', function () { setPreset(btn.getAttribute('data-preset')); }); });
  document.querySelectorAll('.ai-btn').forEach(function (btn) {
    var key = btn.getAttribute('data-report');
    var group = document.createElement('div');
    group.className = 'ai-btn-group';
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'ai-direction-input';
    input.id = 'ai-dir-' + key;
    input.placeholder = 'บอกทิศทางที่ต้องการให้ AI เน้น (ไม่ใส่ก็ได้)';
    btn.parentNode.insertBefore(group, btn);
    group.appendChild(input);
    group.appendChild(btn);
    btn.addEventListener('click', function () { runAiAnalyze(key, btn); });
  });
  restoreAiPanels_();

  if (initExecEmbed_()) return;
  var savedPw = null;
  try { savedPw = sessionStorage.getItem('emocha.dashboard.password'); } catch (e) {}
  if (savedPw && !isApiNotConfigured_()) {
    STATE.password = savedPw;
    apiGet('verifyPassword', {}).then(function (r) { if (r && r.success) enterApp(); }).catch(function () {});
  }
});


// ==================== เปิดในกรอบของ Dashboard ผู้บริหาร (em-o-cha.github.io/Department) ====================
// หน้าแม่ส่งตั๋วผู้บริหารมาทาง postMessage (ไม่ใส่ในลิงก์) · หน้านี้ส่งความสูงกลับไปให้กรอบปรับขนาดตาม
function initExecEmbed_() {
  // ?embed=dept = เปิดในการ์ดฝ่ายขาย (ตั๋วการ์ดฝ่ายขาย แยกจากผู้บริหาร) · ?embed=exec = หน้าผู้บริหาร · หน้าตาเหมือนกัน
  var m = /[?&]embed=(exec|dept)\b/.exec(location.search);
  if (window.parent === window || !m) return false;
  var viaDept = m[1] === 'dept';
  document.documentElement.classList.add('embed-exec');
  var origin = location.origin, entered = false;
  showLoginErr('');
  document.getElementById('loginErr').textContent = viaDept ? 'กำลังเชื่อมต่อจากการ์ดฝ่ายขาย…' : 'กำลังเชื่อมต่อจากระบบผู้บริหาร…';
  window.addEventListener('message', function (ev) {
    if (ev.source === window.parent && ev.origin === origin && ev.data && ev.data.type === 'emb-view') {
      document.documentElement.style.setProperty('--embTop', (Number(ev.data.top) || 0) + 'px'); return;
    }
    if (ev.source !== window.parent || ev.origin !== origin || !ev.data || ev.data.type !== (viaDept ? 'dept-token' : 'exec-token')) return;
    if (viaDept) STATE.deptToken = String(ev.data.token || ''); else STATE.execToken = String(ev.data.token || '');
    if (entered) return;   // ส่งตั๋วซ้ำหลังตรวจแล้วยังใช้ได้ = ใช้ต่อ ไม่ต้องเริ่มใหม่
    apiGet('verifyPassword', {}).then(function (r) {
      if (r && r.success) { entered = true; document.getElementById('loginErr').textContent = ''; enterApp(); }
      else document.getElementById('loginErr').textContent = (r && r.error) || 'เชื่อมต่อไม่สำเร็จ';
    }).catch(function (e) { document.getElementById('loginErr').textContent = 'เชื่อมต่อไม่สำเร็จ: ' + e.message; });
  });
  var lastH = 0, sendH = function () {
    var h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    if (Math.abs(h - lastH) > 4) { lastH = h; window.parent.postMessage({ type: 'meeting-height', h: h }, origin); }
  };
  if (window.ResizeObserver) new ResizeObserver(sendH).observe(document.body); else setInterval(sendH, 800);
  window.parent.postMessage({ type: 'meeting-ready' }, origin);
  return true;
}
