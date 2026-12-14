/* ===== Swale Weather Desk control panel ===== */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let TOKEN = new URLSearchParams(location.search).get('t') || sessionStorage.sgToken;
if (TOKEN) { sessionStorage.sgToken = TOKEN; history.replaceState(null, '', location.pathname + location.hash); }
let cfg = { global: {}, widgets: [] }, states = {}, tab = 'general', edId = null, edType = null, fcId = null, fcData = null, newsData = null, newsSrc = 'all';
const main = $('#main'), W = id => cfg.widgets.find(w => w.id === id);
async function api(p, m = 'GET', b) {
  const r = await fetch('/api' + p, { method: m, headers: { 'x-token': TOKEN, ...(b ? { 'Content-Type': 'application/json' } : {}) }, body: b ? JSON.stringify(b) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j;
}
function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 2800); }
const pend = {}, tim = {};
function save(id, patch) { Object.assign(pend[id] = pend[id] || {}, patch); clearTimeout(tim[id]); tim[id] = setTimeout(async () => { const p = pend[id]; delete pend[id]; try { await api('/widgets/' + id, 'PUT', p); } catch (e) { toast('Save failed: ' + e.message); } }, 150); }
let gt; function saveGlobal(p) { saveGlobal.p = { ...(saveGlobal.p || {}), ...p }; clearTimeout(gt); gt = setTimeout(async () => { const x = saveGlobal.p; saveGlobal.p = null; try { await api('/global', 'PUT', x); } catch (e) { toast(e.message); } }, 200); }
const fmtDate = (iso, o) => { try { return new Date(iso).toLocaleString([], o || { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

/* ---------- icons + sidebar ---------- */
const ICON = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  cloudsun: '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.95 12.65a4 4 0 0 0-5.93-4.13M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/>',
  map: '<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  flask: '<path d="M10 2v7.53a2 2 0 0 1-.21.9L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.07-10.13a2 2 0 0 1-.21-.9V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/>'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n]}</svg>`;
const NAV = [['widgets', 'grid', 'Widgets'], ['forecast', 'cloudsun', 'Forecast'], ['models', 'flask', 'Models'], ['warnings', 'alert', 'Warnings'], ['news', 'news', 'Weather news'], ['map', 'map', 'Weather maps'], ['themes', 'palette', 'Appearance'], ['settings', 'sliders', 'Settings & alerts'], ['backup', 'save', 'Backup']];
$('#nav').innerHTML = NAV.map(([id, i, n]) => `<a href="#/${id}" data-nav="${id}">${ic(i)}<span>${n}</span>${id === 'warnings' ? '<b class="nb" id="nbw"></b>' : ''}</a>`).join('');
function drawMode() { $('#modeBtn').innerHTML = PP.mode === 'dark' ? ic('sun') + '<span>Light mode</span>' : ic('moon') + '<span>Dark mode</span>'; }
$('#modeBtn').onclick = () => { setPref('mode', PP.mode === 'dark' ? 'light' : 'dark'); drawMode(); };
function sidebarInfo() {
  const w = cfg.widgets[0]; if (!w) return;
  const st = states[w.id], tz = st && st.data && st.data.timezone;
  $('#sbplace').textContent = w.city; const c = $('#sbclock'); c.dataset.tz = tz || ''; c.dataset.sec = '1'; c.dataset.date = '1'; c.dataset.h24 = cfg.global.clock24 === false ? '0' : '1'; tickClocks($('.sbf'));
  const all = []; cfg.widgets.forEach(x => ((states[x.id] || {}).warnings || []).forEach(y => all.push(y)));
  const uniq = [...new Map(all.map(x => [x.id, x])).values()], top = Math.max(0, ...uniq.map(x => x.level)), b = $('#nbw');
  b.style.display = uniq.length ? 'inline-flex' : 'none'; b.textContent = uniq.length; b.className = 'nb l' + top;
}
setInterval(() => tickClocks($('.sbf')), 1000);

/* ---------- previews ---------- */
function previewHTML(w, maxW, maxH) {
  const st = states[w.id], cls = themeClass(w, st), sty = themeStyle(w), g = cfg.global;
  if (w.type === 'taskbar') return `<div class="tbstrip"><div class="pv ${cls} bg-${w.tbBg}" style="${sty}"><div class="pill">${pillHTML({ ...w, clock24: g.clock24 }, st)}</div></div></div>`;
  const bw = { full: 400, compact: 380, mini: 190 }[w.type], cw = bw - 16, ch = Math.round(w.h * bw / w.w) - 16, z = Math.min(1.4, maxW / cw, maxH / ch).toFixed(3);
  return `<div class="pv ${cls}" style="${sty};width:${cw}px;height:${ch}px;zoom:${z};opacity:${Math.max(.55, w.opacity / 100)}"><div class="card ${w.type}${w.locked ? ' locked' : ''}">${widgetHTML(w, st, g, { preview: true })}</div></div>`;
}

/* ---------- widgets page ---------- */
function pageWidgets() {
  main.innerHTML = `<div class="head"><h1>Widgets</h1><button class="btn" id="add">＋ Add widget</button></div>
  <div class="grid">${cfg.widgets.map(w => `<div class="wc ${w.enabled ? '' : 'off'}" data-id="${w.id}"><div class="pvbox">${previewHTML(w, 290, 280)}</div>
    <div class="wi"><b>${esc(w.name)}</b><small>${w.type} · ${esc(w.city)}${w.model && w.model !== 'default' ? ' · 🧪 ' + (w.model === 'blend' ? 'Blend' : esc((MD.BY_ID[w.model] || {}).name || w.model)) : ''}</small></div>
    <div class="wa"><label class="sw"><input type="checkbox" data-en ${w.enabled ? 'checked' : ''}><i></i></label>
    <button class="g" data-act="edit">Customise</button><button class="g" data-act="dup">Duplicate</button><button class="g danger" data-act="del">Delete</button></div></div>`).join('')}</div>`;
  tickClocks(main);
}
function addModal() {
  const T = [['full', '🪟 Full widget', '14-day forecast, stats, warnings'], ['compact', '📦 Compact', 'Current weather + day strip'], ['mini', '🔹 Mini', 'Icon, temperature and time'], ['taskbar', '📍 Taskbar pill', 'Sits on the taskbar']];
  $('#modal').innerHTML = `<div class="modal"><div class="mbox"><h2 style="margin:0">Add a widget</h2><div class="note">Pick a type — you can change everything afterwards.</div>
  <div class="types">${T.map(t => `<div data-type="${t[0]}"><b>${t[1]}</b><span>${t[2]}</span></div>`).join('')}</div><div style="text-align:right;margin-top:14px"><button class="g" id="mc">Cancel</button></div></div></div>`;
  $('#mc').onclick = () => $('#modal').innerHTML = '';
  $$('[data-type]').forEach(d => d.onclick = async () => { const w = await api('/widgets', 'POST', { type: d.dataset.type }); $('#modal').innerHTML = ''; location.hash = '#/widget/' + w.id; });
}

/* ---------- editor ---------- */
const REG = { auto: 'Automatic (from location)', se: 'London & South East England', ee: 'East of England', em: 'East Midlands', wm: 'West Midlands', sw: 'South West England', yh: 'Yorkshire & Humber', ne: 'North East England', nw: 'North West England', wl: 'Wales', ni: 'Northern Ireland', dg: 'Dumfries, Galloway, Lothian & Borders', st: 'Strathclyde', ta: 'Central, Tayside & Fife', gr: 'Grampian', he: 'Highlands & Eilean Siar', os: 'Orkney & Shetland' };
const fr = (l, h, s = '') => `<div class="fr"><label>${l}${s ? `<small>${s}</small>` : ''}</label><div>${h}</div></div>`;
const chk = k => `<label class="sw"><input type="checkbox" data-k="${k}"><i></i></label>`;
const sel = (k, o, t = '') => `<select data-k="${k}" ${t ? `data-t="${t}"` : ''}>${o.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`;
const rng = (k, a, b, s = 1) => `<input type="range" data-k="${k}" data-t="num" min="${a}" max="${b}" step="${s}"><span class="val" data-for="${k}"></span>`;
const num = (k, extra = '') => `<input type="number" data-k="${k}" data-t="num" ${extra}>`;
function pageEditor(id) {
  const w = W(id); if (!w) { location.hash = '#/widgets'; return; }
  edId = id; edType = w.type; const tb = w.type === 'taskbar';
  const tabs = tb ? [['general', 'General'], ['location', 'Location & warnings'], ['tb', 'Taskbar'], ['style', 'Style']] : [['general', 'General'], ['location', 'Location & warnings'], ['style', 'Style'], ['content', 'Content'], ['window', 'Window']];
  if (!tabs.some(t => t[0] === tab)) tab = 'general';
  const sec = {
    general: fr('Name', '<input type="text" data-k="name" maxlength="60">') + fr('Type', sel('type', [['full', 'Full'], ['compact', 'Compact'], ['mini', 'Mini'], ['taskbar', 'Taskbar pill']]), 'Changing type resets size') + fr('Enabled', chk('enabled'), 'Show on desktop') + fr('Alert notifications', chk('notify'), 'Windows notifications for this location'),
    location: fr('Current', '<b id="curloc"></b>') + fr('Search', '<input type="search" id="q" placeholder="City or town…" style="width:62%"> <button class="g" id="go">Search</button><div class="res" id="res"></div>') +
      fr('Latitude', num('lat', 'step="0.0001"')) + fr('Longitude', num('lon', 'step="0.0001"')) + fr('Temperature', sel('tempUnit', [['celsius', '°C'], ['fahrenheit', '°F']])) + fr('Wind speed', sel('windUnit', [['mph', 'mph'], ['kmh', 'km/h'], ['ms', 'm/s'], ['kn', 'knots']])) +
      fr('Forecast model', sel('model', [['default', 'Best match (Open-Meteo default)'], ['blend', '🧪 Swale Blend — your own model'], ...MD.MODELS.map(m => [m.id, m.name + (m.kind === 'ai' ? ' (AI)' : '') + ' — ' + m.provider])]), 'Build and tune the blend on the Models page') +
      fr('Official warnings', sel('warnSource', [['auto', 'Automatic (Met Office UK / US NWS)'], ['metoffice', 'Met Office (UK)'], ['nws', 'US National Weather Service'], ['off', 'Off']]), 'Shown as a ⚠ tag on the widget') +
      fr('Met Office region', sel('warnRegion', Object.entries(REG)), 'Override if the automatic region looks wrong') + fr('Show warning tag', chk('showWarnings')),
    style: `<div class="gal">${Object.entries(THEMES).map(([k, n]) => `<button data-theme="${k}" class="${k === 'auto' ? '' : 't-' + k}" ${k === 'auto' ? 'style="background:linear-gradient(135deg,#38bdf8,#7c3aed);color:#fff"' : ''}>${n}</button>`).join('')}</div>
      <div id="customBox">${fr('Colour 1', '<input type="color" data-k="custom.c1">') + fr('Colour 2', '<input type="color" data-k="custom.c2">') + fr('Gradient angle', rng('custom.angle', 0, 359)) + fr('Text', sel('custom.text', [['light', 'Light'], ['dark', 'Dark']]))}</div>` +
      fr('Accent colour', '<input type="color" data-k="accent"> <button class="g" data-clear="accent">Theme default</button>') + fr('Corner radius', rng('radius', 0, 40) + ' <button class="g" data-clear="radius">Theme default</button>') +
      fr('Font', sel('font', [['theme', 'Theme default'], ['segoe', 'Segoe UI'], ['rounded', 'Segoe UI Variable'], ['bahn', 'Bahnschrift'], ['mono', 'Cascadia Mono'], ['serif', 'Georgia']])) + (tb ? '' : fr('Opacity', rng('opacity', 30, 100))),
    content: fr('Current time', chk('showTime'), 'Local time at this location') + fr('Show seconds', chk('showSeconds')) + fr('Show date', chk('showDate')) + fr('Feels-like', chk('showFeels')) + fr('Frost / ice / wind alerts', chk('showAlerts')) + fr('Forecast days', chk('showDays')) + fr('Days to show', rng('daysCount', 1, 14), 'Full widget: up to 14 · Compact: up to 7') +
      fr('Temperature bars', chk('showBars'), 'Full widget') + fr('Rain chance', chk('showPop'), 'Full widget') + fr('Footer credit', chk('showFooter'), 'Full widget') +
      fr('Stats row', `<div class="chk">${STAT_ORDER.map(k => `<label><input type="checkbox" data-k="stats" data-v="${k}"> ${STAT_LABELS[k]}</label>`).join('')}</div>`, 'Full widget'),
    window: fr('Width', num('w', 'min="100" max="1000"')) + fr('Height', num('h', 'min="60" max="1800"'), 'Or drag the ◢ corner') + fr('Position X', num('x')) + fr('Position Y', num('y')) +
      fr('Always on top', chk('alwaysOnTop')) + fr('Lock position & size', chk('locked'), 'Disables dragging and resizing') + fr('Click-through', chk('clickThrough'), 'Mouse passes through — undo it here in the panel'),
    tb: fr('Side', sel('tbSide', [['right', 'Right (by tray)'], ['left', 'Left']])) + fr('Distance from edge', rng('tbOffset', 0, 1400, 5), 'Slide until it clears your tray / widgets') +
      fr('Look', sel('tbBg', [['glass', 'Dark glass'], ['light', 'Light'], ['theme', 'Match style'], ['clear', 'No background (white text)'], ['cleardark', 'No background (dark text)']])) +
      fr('Show', `<div class="chk">${[['tbIcon', 'Icon'], ['tbTime', 'Current time'], ['tbTemp', 'Temperature'], ['tbLoc', 'City'], ['tbCond', 'Condition'], ['tbFeels', 'Feels like'], ['tbHiLo', 'High / low'], ['tbWind', 'Wind'], ['tbHum', 'Humidity'], ['tbRain', 'Rain chance'], ['tbWarn', 'Official warning'], ['tbAlert', 'Frost/ice/wind alert']].map(([k, n]) => `<label><input type="checkbox" data-k="${k}"> ${n}</label>`).join('')}</div>`)
  };
  main.innerHTML = `<div class="head"><div><a class="back" href="#/widgets">← All widgets</a><h1 id="edname"></h1></div></div>
  <div class="ed"><div class="form" data-scope="widget" data-id="${id}"><div class="tabs">${tabs.map(t => `<button data-tab="${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
  ${tabs.map(t => `<div class="sec ${t[0] === tab ? 'on' : ''}" data-sec="${t[0]}">${sec[t[0]]}</div>`).join('')}</div>
  <div class="side"><div id="pvbig" style="display:flex;justify-content:center;background:repeating-conic-gradient(#0d1426 0 25%,#101933 0 50%) 0 0/20px 20px;border-radius:12px;padding:14px;min-height:140px;align-items:center"></div>
  <div class="wa"><button class="g" data-ac="show">Show / focus</button><button class="g" data-ac="refresh">Refresh</button>${tb ? '' : '<button class="g" data-ac="resetSize">Reset size</button><button class="g" data-ac="resetPos">Reset position</button>'}</div></div></div>`;
  syncInputs(); renderPreview();
}
const getp = (o, k) => k.split('.').reduce((a, p) => a && a[p], o);
function setVal(w, k, v) { const p = k.split('.'); if (p.length === 2) { w[p[0]] = { ...w[p[0]], [p[1]]: v }; return { [p[0]]: w[p[0]] }; } w[k] = v; return { [k]: v }; }
function syncInputs() {
  const f = $('[data-scope]'); if (!f) return; const o = f.dataset.scope === 'global' ? cfg.global : W(f.dataset.id); if (!o) return;
  $$('[data-k]', f).forEach(el => {
    if (el === document.activeElement) return; const v = getp(o, el.dataset.k);
    if (el.dataset.v) el.checked = (v || []).includes(el.dataset.v);
    else if (el.type === 'checkbox') el.checked = !!v;
    else if (el.type === 'color') el.value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff';
    else if (el.type === 'range' && el.dataset.k === 'radius') el.value = v == null ? 20 : v;
    else if (v != null) el.value = String(v);
  });
  $$('[data-for]', f).forEach(s => { const v = getp(o, s.dataset.for); s.textContent = v == null ? 'auto' : v; });
  if (o.theme !== undefined) { $$('[data-theme]', f).forEach(b => b.classList.toggle('on', b.dataset.theme === o.theme)); const cb = $('#customBox'); if (cb) cb.style.display = o.theme === 'custom' ? '' : 'none'; }
  const nm = $('#edname'); if (nm) nm.textContent = o.name; const cl = $('#curloc'); if (cl) cl.textContent = o.city + (o.country ? ', ' + o.country : '');
}
function renderPreview() { const w = W(edId), b = $('#pvbig'); if (w && b) { b.innerHTML = previewHTML(w, 380, 480); tickClocks(b); } }
function onForm(e) {
  const el = e.target.closest('[data-k]'), f = el && el.closest('[data-scope]'); if (!el || !f) return;
  const live = ['range', 'color', 'text', 'number', 'search'].includes(el.type); if ((e.type === 'input') !== live) return;
  const t = el.dataset.t, k = el.dataset.k;
  const v = el.type === 'checkbox' ? el.checked : (t === 'num' || el.type === 'number' || el.type === 'range') ? +el.value : t === 'bool' ? el.value === 'true' : el.value;
  if (f.dataset.scope === 'global') { cfg.global[k] = v; saveGlobal({ [k]: v }); return; }
  const w = W(f.dataset.id); let patch;
  if (el.dataset.v) { const s = new Set(w[k]); v ? s.add(el.dataset.v) : s.delete(el.dataset.v); w[k] = STAT_ORDER.filter(x => s.has(x)); patch = { [k]: w[k] }; } else patch = setVal(w, k, v);
  save(w.id, patch); renderPreview(); syncInputs();
}
main.addEventListener('input', onForm); main.addEventListener('change', onForm);
main.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab]');
  if (t) { tab = t.dataset.tab; $$('[data-tab]').forEach(b => b.classList.toggle('on', b === t)); $$('[data-sec]').forEach(s => s.classList.toggle('on', s.dataset.sec === tab)); return; }
  const th = e.target.closest('[data-theme]'); if (th && edId) { const w = W(edId); w.theme = th.dataset.theme; save(edId, { theme: w.theme }); renderPreview(); syncInputs(); return; }
  const cl = e.target.closest('[data-clear]'); if (cl && edId) { const k = cl.dataset.clear, w = W(edId); w[k] = k === 'radius' ? null : ''; save(edId, { [k]: w[k] }); renderPreview(); syncInputs(); return; }
  const ac = e.target.closest('[data-ac]'); if (ac && edId) { try { await api(`/widgets/${edId}/action`, 'POST', { action: ac.dataset.ac }); toast('Done'); } catch (er) { toast(er.message); } return; }
  if (e.target.id === 'go') return search();
  const r = e.target.closest('[data-i]'); if (r && edId) { const x = window._res[r.dataset.i], w = W(edId); Object.assign(w, { city: x.name, country: x.country || '', lat: x.latitude, lon: x.longitude, warnRegion: 'auto' }); save(edId, { city: w.city, country: w.country, lat: w.lat, lon: w.lon, warnRegion: 'auto' }); $('#res').innerHTML = ''; syncInputs(); renderPreview(); return; }
  if (e.target.id === 'add') return addModal();
  const card = e.target.closest('.wc'), act = e.target.closest('[data-act]');
  if (card && act) {
    const id = card.dataset.id;
    if (act.dataset.act === 'edit') location.hash = '#/widget/' + id;
    if (act.dataset.act === 'dup') { await api(`/widgets/${id}/duplicate`, 'POST'); toast('Duplicated'); }
    if (act.dataset.act === 'del' && confirm('Delete this widget?')) { const r = await api('/widgets/' + id, 'DELETE'); if (!r.ok) toast('You need at least one widget.'); }
  }
  if (e.target.matches('[data-en]') && card) save(card.dataset.id, { enabled: e.target.checked });
  if (e.target.id === 'rall') { await api('/refresh', 'POST'); toast('Refreshing…'); }
  if (e.target.id === 'tnote') { await api('/test-notify', 'POST'); toast('Test notification sent'); }
  if (e.target.id === 'exp') { const j = await api('/export'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' })); a.download = 'swale-weather-desk-config.json'; a.click(); }
  const nc = e.target.closest('[data-ns]'); if (nc) { newsSrc = nc.dataset.ns; drawNews(); }
  if (e.target.id === 'nrefresh') pageNews(true);
  const tgc = e.target.closest('[data-pt]'); if (tgc) { setPref('theme', tgc.dataset.pt); pageThemes(); }
  const mb = e.target.closest('[data-mode]'); if (mb) { setPref('mode', mb.dataset.mode); drawMode(); pageThemes(); }
  if (e.target.id === 'fxsw') { setPref('fx', e.target.checked); }
});
main.addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter') search(); });
async function search() {
  const q = $('#q').value.trim(); if (!q) return;
  try { const r = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=' + encodeURIComponent(q))).json(); window._res = r.results || [];
    $('#res').innerHTML = window._res.map((x, i) => `<div data-i="${i}">${esc(x.name)}${x.admin1 ? ', ' + esc(x.admin1) : ''}, ${esc(x.country || '')}</div>`).join('') || '<div>No matches</div>';
  } catch { $('#res').innerHTML = '<div>Search failed — check your connection</div>'; }
}

/* ---------- forecast (14 days + detailed hourly) ---------- */
const hhmm = iso => (iso || '').slice(11, 16);
function unitsOf(w) { return { u: w.tempUnit === 'fahrenheit' ? '°F' : '°C', wu: WU[w.windUnit] }; }
function narr(i) {
  const w = W(fcId), d = fcData.data, dy = d.daily, h = d.hourly, { u, wu } = unitsOf(w), T = v => Math.round(v) + u, p = [`${label(dy.weather_code[i])}.`];
  p.push(`High ${T(dy.temperature_2m_max[i])}, low ${T(dy.temperature_2m_min[i])}` + (Math.abs(dy.apparent_temperature_min[i] - dy.temperature_2m_min[i]) >= 3 ? ` (feels as cold as ${T(dy.apparent_temperature_min[i])})` : '') + '.');
  const sp = dy.wind_speed_10m_max[i] ?? 0, g = dy.wind_gusts_10m_max[i] ?? 0;
  p.push(`${windWord(toMphC(sp, w.windUnit))} winds from the ${compass16(dy.wind_direction_10m_dominant[i] ?? 0)}, up to ${Math.round(sp)} ${wu}, gusting to ${Math.round(g)} ${wu}.`);
  const mm = dy.precipitation_sum[i] || 0, sn = dy.snowfall_sum[i] || 0, pp = dy.precipitation_probability_max[i];
  p.push(mm >= 0.1 ? `${pp ?? '–'}% chance of ${sn > 0 ? 'snow' : 'rain'}: about ${mm.toFixed(1)} mm${sn > 0 ? ` (${sn.toFixed(1)} cm of snow)` : ''} over ${dy.precipitation_hours[i] ?? '?'} h.` : `Dry (${pp ?? 0}% chance of precipitation).`);
  if (h) {
    const a = i * 24, b = a + 24, cl = h.cloud_cover.slice(a, b), vis = h.visibility.slice(a, b).filter(x => x != null), pr = h.pressure_msl.slice(a, b);
    if (cl.length === 24 && vis.length && pr.length === 24) {
      const tr = pr[23] - pr[0];
      p.push(`Cloud cover averaging ${Math.round(cl.reduce((x, y) => x + y, 0) / 24)}%, visibility ${(Math.min(...vis) / 1000).toFixed(0)}–${(Math.max(...vis) / 1000).toFixed(0)} km, pressure ${Math.round(Math.min(...pr))}–${Math.round(Math.max(...pr))} hPa and ${tr > 2 ? 'rising' : tr < -2 ? 'falling' : 'steady'}.`);
    }
  }
  p.push(`${((dy.sunshine_duration[i] || 0) / 3600).toFixed(1)} h of sunshine, UV up to ${Math.round(dy.uv_index_max[i] ?? 0)}. Sunrise ${hhmm(dy.sunrise[i])}, sunset ${hhmm(dy.sunset[i])}.`);
  const loC = w.tempUnit === 'fahrenheit' ? (dy.temperature_2m_min[i] - 32) * 5 / 9 : dy.temperature_2m_min[i];
  if (loC <= 0) p.push(loC <= -3 ? 'Hard frost likely overnight.' : 'Frost likely overnight.');
  return p.join(' ');
}
function hourTable(i) {
  const w = W(fcId), d = fcData.data, h = d.hourly, { u, wu } = unitsOf(w); if (!h) return '';
  const a = i * 24, rows = [], gs = cfg.global.windStrong || 40;
  for (let k = a; k < a + 24 && k < h.time.length; k++) {
    const c = w.tempUnit === 'fahrenheit' ? (h.temperature_2m[k] - 32) * 5 / 9 : h.temperature_2m[k], gm = toMphC(h.wind_gusts_10m[k] || 0, w.windUnit);
    const cls = [c <= 0 ? 'cold' : '', gm >= gs ? 'gale' : '', (h.precipitation[k] || 0) > 0 ? 'wet' : ''].join(' ');
    rows.push(`<tr class="${cls}"><td>${h.time[k].slice(11, 16)}</td><td>${icon(h.weather_code[k], h.is_day[k])}</td><td>${Math.round(h.temperature_2m[k])}${u}</td><td>${Math.round(h.apparent_temperature[k])}${u}</td><td>${Math.round(h.dew_point_2m[k])}${u}</td><td>${h.relative_humidity_2m[k]}%</td><td>${h.precipitation_probability[k] ?? '–'}%</td><td>${(h.precipitation[k] || 0).toFixed(1)}</td><td>${(h.snowfall[k] || 0).toFixed(1)}</td><td>${h.cloud_cover[k]}%</td><td>${compass16(h.wind_direction_10m[k])} ${Math.round(h.wind_speed_10m[k])}</td><td>${Math.round(h.wind_gusts_10m[k])}</td><td>${Math.round(h.pressure_msl[k])}</td><td>${h.visibility[k] != null ? (h.visibility[k] / 1000).toFixed(h.visibility[k] < 10000 ? 1 : 0) : '–'}</td><td>${Math.round(h.uv_index[k] || 0)}</td></tr>`);
  }
  return `<table class="hr"><thead><tr><th>Time</th><th></th><th>Temp</th><th>Feels</th><th>Dew pt</th><th>RH</th><th>Rain %</th><th>Rain mm</th><th>Snow cm</th><th>Cloud</th><th>Wind ${wu}</th><th>Gust ${wu}</th><th>hPa</th><th>Vis km</th><th>UV</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}
function chartSVG(dy) {
  const n = dy.time.length, Wd = 940, Ht = 270, pl = 30, pr = 12, pt = 22, pb = 74, hi = dy.temperature_2m_max, lo = dy.temperature_2m_min;
  const mx = Math.max(...hi), mn = Math.min(...lo), rg = (mx - mn) || 1, xs = i => pl + (Wd - pl - pr) * (i + .5) / n, ys = v => pt + (Ht - pt - pb) * (1 - (v - mn) / rg);
  const pm = Math.max(1, ...dy.precipitation_sum.map(x => x || 0)), pts = a => a.map((v, i) => `${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join(' ');
  const bars = dy.precipitation_sum.map((v, i) => { const bh = (v || 0) < 0.1 ? 0 : Math.max(3, ((v || 0) / pm) * 40); return bh ? `<rect x="${(xs(i) - 9).toFixed(1)}" y="${(Ht - 26 - bh).toFixed(1)}" width="18" height="${bh.toFixed(1)}" rx="3" fill="#60a5fa" opacity=".8"/>` : ''; }).join('');
  const lab = dy.time.map((t, i) => `<text x="${xs(i).toFixed(1)}" y="${Ht - 8}" text-anchor="middle" font-size="11" fill="var(--k-mut)">${new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' }).slice(0, 3)}</text>`).join('');
  const vals = (a, dy2, c) => a.map((v, i) => `<text x="${xs(i).toFixed(1)}" y="${(ys(v) + dy2).toFixed(1)}" text-anchor="middle" font-size="11" fill="${c}">${Math.round(v)}°</text>`).join('');
  return `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" style="min-width:640px"><polygon points="${pts(hi)} ${pts(lo).split(' ').reverse().join(' ')}" fill="var(--k-ac)" opacity=".12"/><polyline points="${pts(hi)}" fill="none" stroke="#fb923c" stroke-width="2.5"/><polyline points="${pts(lo)}" fill="none" stroke="#38bdf8" stroke-width="2.5"/>${vals(hi, -8, '#fb923c')}${vals(lo, 16, '#38bdf8')}${bars}${lab}</svg>`;
}
async function pageForecast() {
  const ws = cfg.widgets; let id = ls.get('sgFc', ''); if (!W(id)) id = ws[0].id; fcId = id;
  main.innerHTML = `<div class="head"><div><h1>Forecast</h1><div class="note">14-day outlook with detailed hourly data · Open-Meteo</div></div><select id="fcw">${ws.map(w => `<option value="${w.id}" ${w.id === id ? 'selected' : ''}>${esc(w.name)} — ${esc(w.city)}</option>`).join('')}</select></div><div id="fcbody" class="note">Loading…</div>`;
  $('#fcw').onchange = e => { ls.set('sgFc', e.target.value); pageForecast(); };
  try { fcData = await api('/weather/' + id); drawForecast(); } catch (e) { $('#fcbody').textContent = 'Weather not loaded yet — try again in a moment.'; }
}
function drawForecast() {
  const w = W(fcId), s = fcData, body = $('#fcbody'); if (!w || !body) return; if (!s.data) { body.textContent = 'Weather not loaded yet — try again in a moment.'; return; }
  const d = s.data, c = d.current, dy = d.daily, h = d.hourly, { u, wu } = unitsOf(w), T = v => Math.round(v) + u;
  let hi = h ? h.time.findIndex(t => t.slice(0, 13) === c.time.slice(0, 13)) : -1; if (hi < 0) hi = 0;
  const trend = h && h.pressure_msl[hi + 3] != null ? (h.pressure_msl[hi + 3] - h.pressure_msl[hi] > 1 ? '↑ rising' : h.pressure_msl[hi + 3] - h.pressure_msl[hi] < -1 ? '↓ falling' : '→ steady') : '';
  const tiles = [['Temperature', T(c.temperature_2m)], ['Feels like', T(c.apparent_temperature)], ['Dew point', T(c.dew_point_2m)], ['Humidity', c.relative_humidity_2m + '%'], ['Pressure', Math.round(c.surface_pressure) + ' hPa ' + trend],
    ['Wind', `${windWord(toMphC(c.wind_speed_10m, w.windUnit))} ${compass16(c.wind_direction_10m)} ${Math.round(c.wind_speed_10m)} ${wu}`], ['Gusts', Math.round(c.wind_gusts_10m) + ' ' + wu], ['Cloud cover', c.cloud_cover + '%'], ['Precipitation now', (c.precipitation || 0).toFixed(1) + ' mm'],
    ['Visibility', h && h.visibility[hi] != null ? (h.visibility[hi] / 1000).toFixed(1) + ' km' : '–'], ['Freezing level', h && h.freezing_level_height[hi] != null ? Math.round(h.freezing_level_height[hi]) + ' m' : '–'], ['UV today (max)', Math.round(dy.uv_index_max[0] ?? 0)],
    ['Sunrise / sunset', `${hhmm(dy.sunrise[0])} / ${hhmm(dy.sunset[0])}`], ['Local time', `<span class="clk" data-tz="${esc(d.timezone || '')}" data-sec="1" data-date="1" data-h24="${cfg.global.clock24 === false ? 0 : 1}"></span>`]];
  const n = dy.time.length, hiMax = Math.max(...dy.temperature_2m_max), loMin = Math.min(...dy.temperature_2m_min), iH = dy.temperature_2m_max.indexOf(hiMax), iL = dy.temperature_2m_min.indexOf(loMin);
  const dn = i => i === 0 ? 'today' : new Date(dy.time[i] + 'T12:00').toLocaleDateString([], { weekday: 'long' }), rain = dy.precipitation_sum.reduce((a, b) => a + (b || 0), 0), wet = dy.precipitation_sum.filter(x => x >= 1).length;
  const gM = Math.max(...dy.wind_gusts_10m_max.map(x => x || 0)), iG = dy.wind_gusts_10m_max.indexOf(gM), frost = dy.temperature_2m_min.filter(x => (w.tempUnit === 'fahrenheit' ? (x - 32) * 5 / 9 : x) <= 0).length;
  const outlook = `Over the next ${n} days the warmest day is <b>${dn(iH)}</b> (${T(hiMax)}) and the coldest night is <b>${dn(iL)}</b> (${T(loMin)}). Expect about <b>${rain.toFixed(0)} mm</b> of rain across ${wet} wet day${wet === 1 ? '' : 's'}. The windiest day looks like <b>${dn(iG)}</b> with gusts to ${Math.round(gM)} ${wu}.` + (frost ? ` ${frost} night${frost === 1 ? '' : 's'} at or below freezing.` : '') + ' Confidence drops after day 7.';
  const days = dy.time.map((t, i) => `<details class="fday" data-d="${i}" ${i === 0 ? 'open' : ''}><summary><span><b>${i === 0 ? 'Today' : new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'long' })}</b><br><small class="note">${new Date(t + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'short' })}</small></span><span style="font-size:22px">${icon(dy.weather_code[i])}</span><b>${T(dy.temperature_2m_max[i])}</b><span class="note">${T(dy.temperature_2m_min[i])}</span><span>💧 ${dy.precipitation_probability_max[i] ?? '–'}% · ${(dy.precipitation_sum[i] || 0).toFixed(1)} mm</span><span>💨 ${Math.round(dy.wind_gusts_10m_max[i] || 0)} ${wu}</span><span>${(s.flags[i] || []).join(' ')}</span></summary><div class="narr">${esc(narr(i))}</div><div class="tblwrap"></div></details>`).join('');
  body.innerHTML = `<div class="tiles">${tiles.map(t => `<div class="tile"><span>${t[0]}</span><b>${t[1]}</b></div>`).join('')}</div>
  <div class="panel outlook">${outlook}</div><div class="panel chartbox"><div class="note" style="margin-bottom:4px">Highs 🟠 / lows 🔵 · rainfall bars below</div>${chartSVG(dy)}</div>${days}<div class="note" style="margin-top:12px">Hourly rows: blue = at or below freezing · orange gusts = above your strong-wind threshold · blue rain = precipitation.</div>`;
  tickClocks(body); $$('details.fday[open]', body).forEach(fillDay);
}
function fillDay(det) { const t = $('.tblwrap', det); if (t && !t.dataset.done) { t.innerHTML = hourTable(+det.dataset.d); t.dataset.done = 1; } }
main.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.fday') && e.target.open) fillDay(e.target); }, true);

/* ---------- warnings ---------- */
function pageWarnings() {
  const seen = new Set(), ws = cfg.widgets.filter(w => { const k = w.lat + ',' + w.lon; if (seen.has(k)) return false; seen.add(k); return true; });
  const cards = ws.map(w => {
    const st = states[w.id] || {}, m = st.warnMeta || {}, items = (st.warnings || []).slice().sort((a, b) => b.level - a.level), al = st.alerts || [];
    const official = items.length ? items.map(x => `<div class="wcard l${x.level}"><h4>${x.icon} ${esc(x.title)}</h4><div class="note">${esc(x.source)} · ${esc(x.region || '')}${x.valid ? ' · ' + esc(x.valid) : ''}</div><p>${esc(x.text)}</p><a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">Read the full warning →</a></div>`).join('')
      : !m.supported ? `<div class="note">No official warning feed is available for this location yet (UK Met Office and US National Weather Service are supported). Use <a href="#/map" style="color:var(--k-ac)">Weather maps → Official weather warnings</a> for worldwide coverage.</div>`
      : `<div class="wcard l0"><h4>✅ No official warnings in force</h4><div class="note">${esc(m.source)} · ${esc(m.region || 'your area')}${m.fetched ? ' · checked ' + fmtDate(m.fetched) : ''}${m.error ? ' · last check failed: ' + esc(m.error) : ''}</div></div>`;
    const derived = al.length ? `<div class="chips" style="margin-top:10px">${al.map(a => `<span class="al l${a.level}" title="${esc(a.detail)}">${a.icon} ${esc(a.text)}</span>`).join('')}</div>` : '<div class="note" style="margin-top:8px">No forecast-based alerts (frost, ice, snow, wind, rain, heat) in the next 7 days.</div>';
    return `<div class="card2" style="max-width:none"><h3>${esc(w.name)} — ${esc(w.city)}</h3><div class="note">Official warnings${m.region ? ' for ' + esc(m.region) : ''}</div>${official}<h3 style="font-size:14px">Forecast-based alerts</h3>${derived}</div>`;
  }).join('');
  main.innerHTML = `<div class="head"><div><h1>Weather warnings</h1><div class="note">Official warnings appear here as soon as they are issued, with a ⚠ tag on your widgets.</div></div><div><button class="g" id="tnote">🔔 Send test notification</button> <a class="g" style="text-decoration:none;display:inline-block;padding:7px 12px;border-radius:10px;border:1px solid var(--k-line);color:var(--k-text)" href="#/settings">Notification settings</a></div></div>${cards}
  <div class="note">UK warnings © Met Office (<a style="color:var(--k-ac)" href="https://www.metoffice.gov.uk/weather/warnings-and-advice/uk-warnings" target="_blank" rel="noopener noreferrer">metoffice.gov.uk</a>). US alerts from the National Weather Service. Region matching is approximate — check the areas named in each warning, or set the region manually in the widget's Location tab.</div>`;
}

/* ---------- news ---------- */
async function pageNews(force) {
  main.innerHTML = `<div class="head"><div><h1>Weather news</h1><div class="note">Latest stories from the Met Office, The Guardian and others</div></div><button class="g" id="nrefresh">⟳ Refresh</button></div><div id="newsbody" class="note">Loading news…</div>`;
  try { newsData = await api('/news' + (force ? '?force=1' : '')); drawNews(); } catch (e) { $('#newsbody').textContent = 'Could not load news: ' + e.message; }
}
function drawNews() {
  const n = newsData, b = $('#newsbody'); if (!n || !b) return;
  const items = n.items.filter(x => newsSrc === 'all' || x.source === newsSrc), safe = u => String(u).replace(/['"()\s\\]/g, c => encodeURIComponent(c));
  b.innerHTML = `<div class="chips"><button class="g ${newsSrc === 'all' ? 'on' : ''}" data-ns="all">All (${n.items.length})</button>${n.sources.map(s => `<button class="g ${newsSrc === s.id ? 'on' : ''}" data-ns="${s.id}" ${s.ok ? '' : 'title="Could not be reached" style="opacity:.5"'}>${esc(s.name)} (${s.count})</button>`).join('')}</div>
  <div class="news">${items.map(x => `<a class="ncard" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer"><div class="nimg" style="${x.image ? `background-image:url('${safe(x.image)}')` : ''}"><span>${esc(x.sourceName)}</span></div><div class="nbody"><b>${esc(x.title)}</b><p>${esc(x.summary)}</p><small class="note">${x.date ? fmtDate(x.date) : ''}</small></div></a>`).join('') || '<div class="note">No stories found.</div>'}</div>`;
}

/* ---------- weather maps (Windy embed) ---------- */
const MAP_LAYERS = [['Wind & pressure', [['wind', 'Wind'], ['gust', 'Wind gusts'], ['pressure', 'Pressure']]], ['Temperature', [['temp', 'Temperature'], ['dewpoint', 'Dew point'], ['wetbulbtemp', 'Wet-bulb temp'], ['deg0', 'Freezing altitude']]],
  ['Cloud & visibility', [['clouds', 'Cloud cover'], ['lclouds', 'Low clouds'], ['mclouds', 'Medium clouds'], ['hclouds', 'High clouds'], ['fog', 'Fog'], ['visibility', 'Visibility'], ['cbase', 'Cloud base'], ['cloudtop', 'Cloud tops']]],
  ['Rain & snow', [['rain', 'Rain & thunder'], ['rainAccu', 'Rain accumulation'], ['snowAccu', 'New snow'], ['snowcover', 'Snow depth'], ['ptype', 'Precipitation type'], ['thunder', 'Thunderstorms'], ['radar', 'Weather radar'], ['satellite', 'Satellite']]],
  ['Atmosphere', [['rh', 'Humidity'], ['cape', 'CAPE (storm energy)'], ['uvindex', 'UV index']]], ['Warnings & sea', [['capAlerts', 'Official weather warnings'], ['waves', 'Waves'], ['sst', 'Sea temperature'], ['currents', 'Currents']]]];
const MAP_MODELS = [['ecmwf', 'ECMWF'], ['gfs', 'GFS'], ['icon', 'ICON'], ['iconEu', 'ICON-EU (Europe)'], ['ukv', 'UKV (UK Met Office)'], ['arome', 'AROME (France)']];
const MAP_LEVELS = [['surface', 'Surface (2 m temp / 10 m wind)'], ['100m', '100 m'], ['950h', '950 hPa · ~600 m'], ['925h', '925 hPa · ~750 m'], ['850h', '850 hPa · ~1500 m'], ['700h', '700 hPa · ~3000 m'], ['500h', '500 hPa · ~5500 m'], ['300h', '300 hPa · ~9 km'], ['250h', '250 hPa · ~10 km'], ['200h', '200 hPa · ~11.7 km']];
const LEVEL_OK = ['wind', 'temp', 'rh', 'dewpoint'];
const MAP_PRESETS = [['Temp 2 m · ECMWF', 'temp', 'ecmwf', 'surface'], ['Temp 2 m · GFS', 'temp', 'gfs', 'surface'], ['Wind · ECMWF', 'wind', 'ecmwf', 'surface'], ['Gusts', 'gust', 'ecmwf', 'surface'], ['Temp 850 hPa', 'temp', 'ecmwf', '850h'], ['Temp 500 hPa', 'temp', 'ecmwf', '500h'],
  ['Wind 850 hPa', 'wind', 'ecmwf', '850h'], ['Wind 500 hPa', 'wind', 'ecmwf', '500h'], ['Fog', 'fog', 'ecmwf', 'surface'], ['Cloud cover', 'clouds', 'ecmwf', 'surface'], ['Rain & thunder', 'rain', 'ecmwf', 'surface'], ['Radar', 'radar', 'ecmwf', 'surface'], ['Pressure', 'pressure', 'ecmwf', 'surface'], ['Warnings', 'capAlerts', 'ecmwf', 'surface']];
const MAP_DEF = { w: '', o: 'temp', p: 'ecmwf', l: 'surface', z: 6, pr: true, mk: true, lat: 51.5, lon: -0.1 };
let MAPS = { ...MAP_DEF }; try { MAPS = { ...MAP_DEF, ...JSON.parse(ls.get('sgMap', '{}')) }; } catch {}
function mapURL() {
  const w = W(MAPS.w) || cfg.widgets[0], custom = MAPS.w === 'custom', lat = custom ? MAPS.lat : w.lat, lon = custom ? MAPS.lon : w.lon;
  const mt = w.tempUnit === 'fahrenheit' ? '°F' : '°C', mw = { mph: 'mph', kmh: 'km/h', ms: 'm/s', kn: 'kt' }[w.windUnit] || 'mph';
  return 'https://embed.windy.com/embed2.html?' + new URLSearchParams({ lat, lon, detailLat: lat, detailLon: lon, width: 650, height: 450, zoom: MAPS.z, level: LEVEL_OK.includes(MAPS.o) ? MAPS.l : 'surface', overlay: MAPS.o, product: MAPS.p, menu: '', message: 'true',
    marker: MAPS.mk ? 'true' : '', calendar: 'now', pressure: MAPS.pr ? 'true' : '', type: 'map', location: 'coordinates', detail: '', metricWind: mw, metricTemp: mt, radarRange: -1 }).toString();
}
function mapLink() { const w = W(MAPS.w) || cfg.widgets[0], lat = MAPS.w === 'custom' ? MAPS.lat : w.lat, lon = MAPS.w === 'custom' ? MAPS.lon : w.lon; return LEVEL_OK.includes(MAPS.o) && MAPS.l !== 'surface' ? `https://www.windy.com/?${MAPS.o},${MAPS.l},${lat},${lon},${MAPS.z}` : `https://www.windy.com/?${MAPS.p},${MAPS.o},${lat},${lon},${MAPS.z}`; }
function mapSync() {
  const set = (id, v) => { const e = $('#' + id); if (e && e !== document.activeElement) e.value = v; };
  set('mw', MAPS.w || cfg.widgets[0].id); set('mp', MAPS.p); set('mo', MAPS.o); set('ml', MAPS.l); set('mz', MAPS.z); $('#mzv').textContent = MAPS.z; $('#mpr').checked = !!MAPS.pr; $('#mmk').checked = !!MAPS.mk;
  $('#ml').disabled = !LEVEL_OK.includes(MAPS.o); $('#mcustom').style.display = MAPS.w === 'custom' ? '' : 'none'; set('mlat', MAPS.lat); set('mlon', MAPS.lon);
  const u = mapURL(), f = $('#mframe'); if (f.getAttribute('src') !== u) f.src = u; $('#mlink').href = mapLink(); ls.set('sgMap', JSON.stringify(MAPS));
}
function pageMap() {
  main.innerHTML = `<div class="head"><div><h1>Weather maps</h1><div class="note">Live model layers from Windy.com — pick a model, layer and height, just like on windy.com</div></div><a id="mlink" class="g" style="text-decoration:none;padding:7px 12px;border-radius:10px;border:1px solid var(--k-line);color:var(--k-text)" target="_blank" rel="noopener noreferrer">Open on windy.com ↗</a></div>
  <div class="chips">${MAP_PRESETS.map((p, i) => `<button class="g" data-mp="${i}">${p[0]}</button>`).join('')}</div>
  <div class="mapbar"><label>Location<select id="mw">${cfg.widgets.map(w => `<option value="${w.id}">${esc(w.name)} — ${esc(w.city)}</option>`).join('')}<option value="custom">Custom coordinates…</option></select></label>
  <label>Model<select id="mp">${MAP_MODELS.map(m => `<option value="${m[0]}">${m[1]}</option>`).join('')}</select></label>
  <label>Layer<select id="mo">${MAP_LAYERS.map(g => `<optgroup label="${g[0]}">${g[1].map(l => `<option value="${l[0]}">${l[1]}</option>`).join('')}</optgroup>`).join('')}</select></label>
  <label>Height / level<select id="ml">${MAP_LEVELS.map(l => `<option value="${l[0]}">${l[1]}</option>`).join('')}</select></label>
  <label>Zoom <span><input type="range" id="mz" min="3" max="11" style="width:110px"> <span id="mzv" class="val"></span></span></label>
  <label><span><input type="checkbox" id="mpr"> Pressure lines</span></label><label><span><input type="checkbox" id="mmk"> Marker</span></label>
  <span id="mcustom" style="display:none"><label>Lat <input type="number" id="mlat" step="0.01" style="width:90px"></label> <label>Lon <input type="number" id="mlon" step="0.01" style="width:90px"></label></span></div>
  <iframe id="mframe" class="mapframe" allow="fullscreen" referrerpolicy="no-referrer-when-downgrade" title="Windy weather map"></iframe>
  <div class="note" style="margin-top:8px">Height / level applies to Wind, Temperature, Humidity and Dew point. Windy's surface wind is at 10 m, temperature at 2 m. Map by Windy.com — layers and models are theirs; use the timeline inside the map to step through the forecast.</div>`;
  const upd = () => mapSync(), bind = (id, fn) => { $('#' + id).addEventListener(id === 'mz' || id === 'mlat' || id === 'mlon' ? 'input' : 'change', e => { fn(e.target); upd(); }); };
  bind('mw', e => MAPS.w = e.value); bind('mp', e => MAPS.p = e.value); bind('mo', e => MAPS.o = e.value); bind('ml', e => MAPS.l = e.value); bind('mz', e => MAPS.z = +e.value);
  bind('mpr', e => MAPS.pr = e.checked); bind('mmk', e => MAPS.mk = e.checked); bind('mlat', e => MAPS.lat = +e.value || 0); bind('mlon', e => MAPS.lon = +e.value || 0);
  $$('[data-mp]').forEach(b => b.onclick = () => { const p = MAP_PRESETS[+b.dataset.mp]; MAPS.o = p[1]; MAPS.p = p[2]; MAPS.l = p[3]; upd(); });
  if (MAPS.w !== 'custom' && !W(MAPS.w)) MAPS.w = cfg.widgets[0].id; upd();
}

/* ---------- appearance ---------- */
function pageThemes() {
  const cur = resolveTheme();
  main.innerHTML = `<div class="head"><div><h1>Appearance</h1><div class="note">Themes, light / dark mode and animated seasons for this control panel</div></div></div>
  <div class="card2" style="max-width:none"><h3>Mode</h3><div class="wa"><button class="g ${PP.mode === 'dark' ? 'b' : ''}" data-mode="dark">${ic('moon')} Dark</button><button class="g ${PP.mode === 'light' ? 'b' : ''}" data-mode="light">${ic('sun')} Light</button></div>
  <h3>Animations</h3><div class="fr" style="border:0"><label>Animated backgrounds<small>Snow, leaves, petals, bats, rain…</small></label><label class="sw"><input type="checkbox" id="fxsw" ${PP.fx ? 'checked' : ''}><i></i></label></div>
  <h3>Theme</h3><div class="note">“Auto” picks the season by date — right now: <b>${PANEL_THEMES[autoSeason()].n} ${PANEL_THEMES[autoSeason()].season || ''}</b></div>
  <div class="themegal"><button class="tg ${PP.theme === 'auto' ? 'on' : ''}" data-pt="auto" style="background:linear-gradient(135deg,#f97316,#38bdf8,#ef4444)">🗓️ Auto (season)<small>changes through the year</small></button>
  ${Object.entries(PANEL_THEMES).map(([k, t]) => `<button class="tg ${PP.theme === k ? 'on' : ''}" data-pt="${k}" style="background:linear-gradient(135deg,${t.d[1]},${t.d[0]});border-bottom:5px solid ${t.ac}">${t.season || ''} ${t.n}<small>${t.fx ? 'animated' : 'static'}</small></button>`).join('')}</div></div>`;
}

/* ---------- settings + backup ---------- */
function pageSettings() {
  const gn = (k, a, b, s = 1) => `<input type="number" data-k="${k}" data-t="num" min="${a}" max="${b}" step="${s}" style="width:90px">`;
  main.innerHTML = `<div class="head"><h1>Settings &amp; alerts</h1></div><div class="form card2" data-scope="global">
  <h3>General</h3>${fr('Refresh weather every', sel('refreshMins', [[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']], 'num'))}${fr('Clock', sel('clock24', [['true', '24-hour'], ['false', '12-hour']], 'bool'))}${fr('Start with Windows', chk('startWithWindows'))}
  <h3>Notifications</h3>${fr('Desktop notifications', chk('notify'), 'Master switch — each widget can also opt out')}${fr('Official weather warnings', chk('warnNotify'), 'Met Office / NWS, as soon as they appear')}
  ${fr('Notify for', sel('warnMinLevel', [[1, 'Yellow and above'], [2, 'Amber and above'], [3, 'Red only']], 'num'))}${fr('Try it', '<button class="g" id="tnote">🔔 Send test notification</button>')}
  <h3>Forecast-based alert thresholds</h3>${fr('"Cold" when daytime high ≤', gn('alertCold', -30, 30) + ' °C')}${fr('Frost when low ≤', gn('alertFrost', -20, 10) + ' °C')}${fr('Hard frost when low ≤', gn('alertHard', -40, 10) + ' °C')}${fr('Ground frost when low ≤', gn('alertGround', -10, 15) + ' °C')}
  ${fr('Strong winds — gusts ≥', gn('windStrong', 15, 120) + ' mph')}${fr('Damaging gusts ≥', gn('windSevere', 20, 150) + ' mph')}${fr('Heavy rain — daily total ≥', gn('alertRain', 2, 150) + ' mm', 'Very heavy at double')}${fr('Hot when high ≥', gn('alertHeat', 15, 50) + ' °C', 'Extreme at +5')}
  <h3>Performance</h3><div class="note">Low memory mode turns off graphics acceleration and makes all widgets share one renderer process.</div>${fr('Low memory mode', chk('lowMemory'), 'Needs a restart. Animations may be less smooth.')}
  ${fr('Memory in use now', '<b id="memnow">…</b> <button class="g" id="memref">Refresh</button> <button class="g" id="restartbtn">Restart now</button><div class="note" id="memdetail" style="margin-top:6px"></div><div class="note" id="memnote"></div>', 'Compare with the mode on and off.')}
  <h3>Tray icon</h3>${fr('Temperature in tray icon', chk('trayTemp'))}${fr('Use location from', `<select data-k="trayWidget"><option value="">First widget</option>${cfg.widgets.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select>`)}
  <h3>Control panel</h3>${fr('Preferred port', gn('panelPort', 1024, 65535), 'Applies after restarting Swale Weather Desk')}
  <div style="padding-top:14px"><button class="b" id="rall">Refresh all weather now</button></div></div>`;
  syncInputs(); loadMem();
}
let memTimer;
async function loadMem() {
  const el = $('#memnow'); if (!el) return;
  try {
    const m = await api('/memory'); el.textContent = m.totalMB + ' MB';
    $('#memdetail').textContent = m.processes + ' processes: ' + Object.entries(m.groups).map(([k, v]) => k + ' ' + v.mb + ' MB').join(', ');
    const want = !!cfg.global.lowMemory;
    $('#memnote').textContent = want !== m.lowMemoryActive ? (want ? '⚠ Low memory mode is switched on but not active yet. Restart to apply it.' : '⚠ Low memory mode is switched off but still active. Restart to apply.') : (m.lowMemoryActive ? 'Low memory mode is active.' : 'Low memory mode is off.');
  } catch { el.textContent = 'unavailable'; }
  clearTimeout(memTimer); if (curPage() === 'settings') memTimer = setTimeout(loadMem, 4000);
}
main.addEventListener('click', async e => {
  if (e.target.id === 'memref') loadMem();
  if (e.target.id === 'restartbtn' && confirm('Restart Swale Weather Desk now? The widgets close and reopen in a few seconds.')) {
    try { await api('/restart', 'POST'); toast('Restarting… reopen the control panel from the tray in a few seconds.'); } catch (er) { toast(er.message); }
  }
});
main.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.k === 'lowMemory') setTimeout(loadMem, 600); });
async function loadAbout() {
  try {
    const a = await api('/about'), link = document.getElementById('supportlink'); if (!link) return;
    document.getElementById('aboutver').textContent = 'Your version is ' + a.version + '.';
    const body = 'Version: ' + a.version + '\nSystem: ' + navigator.userAgent + '\n\nWhat happened:\n';
    link.href = 'mailto:supportdesk@swaleweather.com?subject=' + encodeURIComponent('Swale Weather Desk support (v' + a.version + ')') + '&body=' + encodeURIComponent(body);
  } catch (e) { /* the plain link still works */ }
}
function pageBackup() {
  main.innerHTML = `<div class="head"><h1>Backup</h1></div><div class="card2"><h3>Export</h3><div class="note">Download all widgets and settings as a JSON file.</div><button class="b" id="exp">Export configuration</button>
  <h3>Import</h3><div class="note">Replaces your current widgets and settings with those in a Swale Weather Desk export.</div><input type="file" id="imp" accept=".json,application/json">
  <h3>Help and support</h3><div class="note">Something not working, or a question? Email <a id="supportlink" target="_blank" rel="noopener" style="color:var(--ac,#5bc0de)" href="mailto:supportdesk@swaleweather.com?subject=Swale%20Weather%20Desk%20support">supportdesk@swaleweather.com</a>. Say what you were doing and attach a screenshot if you can. <span id="aboutver"></span><br>News and updates: <a href="https://www.facebook.com/SwaleWeather" target="_blank" rel="noopener" style="color:var(--ac,#5bc0de)">facebook.com/SwaleWeather</a> (@SwaleWeather)</div>
  <h3>About</h3><div class="note">Weather data by Open-Meteo.com · UK warnings © Met Office · US alerts from the National Weather Service · Maps by Windy.com. This panel only listens on your own PC (127.0.0.1) and needs the private token Swale Weather Desk puts in the link it opens from the tray.</div></div>`;
}
main.addEventListener('change', async e => {
  if (e.target.id !== 'imp' || !e.target.files[0]) return;
  try { await api('/import', 'POST', JSON.parse(await e.target.files[0].text())); toast('Imported'); location.hash = '#/widgets'; } catch (er) { toast('Import failed: ' + er.message); }
});

/* ---------- forecast models: compare, verify, blend ---------- */
let mdData = null, mdMetric = ls.get('sgMdMetric', 'tmax'), mdT, mdId = null;
const MPAL = ['#38bdf8', '#f472b6', '#34d399', '#fbbf24', '#a78bfa', '#fb923c', '#60a5fa', '#f87171', '#2dd4bf', '#c084fc'];
const MD_METRICS = { tmax: 'Max temperature', tmin: 'Min temperature', rain: 'Rain (daily total)', gust: 'Wind gusts' };
const mdUnit = k => (k === 'tmax' || k === 'tmin' ? mdData.units.t : k === 'rain' ? 'mm' : mdData.units.w);
const mdFmt = (k, v) => (v == null ? '–' : k === 'gust' ? Math.round(v) : v.toFixed(1));
async function pageModels(force) {
  const ws = cfg.widgets; mdId = ls.get('sgMd', ''); if (!W(mdId)) mdId = (ws.find(w => w.type !== 'taskbar') || ws[0]).id; ls.set('sgMd', mdId);
  main.innerHTML = `<div class="head"><div><h1>Forecast models</h1><div class="note">Compare weather models, see which is most accurate near you, and blend them into your own forecast — <b>Swale Blend</b></div></div>
  <div class="wa"><select id="mdw">${ws.map(w => `<option value="${w.id}" ${w.id === mdId ? 'selected' : ''}>${esc(w.name)} — ${esc(w.city)}</option>`).join('')}</select><button class="g" id="mdref">⟳ Re-verify</button></div></div>
  <div id="mdbody" class="note">Loading models and 30 days of verification data — this can take a few seconds…</div>`;
  $('#mdw').onchange = e => { ls.set('sgMd', e.target.value); pageModels(); };
  try { mdData = await api('/models?id=' + mdId + (force ? '&force=1' : '')); drawModels(); } catch (e) { $('#mdbody').innerHTML = 'Could not load model data: ' + esc(e.message) + '. Check your connection and try again.'; }
}
function mdChart(d, k) {
  const c = d.compare, ids = Object.keys(c.models), n = c.time.length, Wd = 940, Ht = 300, pl = 44, pr = 14, pt = 16, pb = 34;
  const all = ids.flatMap(i => c.models[i][k]).concat(c.blend[k]).filter(v => v != null); if (!all.length) return '<div class="note">No data</div>';
  let mn = Math.min(...all), mx = Math.max(...all); if (mx - mn < 1) { mx += .5; mn -= .5; } const pad = (mx - mn) * .08; mn -= pad; mx += pad;
  const xs = i => pl + (Wd - pl - pr) * (i + .5) / n, ys = v => pt + (Ht - pt - pb) * (1 - (v - mn) / (mx - mn));
  const path = a => { let s = '', pen = false; a.forEach((v, i) => { if (v == null) { pen = false; return; } s += (pen ? 'L' : 'M') + xs(i).toFixed(1) + ',' + ys(v).toFixed(1); pen = true; }); return s; };
  const env = []; for (let i = 0; i < n; i++) { const v = ids.map(m => c.models[m][k][i]).filter(x => x != null); env.push(v.length > 1 ? [Math.min(...v), Math.max(...v)] : null); }
  const up = env.map((e, i) => e && `${xs(i).toFixed(1)},${ys(e[1]).toFixed(1)}`).filter(Boolean), dn = env.map((e, i) => e && `${xs(i).toFixed(1)},${ys(e[0]).toFixed(1)}`).filter(Boolean).reverse();
  const ticks = [0, 1, 2, 3, 4].map(t => mn + (mx - mn) * t / 4).map(v => `<line x1="${pl}" x2="${Wd - pr}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}" stroke="var(--k-line)"/><text x="${pl - 6}" y="${(ys(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--k-mut)">${k === 'gust' ? Math.round(v) : v.toFixed(1)}</text>`).join('');
  const lab = c.time.map((t, i) => `<text x="${xs(i).toFixed(1)}" y="${Ht - 10}" text-anchor="middle" font-size="11" fill="var(--k-mut)">${new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' })}</text>`).join('');
  const lines = ids.map((m, j) => `<path d="${path(c.models[m][k])}" fill="none" stroke="${MPAL[j % 10]}" stroke-width="1.6" opacity=".85"/>`).join('');
  const blend = `<path d="${path(c.blend[k])}" fill="none" stroke="var(--k-text)" stroke-width="3.4" stroke-linecap="round"/>` + c.blend[k].map((v, i) => v == null ? '' : `<circle cx="${xs(i).toFixed(1)}" cy="${ys(v).toFixed(1)}" r="3.4" fill="var(--k-ac)" stroke="var(--k-text)" stroke-width="1.5"/>`).join('');
  const legend = ids.map((m, j) => `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px"><i style="width:14px;height:3px;background:${MPAL[j % 10]};display:inline-block;border-radius:2px"></i>${esc(MD.BY_ID[m].name)}</span>`).join('') + '<span style="display:inline-flex;align-items:center;gap:5px"><i style="width:14px;height:5px;background:var(--k-text);display:inline-block;border-radius:3px"></i><b>Swale Blend</b></span>';
  return `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" style="min-width:680px">${ticks}${up.length > 1 ? `<polygon points="${up.join(' ')} ${dn.join(' ')}" fill="var(--k-ac)" opacity=".13"/>` : ''}${lines}${blend}${lab}</svg><div class="note" style="margin-top:6px">${legend}<br>Shaded band = range across all models · values in ${mdUnit(k)}</div>`;
}
function drawModels() {
  const d = mdData, b = $('#mdbody'); if (!d || !b) return; const S = d.settings, c = d.compare, ids = Object.keys(c.models), w = W(mdId), skill = d.skill;
  const chips = MD.MODELS.map(m => `<button class="g ${S.models.includes(m.id) ? 'on' : ''}" data-md="${m.id}" title="${esc(m.note)}">${esc(m.name)}${m.kind === 'ai' ? ' · AI' : ''}</button>`).join('');
  const manual = S.blendMode === 'manual' ? S.models.map(id => `<div class="fr"><label>${esc(MD.BY_ID[id].name)}</label><div><input type="range" min="0" max="100" data-bw="${id}" value="${S.blendWeights[id] ?? 50}"><span class="val">${S.blendWeights[id] ?? 50}</span></div></div>`).join('') : '';
  const rows = skill ? Object.entries(skill).sort((a, b) => a[1].err - b[1].err) : [], medal = ['🥇', '🥈', '🥉'];
  const sk = skill ? `<div class="note" style="margin-bottom:8px">Verified over ${d.skillRange[0]} → ${d.skillRange[1]} (${rows[0] ? rows[0][1].n : 0} days) against ERA5 reanalysis — a stand-in for observations, so treat small differences with care. Lower error is better.</div>
    <div class="tblwrap" style="padding:0"><table class="hr"><thead><tr><th>Model</th><th>Max temp error</th><th>Min temp error</th><th>Wind error</th><th>Rain error</th><th>Wet/dry right</th><th>Score</th><th>Blend weight</th></tr></thead><tbody>
    ${rows.map(([id, s], i) => `<tr><td>${medal[i] || ''} <b>${esc(MD.BY_ID[id].name)}</b></td><td>${s.tmaxMae.toFixed(1)}° <span class="note">(${s.tmaxBias >= 0 ? '+' : ''}${s.tmaxBias.toFixed(1)} bias)</span></td><td>${s.tminMae.toFixed(1)}° <span class="note">(${s.tminBias >= 0 ? '+' : ''}${s.tminBias.toFixed(1)})</span></td><td>${s.windMae != null ? s.windMae.toFixed(1) + ' km/h' : '–'}</td><td>${s.rainMae != null ? s.rainMae.toFixed(1) + ' mm' : '–'}</td><td>${s.rainHit != null ? Math.round(s.rainHit * 100) + '%' : '–'}</td><td><b>${s.err.toFixed(2)}</b></td><td><span class="wbar"><i style="width:${Math.round((c.weights[id] || 0) * 100)}%"></i></span>${Math.round((c.weights[id] || 0) * 100)}%</td></tr>`).join('')}</tbody></table></div>
    <div class="note" style="margin-top:6px">Errors are mean absolute errors in °C / km/h / mm. “Bias” is how much warmer (+) or colder (−) than reality the model runs here.</div>`
    : `<div class="note">${esc(d.skillError || 'No verification data yet')}. Blending still works — it falls back to equal weights.</div>`;
  const cols = ids.map(m => `<th style="color:${MPAL[ids.indexOf(m) % 10]}">${esc(MD.BY_ID[m].name)}</th>`).join('');
  const tbl = c.time.map((t, i) => `<tr><td>${new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</td>${ids.map(m => `<td>${mdFmt(mdMetric, c.models[m][mdMetric][i])}</td>`).join('')}<td style="font-weight:700;color:var(--k-ac)">${mdFmt(mdMetric, c.blend[mdMetric][i])}</td><td>${c.spread[mdMetric][i] != null ? '±' + mdFmt(mdMetric, c.spread[mdMetric][i]) : '–'}</td><td>${c.level[i] != null ? `<span class="agr l${c.level[i]}">${['Low', 'Medium', 'High'][c.level[i]]} ${c.confidence[i]}%</span>` : '–'}</td></tr>`).join('');
  b.innerHTML = `<div class="card2" style="max-width:none"><h3>1 · Choose your models</h3><div class="note">Pick at least two. Hover a model for details. ${d.missing.length ? `<b>No data here for:</b> ${d.missing.map(i => esc(MD.BY_ID[i].name)).join(', ')}.` : ''}</div><div class="chips" style="margin-top:10px">${chips}</div></div>
  <div class="card2 form" style="max-width:none" data-scope="none"><h3>2 · Build your blend — Swale Blend</h3>
  ${fr('How to weight models', `<select id="bmode"><option value="equal" ${S.blendMode === 'equal' ? 'selected' : ''}>Equal — every model counts the same</option><option value="skill" ${S.blendMode === 'skill' ? 'selected' : ''}>Skill-weighted — learns from recent accuracy here (recommended)</option><option value="manual" ${S.blendMode === 'manual' ? 'selected' : ''}>Manual — you set the weights</option></select>`)}
  ${fr('Correct known bias', `<label class="sw"><input type="checkbox" id="bbias" ${S.blendBias ? 'checked' : ''}><i></i></label>`, 'Removes each model’s typical warm/cold and wind error')}${manual}
  ${fr('Use on this widget', w && w.model === 'blend' ? '✅ <b>This widget already uses Swale Blend</b> <button class="g" id="usedef">Switch to best match</button>' : '<button class="b" id="usebl">🧪 Use Swale Blend on “' + esc(w ? w.name : '') + '”</button>', 'Widgets show 🧪 and a coloured model-agreement dot on each forecast day')}</div>
  <div class="card2" style="max-width:none"><h3>3 · How accurate has each model been near you?</h3>${sk}</div>
  <div class="card2" style="max-width:none"><h3>4 · 14-day comparison</h3><div class="chips" style="margin-top:6px">${Object.entries(MD_METRICS).map(([k, n]) => `<button class="g ${k === mdMetric ? 'on' : ''}" data-metric="${k}">${n}</button>`).join('')}</div>
  <div class="chartbox" style="overflow-x:auto">${mdChart(d, mdMetric)}</div><div class="tblwrap" style="padding:0"><table class="hr"><thead><tr><th>Day</th>${cols}<th style="color:var(--k-ac)">Blend</th><th>Spread</th><th>Agreement</th></tr></thead><tbody>${tbl}</tbody></table></div>
  <div class="note" style="margin-top:8px">Agreement shows how closely your models agree — when they diverge, confidence is lower. Short-range models (UKV, AROME) drop out automatically after their forecast range.</div></div>`;
}
function mdSave(p) {
  Object.assign(mdData.settings, p); saveGlobal(p); clearTimeout(mdT);
  mdT = setTimeout(async () => { try { mdData = await api('/models?id=' + mdId); if (curPage() === 'models') drawModels(); } catch (e) { toast('Update failed: ' + e.message); } }, 1100);
}
main.addEventListener('click', e => {
  if (curPage() !== 'models' || !mdData) return;
  const c = e.target.closest('[data-md]');
  if (c) { const s = new Set(mdData.settings.models); s.has(c.dataset.md) ? s.delete(c.dataset.md) : s.add(c.dataset.md); if (s.size < 2) return toast('Keep at least two models selected'); mdSave({ models: MD.IDS.filter(i => s.has(i)) }); c.classList.toggle('on'); return; }
  const m = e.target.closest('[data-metric]'); if (m) { mdMetric = m.dataset.metric; ls.set('sgMdMetric', mdMetric); drawModels(); return; }
  if (e.target.id === 'mdref') return pageModels(true);
  if (e.target.id === 'usebl') { save(mdId, { model: 'blend' }); W(mdId).model = 'blend'; toast('Widget now uses Swale Blend'); drawModels(); }
  if (e.target.id === 'usedef') { save(mdId, { model: 'default' }); W(mdId).model = 'default'; toast('Widget switched to best match'); drawModels(); }
});
main.addEventListener('change', e => {
  if (curPage() !== 'models' || !mdData) return;
  if (e.target.id === 'bmode') mdSave({ blendMode: e.target.value });
  if (e.target.id === 'bbias') mdSave({ blendBias: e.target.checked });
  if (e.target.matches('[data-bw]')) { const bw = { ...mdData.settings.blendWeights }; $$('[data-bw]').forEach(x => { bw[x.dataset.bw] = +x.value; }); mdSave({ blendWeights: bw }); }
});
main.addEventListener('input', e => { if (e.target.matches && e.target.matches('[data-bw]')) e.target.nextElementSibling.textContent = e.target.value; });

/* ---------- routing + live updates ---------- */
function render() {
  const [pg, id] = location.hash.slice(2).split('/'), page = pg || 'widgets';
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (page === 'widget' ? 'widgets' : page))); edId = null;
  ({ widget: () => pageEditor(id), forecast: pageForecast, models: () => pageModels(false), warnings: pageWarnings, news: () => pageNews(false), map: pageMap, themes: pageThemes, settings: pageSettings, backup: pageBackup }[page] || pageWidgets)();
}
let rq; const later = fn => { cancelAnimationFrame(rq); rq = requestAnimationFrame(fn); };
const curPage = () => location.hash.slice(2).split('/')[0] || 'widgets';
function live() {
  const es = new EventSource('/api/events?t=' + encodeURIComponent(TOKEN));
  es.addEventListener('config', ev => {
    const c = JSON.parse(ev.data); if (edId && pend[edId]) return; cfg = { global: c.global, widgets: c.widgets };
    later(() => { sidebarInfo(); const pg = curPage();
      if (edId) { const w = W(edId); if (!w) location.hash = '#/widgets'; else if (w.type !== edType) pageEditor(edId); else { syncInputs(); renderPreview(); } }
      else if (pg === 'widgets') pageWidgets(); else if (pg === 'warnings') pageWarnings(); else if (pg === 'settings') syncInputs(); });
  });
  es.addEventListener('weather', ev => {
    const d = JSON.parse(ev.data); states[d.id] = d.state;
    later(() => { sidebarInfo(); const pg = curPage();
      if (edId) renderPreview(); else if (pg === 'widgets') pageWidgets(); else if (pg === 'warnings') pageWarnings(); else if (pg === 'forecast' && d.id === fcId) api('/weather/' + fcId).then(x => { fcData = x; drawForecast(); }).catch(() => {}); });
  });
}
(async () => {
  applyPanelTheme(); drawMode();
  if (!TOKEN) { main.innerHTML = '<h1>Open this page from the Swale Weather Desk tray icon</h1><p class="note">Right-click the Swale Weather Desk icon in the system tray → “Open control panel”.</p>'; return; }
  try { const c = await api('/config'); cfg = { global: c.global, widgets: c.widgets }; states = c.states; } catch (e) { main.innerHTML = '<h1>Could not connect</h1><p class="note">Re-open the panel from the Swale Weather Desk tray menu.</p>'; return; }
  sidebarInfo(); window.onhashchange = render; render(); live();
})();
