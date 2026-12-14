const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, screen, Notification, shell } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');
const C = require('./common.js');
const { buildUrl, analyse, trayBitmap, tempColor } = require('./weather.js');
const { warnTarget, fetchWarnings, REGIONS } = require('./warnings.js');
const { fetchNews } = require('./news.js');
const MD = require('./models.js');

// Low memory mode has to be decided before Electron starts its engine, so read the setting straight from disk.
let LOW_MEM = false;
try { LOW_MEM = !!JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')).global.lowMemory; } catch {}
if (LOW_MEM) {
  app.disableHardwareAcceleration();                            // no separate GPU process
  app.commandLine.appendSwitch('renderer-process-limit', '1');  // every widget window shares one renderer process
  app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192');
}
const { startServer } = require('./server.js');

const GLOBAL = { refreshMins: 15, clock24: true, startWithWindows: false, notify: true, alertCold: 5, alertFrost: 0, alertHard: -3, alertGround: 2,
  trayTemp: false, trayWidget: '', panelPort: 47831, token: '', windStrong: 40, windSevere: 55, alertRain: 15, alertHeat: 30, warnNotify: true, warnMinLevel: 1, seen: [],
  models: MD.DEFAULT_MODELS, blendMode: 'skill', blendBias: true, blendWeights: {}, lowMemory: false };
const WIDGET = {
  name: 'Weather', type: 'full', model: 'default', enabled: true, city: 'London', country: 'United Kingdom', lat: 51.5072, lon: -0.1276, tempUnit: 'celsius', windUnit: 'mph',
  theme: 'auto', custom: { c1: '#4facfe', c2: '#7c3aed', angle: 155, text: 'light' }, accent: '', radius: null, font: 'theme', opacity: 90,
  x: null, y: null, w: 400, h: 700, alwaysOnTop: false, locked: false, clickThrough: false,
  stats: ['hum', 'wind', 'sunrise', 'sunset'], showAlerts: true, showDays: true, daysCount: 7, showBars: true, showPop: true, showFeels: true, showFooter: true, notify: true,
  warnSource: 'auto', warnRegion: 'auto', showWarnings: true, showTime: true, showSeconds: false, showDate: true, tbTime: false, tbWarn: true,
  tbSide: 'right', tbOffset: 210, tbBg: 'glass', tbIcon: true, tbTemp: true, tbLoc: false, tbCond: false, tbFeels: false, tbHiLo: false, tbWind: false, tbHum: false, tbRain: false, tbAlert: true
};
const TYPE_DEF = { full: { w: 400, h: 700 }, compact: { w: 380, h: 320 }, mini: { w: 190, h: 120 }, taskbar: {} };
const BASE = { full: [400, 540], compact: [380, 280], mini: [190, 100] }; // [base CSS width, min CSS height]
const THEME_IDS = ['auto', 'aurora', 'midnight', 'sunset', 'forest', 'frost', 'cyberpunk', 'matrix', 'hud', 'synthwave', 'terminal', 'holo', 'carbon', 'deepspace', 'quantum', 'icecore', 'ember', 'custom'];
const FONT_IDS = ['segoe', 'mono', 'bahn', 'serif', 'rounded'], STAT_IDS = ['hum', 'wind', 'gust', 'press', 'cloud', 'uv', 'sunrise', 'sunset'], HEX = /^#[0-9a-fA-F]{6}$/;
const G_NUM = { refreshMins: [1, 720], alertCold: [-30, 30], alertFrost: [-20, 10], alertHard: [-40, 10], alertGround: [-10, 15], panelPort: [1024, 65535], windStrong: [15, 120], windSevere: [20, 150], alertRain: [2, 150], alertHeat: [15, 50], warnMinLevel: [1, 3] };
const G_BOOL = ['clock24', 'startWithWindows', 'notify', 'trayTemp', 'warnNotify', 'lowMemory'];

let cfg, server, tray, trayImg, timer, saveT, rs = null;
const wins = new Map(), pills = new Map(), pillW = new Map(), cache = new Map(), wcache = new Map(), mcache = new Map(), skills = new Map();
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cfgOf = id => cfg.widgets.find(w => w.id === id);
const wkey = w => `${w.lat},${w.lon},${w.tempUnit},${w.windUnit},${w.model || 'default'}${w.model === 'blend' ? ':' + cfg.global.models.join('+') : ''}`;
const unitsOf = w => ({ t: w.tempUnit === 'fahrenheit' ? 1.8 : 1, w: { mph: .621371, kmh: 1, ms: .277778, kn: .539957 }[w.windUnit] || 1 });
const thr = () => ({ cold: cfg.global.alertCold, frost: cfg.global.alertFrost, hard: cfg.global.alertHard, ground: cfg.global.alertGround, windStrong: cfg.global.windStrong, windSevere: cfg.global.windSevere, rain: cfg.global.alertRain, heat: cfg.global.alertHeat });
const seenHas = k => cfg.global.seen.includes(k);
const seenAdd = k => { cfg.global.seen.push(k); if (cfg.global.seen.length > 300) cfg.global.seen.splice(0, 100); persist(); };
const mkWidget = (type, patch = {}) => ({ ...WIDGET, ...(TYPE_DEF[type] || {}), custom: { ...WIDGET.custom }, stats: [...WIDGET.stats], ...clean(patch), id: crypto.randomBytes(4).toString('hex'), type });

/* ---------------- config ---------------- */
function migrate(o) {
  const loc = { city: o.city, country: o.country, lat: o.lat, lon: o.lon, tempUnit: o.tempUnit, windUnit: o.windUnit };
  const ws = [mkWidget('full', { ...loc, name: 'Main widget', theme: o.theme, opacity: o.opacity, alwaysOnTop: o.alwaysOnTop, w: o.w, h: o.h, x: o.x, y: o.y })];
  if (o.tbEnabled) ws.push(mkWidget('taskbar', { ...loc, name: 'Taskbar', ...Object.fromEntries(['tbSide', 'tbOffset', 'tbBg', 'tbIcon', 'tbTemp', 'tbLoc', 'tbCond', 'tbFeels', 'tbHiLo', 'tbWind', 'tbHum', 'tbRain', 'tbAlert'].map(k => [k, o[k]])) }));
  return { global: clean({ refreshMins: o.refreshMins, clock24: o.clock24, startWithWindows: o.startWithWindows, notify: o.notify, trayTemp: o.trayTemp }), widgets: ws };
}
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
function loadConfig() {
  let raw = readJson(cfgFile());
  if (!raw) { // first run after the rename (SkyGlass Weather -> Swale Weather Desk): carry settings over from the old folder
    for (const n of ['SkyGlass Weather', 'skyglass-weather']) { // previous product / package names
      const d = path.join(app.getPath('appData'), n); if (d === app.getPath('userData')) continue;
      raw = readJson(path.join(d, 'config.json')); if (raw) break;
      const o = readJson(path.join(d, 'settings.json')); if (o) { raw = migrate(o); break; }
    }
  }
  if (!raw) { const o = readJson(path.join(app.getPath('userData'), 'settings.json')); if (o) raw = migrate(o); }
  raw = raw || {};
  cfg = { global: { ...GLOBAL, ...(raw.global || {}) },
    widgets: (raw.widgets || []).map(w => ({ ...WIDGET, ...w, custom: { ...WIDGET.custom, ...(w.custom || {}) }, id: w.id || crypto.randomBytes(4).toString('hex') })) };
  if (!cfg.global.token) cfg.global.token = crypto.randomBytes(16).toString('hex');
  if (!cfg.widgets.length) cfg.widgets.push(mkWidget('full', { name: 'Home' }));
}
const saveNow = () => { try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 2)); } catch {} };
const persist = () => { clearTimeout(saveT); saveT = setTimeout(saveNow, 300); };
const pub = () => ({ global: { ...cfg.global, token: undefined, seen: undefined }, widgets: cfg.widgets });
function states() { const s = {}; cfg.widgets.forEach(w => { s[w.id] = stateFor(w); }); return s; }
function emitConfig() {
  persist();
  for (const w of [...wins.values(), ...pills.values()]) if (!w.isDestroyed()) w.webContents.send('config', { ...pub(), states: undefined });
  if (server) server.emit('config', pub());
  if (tray) tray.setContextMenu(trayMenu());
}

/* ---------------- sanitising API input ---------------- */
function sanitize(p) {
  const o = {};
  for (const [k, v] of Object.entries(p || {})) {
    if (!(k in WIDGET) || k === 'id') continue;
    const d = WIDGET[k];
    if (k === 'type') { if (TYPE_DEF[v]) o.type = v; }
    else if (k === 'theme') { if (THEME_IDS.includes(v)) o.theme = v; }
    else if (k === 'font') { if (v === 'theme' || FONT_IDS.includes(v)) o.font = v; }
    else if (k === 'accent') { if (v === '' || HEX.test(v)) o.accent = v; }
    else if (k === 'radius') { if (v === null) o.radius = null; else if (Number.isFinite(+v)) o.radius = clamp(+v, 0, 40); }
    else if (k === 'custom') { const c = {}; if (v && HEX.test(v.c1)) c.c1 = v.c1; if (v && HEX.test(v.c2)) c.c2 = v.c2; if (v && Number.isFinite(+v.angle)) c.angle = +v.angle % 360; if (v && ['light', 'dark'].includes(v.text)) c.text = v.text; o.custom = c; }
    else if (k === 'stats') { if (Array.isArray(v)) o.stats = v.filter(s => STAT_IDS.includes(s)); }
    else if (k === 'model') { if (v === 'default' || v === 'blend' || MD.IDS.includes(v)) o.model = v; }
    else if (k === 'warnSource') { if (['auto', 'metoffice', 'nws', 'off'].includes(v)) o.warnSource = v; }
    else if (k === 'warnRegion') { if (v === 'auto' || REGIONS[v]) o.warnRegion = v; }
    else if (k === 'tbSide') { if (['left', 'right'].includes(v)) o.tbSide = v; }
    else if (k === 'tbBg') { if (['glass', 'light', 'theme', 'clear', 'cleardark'].includes(v)) o.tbBg = v; }
    else if (k === 'tempUnit') { if (['celsius', 'fahrenheit'].includes(v)) o.tempUnit = v; }
    else if (k === 'windUnit') { if (['mph', 'kmh', 'ms', 'kn'].includes(v)) o.windUnit = v; }
    else if (k === 'x' || k === 'y') { if (v === null) o[k] = null; else if (Number.isFinite(+v)) o[k] = Math.round(+v); }
    else if (typeof d === 'string') o[k] = String(v).slice(0, 100);
    else if (typeof d === 'number') { if (Number.isFinite(+v)) o[k] = +v; }
    else if (typeof d === 'boolean') o[k] = !!v;
  }
  if ('opacity' in o) o.opacity = clamp(o.opacity, 30, 100);
  if ('daysCount' in o) o.daysCount = clamp(Math.round(o.daysCount), 1, 14);
  if ('lat' in o) o.lat = clamp(o.lat, -90, 90);
  if ('lon' in o) o.lon = clamp(o.lon, -180, 180);
  if ('tbOffset' in o) o.tbOffset = clamp(Math.round(o.tbOffset), 0, 3000);
  return o;
}
function normSize(w) {
  if (!BASE[w.type]) return; const [bw, mh] = BASE[w.type];
  w.w = Math.round(clamp(w.w, bw * .6, bw * 2.4)); w.h = Math.round(clamp(w.h, mh * w.w / bw, 1800));
}

/* ---------------- weather ---------------- */
function stateFor(w, full) {
  const c = cache.get(wkey(w)), t = warnTarget(w), wc = t && wcache.get(t.key);
  const warnings = (wc && wc.items) || [], warnMeta = { source: t ? (t.kind === 'mo' ? 'Met Office' : 'US National Weather Service') : null, region: t && t.region ? REGIONS[t.region] : null, fetched: wc && wc.fetched, error: wc && wc.error, supported: !!t };
  const modelLabel = w.model === 'blend' ? 'Swale Blend' : w.model && w.model !== 'default' ? (MD.BY_ID[w.model] || {}).name : null;
  if (!c || !c.data) return { data: null, alerts: [], flags: [], warnings, warnMeta, modelLabel, fetched: null, error: c ? c.error : null };
  const data = full ? c.data : { ...c.data, hourly: undefined };
  return { data, ...analyse(c.data, w.tempUnit, thr(), w.windUnit), warnings, warnMeta, modelLabel, blendInfo: c.info || null, fetched: c.fetched, error: c.error };
}
const skillKey = (w, ids) => `${(+w.lat).toFixed(2)},${(+w.lon).toFixed(2)},${[...ids].sort().join('+')}`;
const dayStr = off => new Date(Date.now() + off * 864e5).toISOString().slice(0, 10);
async function getMulti(w, ids, force) {
  const k = `${w.lat},${w.lon},${w.tempUnit},${w.windUnit},${ids.join('+')}`, c = mcache.get(k);
  if (c && !force && Date.now() - c.t < 10 * 60000) return c;
  const r = await fetch(MD.buildMultiUrl(w, ids)); if (!r.ok) throw new Error('HTTP ' + r.status);
  const per = MD.splitModels(await r.json(), ids); if (!Object.keys(per).length) throw new Error('None of the selected models cover this location');
  const e = { perModel: per, t: Date.now(), fetched: new Date().toISOString() }; mcache.set(k, e); return e;
}
async function ensureSkill(w, force) {
  const ids = cfg.global.models, k = skillKey(w, ids), c = skills.get(k);
  if (c && !force && Date.now() - c.t < 12 * 3600e3) return c;
  try {
    const start = dayStr(-36), end = dayStr(-6), u = MD.buildSkillUrls(w, ids, start, end);
    const [f, o] = await Promise.all([fetch(u.forecast), fetch(u.archive)]); if (!f.ok || !o.ok) throw new Error('HTTP ' + (f.ok ? o.status : f.status));
    const skill = MD.skillFrom(await f.json(), await o.json(), ids);
    const e = { skill, range: [start, end], fetched: new Date().toISOString(), t: Date.now(), error: Object.keys(skill).length ? null : 'No verification data available for this location' }; skills.set(k, e); return e;
  } catch (e) { const old = c || { skill: null, t: 0 }; const x = { ...old, error: e.message, t: Date.now() - 11 * 3600e3 }; skills.set(k, x); return x; }
}
const skillFor = w => skills.get(skillKey(w, cfg.global.models));
function blendFor(w, per) {
  const g = cfg.global, ids = Object.keys(per), sk = skillFor(w), skill = sk && sk.skill && Object.keys(sk.skill).length ? sk.skill : null;
  const weights = MD.weightsFor(g.blendMode, ids, g.blendWeights, skill);
  return MD.blend(per, { weights, bias: g.blendBias ? skill : null, units: unitsOf(w) });
}
function reblendAll() {
  for (const w of cfg.widgets) { if (w.model !== 'blend') continue; const c = cache.get(wkey(w)); if (c && c.raw) { const r = blendFor(w, c.raw); c.data = r.data; c.info = r.info; } }
}
async function fetchKey(w) {
  const k = wkey(w), old = cache.get(k) || {};
  try {
    if (w.model === 'blend') {
      const m = await getMulti(w, cfg.global.models);
      if (cfg.global.blendMode === 'skill' || cfg.global.blendBias) await ensureSkill(w);
      const r = blendFor(w, m.perModel); cache.set(k, { raw: m.perModel, data: r.data, info: r.info, fetched: m.fetched, error: null });
    } else {
      const sel = w.model && w.model !== 'default' ? w.model : null;
      const r = await fetch(buildUrl(w) + (sel ? `&models=${sel}` : '')); if (!r.ok) throw new Error('HTTP ' + r.status);
      let data = await r.json();
      if (sel) { data = MD.splitModels(data, [sel])[sel]; if (!data) throw new Error(`${MD.BY_ID[sel].name} has no data for this location`); }
      cache.set(k, { data, fetched: new Date().toISOString(), error: null });
    }
  } catch (e) { cache.set(k, { ...old, error: e.message }); }
}
// Data for the control panel's Models page
async function getModels(id, force) {
  const w = cfgOf(id); if (!w) return null; const ids = cfg.global.models;
  const m = await getMulti(w, ids, force), sk = await ensureSkill(w, force), skill = sk.skill && Object.keys(sk.skill).length ? sk.skill : null;
  const per = m.perModel, g = cfg.global, weights = MD.weightsFor(g.blendMode, Object.keys(per), g.blendWeights, skill);
  const br = MD.blend(per, { weights, bias: g.blendBias ? skill : null, units: unitsOf(w) });
  return { compare: MD.compareView(per, br, 14), skill, skillRange: sk.range, skillError: sk.error, skillFetched: sk.fetched, fetched: m.fetched, missing: ids.filter(i => !per[i]),
    units: { t: w.tempUnit === 'fahrenheit' ? '°F' : '°C', w: { mph: 'mph', kmh: 'km/h', ms: 'm/s', kn: 'kn' }[w.windUnit] }, settings: { models: g.models, blendMode: g.blendMode, blendBias: g.blendBias, blendWeights: g.blendWeights } };
}
async function fetchWarnKey(t) { const r = await fetchWarnings(t); const old = wcache.get(t.key) || {}; wcache.set(t.key, r.error ? { ...old, error: r.error } : r); }
function pushAll() {
  for (const w of cfg.widgets) {
    const st = stateFor(w), win = wins.get(w.id) || pills.get(w.id);
    if (win && !win.isDestroyed()) win.webContents.send('weather', st);
    if (server) server.emit('weather', { id: w.id, state: st });
  }
  updateTray();
}
async function refreshAll() {
  const seen = new Set(), wseen = new Set();
  const jobs = cfg.widgets.filter(w => !seen.has(wkey(w)) && seen.add(wkey(w))).map(fetchKey);
  cfg.widgets.forEach(w => { const t = warnTarget(w); if (t && !wseen.has(t.key)) { wseen.add(t.key); jobs.push(fetchWarnKey(t)); } });
  await Promise.all(jobs); reblendAll(); pushAll(); notifyAlerts();
}
function toast(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body }); n.on('click', () => openPanel('/warnings')); n.show();
}
function notifyAlerts() {
  if (!cfg.global.notify) return;
  for (const w of cfg.widgets) {
    if (!w.notify) continue; const st = stateFor(w);
    for (const a of st.alerts) { if (a.day > 1) continue; const k = wkey(w) + a.type + a.date; if (seenHas(k)) continue; seenAdd(k); toast(`${a.icon} ${a.text}`, `${w.city}: ${a.detail}`); }
    if (cfg.global.warnNotify) for (const x of st.warnings) {
      if (x.level < cfg.global.warnMinLevel) continue; const k = 'w:' + x.id; if (seenHas(k)) continue; seenAdd(k);
      toast(`⚠ ${x.title}`, `${w.city} · ${x.valid || x.text.slice(0, 120)}`);
    }
  }
}
const schedule = () => { clearInterval(timer); timer = setInterval(refreshAll, cfg.global.refreshMins * 60000); };

/* ---------------- windows ---------------- */
function applyWidget(w, win) {
  win.setAlwaysOnTop(!!w.alwaysOnTop, 'floating');
  win.setIgnoreMouseEvents(!!w.clickThrough, { forward: true });
  const b = win.getBounds();
  if (w.x != null && (Math.abs(b.x - w.x) > 1 || Math.abs(b.y - w.y) > 1 || Math.abs(b.width - w.w) > 1 || Math.abs(b.height - w.h) > 1)) win.setBounds({ x: w.x, y: w.y, width: w.w, height: w.h });
  win.webContents.setZoomFactor(w.w / BASE[w.type][0]);
}
function createWidget(w) {
  normSize(w);
  if (w.x == null || w.y == null) { const wa = screen.getPrimaryDisplay().workArea, n = wins.size; w.x = Math.max(wa.x, wa.x + wa.width - w.w - 24 - n * 36); w.y = wa.y + 24 + n * 36; }
  const win = new BrowserWindow({ x: w.x, y: w.y, width: w.w, height: w.h, minWidth: 100, minHeight: 60, frame: false, transparent: true, resizable: true, maximizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, show: false, icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win._type = w.type; wins.set(w.id, win);
  win.loadFile('widget.html', { query: { id: w.id } });
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(w.w / BASE[w.type][0]));
  win.once('ready-to-show', () => { const c = cfgOf(w.id); if (c) applyWidget(c, win); win.show(); });
  win.on('moved', () => { const c = cfgOf(w.id); if (!c || win.isDestroyed()) return; [c.x, c.y] = win.getPosition(); emitConfig(); });
  win.on('closed', () => { if (wins.get(w.id) === win) wins.delete(w.id); });
}
function placePill(w) {
  const win = pills.get(w.id); if (!win || win.isDestroyed()) return;
  const d = screen.getPrimaryDisplay(), b = d.bounds, wa = d.workArea; let tbH, y0;
  if (wa.width < b.width || (wa.y === b.y && wa.height === b.height)) { tbH = 48; y0 = b.y + b.height - 48; }
  else if (wa.y > b.y) { tbH = wa.y - b.y; y0 = b.y; } else { tbH = b.height - wa.height; y0 = wa.y + wa.height; }
  const h = Math.max(28, Math.min(40, tbH - 8)), pw = pillW.get(w.id) || 160;
  const nb = { x: w.tbSide === 'left' ? b.x + w.tbOffset : b.x + b.width - pw - w.tbOffset, y: y0 + Math.round((tbH - h) / 2), width: pw, height: h }, ob = win.getBounds();
  if (nb.x !== ob.x || nb.y !== ob.y || nb.width !== ob.width || nb.height !== ob.height) win.setBounds(nb);
  win.setAlwaysOnTop(true, 'screen-saver'); win.moveTop();
}
const raisePills = () => pills.forEach(p => { if (!p.isDestroyed() && p.isVisible()) p.moveTop(); });
function createPill(w) {
  const win = new BrowserWindow({ width: 160, height: 36, frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false } });
  win._type = 'taskbar'; pills.set(w.id, win);
  win.loadFile('taskbar.html', { query: { id: w.id } });
  win.once('ready-to-show', () => { const c = cfgOf(w.id); if (c) placePill(c); win.showInactive(); });
  win.on('closed', () => { if (pills.get(w.id) === win) pills.delete(w.id); });
}
function syncWindows() {
  for (const m of [wins, pills]) for (const [id, win] of [...m]) {
    const w = cfgOf(id);
    if (!w || !w.enabled || win._type !== w.type) { m.delete(id); if (!win.isDestroyed()) win.destroy(); }
  }
  for (const w of cfg.widgets) {
    if (!w.enabled) continue;
    if (w.type === 'taskbar') { if (!pills.has(w.id)) createPill(w); else placePill(w); }
    else if (!wins.has(w.id)) createWidget(w); else applyWidget(w, wins.get(w.id));
  }
}
const toggleAll = () => { const vis = [...wins.values()].some(w => w.isVisible()); wins.forEach(w => (vis ? w.hide() : w.show())); };

/* ---------------- CRUD used by IPC + web panel ---------------- */
function updateWidget(id, patch) {
  const w = cfgOf(id); if (!w) return null;
  const p = sanitize(patch), k0 = wkey(w), was = w.type;
  if (p.custom) p.custom = { ...w.custom, ...p.custom };
  Object.assign(w, p);
  if (p.type && p.type !== was && TYPE_DEF[p.type].w) { w.w = TYPE_DEF[p.type].w; w.h = TYPE_DEF[p.type].h; }
  normSize(w); syncWindows(); emitConfig();
  const t = warnTarget(w), need = [];
  if (wkey(w) !== k0 && !cache.has(wkey(w))) need.push(fetchKey(w));
  if (t && !wcache.has(t.key)) need.push(fetchWarnKey(t));
  if (need.length) Promise.all(need).then(() => { pushAll(); notifyAlerts(); }); else if (wkey(w) !== k0 || 'warnSource' in p || 'warnRegion' in p) pushAll();
  return w;
}
function addWidget(type, patch) {
  type = TYPE_DEF[type] ? type : 'full'; const first = cfg.widgets[0] || WIDGET;
  const w = mkWidget(type, { ...sanitize(patch), city: first.city, country: first.country, lat: first.lat, lon: first.lon, tempUnit: first.tempUnit, windUnit: first.windUnit, ...sanitize(patch), type, x: null, y: null,
    name: patch && patch.name ? String(patch.name).slice(0, 60) : { full: 'Full widget', compact: 'Compact widget', mini: 'Mini widget', taskbar: 'Taskbar pill' }[type] });
  if (type === 'taskbar') w.tbOffset = 210 + cfg.widgets.filter(x => x.type === 'taskbar').length * 170;
  cfg.widgets.push(w); syncWindows(); emitConfig(); fetchKey(w).then(pushAll); return w;
}
function deleteWidget(id) {
  const i = cfg.widgets.findIndex(w => w.id === id); if (i < 0 || cfg.widgets.length === 1) return false;
  cfg.widgets.splice(i, 1); syncWindows(); emitConfig(); return true;
}
function duplicateWidget(id) {
  const w = cfgOf(id); if (!w) return null;
  const c = { ...JSON.parse(JSON.stringify(w)), id: crypto.randomBytes(4).toString('hex'), name: w.name + ' copy', x: null, y: null };
  if (c.type === 'taskbar') c.tbOffset += 170;
  cfg.widgets.push(c); syncWindows(); emitConfig(); return c;
}
function widgetAction(id, action) {
  const w = cfgOf(id); if (!w) return false;
  if (action === 'show') { updateWidget(id, { enabled: true }); const win = wins.get(id); if (win) { win.show(); win.focus(); } }
  else if (action === 'hide') updateWidget(id, { enabled: false });
  else if (action === 'refresh') refreshAll();
  else if (action === 'resetSize') updateWidget(id, { w: TYPE_DEF[w.type].w || w.w, h: TYPE_DEF[w.type].h || w.h });
  else if (action === 'resetPos') updateWidget(id, { x: null, y: null }) && (w.x = null, w.y = null, wins.get(id) && (wins.get(id).destroy(), wins.delete(id)), syncWindows(), emitConfig());
  else return false;
  return true;
}
function updateGlobal(patch) {
  const g = cfg.global; let modelsChanged = false, blendChanged = false;
  for (const [k, v] of Object.entries(patch || {})) {
    if (k in G_NUM && Number.isFinite(+v)) g[k] = clamp(+v, ...G_NUM[k]);
    else if (G_BOOL.includes(k)) g[k] = !!v;
    else if (k === 'trayWidget') g[k] = String(v).slice(0, 20);
    else if (k === 'models' && Array.isArray(v)) { const ms = [...new Set(v.filter(x => MD.IDS.includes(x)))]; if (ms.length >= 2) { g.models = ms.slice(0, 10); modelsChanged = true; } }
    else if (k === 'blendMode') { if (['equal', 'skill', 'manual'].includes(v)) { g.blendMode = v; blendChanged = true; } }
    else if (k === 'blendBias') { g.blendBias = !!v; blendChanged = true; }
    else if (k === 'blendWeights' && v && typeof v === 'object') { const o = {}; for (const i of MD.IDS) if (Number.isFinite(+v[i])) o[i] = clamp(+v[i], 0, 100); g.blendWeights = o; blendChanged = true; }
  }
  app.setLoginItemSettings({ openAtLogin: !!g.startWithWindows });
  schedule(); emitConfig();
  if (modelsChanged) { refreshAll(); return pub().global; }
  if (blendChanged) {
    const need = cfg.widgets.filter(w => w.model === 'blend');
    Promise.all(need.map(w => (g.blendMode === 'skill' || g.blendBias ? ensureSkill(w) : null))).then(() => { reblendAll(); pushAll(); });
    reblendAll();
  }
  pushAll(); return pub().global;
}
function importConfig(o) {
  if (!o || !Array.isArray(o.widgets) || !o.widgets.length) throw new Error('Invalid config file');
  const keepTok = cfg.global.token, port = cfg.global.panelPort;
  const ids = new Set();
  cfg.widgets = o.widgets.slice(0, 30).map(x => {
    const w = { ...mkWidget(TYPE_DEF[x.type] ? x.type : 'full'), ...sanitize(x), custom: { ...WIDGET.custom, ...sanitize({ custom: x.custom }).custom } };
    if (typeof x.id === 'string' && /^[\w-]{1,20}$/.test(x.id) && !ids.has(x.id)) w.id = x.id; ids.add(w.id); return w;
  });
  const gp = { ...(o.global || {}) }; delete gp.token; delete gp.panelPort;
  updateGlobal(gp); cfg.global.token = keepTok; cfg.global.panelPort = port;
  syncWindows(); emitConfig(); refreshAll(); return pub();
}

/* ---------------- memory readout + restart (for the Settings page) ---------------- */
function getMemory() {
  const ps = app.getAppMetrics(), kb = p => (p.memory && (p.memory.privateBytes || p.memory.workingSetSize)) || 0, by = {};
  ps.forEach(p => { const t = p.type === 'Tab' ? 'Windows' : p.type === 'Browser' ? 'Main' : p.type; (by[t] = by[t] || { n: 0, kb: 0 }).n++; by[t].kb += kb(p); });
  return { totalMB: Math.round(ps.reduce((a, p) => a + kb(p), 0) / 1024), processes: ps.length, lowMemoryActive: LOW_MEM,
    groups: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { n: v.n, mb: Math.round(v.kb / 1024) }])) };
}
const restartApp = () => { saveNow(); app.relaunch(); app.exit(0); };

/* ---------------- tray ---------------- */
const openPanel = (hash = '') => shell.openExternal(`http://127.0.0.1:${server.port}/?t=${cfg.global.token}#${hash}`);
function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Open control panel', click: () => openPanel() },
    { label: 'Show / hide widgets', click: toggleAll },
    { label: 'Widgets', submenu: cfg.widgets.map(w => ({ label: `${w.name} (${w.type})`, type: 'checkbox', checked: w.enabled, click: () => updateWidget(w.id, { enabled: !w.enabled }) })) },
    { label: 'Refresh now', click: refreshAll }, { type: 'separator' }, { label: 'Quit', click: () => app.quit() }
  ]);
}
function updateTray() {
  if (!tray) return;
  const w = cfgOf(cfg.global.trayWidget) || cfg.widgets.find(x => x.type !== 'taskbar') || cfg.widgets[0], st = w && stateFor(w);
  if (!st || !st.data) { tray.setToolTip('Swale Weather Desk'); return; }
  const c = st.data.current;
  tray.setToolTip(`${w.city}: ${C.deg(c.temperature_2m)} ${C.label(c.weather_code)}` + (st.alerts[0] ? ` — ${st.alerts[0].text}` : ''));
  tray.setImage(cfg.global.trayTemp ? nativeImage.createFromBitmap(trayBitmap(String(Math.round(c.temperature_2m)), tempColor(c.temperature_2m, w.tempUnit)), { width: 32, height: 32, scaleFactor: 2 }) : trayImg);
}

/* ---------------- start ---------------- */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (server) openPanel(); });
  app.on('before-quit', saveNow);
  app.on('window-all-closed', e => e.preventDefault());
  app.whenReady().then(async () => {
    if (app.setAppUserModelId) app.setAppUserModelId('com.skyglass.weather'); // kept so the installer upgrades the existing install in place
    loadConfig(); saveNow();
    server = await startServer({ dir: __dirname, port: cfg.global.panelPort, token: cfg.global.token, api: {
      getConfig: () => ({ ...pub(), states: states() }), updateGlobal, addWidget, updateWidget, deleteWidget, duplicateWidget, widgetAction,
      exportConfig: () => pub(), importConfig, refresh: refreshAll,
      getWeather: id => { const w = cfgOf(id); return w ? stateFor(w, true) : null; }, getNews: force => fetchNews(force), getModels, getMemory, restart: restartApp, getAbout: () => ({ name: app.getName(), version: app.getVersion() }),
      testNotify: () => toast('🔔 Swale Weather Desk test notification', 'Weather warnings and alerts will appear like this.') } });
    trayImg = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 16, height: 16 });
    tray = new Tray(trayImg); tray.setToolTip('Swale Weather Desk'); tray.setContextMenu(trayMenu());
    tray.on('click', toggleAll); tray.on('double-click', () => openPanel());
    syncWindows(); refreshAll(); schedule();
    setInterval(() => cfg.widgets.forEach(w => w.type === 'taskbar' && placePill(w)), 3000);
    setInterval(raisePills, 120); // a taskbar click pushes it above our window; take the top spot straight back
    screen.on('display-metrics-changed', () => cfg.widgets.forEach(w => w.type === 'taskbar' && placePill(w)));
    ipcMain.handle('cfg:get', () => ({ ...pub(), states: states() }));
    ipcMain.handle('weather:get', (_e, id) => { const w = cfgOf(id); return w ? stateFor(w) : null; });
    ipcMain.on('weather:refresh', refreshAll);
    ipcMain.on('widget:hide', (_e, id) => updateWidget(id, { enabled: false }));
    ipcMain.on('panel:open', (_e, h) => openPanel(h || ''));
    ipcMain.on('resize:start', (_e, id) => {
      const win = wins.get(id); if (!win || !cfgOf(id)) return; clearInterval(rs && rs.t);
      rs = { p: screen.getCursorScreenPoint(), b: win.getBounds() };
      rs.t = setInterval(() => {
        const w = cfgOf(id); if (!w || win.isDestroyed()) return; const c = screen.getCursorScreenPoint(), b = win.getBounds();
        w.w = rs.b.width + c.x - rs.p.x; w.h = rs.b.height + c.y - rs.p.y; normSize(w);
        win.setBounds({ x: b.x, y: b.y, width: w.w, height: w.h }); win.webContents.setZoomFactor(w.w / BASE[w.type][0]);
      }, 16);
    });
    ipcMain.on('resize:end', () => { if (rs) { clearInterval(rs.t); rs = null; emitConfig(); } });
    ipcMain.on('pill:size', (_e, id, w) => { pillW.set(id, Math.max(40, Math.ceil(w))); const c = cfgOf(id); if (c) placePill(c); });
    ipcMain.on('pill:click', toggleAll);
    ipcMain.on('pill:menu', (_e, id) => Menu.buildFromTemplate([
      { label: 'Show / hide widgets', click: toggleAll }, { label: 'Refresh now', click: refreshAll },
      { label: 'Open control panel', click: () => openPanel('/widget/' + id) }, { type: 'separator' },
      { label: 'Hide this taskbar pill', click: () => updateWidget(id, { enabled: false }) }]).popup());
  });
}
