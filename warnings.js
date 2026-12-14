// Official weather warnings: UK Met Office (regional RSS) and US National Weather Service (CAP API).
const HDR = { 'User-Agent': 'SwaleWeatherDesk/1.4 (desktop weather widget)' };
const UK_RE = /united kingdom|england|scotland|wales|northern ireland|^uk$|^gb$/i, US_RE = /united states|^usa?$/i;
const REGIONS = { se: 'London & South East England', ee: 'East of England', em: 'East Midlands', wm: 'West Midlands', sw: 'South West England', yh: 'Yorkshire & Humber',
  ne: 'North East England', nw: 'North West England', wl: 'Wales', ni: 'Northern Ireland', dg: 'Dumfries, Galloway, Lothian & Borders', st: 'Strathclyde',
  ta: 'Central, Tayside & Fife', gr: 'Grampian', he: 'Highlands & Eilean Siar', os: 'Orkney & Shetland' };
const TYPE_ICON = { wind: '💨', rain: '🌧️', snow: '🌨️', ice: '🧊', thunderstorm: '⛈️', 'extreme heat': '🔥', fog: '🌫️', lightning: '⚡' };

function scotBorder(lon) { if (lon <= -3.7) return 54.5; if (lon <= -3.05) return 54.95; if (lon >= -2.0) return 55.78; return 54.95 + (lon + 3.05) * (0.83 / 1.05); }
// Approximate point -> Met Office warning region (users can override per widget)
function ukRegion(lat, lon, country) {
  if (country && !UK_RE.test(country)) return null;
  if (lat < 49.8 || lat > 60.9 || lon < -8.7 || lon > 1.9) return null;
  if (lat >= 54.0 && lat <= 55.35 && lon <= -5.4 && lon >= -8.2) return 'ni';
  if (lat > scotBorder(lon)) {
    if (lat >= 58.72 && lon > -3.7) return 'os';
    if (lat >= 56.8 && (lon < -3.7 || lat >= 58.0)) return 'he';
    if (lat >= 56.8) return 'gr';
    if (lat >= 56.0 && lon > -4.7) return 'ta';
    if (lat >= 55.15 && lon < -3.9) return 'st';
    return 'dg';
  }
  if (lon < -2.85 && lat >= 51.35 && lat <= 53.45 && !(lat > 53.3 && lon > -3.15)) return 'wl';
  if (lat >= 54.4 && lon > -2.5) return 'ne';
  if ((lat >= 53.1 && lon < -2.15) || (lat >= 54.0 && lon < -2.45)) return 'nw';
  if (lat >= 53.3 && lat < 54.45 && lon > -2.5) return 'yh';
  if (lat >= 52.2 && lat < 53.3 && lon < 0.4 && lon > (lat >= 52.75 ? -1.6 : -1.25) && !(lat < 52.7 && lon > -0.3)) return 'em';
  if (lat >= 52.0 && lat < 53.3 && lon >= -3.0 && lon < (lat > 52.7 ? -1.55 : -1.3)) return 'wm';
  if (lat < 52.0 && lon < -1.7) return 'sw';
  if ((lat >= 51.7 && lon > -0.7 && lat < 53.3) || (lon > 0.3 && lat >= 51.46 && lat < 53.3)) return 'ee';
  return 'se';
}
function warnTarget(w) {
  const src = w.warnSource || 'auto'; if (src === 'off') return null;
  const region = w.warnRegion && w.warnRegion !== 'auto' ? w.warnRegion : ukRegion(w.lat, w.lon, w.country);
  if ((src === 'auto' || src === 'metoffice') && region && REGIONS[region]) return { kind: 'mo', region, key: 'mo:' + region };
  const us = w.country ? US_RE.test(w.country) : (w.lat > 18 && w.lat < 72 && w.lon < -65 && w.lon > -170);
  if ((src === 'auto' || src === 'nws') && us) return { kind: 'nws', key: `nws:${(+w.lat).toFixed(2)},${(+w.lon).toFixed(2)}`, lat: w.lat, lon: w.lon };
  return null;
}
const decode = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const plain = s => decode(decode(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (s, t) => { const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? m[1] : ''; };

function parseMetOffice(xml, region) {
  const out = [];
  for (const it of xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []) {
    const title = plain(tag(it, 'title')), lv = title.match(/\b(yellow|amber|red)\b/i);
    if (!lv || !/warning/i.test(title)) continue;
    const level = { yellow: 1, amber: 2, red: 3 }[lv[1].toLowerCase()], ty = (title.match(/warning of (.+?)(?: affecting| for| in |$)/i) || [, 'weather'])[1].toLowerCase();
    const link = plain(tag(it, 'link')), desc = plain(tag(it, 'description'));
    out.push({ id: 'mo:' + (plain(tag(it, 'guid')) || link || title), source: 'Met Office', region: REGIONS[region], level, levelName: lv[1][0].toUpperCase() + lv[1].slice(1).toLowerCase(),
      type: ty, icon: TYPE_ICON[ty] || '⚠️', title, text: desc.slice(0, 700), valid: (desc.match(/Valid from[^.]*\./i) || [''])[0], link: /^https?:\/\//.test(link) ? link : 'https://www.metoffice.gov.uk/weather/warnings-and-advice/uk-warnings',
      issued: plain(tag(it, 'pubDate')) });
  }
  return out;
}
function parseNWS(j) {
  return ((j && j.features) || []).map(f => f.properties || {}).filter(p => !p.status || p.status === 'Actual').map(p => {
    const level = { Extreme: 3, Severe: 2 }[p.severity] || 1;
    return { id: 'nws:' + (p.id || p.event + p.effective), source: 'US National Weather Service', region: (p.areaDesc || '').slice(0, 140), level, levelName: p.severity || 'Alert',
      type: (p.event || 'Alert').toLowerCase(), icon: '⚠️', title: p.headline || p.event, text: plain([p.description, p.instruction].filter(Boolean).join(' ')).slice(0, 700),
      valid: p.expires ? 'Until ' + new Date(p.expires).toLocaleString() : '', link: 'https://www.weather.gov/', issued: p.sent || '' };
  });
}
async function fetchWarnings(target) {
  try {
    if (target.kind === 'mo') {
      const r = await fetch(`https://www.metoffice.gov.uk/public/data/PWSCache/WarningsRSS/Region/${target.region}`, { headers: HDR, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { items: parseMetOffice(await r.text(), target.region), fetched: new Date().toISOString(), error: null };
    }
    const r = await fetch(`https://api.weather.gov/alerts/active?point=${(+target.lat).toFixed(4)},${(+target.lon).toFixed(4)}`, { headers: { ...HDR, Accept: 'application/geo+json' }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return { items: parseNWS(await r.json()), fetched: new Date().toISOString(), error: null };
  } catch (e) { return { error: e.message }; }
}
module.exports = { ukRegion, warnTarget, parseMetOffice, parseNWS, fetchWarnings, REGIONS };
