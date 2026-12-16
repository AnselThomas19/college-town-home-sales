/* College-Town Home Sales: analysis and interactivity.
   Every number on the page is computed here from data/college_town_home_sales.csv. */
(function () {
  'use strict';

  // ---------- Constants ----------
  var PMIN = 10000, PMAX = 5000000;           // price scope rule
  var MILES_MAX = 15.5;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SHORT = {
    'Purdue University': 'Purdue',
    'The Pennsylvania State University': 'Penn State',
    'The University of Iowa': 'Iowa',
    'The University of North Carolina at Chapel Hill': 'UNC Chapel Hill',
    'University of California, Davis': 'UC Davis',
    'University of Florida': 'Florida',
    'University of Georgia': 'Georgia',
    'University of Illinois Urbana-Champaign': 'Illinois',
    'University of Michigan': 'Michigan',
    'University of Virginia': 'Virginia',
    'University of Wisconsin-Madison': 'Wisconsin'
  };
  var short = function (u) { return SHORT[u] || u; };

  // ---------- State ----------
  var DEFAULTS = {
    campus: '', city: '', year: '', beds: '',
    pmin: PMIN, pmax: PMAX, mmin: 0, mmax: MILES_MAX,
    garage: '', basement: '', fireplace: '',
    cmode: 'city', ca: 'Champaign, IL', cb: 'Madison, WI',
    sort: 'sales', dir: 'desc',
    q7: 3, q8min: 200000, q8max: 400000, q9c: 'Champaign, IL', q9y: 2025,
    q10u: 'University of Illinois Urbana-Champaign', q10b: 400000, q10beds: 3
  };
  var NUMERIC = { pmin: 1, pmax: 1, mmin: 1, mmax: 1, q7: 1, q8min: 1, q8max: 1, q9y: 1, q10b: 1, q10beds: 1 };
  var S = Object.assign({}, DEFAULTS);
  var ROWS = [], VALID = [], CITIES = [], UNIS = [], YEARS = [], CITY_UNI = {}, CITY_POS = {};
  var charts = {};
  var map = null, tiles = null, markers = {};

  // ---------- Helpers ----------
  function $(id) { return document.getElementById(id); }
  function median(arr) {
    var n = arr.length; if (!n) return null;
    var s = Float64Array.from(arr).sort();
    var h = n >> 1;
    return n % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  }
  function mean(arr) { if (!arr.length) return null; var t = 0; for (var i = 0; i < arr.length; i++) t += arr[i]; return t / arr.length; }
  function money(v) { return v == null || isNaN(v) ? '–' : '$' + Math.round(v).toLocaleString('en-US'); }
  function moneyK(v) {
    if (v == null) return '';
    if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    return '$' + Math.round(v / 1000).toLocaleString('en-US') + 'K';
  }
  function n0(v) { return v == null ? '–' : Math.round(v).toLocaleString('en-US'); }
  function d1(v) { return v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function pct(v, sign) { if (v == null || isNaN(v)) return '–'; var s = d1(v) + '%'; return sign && v > 0 ? '+' + s : s; }
  function days(v) { return v == null ? '–' : d1(v) + (Math.abs(v - 1) < 1e-9 ? ' day' : ' days'); }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function listJoin(a) { if (a.length <= 1) return a.join(''); if (a.length === 2) return a[0] + ' and ' + a[1]; return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function b(s) { return '<strong>' + esc(s) + '</strong>'; }
  function groupBy(rows, key) {
    var m = new Map();
    for (var i = 0; i < rows.length; i++) { var k = rows[i][key]; var a = m.get(k); if (!a) { a = []; m.set(k, a); } a.push(rows[i]); }
    return m;
  }
  function pluck(rows, f) { var out = []; for (var i = 0; i < rows.length; i++) { var v = rows[i][f]; if (v != null) out.push(v); } return out; }
  function dayNum(s) { if (!s) return null; var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function flag(v) { return v === '' || v == null ? null : +v; }
  function num(v) { return v === '' || v == null ? null : +v; }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function isPhone() { return window.matchMedia('(max-width: 600px)').matches; }
  function readNum(el, fallback) { var v = parseFloat(el.value); return isNaN(v) ? fallback : v; }

  // ---------- Theme ----------
  function T() {
    return {
      accent: css('--accent'), primary: css('--primary'), muted: css('--muted'), neg: css('--neg'),
      text: css('--text'), text2: css('--text-2'), grid: css('--grid'), surface: css('--surface'), border: css('--border')
    };
  }
  function setChartDefaults() {
    var t = T();
    Chart.defaults.font.family = css('--font-body') || 'Inter, sans-serif';
    Chart.defaults.font.size = isPhone() ? 11 : 12;
    Chart.defaults.color = t.text2;
    Chart.defaults.borderColor = t.grid;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation.duration = 300;
    var tt = Chart.defaults.plugins.tooltip;
    tt.backgroundColor = t.surface; tt.titleColor = t.text; tt.bodyColor = t.text;
    tt.borderColor = t.border; tt.borderWidth = 1; tt.padding = 10; tt.cornerRadius = 8;
    tt.titleFont = { weight: '600' }; tt.boxPadding = 4; tt.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.boxWidth = 8;
    Chart.defaults.plugins.title.display = true;
    Chart.defaults.plugins.title.align = 'start';
    Chart.defaults.plugins.title.color = t.text;
    Chart.defaults.plugins.title.font = { size: isPhone() ? 13 : 15, weight: '600', family: css('--font-body') };
    Chart.defaults.plugins.title.padding = { top: 0, bottom: 12 };
    Chart.defaults.plugins.datalabels = Chart.defaults.plugins.datalabels || {};
    Chart.defaults.plugins.datalabels.color = t.text;
    Chart.defaults.plugins.datalabels.font = { weight: '600', size: isPhone() ? 10 : 11 };
  }
  function axisTitle(text) { return { display: true, text: text, color: T().text2, font: { weight: '600' } }; }

  function draw(id, cfg) {
    if (charts[id]) charts[id].destroy();
    var el = $(id); if (!el) return null;
    charts[id] = new Chart(el, cfg);
    return charts[id];
  }

  // Horizontal bar chart used by several questions
  function hbar(id, opts) {
    var t = T();
    return draw(id, {
      type: 'bar',
      data: { labels: opts.labels, datasets: [{ label: opts.series, data: opts.values, backgroundColor: opts.colors, borderRadius: 4, barPercentage: .8, categoryPercentage: .85 }] },
      plugins: [ChartDataLabels],
      options: {
        indexAxis: 'y',
        layout: { padding: { right: opts.padRight || 64 } },
        plugins: {
          title: { text: opts.title },
          legend: { display: false },
          tooltip: { callbacks: { label: opts.tip } },
          datalabels: { anchor: 'end', align: 'end', offset: 4, clamp: true, formatter: opts.label, color: t.text }
        },
        scales: {
          x: { beginAtZero: true, title: axisTitle(opts.xTitle), ticks: { callback: opts.tick }, grid: { color: t.grid } },
          y: { title: axisTitle(opts.yTitle), grid: { display: false }, ticks: { autoSkip: false, color: t.text } }
        }
      }
    });
  }

  // ---------- Load ----------
  function load() {
    Papa.parse('data/college_town_home_sales.csv', {
      download: true, header: true, skipEmptyLines: true, dynamicTyping: false,
      complete: function (res) {
        try { prepare(res.data); init(); }
        catch (e) { console.error(e); $('loading').querySelector('p').textContent = 'Sorry, the data could not be processed. Please reload the page.'; }
      },
      error: function () { $('loading').querySelector('p').textContent = 'Sorry, the data could not be loaded. Please reload the page.'; }
    });
  }

  function prepare(data) {
    ROWS = data.map(function (r) {
      var ld = dayNum(r.list_date), cd = dayNum(r.contract_date);
      var price = +r.sale_price;
      var sqft = num(r.living_area_sqft);
      return {
        id: r.listing_id,
        city: r.city + ', ' + r.state,
        uni: r.university,
        lat: +r.latitude, lon: +r.longitude,
        miles: +r.miles_to_campus,
        price: price,
        valid: price >= PMIN && price <= PMAX,
        beds: +r.beds,
        sqft: sqft,
        psf: sqft && sqft > 0 ? price / sqft : null,
        dom: ld != null && cd != null ? cd - ld : null,
        hasList: ld != null, hasContract: cd != null,
        year: r.sale_date ? +r.sale_date.slice(0, 4) : null,
        month: r.sale_date ? +r.sale_date.slice(5, 7) : null,
        tax: num(r.tax_annual_amount),
        garage: flag(r.has_garage), basement: flag(r.has_basement), fireplace: flag(r.has_fireplace)
      };
    });
    VALID = ROWS.filter(function (r) { return r.valid; });
    var cs = new Set(), us = new Set(), ys = new Set();
    ROWS.forEach(function (r) { cs.add(r.city); us.add(r.uni); if (r.year) ys.add(r.year); CITY_UNI[r.city] = r.uni; });
    CITIES = Array.from(cs).sort();
    UNIS = Array.from(us).sort(function (a, b) { return short(a).localeCompare(short(b)); });
    YEARS = Array.from(ys).sort();
    groupBy(ROWS, 'city').forEach(function (rows, c) { CITY_POS[c] = [median(pluck(rows, 'lat')), median(pluck(rows, 'lon')), rows.length]; });
  }

  // ---------- URL state ----------
  function readURL() {
    var p = new URLSearchParams(location.search);
    Object.keys(DEFAULTS).forEach(function (k) {
      if (!p.has(k)) return;
      var v = p.get(k);
      if (NUMERIC[k]) { var n = parseFloat(v); if (!isNaN(n)) S[k] = n; }
      else S[k] = v;
    });
    if (S.campus && UNIS.indexOf(S.campus) < 0) S.campus = '';
    if (S.city && CITIES.indexOf(S.city) < 0) S.city = '';
  }
  function writeURL() {
    var p = new URLSearchParams();
    Object.keys(DEFAULTS).forEach(function (k) { if (String(S[k]) !== String(DEFAULTS[k])) p.set(k, S[k]); });
    var q = p.toString();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }

  // ---------- Controls ----------
  function opt(sel, value, text) { var o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o); }
  function fillCityOptions() {
    var sel = $('fCity'), keep = S.city;
    sel.innerHTML = '';
    opt(sel, '', S.campus ? 'All cities in ' + short(S.campus) : 'All cities');
    CITIES.filter(function (c) { return !S.campus || CITY_UNI[c] === S.campus; }).forEach(function (c) { opt(sel, c, c); });
    if (S.campus && keep && CITY_UNI[keep] !== S.campus) S.city = '';
    sel.value = S.city;
  }
  function fillCompareOptions() {
    var list = S.cmode === 'city' ? CITIES : UNIS;
    ['cmpA', 'cmpB'].forEach(function (id) {
      var sel = $(id); sel.innerHTML = '';
      list.forEach(function (v) { opt(sel, v, S.cmode === 'city' ? v : short(v)); });
    });
    if (list.indexOf(S.ca) < 0) S.ca = list[0];
    if (list.indexOf(S.cb) < 0) S.cb = list[1];
    $('cmpA').value = S.ca; $('cmpB').value = S.cb;
    document.querySelectorAll('.seg button').forEach(function (btn) { btn.setAttribute('aria-checked', btn.dataset.mode === S.cmode ? 'true' : 'false'); });
  }

  function syncControls() {
    $('fCampus').value = S.campus;
    fillCityOptions();
    $('fYear').value = S.year ? String(S.year) : '';
    $('fBeds').value = S.beds ? String(S.beds) : '';
    $('fPmin').value = S.pmin; $('fPmax').value = S.pmax;
    $('fGarage').value = S.garage; $('fBasement').value = S.basement; $('fFireplace').value = S.fireplace;
    syncMiles();
    fillCompareOptions();
    $('q7Beds').value = String(S.q7);
    $('q8Min').value = S.q8min; $('q8Max').value = S.q8max;
    $('q9City').value = S.q9c; $('q9Year').value = String(S.q9y);
    $('q10Uni').value = S.q10u; $('q10Budget').value = S.q10b; $('q10Beds').value = S.q10beds;
  }
  function syncMiles() {
    $('mLo').value = S.mmin; $('mHi').value = S.mmax;
    $('mMin').value = S.mmin; $('mMax').value = S.mmax;
    var lo = S.mmin / MILES_MAX * 100, hi = S.mmax / MILES_MAX * 100;
    $('mFill').style.left = lo + '%'; $('mFill').style.width = Math.max(0, hi - lo) + '%';
  }

  function buildControls() {
    UNIS.forEach(function (u) { opt($('fCampus'), u, short(u)); opt($('q10Uni'), u, short(u)); });
    YEARS.forEach(function (y) { opt($('fYear'), y, y); opt($('q9Year'), y, y); });
    CITIES.forEach(function (c) { opt($('q9City'), c, c); });
    var beds = Array.from(new Set(VALID.map(function (r) { return r.beds; }))).sort(function (a, b) { return a - b; });
    beds.forEach(function (n) { opt($('q7Beds'), n, n + (n === 1 ? ' bedroom' : ' bedrooms')); });

    function on(id, ev, fn) { $(id).addEventListener(ev, fn); }
    on('fCampus', 'change', function () { S.campus = this.value; if (S.city && CITY_UNI[S.city] !== S.campus) S.city = ''; fillCityOptions(); refreshExplore(); });
    on('fCity', 'change', function () { S.city = this.value; if (S.city) { S.campus = CITY_UNI[S.city]; $('fCampus').value = S.campus; fillCityOptions(); } refreshExplore(); });
    on('fYear', 'change', function () { S.year = this.value ? +this.value : ''; refreshExplore(); });
    on('fBeds', 'change', function () { S.beds = this.value ? +this.value : ''; refreshExplore(); });
    ['fGarage', 'fBasement', 'fFireplace'].forEach(function (id) {
      on(id, 'change', function () { S[id.slice(1).toLowerCase()] = this.value; refreshExplore(); });
    });
    function priceChange() {
      var lo = readNum($('fPmin'), PMIN), hi = readNum($('fPmax'), PMAX);
      S.pmin = Math.max(0, lo); S.pmax = Math.max(0, hi);
      refreshExplore();
    }
    on('fPmin', 'change', priceChange); on('fPmax', 'change', priceChange);

    // Range filter: slider and number inputs stay in sync
    function setMiles(lo, hi, from) {
      lo = Math.min(Math.max(0, lo), MILES_MAX); hi = Math.min(Math.max(0, hi), MILES_MAX);
      if (lo > hi) { if (from === 'lo') hi = lo; else lo = hi; }
      S.mmin = Math.round(lo * 10) / 10; S.mmax = Math.round(hi * 10) / 10;
      syncMiles();
    }
    on('mLo', 'input', function () { setMiles(+this.value, S.mmax, 'lo'); refreshExplore(); });
    on('mHi', 'input', function () { setMiles(S.mmin, +this.value, 'hi'); refreshExplore(); });
    on('mMin', 'change', function () { setMiles(readNum(this, 0), S.mmax, 'lo'); refreshExplore(); });
    on('mMax', 'change', function () { setMiles(S.mmin, readNum(this, MILES_MAX), 'hi'); refreshExplore(); });

    on('resetBtn', 'click', function () {
      ['campus', 'city', 'year', 'beds', 'pmin', 'pmax', 'mmin', 'mmax', 'garage', 'basement', 'fireplace'].forEach(function (k) { S[k] = DEFAULTS[k]; });
      syncControls(); refreshExplore();
    });
    on('copyBtn', 'click', function () {
      writeURL();
      var url = location.href;
      var done = function () { toast('Link copied. Anyone who opens it sees this view.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { fallbackCopy(url); done(); });
      else { fallbackCopy(url); done(); }
    });

    document.querySelectorAll('.seg button').forEach(function (btn) {
      btn.addEventListener('click', function () { S.cmode = btn.dataset.mode; S.ca = ''; S.cb = ''; fillCompareOptions(); renderCompare(); writeURL(); });
    });
    on('cmpA', 'change', function () { S.ca = this.value; renderCompare(); writeURL(); });
    on('cmpB', 'change', function () { S.cb = this.value; renderCompare(); writeURL(); });

    on('q7Beds', 'change', function () { S.q7 = +this.value; renderQ7(); writeURL(); });
    function q8() { S.q8min = readNum($('q8Min'), 0); S.q8max = readNum($('q8Max'), PMAX); renderQ8(); writeURL(); }
    on('q8Min', 'change', q8); on('q8Max', 'change', q8);
    on('q9City', 'change', function () { S.q9c = this.value; renderQ9(); writeURL(); });
    on('q9Year', 'change', function () { S.q9y = +this.value; renderQ9(); writeURL(); });
    function q10() { S.q10u = $('q10Uni').value; S.q10b = readNum($('q10Budget'), PMAX); S.q10beds = readNum($('q10Beds'), 0); renderQ10(); writeURL(); }
    on('q10Uni', 'change', q10); on('q10Budget', 'change', q10); on('q10Beds', 'change', q10);

    $('themeToggle').addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('cths-theme', next); } catch (e) {}
      updateThemeButton();
      renderAll();
      setTiles();
    });
    var resizeTimer = null, wasPhone = isPhone();
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (isPhone() !== wasPhone) { wasPhone = isPhone(); renderAll(); } }, 200);
    });
  }
  function updateThemeButton() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('themeToggle').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    $('themeToggle').setAttribute('title', dark ? 'Light mode' : 'Dark mode');
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta);
  }
  var toastTimer = null;
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600); }

  // ---------- Filtering ----------
  function featureOK(v, f) { if (!f) return true; if (f === 'u') return v == null; return v === +f; }
  function baseFilter(r) {
    if (!r.valid) return false;
    var lo = Math.max(PMIN, S.pmin), hi = Math.min(PMAX, S.pmax);
    if (r.price < lo || r.price > hi) return false;
    if (S.year && r.year !== S.year) return false;
    if (S.beds) { if (S.beds >= 6 ? r.beds < 6 : r.beds !== S.beds) return false; }
    if (r.miles < S.mmin || r.miles > S.mmax) return false;
    if (!featureOK(r.garage, S.garage) || !featureOK(r.basement, S.basement) || !featureOK(r.fireplace, S.fireplace)) return false;
    return true;
  }
  function filtered() {
    return VALID.filter(function (r) {
      if (S.campus && r.uni !== S.campus) return false;
      if (S.city && r.city !== S.city) return false;
      return baseFilter(r);
    });
  }

  // ---------- Explore section ----------
  function refreshExplore() {
    var rows = filtered();
    var none = rows.length === 0;
    $('exploreEmpty').hidden = !none;
    $('kSales').textContent = n0(rows.length);
    $('kMedian').textContent = none ? '–' : money(median(pluck(rows, 'price')));
    $('kPsf').textContent = none ? '–' : money(median(pluck(rows, 'psf')));
    var dm = median(pluck(rows, 'dom'));
    $('kDom').textContent = dm == null ? '–' : days(dm);
    var parts = [];
    if (S.city) parts.push(S.city); else if (S.campus) parts.push(short(S.campus) + ' campus area');
    if (S.year) parts.push(String(S.year));
    if (S.beds) parts.push(S.beds >= 6 ? '6+ bedrooms' : S.beds + (S.beds === 1 ? ' bedroom' : ' bedrooms'));
    $('filterSummary').textContent = 'Showing ' + n0(rows.length) + ' of ' + n0(VALID.length) + ' sales in the price scope' + (parts.length ? ': ' + parts.join(', ') : '') + '.';
    renderHist(rows);
    renderTable(rows);
    renderCompare();
    updateMap();
    writeURL();
  }

  function renderHist(rows) {
    var t = T(), step = 50000, maxB = 40, counts = new Array(maxB + 1).fill(0);
    rows.forEach(function (r) { var i = Math.min(maxB, Math.floor(r.price / step)); counts[i]++; });
    var labels = counts.map(function (_, i) { return i === maxB ? '$2M+' : moneyK(i * step); });
    var med = median(pluck(rows, 'price'));
    var medIdx = med == null ? -1 : Math.min(maxB, Math.floor(med / step));
    draw('cHist', {
      type: 'bar',
      data: { labels: labels, datasets: [{ label: 'Sales', data: counts, backgroundColor: counts.map(function (_, i) { return i === medIdx ? t.accent : t.primary; }), barPercentage: 1, categoryPercentage: .95 }] },
      options: {
        plugins: {
          title: { text: rows.length ? 'Sale prices (median ' + money(med) + ', bar in orange)' : 'No sales match the filters' },
          legend: { display: false },
          tooltip: { callbacks: { title: function (it) { var i = it[0].dataIndex; return i === maxB ? '$2,000,000 and up' : money(i * step) + ' to ' + money((i + 1) * step - 1); }, label: function (c) { return n0(c.raw) + ' sales'; } } }
        },
        scales: {
          x: { title: axisTitle('Sale price'), grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, autoSkipPadding: 12 } },
          y: { beginAtZero: true, title: axisTitle('Number of sales'), ticks: { precision: 0 } }
        }
      }
    });
  }

  // Sortable table
  var COLS = [
    { k: 'city', label: 'City', num: false },
    { k: 'uni', label: 'Campus area', num: false },
    { k: 'sales', label: 'Sales', num: true, f: n0 },
    { k: 'median', label: 'Median price', num: true, f: money },
    { k: 'mean', label: 'Mean price', num: true, f: money },
    { k: 'psf', label: 'Median $/sq ft', num: true, f: money },
    { k: 'dom', label: 'Median days on market', num: true, f: d1 }
  ];
  var ICON = {
    none: '<svg class="sort-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l4-4 4 4M8 14l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    asc: '<svg class="sort-icon active" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    desc: '<svg class="sort-icon active" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function renderTable(rows) {
    var thead = document.querySelector('#cityTable thead tr');
    thead.innerHTML = COLS.map(function (c) {
      var state = S.sort === c.k ? S.dir : 'none';
      var aria = state === 'asc' ? 'ascending' : state === 'desc' ? 'descending' : 'none';
      return '<th scope="col" class="' + (c.num ? 'num' : '') + '" aria-sort="' + aria + '"><button type="button" data-k="' + c.k + '">' + esc(c.label) + ICON[state] + '</button></th>';
    }).join('');
    thead.querySelectorAll('button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.dataset.k;
        if (S.sort === k) S.dir = S.dir === 'asc' ? 'desc' : 'asc';
        else { S.sort = k; S.dir = (k === 'city' || k === 'uni') ? 'asc' : 'desc'; }
        renderTable(filtered()); writeURL();
        var again = document.querySelector('#cityTable thead button[data-k="' + k + '"]'); if (again) again.focus();
      });
    });
    var data = [];
    groupBy(rows, 'city').forEach(function (rs, c) {
      data.push({ city: c, uni: short(CITY_UNI[c]), sales: rs.length, median: median(pluck(rs, 'price')), mean: mean(pluck(rs, 'price')), psf: median(pluck(rs, 'psf')), dom: median(pluck(rs, 'dom')) });
    });
    var dir = S.dir === 'asc' ? 1 : -1, k = S.sort;
    data.sort(function (a, b) {
      var x = a[k], y = b[k];
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
    });
    var tb = document.querySelector('#cityTable tbody');
    if (!data.length) { tb.innerHTML = '<tr><td colspan="7" class="empty-cell">No sales match these filters.</td></tr>'; return; }
    tb.innerHTML = data.map(function (d) {
      return '<tr>' + COLS.map(function (c) { var v = d[c.k]; return '<td class="' + (c.num ? 'num' : '') + '">' + esc(c.f ? c.f(v) : v) + '</td>'; }).join('') + '</tr>';
    }).join('');
  }

  // Side-by-side comparison
  function renderCompare() {
    var key = S.cmode === 'city' ? 'city' : 'uni';
    var pick = function (v) { return VALID.filter(function (r) { return r[key] === v && baseFilter(r); }); };
    var A = pick(S.ca), B = pick(S.cb);
    var nameA = S.cmode === 'city' ? S.ca : short(S.ca), nameB = S.cmode === 'city' ? S.cb : short(S.cb);
    var metrics = [
      ['Median sale price', function (rs) { return median(pluck(rs, 'price')); }, money, true],
      ['Number of sales', function (rs) { return rs.length; }, n0, true],
      ['Median price per sq ft', function (rs) { return median(pluck(rs, 'psf')); }, money, true],
      ['Median days on market', function (rs) { return median(pluck(rs, 'dom')); }, d1, false],
      ['Median miles to campus', function (rs) { return median(pluck(rs, 'miles')); }, d1, false],
      ['Median living area (sq ft)', function (rs) { return median(pluck(rs, 'sqft').filter(function (v) { return v > 0; })); }, n0, true]
    ];
    var html = '<div class="cg-h"></div><div class="cg-h">' + esc(nameA) + '</div><div class="cg-h">' + esc(nameB) + '</div>';
    metrics.forEach(function (m) {
      var a = A.length ? m[1](A) : null, bv = B.length ? m[1](B) : null;
      var hiA = a != null && bv != null && a > bv, hiB = a != null && bv != null && bv > a;
      html += '<div class="cg-l">' + m[0] + '</div><div class="cg-v' + (hiA ? ' hi' : '') + '">' + esc(a == null ? '–' : m[2](a)) + '</div><div class="cg-v' + (hiB ? ' hi' : '') + '">' + esc(bv == null ? '–' : m[2](bv)) + '</div>';
    });
    $('compareGrid').innerHTML = html;
  }

  // ---------- Map ----------
  function setTiles() {
    if (!map) return;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (tiles) map.removeLayer(tiles);
    tiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/' + (dark ? 'dark_all' : 'light_all') + '/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd', maxZoom: 18
    }).addTo(map);
    updateMap();
  }
  function initMap() {
    if (typeof L === 'undefined') { $('map').innerHTML = '<p class="empty">The map could not be loaded.</p>'; return; }
    map = L.map('map', { scrollWheelZoom: false, worldCopyJump: true });
    var pts = [];
    CITIES.forEach(function (c) {
      var p = CITY_POS[c]; pts.push([p[0], p[1]]);
      var m = L.circleMarker([p[0], p[1]], { radius: 6 + Math.sqrt(p[2]) / 6, weight: 2, fillOpacity: .75 }).addTo(map);
      m.bindTooltip('', { direction: 'top', offset: [0, -6] });
      m.on('click', function () {
        if (S.city === c) { S.city = ''; S.campus = ''; } else { S.city = c; S.campus = CITY_UNI[c]; }
        $('fCampus').value = S.campus; fillCityOptions(); refreshExplore();
      });
      m.on('keypress', function (e) { if (e.originalEvent.key === 'Enter') m.fire('click'); });
      markers[c] = m;
    });
    map.fitBounds(pts, { padding: [24, 24] });
    setTiles();
  }
  function updateMap() {
    if (!map) return;
    var t = T();
    var bycity = groupBy(VALID.filter(baseFilter), 'city');
    CITIES.forEach(function (c) {
      var m = markers[c], rs = bycity.get(c) || [];
      var sel = S.city === c, inCampus = !S.city && S.campus && CITY_UNI[c] === S.campus;
      var dim = (S.city && !sel) || (S.campus && !S.city && !inCampus);
      m.setStyle({ color: sel || inCampus ? t.accent : t.primary, fillColor: sel || inCampus ? t.accent : (dim ? t.muted : t.primary), fillOpacity: dim ? .45 : .8 });
      m.setTooltipContent('<strong>' + esc(c) + '</strong><br>' + short(CITY_UNI[c]) + ' campus area<br>' + n0(rs.length) + ' sales &middot; median ' + money(median(pluck(rs, 'price'))) + '<br><em>' + (sel ? 'Select again to clear' : 'Select to filter') + '</em>');
      if (sel) m.bringToFront();
    });
  }

  // ---------- Q1 to Q6 (full dataset) ----------
  function cityStats(rows, f, fn) {
    var out = [];
    groupBy(rows, 'city').forEach(function (rs, c) { out.push({ k: c, v: fn(pluck(rs, f)), n: rs.length }); });
    return out;
  }
  function winners(list, which) {
    var best = which === 'max' ? Math.max.apply(null, list.map(function (d) { return d.v; })) : Math.min.apply(null, list.map(function (d) { return d.v; }));
    return list.filter(function (d) { return Math.abs(d.v - best) < 1e-9; }).map(function (d) { return d.k; });
  }

  function renderQ1() {
    var t = T();
    var d = cityStats(VALID, 'price', median).sort(function (a, b) { return b.v - a.v; });
    var top = winners(d, 'max');
    $('a1').innerHTML = b(listJoin(top)) + ' has the highest median sale price, ' + b(money(d[0].v)) + ', from ' + n0(d[0].n) + ' sales. ' +
      d[1].k + ' is second at ' + money(d[1].v) + '. The lowest is ' + d[d.length - 1].k + ' at ' + money(d[d.length - 1].v) + '.';
    hbar('c1', {
      title: 'Median sale price by city', series: 'Median sale price',
      labels: d.map(function (x) { return x.k; }), values: d.map(function (x) { return x.v; }),
      colors: d.map(function (x) { return top.indexOf(x.k) >= 0 ? t.accent : t.muted; }),
      xTitle: 'Median sale price', yTitle: 'City', tick: moneyK, label: moneyK,
      tip: function (c) { return 'Median ' + money(c.raw) + ' (' + n0(d[c.dataIndex].n) + ' sales)'; }
    });
  }

  function renderQ2() {
    var t = T();
    var d = [];
    groupBy(ROWS, 'city').forEach(function (rs, c) { var p = pluck(rs, 'price'); var me = mean(p), md = median(p); d.push({ k: c, mean: me, med: md, gap: (me - md) / md * 100, max: Math.max.apply(null, p), n: p.length }); });
    d.sort(function (a, b) { return b.gap - a.gap; });
    var top = d.filter(function (x) { return Math.abs(x.gap - d[0].gap) < 1e-9; });
    var c0 = d[0];
    var rs0 = ROWS.filter(function (r) { return r.city === c0.k; });
    var big = rs0.reduce(function (m, r) { return r.price > m.price ? r : m; }, rs0[0]);
    var meanWithout = mean(rs0.filter(function (r) { return r !== big; }).map(function (r) { return r.price; }));
    var over5 = rs0.filter(function (r) { return r.price > PMAX; }).length;
    $('a2').innerHTML = b(listJoin(top.map(function (x) { return x.k; }))) + ' has the largest gap: its mean of ' + b(money(c0.mean)) + ' is ' + b(pct(c0.gap)) + ' above its median of ' + b(money(c0.med)) +
      '. ' + d[1].k + ' is next at ' + pct(d[1].gap) + '. The gap comes from a few extreme sales: ' + c0.k.split(',')[0] + ' has ' + over5 + ' sales above $5 million, led by a single ' + money(big.price) +
      ' sale. A median ignores them, but a mean does not; without that one sale, the mean drops to ' + money(meanWithout) + '.';
    draw('c2', {
      type: 'bar',
      data: {
        labels: d.map(function (x) { return x.k; }),
        datasets: [
          { label: 'Mean', data: d.map(function (x) { return x.mean; }), backgroundColor: d.map(function (x, i) { return i === 0 ? t.accent : t.primary; }), borderRadius: 3 },
          { label: 'Median', data: d.map(function (x) { return x.med; }), backgroundColor: t.muted, borderRadius: 3 }
        ]
      },
      plugins: [ChartDataLabels],
      options: {
        indexAxis: 'y',
        layout: { padding: { right: 56 } },
        plugins: {
          title: { text: 'Mean vs median sale price by city, all rows (sorted by gap)' },
          legend: { position: 'top', align: 'end' },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + money(c.raw); }, footer: function (it) { return 'Gap: ' + pct(d[it[0].dataIndex].gap, true); } } },
          datalabels: { display: function (c) { return c.datasetIndex === 0; }, anchor: 'end', align: 'end', offset: 4, formatter: function (v, c) { return pct(d[c.dataIndex].gap, true); } }
        },
        scales: {
          x: { beginAtZero: true, title: axisTitle('Sale price (labels show mean minus median, as % of median)'), ticks: { callback: moneyK } },
          y: { title: axisTitle('City'), grid: { display: false }, ticks: { autoSkip: false, color: t.text } }
        }
      }
    });
  }

  function rankMap(rows) {
    var d = cityStats(rows, 'price', mean).sort(function (a, b) { return b.v - a.v; });
    var r = {}; d.forEach(function (x, i) { var rank = i + 1; if (i > 0 && Math.abs(x.v - d[i - 1].v) < 1e-9) rank = r[d[i - 1].k].rank; r[x.k] = { rank: rank, v: x.v }; });
    return r;
  }
  function renderQ3() {
    var t = T();
    var all = rankMap(ROWS), val = rankMap(VALID);
    var changed = CITIES.filter(function (c) { return all[c].rank !== val[c].rank; })
      .sort(function (a, b) { return val[a].rank - val[b].rank; });
    var desc = changed.map(function (c) {
      var delta = all[c].rank - val[c].rank;
      return b(c) + ' ' + (delta > 0 ? 'rises ' : 'falls ') + Math.abs(delta) + (Math.abs(delta) === 1 ? ' place' : ' places') + ' (from ' + all[c].rank + ' to ' + val[c].rank + ')';
    });
    $('a3').innerHTML = (changed.length ? changed.length + ' cities change rank: ' + listJoin(desc) + '. ' : 'No city changes rank. ') +
      'Every other city keeps its rank. Athens falls because removing its sales above $5,000,000 cuts its mean from ' + money(all['Athens, GA'].v) + ' to ' + money(val['Athens, GA'].v) + '.';
    var datasets = CITIES.map(function (c) {
      var ch = changed.indexOf(c) >= 0;
      return { label: c, data: [all[c].rank, val[c].rank], borderColor: ch ? t.accent : t.muted, backgroundColor: ch ? t.accent : t.muted, borderWidth: ch ? 3 : 1.5, pointRadius: ch ? 5 : 3, order: ch ? 0 : 1 };
    });
    var phone = isPhone();
    draw('c3', {
      type: 'line',
      data: { labels: ['All rows', 'Valid prices only'], datasets: datasets },
      plugins: [ChartDataLabels],
      options: {
        layout: { padding: { left: phone ? 96 : 150, right: phone ? 96 : 150, top: 6 } },
        plugins: {
          title: { text: 'City rank by mean sale price (1 = highest)' },
          legend: { display: false },
          tooltip: { callbacks: { title: function (it) { return it[0].dataset.label; }, label: function (c) { var r = c.dataIndex === 0 ? all : val; return c.label + ': rank ' + c.raw + ', mean ' + money(r[c.dataset.label].v); } } },
          datalabels: {
            align: function (c) { return c.dataIndex === 0 ? 'left' : 'right'; },
            anchor: 'center', offset: 8, clip: false,
            color: function (c) { return changed.indexOf(c.dataset.label) >= 0 ? t.accent : t.text2; },
            font: function (c) { return { size: phone ? 9 : 11, weight: changed.indexOf(c.dataset.label) >= 0 ? '700' : '500' }; },
            formatter: function (v, c) { var name = phone ? c.dataset.label.split(',')[0] : c.dataset.label; return c.dataIndex === 0 ? v + '. ' + name : v + '. ' + name; }
          }
        },
        scales: {
          y: { reverse: true, min: 1, max: CITIES.length, ticks: { display: false }, grid: { display: false }, border: { display: false }, title: axisTitle('') },
          x: { offset: false, grid: { color: t.grid }, ticks: { color: t.text, font: { weight: '600' } } }
        }
      }
    });
  }

  function renderQ4() {
    var t = T();
    var d = [];
    groupBy(VALID, 'uni').forEach(function (rs, u) {
      var a = median(rs.filter(function (r) { return r.year === 2024; }).map(function (r) { return r.price; }));
      var c = median(rs.filter(function (r) { return r.year === 2025; }).map(function (r) { return r.price; }));
      d.push({ k: u, a: a, c: c, v: (c - a) / a * 100 });
    });
    d.sort(function (x, y) { return y.v - x.v; });
    var top = winners(d, 'max'), down = d.filter(function (x) { return x.v < 0; });
    $('a4').innerHTML = b(listJoin(top.map(short))) + ' had the largest increase, ' + b(pct(d[0].v, true)) + ' (' + money(d[0].a) + ' in 2024 to ' + money(d[0].c) + ' in 2025). ' +
      (down.length ? listJoin(down.map(function (x) { return b(short(x.k)) + ' (' + pct(x.v) + ', ' + money(x.a) + ' to ' + money(x.c) + ')'; })) + (down.length === 1 ? ' was the only campus area with a decrease.' : ' had decreases.') : 'No campus area had a decrease.') +
      ' All other campus areas rose by between ' + pct(Math.min.apply(null, d.filter(function (x) { return x.v >= 0 && top.indexOf(x.k) < 0; }).map(function (x) { return x.v; }))) + ' and ' + pct(Math.max.apply(null, d.filter(function (x) { return x.v >= 0 && top.indexOf(x.k) < 0; }).map(function (x) { return x.v; }))) + '.';
    draw('c4', {
      type: 'bar',
      data: { labels: d.map(function (x) { return short(x.k); }), datasets: [{ label: 'Change', data: d.map(function (x) { return x.v; }), backgroundColor: d.map(function (x) { return top.indexOf(x.k) >= 0 ? t.accent : x.v < 0 ? t.neg : t.muted; }), borderRadius: 4 }] },
      plugins: [ChartDataLabels],
      options: {
        indexAxis: 'y',
        layout: { padding: { right: 52, left: 8 } },
        plugins: {
          title: { text: 'Change in median sale price, 2024 to 2025' },
          legend: { display: false },
          tooltip: { callbacks: { title: function (it) { return d[it[0].dataIndex].k; }, label: function (c) { var x = d[c.dataIndex]; return [pct(x.v, true), '2024: ' + money(x.a), '2025: ' + money(x.c)]; } } },
          datalabels: { anchor: function (c) { return d[c.dataIndex].v < 0 ? 'start' : 'end'; }, align: function (c) { return d[c.dataIndex].v < 0 ? 'start' : 'end'; }, offset: 4, formatter: function (v) { return pct(v, true); } }
        },
        scales: {
          x: { title: axisTitle('Percent change in median sale price'), ticks: { callback: function (v) { return v + '%'; } }, suggestedMin: -6 },
          y: { title: axisTitle('Campus area'), grid: { display: false }, ticks: { color: t.text } }
        }
      }
    });
  }

  function renderQ5() {
    var t = T();
    var d = [];
    groupBy(VALID.filter(function (r) { return r.dom != null; }), 'uni').forEach(function (rs, u) { d.push({ k: u, v: median(pluck(rs, 'dom')), n: rs.length }); });
    d.sort(function (x, y) { return y.v - x.v || short(x.k).localeCompare(short(y.k)); });
    var slow = winners(d, 'max'), fast = winners(d, 'min');
    $('a5').innerHTML = 'The slowest campus area is ' + b(listJoin(slow.map(short))) + ', with a median of ' + b(days(d[0].v)) + ' from listing to contract. ' +
      (fast.length > 1 ? 'The fastest is a ' + fast.length + '-way tie: ' + b(listJoin(fast.map(short))) + ' all have a median of ' + b(days(d[d.length - 1].v)) + '.' : 'The fastest is ' + b(short(fast[0])) + ' at ' + b(days(d[d.length - 1].v)) + '.') +
      ' Medians use only the ' + n0(d.reduce(function (s, x) { return s + x.n; }, 0)) + ' valid-price sales with both a list date and a contract date.';
    hbar('c5', {
      title: 'Median days on market by campus area', series: 'Median days',
      labels: d.map(function (x) { return short(x.k); }), values: d.map(function (x) { return x.v; }),
      colors: d.map(function (x) { return slow.indexOf(x.k) >= 0 ? t.accent : fast.indexOf(x.k) >= 0 ? t.primary : t.muted; }),
      xTitle: 'Median days from listing to contract', yTitle: 'Campus area', tick: function (v) { return v; }, label: function (v) { return d1(v); }, padRight: 40,
      tip: function (c) { return days(c.raw) + ' (' + n0(d[c.dataIndex].n) + ' sales)'; }
    });
  }

  function renderQ6() {
    var t = T();
    var rows = VALID.filter(function (r) { return r.tax != null && r.tax > 0 && r.tax < 0.1 * r.price; });
    var d = [];
    groupBy(rows, 'uni').forEach(function (rs, u) { var tx = 0, p = 0; rs.forEach(function (r) { tx += r.tax; p += r.price; }); d.push({ k: u, v: tx / p * 100, tx: tx, p: p, n: rs.length }); });
    d.sort(function (x, y) { return y.v - x.v; });
    var hi = winners(d, 'max'), lo = winners(d, 'min');
    $('a6').innerHTML = b(listJoin(hi.map(short))) + ' has the highest tax burden: total annual property tax equals ' + b(d[0].v.toFixed(2) + '%') + ' of total sale price (' + money(d[0].tx) + ' in tax on ' + money(d[0].p) + ' of sales). ' +
      b(listJoin(lo.map(short))) + ' has the lowest at ' + b(d[d.length - 1].v.toFixed(2) + '%') + '. Uses ' + n0(rows.length) + ' sales with a valid price and a tax amount above $0 and below 10% of the price.';
    draw('c6', {
      type: 'bar',
      data: { labels: d.map(function (x) { return short(x.k); }), datasets: [{ label: 'Tax as % of price', data: d.map(function (x) { return x.v; }), backgroundColor: d.map(function (x) { return hi.indexOf(x.k) >= 0 ? t.accent : lo.indexOf(x.k) >= 0 ? t.primary : t.muted; }), borderRadius: 4 }] },
      plugins: [ChartDataLabels],
      options: {
        layout: { padding: { top: 20 } },
        plugins: {
          title: { text: 'Total annual property tax as a percent of total sale price' },
          legend: { display: false },
          tooltip: { callbacks: { title: function (it) { return d[it[0].dataIndex].k; }, label: function (c) { var x = d[c.dataIndex]; return [x.v.toFixed(2) + '% of sale price', money(x.tx) + ' tax / ' + money(x.p) + ' sales', n0(x.n) + ' sales']; } } },
          datalabels: { anchor: 'end', align: 'end', offset: 2, formatter: function (v) { return v.toFixed(isPhone() ? 1 : 2) + '%'; } }
        },
        scales: {
          x: { title: axisTitle('Campus area'), grid: { display: false }, ticks: { color: t.text, autoSkip: false, maxRotation: 50, minRotation: 0 } },
          y: { beginAtZero: true, title: axisTitle('Tax as % of sale price'), ticks: { callback: function (v) { return v.toFixed(1) + '%'; } } }
        }
      }
    });
  }

  // ---------- Q7 to Q10 (interactive) ----------
  function emptyChart(id, title) {
    draw(id, { type: 'bar', data: { labels: [], datasets: [] }, options: { plugins: { title: { text: title }, legend: { display: false } }, scales: { x: { display: false }, y: { display: false } } } });
  }

  function renderQ7() {
    var t = T();
    var rows = VALID.filter(function (r) { return r.beds === S.q7; });
    var d = cityStats(rows, 'price', median).sort(function (a, b) { return a.v - b.v || a.k.localeCompare(b.k); });
    var bedTxt = S.q7 + (S.q7 === 1 ? ' bedroom' : ' bedrooms');
    if (!d.length) { $('a7').innerHTML = 'No sales in the price scope have exactly ' + bedTxt + '. Choose another number.'; emptyChart('c7', 'No sales with exactly ' + bedTxt); return; }
    var low = winners(d, 'min');
    var missing = CITIES.filter(function (c) { return !d.some(function (x) { return x.k === c; }); });
    $('a7').innerHTML = 'For homes with exactly ' + bedTxt + ', ' + b(listJoin(low)) + (low.length > 1 ? ' tie for' : ' has') + ' the lowest median sale price, ' + b(money(d[0].v)) + ' (' + n0(d[0].n) + ' sales). ' +
      d.length + ' cities have sales with ' + bedTxt + ' (' + n0(rows.length) + ' in all). Each bar shows the median price and the number of sales.' + (d.length > 1 ? ' The highest median is ' + d[d.length - 1].k + ' at ' + money(d[d.length - 1].v) + '.' : '') +
      (missing.length ? ' No sales: ' + missing.join('; ') + '.' : '');
    hbar('c7', {
      title: 'Median sale price by city, homes with exactly ' + bedTxt, series: 'Median sale price',
      labels: d.map(function (x) { return x.k; }), values: d.map(function (x) { return x.v; }),
      colors: d.map(function (x) { return low.indexOf(x.k) >= 0 ? t.accent : t.muted; }),
      xTitle: 'Median sale price', yTitle: 'City', tick: moneyK, padRight: 104,
      label: function (v, c) { return moneyK(v) + ' · ' + n0(d[c.dataIndex].n); },
      tip: function (c) { return 'Median ' + money(c.raw) + ' · ' + n0(d[c.dataIndex].n) + ' sales'; }
    });
  }

  function renderQ8() {
    var t = T();
    var lo = Math.max(PMIN, S.q8min), hi = Math.min(PMAX, S.q8max);
    var range = money(S.q8min) + ' to ' + money(S.q8max);
    var rows = VALID.filter(function (r) { return r.dom != null && r.price >= lo && r.price <= hi; });
    var d = cityStats(rows, 'dom', median).sort(function (a, b) { return a.v - b.v || a.k.localeCompare(b.k); });
    var note = (S.q8max > PMAX || S.q8min < PMIN) ? ' The price rule still applies, so only sales from ' + money(lo) + ' to ' + money(hi) + ' count.' : '';
    if (!d.length || lo > hi) { $('a8').innerHTML = 'No sales with both dates fall in ' + range + '. Try a wider range.' + note; emptyChart('c8', 'No sales in this price range'); return; }
    var fast = winners(d, 'min');
    $('a8').innerHTML = 'For sales from ' + b(range) + ', ' + b(listJoin(fast)) + (fast.length > 1 ? ' tie for' : ' has') + ' the shortest median days on market, ' + b(days(d[0].v)) +
      (fast.length > 1 ? ' (' + fast.map(function (c) { return c + ': ' + n0(d.filter(function (x) { return x.k === c; })[0].n) + ' sales'; }).join('; ') + ')' : ' (' + n0(d[0].n) + ' sales)') +
      '. ' + n0(rows.length) + ' sales with both a list and contract date are used across ' + d.length + ' cities. The slowest is ' + d[d.length - 1].k + ' at ' + days(d[d.length - 1].v) + '.' + note;
    hbar('c8', {
      title: 'Median days on market by city, sales from ' + range, series: 'Median days',
      labels: d.map(function (x) { return x.k; }), values: d.map(function (x) { return x.v; }),
      colors: d.map(function (x) { return fast.indexOf(x.k) >= 0 ? t.accent : t.muted; }),
      xTitle: 'Median days from listing to contract', yTitle: 'City', tick: function (v) { return v; }, padRight: 92,
      label: function (v, c) { return d1(v) + ' · n=' + n0(d[c.dataIndex].n); },
      tip: function (c) { return days(c.raw) + ' · ' + n0(d[c.dataIndex].n) + ' sales'; }
    });
  }

  function renderQ9() {
    var t = T();
    var rows = ROWS.filter(function (r) { return r.city === S.q9c && r.year === S.q9y && r.month; });
    var counts = new Array(12).fill(0);
    rows.forEach(function (r) { counts[r.month - 1]++; });
    if (!rows.length) { $('a9').innerHTML = 'No sales were recorded in ' + esc(S.q9c) + ' in ' + S.q9y + '.'; emptyChart('c9', 'No sales recorded'); return; }
    var max = Math.max.apply(null, counts);
    var peaks = []; counts.forEach(function (v, i) { if (v === max) peaks.push(MONTHS[i]); });
    var recorded = counts.filter(function (v) { return v > 0; }).length;
    $('a9').innerHTML = b(S.q9c) + ' recorded ' + b(n0(rows.length)) + ' sales in ' + S.q9y + '. The busiest month was ' + b(listJoin(peaks)) + ' with ' + b(n0(max)) + ' sales. ' +
      'By month: ' + counts.map(function (v, i) { return MON[i] + ' ' + v; }).join(', ') + '.' + (recorded < 12 ? ' Months with 0 had no recorded sales (the data was collected in March 2026).' : '');
    draw('c9', {
      type: 'line',
      data: { labels: MON, datasets: [{ label: 'Sales', data: counts, borderColor: t.primary, backgroundColor: counts.map(function (v) { return v === max ? t.accent : t.primary; }), pointBackgroundColor: counts.map(function (v) { return v === max ? t.accent : t.primary; }), pointBorderColor: counts.map(function (v) { return v === max ? t.accent : t.primary; }), pointRadius: counts.map(function (v) { return v === max ? 7 : 4; }), tension: .25, fill: false, borderWidth: 2.5 }] },
      plugins: [ChartDataLabels],
      options: {
        layout: { padding: { top: 24, right: 12 } },
        plugins: {
          title: { text: 'Sales by month, ' + S.q9c + ', ' + S.q9y },
          legend: { display: false },
          tooltip: { callbacks: { title: function (it) { return MONTHS[it[0].dataIndex] + ' ' + S.q9y; }, label: function (c) { return n0(c.raw) + ' sales'; } } },
          datalabels: { align: 'top', offset: 6, color: function (c) { return counts[c.dataIndex] === max ? t.accent : t.text2; }, formatter: function (v) { return v; } }
        },
        scales: {
          x: { title: axisTitle('Month of sale'), grid: { display: false } },
          y: { beginAtZero: true, title: axisTitle('Number of sales'), ticks: { precision: 0 } }
        }
      }
    });
  }

  var medianLine = {
    id: 'medianLine',
    afterDatasetsDraw: function (chart, args, o) {
      if (o.value == null) return;
      var x = chart.scales.x, y = chart.scales.y, ctx = chart.ctx;
      var px = x.getPixelForValue(o.value);
      ctx.save(); ctx.strokeStyle = o.color; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(px, y.top); ctx.lineTo(px, y.bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = o.color; ctx.font = '600 12px ' + (css('--font-body') || 'sans-serif');
      var label = 'Median ' + d1(o.raw) + ' mi';
      var w = ctx.measureText(label).width;
      var tx = px + 6 + w > chart.chartArea.right ? px - 6 - w : px + 6;
      ctx.fillText(label, tx, y.top - 8); ctx.restore();
    }
  };
  function renderQ10() {
    var t = T();
    var hi = Math.min(PMAX, S.q10b);
    var rows = VALID.filter(function (r) { return r.uni === S.q10u && r.price <= hi && r.beds >= S.q10beds; });
    var bedsTxt = S.q10beds + (S.q10beds === 1 ? ' bedroom' : ' bedrooms');
    var note = S.q10b > PMAX ? ' The price rule still applies, so no sale above $5,000,000 is counted.' : '';
    if (!rows.length) { $('a10').innerHTML = 'No sales in the ' + esc(short(S.q10u)) + ' campus area cost ' + money(S.q10b) + ' or less with at least ' + bedsTxt + '. Try a higher budget or fewer bedrooms.' + note; emptyChart('c10', 'No matching sales'); return; }
    var med = median(pluck(rows, 'miles'));
    $('a10').innerHTML = 'In the ' + b(short(S.q10u)) + ' campus area, ' + b(n0(rows.length)) + ' sales cost ' + money(S.q10b) + ' or less and had at least ' + bedsTxt + '. Their median distance to campus is ' + b(d1(med) + ' miles') +
      ' (straight-line distance to the campus landmark).' + note;
    var step = 0.5, nb = Math.ceil(MILES_MAX / step), counts = new Array(nb).fill(0);
    rows.forEach(function (r) { counts[Math.min(nb - 1, Math.floor(r.miles / step))]++; });
    var last = counts.length - 1; while (last > 0 && counts[last] === 0) last--;
    counts = counts.slice(0, Math.max(last + 1, 4));
    var labels = counts.map(function (_, i) { return (i * step).toFixed(1) + '–' + ((i + 1) * step).toFixed(1); });
    draw('c10', {
      type: 'bar',
      data: { labels: labels, datasets: [{ label: 'Sales', data: counts, backgroundColor: t.muted, borderColor: t.surface, borderWidth: 1, barPercentage: 1, categoryPercentage: 1 }] },
      plugins: [medianLine],
      options: {
        layout: { padding: { top: 22 } },
        plugins: {
          title: { text: 'Distance to campus of matching sales, ' + short(S.q10u) },
          legend: { display: false },
          medianLine: { value: med / step - 0.5, raw: med, color: t.accent },
          tooltip: { callbacks: { title: function (it) { var i = it[0].dataIndex; return d1(i * step) + ' to ' + d1((i + 1) * step) + ' miles'; }, label: function (c) { return n0(c.raw) + ' sales'; } } }
        },
        scales: {
          x: { title: axisTitle('Miles to campus (0.5-mile bins; dashed line = median)'), grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } },
          y: { beginAtZero: true, title: axisTitle('Number of sales'), ticks: { precision: 0 } }
        }
      }
    });
  }

  // ---------- Insights (P1) ----------
  function renderP1() {
    var t = T();
    var d = [];
    groupBy(VALID, 'city').forEach(function (rs, c) {
      var withD = pluck(rs, 'dom');
      var zero = rs.map(function (r) { return r.dom == null ? 0 : r.dom; });
      d.push({ k: c, blank: (rs.length - withD.length) / rs.length * 100, ex: median(withD), z: median(zero) });
    });
    d.sort(function (a, b) { return b.blank - a.blank; });
    var allEx = median(pluck(VALID, 'dom')), allZ = median(VALID.map(function (r) { return r.dom == null ? 0 : r.dom; }));
    var meanEx = mean(pluck(VALID, 'dom')), meanZ = mean(VALID.map(function (r) { return r.dom == null ? 0 : r.dom; }));
    var nBlank = VALID.filter(function (r) { return r.dom == null; }).length;
    var rEx = d.slice().sort(function (a, b) { return a.ex - b.ex; }), rZ = d.slice().sort(function (a, b) { return a.z - b.z; });
    var pit = d.filter(function (x) { return x.k === 'Pittsboro, NC'; })[0], ic = d.filter(function (x) { return x.k === 'Iowa City, IA'; })[0];
    var p = [];
    p.push('<p>I chose the first problem on the list: days on market needs both a list date and a contract date, and the blanks are not random. Of the ' + n0(VALID.length) + ' sales in the price scope, ' + n0(nBlank) + ' (' + pct(nBlank / VALID.length * 100) + ') are missing one or both dates. Most of these sold with no listing at all, such as off-market sales and new homes sold by the builder.</p>');
    p.push('<p><strong>How I handled it.</strong> Every days-on-market number on this site uses only sales with both dates. A blank is left out, never counted as zero. To see what the rule changes, I computed the same medians a second way, with blanks counted as 0 days, which is what happens if a spreadsheet or a careless <code>fillna(0)</code> treats a missing date as an instant sale.</p>');
    p.push('<p><strong>What it changed.</strong> Across all sales, the median falls from ' + b(days(allEx)) + ' to ' + b(days(allZ)) + ' when blanks become zero, and the mean falls from ' + days(meanEx) + ' to ' + days(meanZ) + '. The damage is worst where blanks are most common. ' +
      'Pittsboro is missing a date on ' + pct(pit.blank) + ' of its sales; its median drops from ' + days(pit.ex) + ' to ' + days(pit.z) + '. Iowa City (' + pct(ic.blank) + ' blank) drops from ' + days(ic.ex) + ' to ' + days(ic.z) + '. ' +
      'Rankings change too. With blanks as zero, ' + rZ[0].k + ' becomes the fastest city (' + days(rZ[0].z) + '), yet with blanks excluded it ranks ' + ordinal(rEx.length - rEx.indexOf(rZ[0])) + ' slowest of ' + rEx.length + ' (' + days(rZ[0].ex) + '). ' +
      'Q5 and Q8 would give different, wrong answers under the zero rule. The remaining caveat is that each city\'s figure describes only its listed homes, which in Pittsboro is under two thirds of sales.</p>');
    $('p1Text').innerHTML = p.join('');
    $('p1Table').querySelector('tbody').innerHTML = d.map(function (x) { return '<tr><td>' + esc(x.k) + '</td><td class="num">' + pct(x.blank) + '</td><td class="num">' + d1(x.ex) + '</td><td class="num">' + d1(x.z) + '</td></tr>'; }).join('');
    draw('cP1', {
      type: 'bar',
      data: {
        labels: d.map(function (x) { return x.k; }),
        datasets: [
          { label: 'Blanks excluded (used on this site)', data: d.map(function (x) { return x.ex; }), backgroundColor: t.primary, borderRadius: 3 },
          { label: 'Blanks counted as 0 days', data: d.map(function (x) { return x.z; }), backgroundColor: t.accent, borderRadius: 3 }
        ]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          title: { text: 'Median days on market, sorted by share of sales missing a date' },
          legend: { position: 'top', align: 'start' },
          tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + days(c.raw); }, footer: function (it) { return pct(d[it[0].dataIndex].blank) + ' of sales missing a date'; } } }
        },
        scales: {
          x: { beginAtZero: true, title: axisTitle('Median days from listing to contract') },
          y: { title: axisTitle('City'), grid: { display: false }, ticks: { autoSkip: false, color: t.text } }
        }
      }
    });
  }

  // ---------- Run ----------
  function renderQuestions() { renderQ1(); renderQ2(); renderQ3(); renderQ4(); renderQ5(); renderQ6(); renderQ7(); renderQ8(); renderQ9(); renderQ10(); renderP1(); }
  function renderAll() { setChartDefaults(); renderQuestions(); refreshExplore(); }

  function init() {
    readURL();
    buildControls();
    syncControls();
    updateThemeButton();
    setChartDefaults();
    initMap();
    renderQuestions();
    refreshExplore();
    $('loading').classList.add('done');
    if (location.hash) { var el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }
  }

  // The datalabels plugin is added per chart, so make sure it is not also registered globally.
  try { if (typeof ChartDataLabels !== 'undefined') Chart.unregister(ChartDataLabels); } catch (e) {}
  document.addEventListener('DOMContentLoaded', load);
})();
