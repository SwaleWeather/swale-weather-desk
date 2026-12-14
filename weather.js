// Pure helpers (no Electron) so they can be unit-tested.
const MD = require('./models.js');
function buildUrl(w) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=${MD.VARS.cur}&daily=${MD.VARS.daily}&hourly=${MD.VARS.hourly}` +
    `&temperature_unit=${w.tempUnit}&wind_speed_unit=${w.windUnit}&timezone=auto&forecast_days=14`;
}
const toMph = (v, u) => (u === 'kmh' ? v / 1.609344 : u === 'ms' ? v * 2.236936 : u === 'kn' ? v * 1.150779 : v);
const WUL = { mph: 'mph', kmh: 'km/h', ms: 'm/s', kn: 'kn' };
const DEF_T = { cold: 5, frost: 0, hard: -3, ground: 2, windStrong: 40, windSevere: 55, rain: 15, heat: 30 };

function analyse(d, unit, t, windUnit = 'mph') {
  t = { ...DEF_T, ...t };
  const C = v => (unit === 'fahrenheit' ? (v - 32) * 5 / 9 : v), u = unit === 'fahrenheit' ? '°F' : '°C', wl = WUL[windUnit] || 'mph';
  const alerts = [], flags = [], seen = new Set();
  d.daily.time.forEach((day, i) => {
    const min = C(d.daily.temperature_2m_min[i]), max = C(d.daily.temperature_2m_max[i]), fl = C(d.daily.apparent_temperature_min[i]);
    const code = d.daily.weather_code[i], snow = d.daily.snowfall_sum[i] || 0, pr = d.daily.precipitation_sum[i] || 0;
    const gustRaw = d.daily.wind_gusts_10m_max ? d.daily.wind_gusts_10m_max[i] || 0 : 0, gust = toMph(gustRaw, windUnit);
    const uv = d.daily.uv_index_max ? d.daily.uv_index_max[i] : null;
    const wd = i === 0 ? 'today' : i === 1 ? 'tomorrow' : 'on ' + new Date(day + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long' });
    const night = i === 0 ? 'tonight' : wd;
    const detail = `Low ${Math.round(d.daily.temperature_2m_min[i])}${u}, high ${Math.round(d.daily.temperature_2m_max[i])}${u}` + (gustRaw ? `, gusts ${Math.round(gustRaw)} ${wl}` : '');
    const f = [];
    const add = (type, level, ic, text) => { if (i > 6) return; f.push(ic); if (!seen.has(type)) { seen.add(type); alerts.push({ type, level, icon: ic, text, detail, day: i, date: day }); } };
    if (snow > 0 || [71, 73, 75, 77, 85, 86].includes(code)) add('snow', snow >= 5 ? 2 : 1, '🌨️', `Snow ${wd}` + (snow > 0 ? ` (${snow.toFixed(1)} cm)` : ''));
    if ([56, 57, 66, 67].includes(code) || (min <= t.frost && pr > 0.2 && max <= 3)) add('ice', 2, '🧊', `Ice risk ${night}`);
    if (min <= t.hard) add('frost', 2, '🥶', `Hard frost ${night}`);
    else if (min <= t.frost) add('frost', 1, '❄️', `Frost ${night}`);
    else if (min <= t.ground) add('frost', 0, '🌡️', `Ground frost possible ${night}`);
    if (max <= 0) add('cold', 1, '🧣', `Freezing all day ${wd}`);
    else if (max <= t.cold || fl <= t.cold - 7) add('cold', 0, '🧣', `Cold ${wd}`);
    if (gust >= t.windSevere) add('wind', 2, '🌪️', `Damaging gusts ${wd} (${Math.round(gustRaw)} ${wl})`);
    else if (gust >= t.windStrong) add('wind', 1, '💨', `Strong winds ${wd} (gusts ${Math.round(gustRaw)} ${wl})`);
    if (pr >= t.rain * 2) add('rain', 2, '🌊', `Very heavy rain ${wd} (${Math.round(pr)} mm)`);
    else if (pr >= t.rain) add('rain', 1, '🌧️', `Heavy rain ${wd} (${Math.round(pr)} mm)`);
    if (code >= 95) add('storm', code === 99 ? 2 : 1, '⛈️', `Thunderstorms ${wd}`);
    if (max >= t.heat + 5) add('heat', 2, '🔥', `Extreme heat ${wd}`);
    else if (max >= t.heat) add('heat', 1, '🥵', `Hot ${wd}`);
    if ([45, 48].includes(code)) add('fog', 0, '🌫️', `Fog ${night}`);
    if (uv != null && uv >= 8) add('uv', 0, '🕶️', `Very high UV ${wd}`);
    flags.push([...new Set(f)]);
  });
  alerts.sort((a, b) => a.day - b.day || b.level - a.level);
  return { alerts, flags };
}
// 3x5 pixel font -> 32x32 BGRA bitmap for a tray icon showing the temperature
const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
function tempColor(v, unit) {
  const c = unit === 'fahrenheit' ? (v - 32) * 5 / 9 : v;
  return c <= 0 ? [56, 189, 248] : c <= 10 ? [20, 184, 166] : c <= 18 ? [34, 197, 94] : c <= 26 ? [245, 158, 11] : [239, 68, 68];
}
function trayBitmap(text, [r, g, b]) {
  const S = 32, buf = Buffer.alloc(S * S * 4), sc = text.length > 2 ? 3 : 4, gw = 3 * sc, gap = sc > 3 ? 2 : 1;
  const tw = text.length * gw + (text.length - 1) * gap, h = 5 * sc, ox = Math.round((S - tw) / 2), oy = Math.round((S - h) / 2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, cx = Math.min(Math.max(x, 6), S - 7), cy = Math.min(Math.max(y, 6), S - 7);
    if ((x - cx) ** 2 + (y - cy) ** 2 > 36) continue;
    let on = false; const lx = x - ox, ly = y - oy;
    if (ly >= 0 && ly < h && lx >= 0 && lx < tw) {
      const k = Math.floor(lx / (gw + gap)), gx = lx - k * (gw + gap);
      if (gx < gw && FONT[text[k]]) on = FONT[text[k]][Math.floor(ly / sc) * 3 + Math.floor(gx / sc)] === '1';
    }
    buf[i] = on ? 255 : b; buf[i + 1] = on ? 255 : g; buf[i + 2] = on ? 255 : r; buf[i + 3] = 255;
  }
  return buf;
}
module.exports = { buildUrl, analyse, trayBitmap, tempColor, toMph, DEF_T };
