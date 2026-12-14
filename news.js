// Weather news aggregator (RSS) - fetched server-side so the panel has no CORS problems.
const SOURCES = [
  { id: 'guardian', name: 'The Guardian · UK weather', url: 'https://www.theguardian.com/uk/weather/rss' },
  { id: 'metoffice', name: 'Met Office news', url: 'https://www.metoffice.gov.uk/feed/syndication/news-rss.xml' },
  { id: 'rmets', name: 'Royal Meteorological Society', url: 'https://www.rmets.org/news/rss.xml' },
  { id: 'swe', name: 'Severe Weather Europe', url: 'https://www.severe-weather.eu/feed/' },
  { id: 'scripps', name: 'Scripps News · Weather', url: 'https://www.scrippsnews.com/weather.rss' }
];
const decode = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const unwrap = s => String(s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
const tag = (s, t) => { const m = s.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')); return m ? unwrap(m[1]) : ''; };
const strip = s => decode(decode(unwrap(s)).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const http = u => (/^https?:\/\//i.test(u) ? u : '');
function bestImage(it) {
  let best = '', bw = -1;
  for (const m of it.match(/<media:(?:content|thumbnail)\b[^>]*>/gi) || []) {
    const u = (m.match(/\burl="([^"]+)"/i) || [])[1], w = +((m.match(/\bwidth="(\d+)"/i) || [])[1] || 0), isImg = !/type="(?!image)/i.test(m);
    if (u && isImg && w >= bw) { best = decode(u); bw = w; }
  }
  if (!best) { const e = it.match(/<enclosure\b[^>]*>/i); if (e && /image/i.test(e[0])) best = decode((e[0].match(/\burl="([^"]+)"/i) || [])[1] || ''); }
  if (!best) { const m = decode(unwrap(tag(it, 'content:encoded') + tag(it, 'description'))).match(/<img[^>]+src=["']([^"']+)["']/i); if (m) best = decode(m[1]); }
  return http(best);
}
function parseRss(xml, src) {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 14).map(it => {
    const link = http(strip(tag(it, 'link'))), d = new Date(strip(tag(it, 'pubDate')) || strip(tag(it, 'dc:date')));
    return { source: src.id, sourceName: src.name, title: strip(tag(it, 'title')), link, date: isNaN(d) ? null : d.toISOString(), summary: strip(tag(it, 'description')).slice(0, 240), image: bestImage(it) };
  }).filter(x => x.title && x.link);
}
let cache = null, at = 0;
async function fetchNews(force) {
  if (cache && !force && Date.now() - at < 15 * 60000) return cache;
  const res = await Promise.all(SOURCES.map(async s => {
    try { const r = await fetch(s.url, { headers: { 'User-Agent': 'SwaleWeatherDesk/1.4', Accept: 'application/rss+xml, text/xml, */*' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('HTTP ' + r.status); return { s, items: parseRss(await r.text(), s), ok: true }; }
    catch (e) { return { s, items: [], ok: false, error: e.message }; }
  }));
  const items = res.flatMap(r => r.items).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  cache = { items, sources: res.map(r => ({ id: r.s.id, name: r.s.name, ok: r.ok, count: r.items.length })), fetched: new Date().toISOString() }; at = Date.now();
  return cache;
}
module.exports = { fetchNews, parseRss, SOURCES };
