// Shared by the desktop widgets and the control-panel previews. Needs common.js loaded first.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONTS = { segoe: '"Segoe UI",sans-serif', mono: '"Cascadia Mono",Consolas,monospace', bahn: 'Bahnschrift,"Segoe UI",sans-serif', serif: 'Georgia,serif', rounded: '"Segoe UI Variable Display","Segoe UI",sans-serif' };
const THEMES = { auto: 'Auto (weather)', aurora: 'Aurora', midnight: 'Midnight', sunset: 'Sunset', forest: 'Forest', frost: 'Frost', cyberpunk: 'Cyberpunk', matrix: 'Matrix', hud: 'HUD',
  synthwave: 'Synthwave', terminal: 'Terminal', holo: 'Holo', carbon: 'Carbon', deepspace: 'Deep Space', quantum: 'Quantum', icecore: 'Ice Core', ember: 'Ember', custom: 'Custom' };
const STAT_ORDER = ['hum', 'wind', 'gust', 'press', 'cloud', 'uv', 'sunrise', 'sunset'];
const STAT_LABELS = { hum: 'Humidity', wind: 'Wind', gust: 'Gusts', press: 'Pressure', cloud: 'Cloud', uv: 'UV max', sunrise: 'Sunrise', sunset: 'Sunset' };
const tm = (iso, g) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !g.clock24 });
const STATS = {
  hum: (c) => ['💧', c.relative_humidity_2m + '%'],
  wind: (c, d, w) => ['💨', Math.round(c.wind_speed_10m) + ' ' + WU[w.windUnit] + ' ' + compass(c.wind_direction_10m)],
  gust: (c, d, w) => ['🌬️', Math.round(c.wind_gusts_10m ?? 0) + ' ' + WU[w.windUnit]],
  press: (c) => ['🧭', Math.round(c.surface_pressure) + ' hPa'],
  cloud: (c) => ['☁️', (c.cloud_cover ?? 0) + '%'],
  uv: (c, d) => ['🕶️', d.uv_index_max && d.uv_index_max[0] != null ? Math.round(d.uv_index_max[0]) : '–'],
  sunrise: (c, d, w, g) => ['🌅', tm(d.sunrise[0], g)],
  sunset: (c, d, w, g) => ['🌇', tm(d.sunset[0], g)]
};
function themeClass(cfg, st) { return 't-' + (cfg.theme === 'custom' ? 'custom' : themeName(cfg, st)); }
function themeStyle(cfg) {
  const v = [], c = cfg.custom || {};
  if (cfg.theme === 'custom') {
    const dk = c.text === 'dark';
    v.push(`--bg:linear-gradient(${c.angle || 155}deg,${c.c1 || '#4facfe'},${c.c2 || '#7c3aed'})`, `--text:${dk ? '#0f172a' : '#fff'}`,
      `--muted:${dk ? 'rgba(15,23,42,.62)' : 'rgba(255,255,255,.72)'}`, `--panel:${dk ? 'rgba(15,23,42,.08)' : 'rgba(255,255,255,.16)'}`, `--accent:${dk ? '#2563eb' : '#fff'}`);
  }
  if (cfg.accent) v.push(`--accent:${cfg.accent}`);
  if (cfg.radius != null && cfg.radius !== '') v.push(`--radius:${cfg.radius}px`, `--pr:${Math.round(cfg.radius * .6)}px`);
  if (cfg.font && FONTS[cfg.font]) v.push(`--font:${FONTS[cfg.font]}`);
  return v.join(';');
}

function clockHTML(cfg, st, g) {
  const tz = st && st.data && st.data.timezone;
  return `<span class="clk" data-tz="${esc(tz || '')}" data-sec="${cfg.showSeconds ? 1 : 0}" data-date="${cfg.showDate === false ? 0 : 1}" data-h24="${g && g.clock24 === false ? 0 : 1}"></span>`;
}
function tickClocks(root) {
  (root || document).querySelectorAll('.clk').forEach(el => {
    const o = { hour: '2-digit', minute: '2-digit', hour12: el.dataset.h24 !== '1' }, now = new Date(), tz = el.dataset.tz || undefined;
    if (el.dataset.sec === '1') o.second = '2-digit';
    try {
      let t = now.toLocaleTimeString([], { ...o, timeZone: tz });
      if (el.dataset.date === '1') t += ' · ' + now.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz });
      el.textContent = t;
    } catch (e) { el.textContent = now.toLocaleTimeString(); }
  });
}
const topWarning = st => (st && st.warnings || []).slice().sort((a, b) => b.level - a.level)[0];
function warnTag(st) {
  const w = topWarning(st); if (!w) return '';
  const n = st.warnings.length;
  return `<span class="wtag l${w.level}" data-a="warnings" title="${esc(w.title)}">⚠ ${esc(w.levelName)} ${esc(w.type)}${n > 1 ? ' +' + (n - 1) : ''}</span>`;
}
function widgetHTML(cfg, st, g, o = {}) {
  const d = st && st.data, loc = esc(cfg.city) + (cfg.country ? ', ' + esc(cfg.country) : '');
  const btns = o.preview ? '<div class="btns"></div>' : `<div class="btns"><button class="ib" data-a="refresh" title="Refresh">⟳</button><button class="ib" data-a="panel" title="Open control panel">⚙</button><button class="ib" data-a="hide" title="Hide">–</button></div>`;
  const grip = (o.preview || cfg.locked) ? '' : '<div class="grip" title="Drag to resize">◢</div>';
  if (!d) return `<div class="top"><div><div class="loc">${loc}</div><div class="sub">${st && st.error ? 'Could not load (' + esc(st.error) + ')' : 'Loading…'}</div></div>${btns}</div>${grip}`;
  const c = d.current, dy = d.daily, ic = icon(c.weather_code, c.is_day);
  const wt = cfg.showWarnings !== false ? warnTag(st) : '';
  const top = `<div class="top"><div><div class="loc">${loc}</div><div class="sub">${cfg.showTime !== false ? '🕐 ' + clockHTML(cfg, st, g) + ' · ' : ''}Updated ${tm(st.fetched, g)}${st.modelLabel ? ' · 🧪 ' + esc(st.modelLabel) : ''}</div>${wt}</div>${btns}</div>`;
  const al = st.alerts[0];
  if (cfg.type === 'mini') return `<div class="mini-in"><div class="mi">${ic}</div><div class="mt">${deg(c.temperature_2m)}</div><div class="ml">${esc(cfg.city)}${cfg.showTime !== false ? ' · ' + clockHTML({ ...cfg, showDate: false }, st, g) : ''}</div>${topWarning(st) && cfg.showWarnings !== false ? `<span class="mb wtag l${topWarning(st).level}" data-a="warnings" title="${esc(topWarning(st).title)}">⚠</span>` : al && cfg.showAlerts ? `<span class="mb" title="${esc(al.text)}">${al.icon}</span>` : ''}</div>${btns}`;
  const now = `<div class="now"><div><div class="temp">${deg(c.temperature_2m)}</div><div class="cond">${label(c.weather_code)}</div>${cfg.showFeels ? `<div class="feels">Feels like ${deg(c.apparent_temperature)}</div>` : ''}</div><div class="big">${ic}</div></div>`;
  const alerts = cfg.showAlerts ? `<div class="alerts">${st.alerts.length ? st.alerts.map(a => `<span class="al l${a.level}" title="${esc(a.detail)}">${a.icon} ${esc(a.text)}</span>`).join('') : '<span class="ok">✅ No frost, ice, snow or cold spells in the 7-day forecast</span>'}</div>` : '';
  const err = st.error ? `<div class="err">Could not refresh weather (${esc(st.error)})</div>` : '';
  const n = Math.max(1, Math.min(14, cfg.daysCount || 7));
  const nm = (t, i) => i === 0 ? 'Today' : new Date(t + 'T12:00').toLocaleDateString([], { weekday: 'short' });
  if (cfg.type === 'compact') {
    const cal = cfg.showAlerts ? `<div class="alerts">${st.alerts.length ? st.alerts.slice(0, 2).map(a => `<span class="al l${a.level}" title="${esc(a.detail)}">${a.icon} ${esc(a.text)}</span>`).join('') + (st.alerts.length > 2 ? `<span class="ok">+${st.alerts.length - 2} more</span>` : '') : '<span class="ok">✅ No frost, ice, snow or wind alerts</span>'}</div>` : '';
    const strip = cfg.showDays ? `<div class="strip">${dy.time.slice(0, Math.min(n, 7)).map((t, i) => `<div class="sd"><span>${nm(t, i)}</span><span class="sdi">${icon(dy.weather_code[i])}</span><b>${deg(dy.temperature_2m_max[i])}</b><span class="lo">${deg(dy.temperature_2m_min[i])}</span></div>`).join('')}</div>` : '';
    return top + now + cal + strip + err + grip;
  }
  const keys = STAT_ORDER.filter(k => (cfg.stats || []).includes(k));
  const stats = keys.length ? `<div class="stats" style="grid-template-columns:repeat(${keys.length},1fr)">${keys.map(k => { const s = STATS[k](c, dy, cfg, g); return `<div class="stat"><b>${s[0]} ${s[1]}</b><span>${STAT_LABELS[k]}</span></div>`; }).join('')}</div>` : '';
  const hi = Math.max(...dy.temperature_2m_max.slice(0, n)), lo = Math.min(...dy.temperature_2m_min.slice(0, n)), span = (hi - lo) || 1;
  const days = cfg.showDays ? `<div class="days">${dy.time.slice(0, n).map((t, i) => {
    const a = dy.temperature_2m_min[i], b = dy.temperature_2m_max[i], p = dy.precipitation_probability_max[i];
    return `<div class="day" title="${label(dy.weather_code[i])}"><span class="n">${nm(t, i)}${st.blendInfo && st.blendInfo.level && st.blendInfo.level[i] != null ? `<i class="cf c${st.blendInfo.level[i]}" title="Model agreement ${st.blendInfo.confidence[i]}%"></i>` : ''}<small>${(st.flags[i] || []).join('')}</small></span><span class="ic">${icon(dy.weather_code[i])}</span>` +
      (cfg.showBars ? `<div class="bar"><i style="left:${((a - lo) / span * 100).toFixed(0)}%;width:${Math.max(8, (b - a) / span * 100).toFixed(0)}%"></i></div>` : '<div></div>') +
      `<span class="pop">${cfg.showPop && p != null ? '💧' + p + '%' : ''}</span><span class="lo">${deg(a)}</span><span class="hi">${deg(b)}</span></div>`;
  }).join('')}</div>` : '<div style="flex:1"></div>';
  const foot = cfg.showFooter ? '<div class="foot">Weather data by Open-Meteo.com</div>' : '';
  return top + now + stats + alerts + days + err + foot + grip;
}
function pillHTML(cfg, st) {
  const d = st && st.data; if (!d) return '<span class="it">☁️ …</span>';
  const c = d.current, dy = d.daily, p = [];
  if (cfg.tbIcon) p.push(`<span class="ic">${icon(c.weather_code, c.is_day)}</span>`);
  if (cfg.tbLoc) p.push(esc(cfg.city));
  if (cfg.tbTime) p.push(`🕐 ${clockHTML({ showDate: false, showSeconds: false }, st, { clock24: cfg.clock24 !== false })}`);
  if (cfg.tbTemp) p.push(`<b>${deg(c.temperature_2m)}</b>`);
  if (cfg.tbCond) p.push(label(c.weather_code));
  if (cfg.tbFeels) p.push('Feels ' + deg(c.apparent_temperature));
  if (cfg.tbHiLo) p.push(`↑${deg(dy.temperature_2m_max[0])} ↓${deg(dy.temperature_2m_min[0])}`);
  if (cfg.tbWind) p.push(`💨 ${Math.round(c.wind_speed_10m)} ${WU[cfg.windUnit]}`);
  if (cfg.tbHum) p.push(`💧 ${c.relative_humidity_2m}%`);
  if (cfg.tbRain) p.push(`☔ ${dy.precipitation_probability_max[0] ?? 0}%`);
  const ow = topWarning(st), a = st.alerts.slice().sort((x, y) => y.level - x.level || x.day - y.day)[0];
  if (cfg.tbWarn !== false && ow) p.push(`<span class="al l${ow.level}">⚠ ${esc(ow.levelName)} ${esc(ow.type)}</span>`);
  else if (cfg.tbAlert && a) p.push(`<span class="al l${a.level}">${a.icon} ${esc(a.text)}</span>`);
  if (!p.length) p.push('☁️');
  return p.map(x => `<span class="it">${x}</span>`).join('');
}
if (typeof module !== 'undefined') module.exports = { widgetHTML, pillHTML, themeStyle, themeClass, tickClocks, clockHTML };
