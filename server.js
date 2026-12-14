// Local-only HTTP server for the control panel. Bound to 127.0.0.1, token-protected, Host/Origin checked.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const STATIC = new Set(['panel.html', 'panel.js', 'fx.js', 'themes.css', 'widget.css', 'common.js', 'render.js', 'models.js']);

function startServer({ dir, port, token, api }) {
  const clients = new Set();
  const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(token); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  const body = req => new Promise((ok, no) => {
    let n = 0; const ch = [];
    req.on('data', c => { n += c.length; if (n > 2e6) { no(new Error('too large')); req.destroy(); } else ch.push(c); });
    req.on('end', () => { try { ok(ch.length ? JSON.parse(Buffer.concat(ch).toString()) : {}); } catch (e) { no(e); } });
  });
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x'), host = req.headers.host || '';
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) { res.writeHead(403); return res.end(); }
      if (!u.pathname.startsWith('/api/')) {
        const f = u.pathname === '/' ? 'panel.html' : u.pathname.slice(1);
        if (!STATIC.has(f)) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(f)], 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
        return fs.createReadStream(path.join(dir, f)).pipe(res);
      }
      if (!same(req.headers['x-token'] || u.searchParams.get('t'), token)) return send(res, 401, { error: 'unauthorized' });
      if (req.headers.origin && req.headers.origin !== 'http://' + host) return send(res, 403, { error: 'bad origin' });
      const p = u.pathname.slice(5).split('/').filter(Boolean), m = req.method, id = p[1];
      if (p[0] === 'events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('event: ping\ndata: 1\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
      }
      const b = (m === 'POST' || m === 'PUT') ? await body(req) : {};
      if (p[0] === 'config' && m === 'GET') return send(res, 200, api.getConfig());
      if (p[0] === 'weather' && id && m === 'GET') { const r = api.getWeather(id); return r ? send(res, 200, r) : send(res, 404, { error: 'not found' }); }
      if (p[0] === 'models' && m === 'GET') { const r = await api.getModels(u.searchParams.get('id'), u.searchParams.get('force') === '1'); return r ? send(res, 200, r) : send(res, 404, { error: 'not found' }); }
      if (p[0] === 'news' && m === 'GET') return send(res, 200, await api.getNews(u.searchParams.get('force') === '1'));
      if (p[0] === 'about' && m === 'GET') return send(res, 200, api.getAbout());
      if (p[0] === 'memory' && m === 'GET') return send(res, 200, api.getMemory());
      if (p[0] === 'restart' && m === 'POST') { send(res, 200, { ok: true }); setTimeout(() => api.restart(), 300); return; }
      if (p[0] === 'test-notify' && m === 'POST') { api.testNotify(); return send(res, 200, { ok: true }); }
      if (p[0] === 'global' && m === 'PUT') return send(res, 200, api.updateGlobal(b));
      if (p[0] === 'refresh' && m === 'POST') { api.refresh(); return send(res, 200, { ok: true }); }
      if (p[0] === 'export' && m === 'GET') { res.setHeader('Content-Disposition', 'attachment; filename="swale-weather-desk-config.json"'); return send(res, 200, api.exportConfig()); }
      if (p[0] === 'import' && m === 'POST') return send(res, 200, api.importConfig(b));
      if (p[0] === 'widgets') {
        if (!id && m === 'POST') return send(res, 200, api.addWidget(b.type, b));
        if (id && !p[2] && m === 'PUT') { const r = api.updateWidget(id, b); return r ? send(res, 200, r) : send(res, 404, { error: 'not found' }); }
        if (id && !p[2] && m === 'DELETE') return send(res, 200, { ok: api.deleteWidget(id) });
        if (id && p[2] === 'duplicate' && m === 'POST') return send(res, 200, api.duplicateWidget(id) || {});
        if (id && p[2] === 'action' && m === 'POST') return send(res, 200, { ok: api.widgetAction(id, b.action) });
      }
      send(res, 404, { error: 'unknown route' });
    } catch (e) { try { send(res, 400, { error: e.message }); } catch {} }
  });
  const ping = setInterval(() => clients.forEach(c => c.write('event: ping\ndata: 1\n\n')), 25000);
  return new Promise((resolve, reject) => {
    let tries = 0;
    srv.on('error', e => { if (e.code === 'EADDRINUSE' && tries++ < 10) srv.listen(port + tries, '127.0.0.1'); else reject(e); });
    srv.on('listening', () => resolve({
      port: srv.address().port,
      emit: (ev, data) => clients.forEach(c => c.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)),
      close: () => { clearInterval(ping); srv.close(); }
    }));
    srv.listen(port, '127.0.0.1');
  });
}
module.exports = { startServer };
