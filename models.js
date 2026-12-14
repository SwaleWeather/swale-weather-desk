// Multi-model forecasting engine: catalogue, per-model split, blending, verification skill. Pure JS (Node + browser).
(function () {
const MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS', provider: 'ECMWF', kind: 'physics', note: 'Global 0.25° · to 15 days · widely rated the best medium-range model' },
  { id: 'ecmwf_aifs025_single', name: 'ECMWF AIFS', provider: 'ECMWF', kind: 'ai', note: 'AI forecast model · 0.25° · to 15 days' },
  { id: 'gfs_seamless', name: 'NOAA GFS', provider: 'NOAA', kind: 'physics', note: 'Global + US high-res · to 16 days' },
  { id: 'gfs_graphcast025', name: 'NOAA GraphCast', provider: 'NOAA / DeepMind', kind: 'ai', note: 'AI forecast model · to 16 days' },
  { id: 'icon_seamless', name: 'DWD ICON', provider: 'DWD (Germany)', kind: 'physics', note: 'Global → Europe 2 km · to 7.5 days' },
  { id: 'ukmo_seamless', name: 'UK Met Office', provider: 'Met Office', kind: 'physics', note: 'UKV 2 km / global 10 km · to 7 days · strong for the UK' },
  { id: 'meteofrance_seamless', name: 'Météo-France', provider: 'Météo-France', kind: 'physics', note: 'ARPEGE / AROME 1.3 km · to 4 days' },
  { id: 'gem_seamless', name: 'Environment Canada GEM', provider: 'ECCC', kind: 'physics', note: 'Global · to 10 days' },
  { id: 'jma_seamless', name: 'JMA', provider: 'Japan Met Agency', kind: 'physics', note: 'Global · to 11 days' },
  { id: 'dmi_seamless', name: 'DMI Harmonie', provider: 'DMI (Denmark)', kind: 'physics', note: 'NW Europe 2 km · to 2.5 days' },
  { id: 'knmi_seamless', name: 'KNMI Harmonie', provider: 'KNMI (Netherlands)', kind: 'physics', note: 'NW Europe 2 km · to 2.5 days' },
  { id: 'cma_grapes_global', name: 'CMA GRAPES', provider: 'CMA (China)', kind: 'physics', note: 'Global · to 10 days' },
  { id: 'bom_access_global', name: 'BOM ACCESS', provider: 'Bureau of Meteorology', kind: 'physics', note: 'Global · to 10 days' }
];
const IDS = MODELS.map(m => m.id), BY_ID = Object.fromEntries(MODELS.map(m => [m.id, m]));
const DEFAULT_MODELS = ['ecmwf_ifs025', 'ecmwf_aifs025_single', 'gfs_seamless', 'icon_seamless', 'ukmo_seamless', 'meteofrance_seamless'];
const VARS = {
  cur: 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,cloud_cover,precipitation,dew_point_2m',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,precipitation_hours,snowfall_sum,sunrise,sunset,sunshine_duration,uv_index_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant',
  hourly: 'temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,precipitation_probability,precipitation,snowfall,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,uv_index,freezing_level_height,is_day'
};
const SKILL_VARS = 'temperature_2m_max,temperature_2m_min,wind_speed_10m_max,precipitation_sum';
const base = w => `latitude=${w.lat}&longitude=${w.lon}`;
const buildMultiUrl = (w, ids) => `https://api.open-meteo.com/v1/forecast?${base(w)}&models=${ids.join(',')}&current=${VARS.cur}&daily=${VARS.daily}&hourly=${VARS.hourly}&temperature_unit=${w.tempUnit}&wind_speed_unit=${w.windUnit}&timezone=auto&forecast_days=14`;
const buildSkillUrls = (w, ids, start, end) => {
  const q = `${base(w)}&start_date=${start}&end_date=${end}&daily=${SKILL_VARS}&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm&timezone=auto`;
  return { forecast: `https://historical-forecast-api.open-meteo.com/v1/forecast?${q}&models=${ids.join(',')}`, archive: `https://archive-api.open-meteo.com/v1/archive?${q}` };
};

// Split a (possibly multi-model) Open-Meteo response into one standard-shaped object per model; drop models with no data.
function splitModels(resp, ids) {
  const out = {};
  for (const id of ids) {
    const m = { timezone: resp.timezone, utc_offset_seconds: resp.utc_offset_seconds };
    for (const blk of ['current', 'daily', 'hourly']) {
      const src = resp[blk]; if (!src) continue; const dst = {};
      for (const k of Object.keys(src)) {
        if (k === 'time' || k === 'interval') dst[k] = src[k];
        else if (k.endsWith('_' + id)) dst[k.slice(0, -id.length - 1)] = src[k];
        else if (ids.length === 1) dst[k] = src[k];
      }
      m[blk] = dst;
    }
    const t = m.daily && m.daily.temperature_2m_max;
    if (t && t.some(v => v != null)) out[id] = m;
  }
  return out;
}

const KIND = { time: 'pass', interval: 'pass', sunrise: 'pass', sunset: 'pass', is_day: 'pass', weather_code: 'code', wind_direction_10m: 'dir', wind_direction_10m_dominant: 'dir' };
const TMAX = ['temperature_2m_max', 'apparent_temperature_max'], TMIN = ['temperature_2m_min', 'apparent_temperature_min'], TMEAN = ['temperature_2m', 'apparent_temperature'];
const WIND = ['wind_speed_10m_max', 'wind_gusts_10m_max', 'wind_speed_10m', 'wind_gusts_10m'];
function weightsFor(mode, ids, manual, skill) {
  const w = {};
  if (mode === 'manual') ids.forEach(i => { w[i] = manual && manual[i] != null ? +manual[i] : 50; });
  else if (mode === 'skill' && skill) {
    ids.forEach(i => { const s = skill[i]; w[i] = s && s.err > 0 ? 1 / (s.err * s.err) : null; });
    const v = Object.values(w).filter(x => x != null), mean = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 1;
    ids.forEach(i => { if (w[i] == null) w[i] = mean * .5; });
  } else ids.forEach(i => { w[i] = 1; });
  let sum = Object.values(w).reduce((a, b) => a + b, 0);
  if (!(sum > 0)) { ids.forEach(i => { w[i] = 1; }); sum = ids.length; }
  ids.forEach(i => { w[i] /= sum; }); return w;
}
function combine(ents, kind) {
  const v = ents.filter(e => e.v != null && e.w > 0 || (e.v != null && ents.every(x => !(x.w > 0))));
  if (!v.length) return null;
  if (kind === 'pass') return v[0].v;
  if (kind === 'code') { const t = {}; v.forEach(e => { t[e.v] = (t[e.v] || 0) + e.w; }); return +Object.entries(t).sort((a, b) => b[1] - a[1])[0][0]; }
  const sw = v.reduce((a, e) => a + e.w, 0) || 1;
  if (kind === 'dir') { let x = 0, y = 0; v.forEach(e => { x += e.w * Math.cos(e.v * Math.PI / 180); y += e.w * Math.sin(e.v * Math.PI / 180); }); return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; }
  return v.reduce((a, e) => a + e.w * e.v, 0) / sw;
}
function wsd(ents) {
  const v = ents.filter(e => e.v != null && e.w > 0); if (v.length < 2) return null;
  const sw = v.reduce((a, e) => a + e.w, 0), m = v.reduce((a, e) => a + e.w * e.v, 0) / sw;
  return Math.sqrt(v.reduce((a, e) => a + e.w * (e.v - m) ** 2, 0) / sw);
}
// Blend several per-model objects into one standard-shaped forecast + agreement info.
function blend(per, opts = {}) {
  const ids = Object.keys(per), W = opts.weights || weightsFor('equal', ids), U = opts.units || { t: 1, w: 1 }, B = opts.bias || null;
  const corr = (id, k, v) => {
    if (v == null || typeof v !== 'number' || !B || !B[id]) return v; const b = B[id];
    if (TMAX.includes(k)) return b.tmaxBias != null ? v - b.tmaxBias * U.t : v;
    if (TMIN.includes(k)) return b.tminBias != null ? v - b.tminBias * U.t : v;
    if (TMEAN.includes(k)) return b.tmaxBias != null && b.tminBias != null ? v - (b.tmaxBias + b.tminBias) / 2 * U.t : v;
    if (WIND.includes(k)) return b.windRatio ? v / b.windRatio : v;
    return v;
  };
  const first = per[ids[0]], out = { timezone: first.timezone, utc_offset_seconds: first.utc_offset_seconds };
  for (const blk of ['current', 'daily', 'hourly']) {
    const keys = new Set(); ids.forEach(i => per[i][blk] && Object.keys(per[i][blk]).forEach(k => keys.add(k)));
    if (!keys.size) continue; const dst = {};
    for (const k of keys) {
      const kind = KIND[k] || 'num', srcs = ids.map(i => ({ id: i, a: per[i][blk] && per[i][blk][k] })).filter(s => s.a !== undefined);
      if (Array.isArray(srcs[0].a)) {
        const len = Math.max(...srcs.map(s => (Array.isArray(s.a) ? s.a.length : 0))), arr = new Array(len);
        for (let n = 0; n < len; n++) arr[n] = combine(srcs.map(s => ({ v: Array.isArray(s.a) ? corr(s.id, k, s.a[n]) : null, w: W[s.id] })), kind);
        dst[k] = arr;
      } else dst[k] = combine(srcs.map(s => ({ v: corr(s.id, k, s.a), w: W[s.id] })), kind);
    }
    out[blk] = dst;
  }
  // agreement between models (daily)
  const d = out.daily, n = d.time.length, sp = { tmax: [], tmin: [], rain: [], gust: [] }, conf = [], level = [];
  const at = (k, i) => ids.map(id => ({ v: per[id].daily[k] && per[id].daily[k][i], w: 1 })); // agreement = raw (uncorrected) spread across ALL chosen models, so it matches what the comparison table shows
  for (let i = 0; i < n; i++) {
    const a = wsd(at('temperature_2m_max', i)), b = wsd(at('temperature_2m_min', i)), r = wsd(at('precipitation_sum', i)), g = wsd(at('wind_gusts_10m_max', i));
    sp.tmax.push(a); sp.tmin.push(b); sp.rain.push(r); sp.gust.push(g);
    if (a == null || b == null) { conf.push(null); level.push(null); continue; }
    const s = Math.max(0, Math.min(100, Math.round(100 - 12 * ((a + b) / 2 / U.t) - 4 * (r || 0) - 0.4 * ((g || 0) / U.w))));
    conf.push(s); level.push(s >= 70 ? 2 : s >= 45 ? 1 : 0);
  }
  return { data: out, info: { models: ids, weights: W, spread: sp, confidence: conf, level } };
}

// Verification: compare archived model forecasts with the reanalysis "truth" (metric units).
function skillFrom(fc, obs, ids) {
  const per = splitModels(fc, ids), o = obs.daily || {}, out = {};
  const st = (a, b) => { let s = 0, bs = 0, n = 0; for (let i = 0; i < (a || []).length; i++) if (a[i] != null && b && b[i] != null) { const d = a[i] - b[i]; s += Math.abs(d); bs += d; n++; } return n ? { mae: s / n, bias: bs / n, n } : null; };
  for (const id of Object.keys(per)) {
    const d = per[id].daily, tx = st(d.temperature_2m_max, o.temperature_2m_max), tn = st(d.temperature_2m_min, o.temperature_2m_min), wn = st(d.wind_speed_10m_max, o.wind_speed_10m_max), rn = st(d.precipitation_sum, o.precipitation_sum);
    if (!tx || !tn || tx.n < 10) continue;
    let sm = 0, so = 0, hit = 0, nh = 0;
    for (let i = 0; i < (d.time || []).length; i++) {
      const wa = d.wind_speed_10m_max && d.wind_speed_10m_max[i], wb = o.wind_speed_10m_max && o.wind_speed_10m_max[i];
      if (wa != null && wb != null) { sm += wa; so += wb; }
      const ra = d.precipitation_sum && d.precipitation_sum[i], rb = o.precipitation_sum && o.precipitation_sum[i];
      if (ra != null && rb != null) { nh++; if ((ra >= 1) === (rb >= 1)) hit++; }
    }
    out[id] = { n: tx.n, tmaxMae: tx.mae, tmaxBias: tx.bias, tminMae: tn.mae, tminBias: tn.bias, windMae: wn ? wn.mae : null, windRatio: so > 0 ? Math.min(1.35, Math.max(.75, sm / so)) : 1,
      rainMae: rn ? rn.mae : null, rainHit: nh ? hit / nh : null, err: tx.mae + tn.mae + 0.1 * (wn ? wn.mae : 0) + 0.5 * (rn ? rn.mae : 0) };
  }
  return out;
}
// Compact per-day comparison for the control panel.
function compareView(per, br, n = 14) {
  const sl = a => (a || []).slice(0, n), models = {};
  for (const id of Object.keys(per)) { const d = per[id].daily; models[id] = { tmax: sl(d.temperature_2m_max), tmin: sl(d.temperature_2m_min), rain: sl(d.precipitation_sum), gust: sl(d.wind_gusts_10m_max), code: sl(d.weather_code) }; }
  const d = br.data.daily, i = br.info;
  return { time: sl(d.time), models, blend: { tmax: sl(d.temperature_2m_max), tmin: sl(d.temperature_2m_min), rain: sl(d.precipitation_sum), gust: sl(d.wind_gusts_10m_max), code: sl(d.weather_code) },
    spread: Object.fromEntries(Object.entries(i.spread).map(([k, v]) => [k, sl(v)])), confidence: sl(i.confidence), level: sl(i.level), weights: i.weights };
}
const EXPORTS = { MODELS, IDS, BY_ID, DEFAULT_MODELS, VARS, buildMultiUrl, buildSkillUrls, splitModels, weightsFor, blend, skillFrom, compareView };
if (typeof module !== 'undefined') module.exports = EXPORTS; else globalThis.MD = EXPORTS;
})();
