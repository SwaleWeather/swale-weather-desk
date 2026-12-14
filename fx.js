// Control-panel appearance: themes, light/dark mode, animated seasons.
const PANEL_THEMES = {
  ocean: { n: 'Ocean', ac: '#38bdf8', d: ['#0b1020', '#1b2a55'], l: ['#eaf2ff', '#c7dcff'] },
  midnight: { n: 'Midnight', ac: '#818cf8', d: ['#0a0a1f', '#2a2a6a'], l: ['#f1f2ff', '#d9dcff'] },
  cyberpunk: { n: 'Cyberpunk', ac: '#ff2bd6', d: ['#0d0221', '#3a0a5e'], l: ['#fff0fb', '#ffd0f4'] },
  matrix: { n: 'Matrix', ac: '#00e05a', d: ['#000503', '#053a1b'], l: ['#effff5', '#c8f7da'], fx: 'matrix' },
  hud: { n: 'HUD', ac: '#3de6ff', d: ['#03101a', '#0b3a53'], l: ['#e9fbff', '#bfeefa'] },
  sunset: { n: 'Sunset', ac: '#fb923c', d: ['#1a0b14', '#6b1d3f'], l: ['#fff4ec', '#ffd9bf'] },
  forest: { n: 'Forest', ac: '#34d399', d: ['#04140e', '#0f4a38'], l: ['#effcf6', '#c9f2de'] },
  christmas: { n: 'Christmas', ac: '#ef4444', d: ['#07140c', '#1b4d2b'], l: ['#f3fbf4', '#ffd5d5'], fx: 'snow', lights: 1, season: '🎄' },
  winter: { n: 'Winter', ac: '#7dd3fc', d: ['#0a1424', '#25476b'], l: ['#eef6ff', '#cfe6ff'], fx: 'snow', season: '❄️' },
  autumn: { n: 'Autumn', ac: '#f97316', d: ['#1a0f06', '#5a2d0c'], l: ['#fff6ec', '#ffdcb0'], fx: 'leaves', season: '🍂' },
  spring: { n: 'Spring', ac: '#f472b6', d: ['#14101a', '#4a2a50'], l: ['#fff5fa', '#ffd6ea'], fx: 'petals', season: '🌸' },
  summer: { n: 'Summer', ac: '#facc15', d: ['#0b1a2a', '#1d5a7a'], l: ['#fffbe8', '#ffec99'], fx: 'sun', season: '☀️' },
  halloween: { n: 'Halloween', ac: '#fb923c', d: ['#0f0a14', '#3a1459'], l: ['#fff4e8', '#e8d5ff'], fx: 'bats', season: '🎃' },
  storm: { n: 'Storm', ac: '#a78bfa', d: ['#0b0f1a', '#27304a'], l: ['#eef0f8', '#cfd6ee'], fx: 'rain', season: '⛈️' }
};
function autoSeason(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 12) return day <= 28 ? 'christmas' : 'winter';
  if (m === 1 || m === 2) return 'winter';
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if ((m === 10 && day >= 24) || (m === 11 && day <= 2)) return 'halloween';
  return 'autumn';
}
const ls = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const PP = { mode: ls.get('sgMode', matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'), theme: ls.get('sgTheme', 'auto'), fx: ls.get('sgFx', '1') === '1' };
const resolveTheme = () => (PP.theme === 'auto' ? autoSeason() : PANEL_THEMES[PP.theme] ? PP.theme : 'ocean');
const lum = h => { const n = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };

const FX = (() => {
  let cv, ctx, raf = 0, P = [], type = null, W = 0, H = 0, light = false;
  const R = (a, b) => a + Math.random() * (b - a), CH = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789';
  const MK = {
    snow: () => ({ x: R(0, W), y: R(-H, H), r: R(1, 3.6), vy: R(.4, 1.4), ph: R(0, 6.28), sw: R(.3, 1) }),
    leaves: () => ({ x: R(0, W), y: R(-H, 0), s: R(14, 26), vy: R(.6, 1.6), ph: R(0, 6.28), rot: R(0, 6.28), vr: R(-.03, .03), e: Math.random() < .5 ? '🍂' : '🍁' }),
    petals: () => ({ x: R(0, W), y: R(-H, 0), s: R(8, 14), vy: R(.5, 1.2), ph: R(0, 6.28), rot: R(0, 6.28), vr: R(-.04, .04), e: Math.random() < .25 ? '🌸' : null }),
    sun: () => ({ x: R(0, W), y: R(H * .2, H + 40), r: R(1.5, 4), vy: -R(.15, .5), ph: R(0, 6.28), a: R(.3, .9) }),
    bats: () => ({ x: R(-100, W), y: R(20, H * .6), s: R(16, 28), vx: R(.8, 2.2), ph: R(0, 6.28), e: Math.random() < .18 ? '🎃' : '🦇' }),
    rain: () => ({ x: R(0, W), y: R(-H, H), l: R(10, 22), vy: R(10, 18) }),
    matrix: () => ({ x: Math.floor(R(0, W) / 16) * 16, y: R(-H, H), vy: R(2, 5), c: Array.from({ length: 12 }, () => CH[Math.floor(R(0, CH.length))]) })
  };
  const N = { snow: 110, leaves: 32, petals: 50, sun: 55, bats: 12, rain: 140, matrix: 45 };
  function size() { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(d, 0, 0, d, 0, 0); }
  function emoji(p, rotate) { ctx.save(); ctx.translate(p.x, p.y); if (rotate) ctx.rotate(p.rot); ctx.font = p.s + 'px "Segoe UI Emoji",sans-serif'; ctx.fillText(p.e, 0, 0); ctx.restore(); }
  function step(t) {
    raf = requestAnimationFrame(step); if (!type) return;
    ctx.clearRect(0, 0, W, H);
    if (type === 'sun') { const g = ctx.createRadialGradient(W * .85, 0, 10, W * .85, 0, H * .8); g.addColorStop(0, 'rgba(255,214,90,' + (light ? .45 : .28) + ')'); g.addColorStop(1, 'rgba(255,214,90,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    for (const p of P) {
      if (type === 'snow') { p.y += p.vy; p.x += Math.sin(t / 1200 + p.ph) * p.sw; ctx.globalAlpha = .85; ctx.fillStyle = light ? '#8cbcea' : '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); if (p.y > H + 5) { p.y = -5; p.x = R(0, W); } }
      else if (type === 'leaves' || type === 'petals') {
        p.y += p.vy; p.x += Math.sin(t / 900 + p.ph) * 1.1; p.rot += p.vr; ctx.globalAlpha = .9;
        if (p.e) emoji(p, true); else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = '#f9a8d4'; ctx.beginPath(); ctx.ellipse(0, 0, p.s * .55, p.s * .3, 0, 0, 6.283); ctx.fill(); ctx.restore(); }
        if (p.y > H + 30) { p.y = -30; p.x = R(0, W); }
      } else if (type === 'sun') { p.y += p.vy; p.x += Math.sin(t / 1500 + p.ph) * .4; ctx.globalAlpha = p.a * (.5 + .5 * Math.sin(t / 700 + p.ph)); ctx.fillStyle = light ? '#f59e0b' : '#ffe08a'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); if (p.y < -10) { p.y = H + 10; p.x = R(0, W); } }
      else if (type === 'bats') { p.x += p.vx; p.y += Math.sin(t / 400 + p.ph) * .8; ctx.globalAlpha = .85; ctx.save(); ctx.translate(p.x, p.y); if (p.e === '🦇') ctx.scale(1, .7 + .3 * Math.sin(t / 90 + p.ph)); ctx.font = p.s + 'px "Segoe UI Emoji",sans-serif'; ctx.fillText(p.e, 0, 0); ctx.restore(); if (p.x > W + 40) { p.x = -60; p.y = R(20, H * .6); } }
      else if (type === 'rain') { p.y += p.vy; p.x -= 2; ctx.globalAlpha = .4; ctx.strokeStyle = light ? '#5b7aa8' : '#9db8e6'; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 2, p.y - p.l); ctx.stroke(); if (p.y > H) { p.y = -20; p.x = R(0, W + 100); } }
      else if (type === 'matrix') { p.y += p.vy; ctx.font = '14px monospace'; for (let k = 0; k < 12; k++) { ctx.globalAlpha = (1 - k / 12) * (light ? .55 : .6); ctx.fillStyle = k === 0 ? (light ? '#065f46' : '#d6ffe6') : (light ? '#047857' : '#00e05a'); ctx.fillText(p.c[k], p.x, p.y - k * 16); } if (Math.random() < .05) p.c[Math.floor(R(0, 12))] = CH[Math.floor(R(0, CH.length))]; if (p.y - 190 > H) { p.y = -20; p.x = Math.floor(R(0, W) / 16) * 16; } }
    }
    ctx.globalAlpha = 1;
  }
  return {
    set(t, isLight) {
      light = isLight; if (!cv) { cv = document.createElement('canvas'); cv.id = 'fx'; cv.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none'; document.body.prepend(cv); ctx = cv.getContext('2d'); addEventListener('resize', size); size();
        document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (!raf) raf = requestAnimationFrame(step); }); }
      type = t; P = []; if (t) { const n = t === 'snow' && PANEL_THEMES.christmas && document.body.classList.contains('xmas') ? 140 : N[t]; for (let i = 0; i < n; i++) P.push(MK[t]()); ctx.clearRect(0, 0, W, H); }
      if (!raf) raf = requestAnimationFrame(step);
    }
  };
})();

function applyPanelTheme() {
  const id = resolveTheme(), t = PANEL_THEMES[id], dark = PP.mode === 'dark', r = document.documentElement.style, c = dark ? t.d : t.l;
  r.setProperty('--k-bg', `radial-gradient(circle at 15% -10%,${c[1]},${c[0]} 60%)`);
  r.setProperty('--k-p', dark ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.78)');
  r.setProperty('--k-p2', dark ? 'rgba(255,255,255,.11)' : 'rgba(255,255,255,.96)');
  r.setProperty('--k-line', dark ? 'rgba(255,255,255,.11)' : 'rgba(15,23,42,.13)');
  r.setProperty('--k-text', dark ? '#e6edf7' : '#0f172a');
  r.setProperty('--k-mut', dark ? '#9aaac6' : '#52617a');
  r.setProperty('--k-in', dark ? 'rgba(0,0,0,.3)' : 'rgba(255,255,255,.92)');
  r.setProperty('--k-side', dark ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.55)');
  r.setProperty('--k-ac', t.ac); r.setProperty('--k-acfg', lum(t.ac) > .35 ? '#04121f' : '#ffffff');
  r.colorScheme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('light', !dark);
  document.body.classList.toggle('xmas', !!t.lights && PP.fx);
  FX.set(PP.fx ? t.fx || null : null, !dark);
}
function setPref(k, v) { PP[k] = v; ls.set({ mode: 'sgMode', theme: 'sgTheme', fx: 'sgFx' }[k], k === 'fx' ? (v ? '1' : '0') : v); applyPanelTheme(); }
