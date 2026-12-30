// CMA Live Draw. Demo: node live-draw.mjs   Live: node live-draw.mjs yourusername
import http from 'node:http';
import fs from 'node:fs';

const USER = (process.argv[2] || '').replace('@', '');
const PORT = 3000;
const clients = new Set();
const send = v => clients.forEach(r => r.write(`data: ${JSON.stringify(v)}\n\n`));
const CDN = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibyteimg\.com|byteimg\.com)$/;

const hd = new Map();
async function hdPhoto(handle) {
  if (!/^[\w.]+$/.test(handle)) return '';
  if (hd.has(handle)) return hd.get(handle);
  let found = '';
  try {
    const r = await fetch('https://www.tiktok.com/@' + handle, {
      headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130 Safari/537.36' },
      signal: AbortSignal.timeout(8000) });
    const m = (await r.text()).match(/"avatarLarger":("[^"]+")/);
    if (m) found = JSON.parse(m[1]);
  } catch {}
  if (hd.size > 500) hd.clear();
  if (found) hd.set(handle, found);
  console.log(found ? 'PHOTO HD' : 'PHOTO small', handle);
  return found;
}

function viewer(d, coins) {
  const u = d.user || d;
  const p = u.avatarLarge || u.avatarLarger || u.profilePictureLarge || u.avatarMedium || u.profilePictureMedium || u.profilePicture || u.avatarThumb || {};
  const urls = p.url || p.urlList || p.urls || [u.profilePictureUrl];
  return {
    id: u.uniqueId || u.displayId || String(u.userId || u.id),
    handle: u.uniqueId || u.displayId || '',
    name: u.nickname || u.uniqueId || u.displayId || 'Friend',
    img: urls[0] ? '/img?u=' + encodeURIComponent(urls[0]) + '&h=' + encodeURIComponent(u.uniqueId || u.displayId || '') : '',
    coins
  };
}

const PAGE = `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;background:#f7f5ef;height:100%}canvas{width:100%;height:100%;object-fit:contain}</style>
<canvas id="c" width="720" height="1280"></canvas>
<script>
const c = document.getElementById('c'), x = c.getContext('2d');
const queue = [], free = [], past = [];
let host = null, warm = false, turn = 0;
let busy = false, idle = Date.now();
function say(words) {
  if (window.Android) return Android.say(words);
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(words);
  u.lang = 'en-GB'; u.rate = .95;
  u.onstart = () => music.volume = .1;   // lower music while speaking
  u.onend = u.onerror = () => music.volume = .35;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const music = new Audio('/music');
music.loop = true; music.volume = .35;
c.onclick = () => {
  music.play().catch(() => {});            // one tap: fullscreen + switch voice on
  say('Voice on');
  if (!document.fullscreenElement) document.documentElement.requestFullscreen();
};

function text(t, y, size, color) {
  x.fillStyle = color; x.textAlign = 'center';
  x.font = 'bold ' + size + 'px sans-serif';
  x.fillText(t, 360, y, 660);
}
function frame() {
  x.fillStyle = '#f7f5ef'; x.fillRect(0, 0, 720, 1280);
  text('🎨 I DRAW MY VIEWERS', 62, 42, '#222');
  text('🎁 Gift = colour  •  100+ = 👑  •  💬 Join', 104, 28, '#a86b00');
  const next = queue.concat(free).slice(0, 3).map(q => Array.from(q.name).slice(0, 14).join(''));
  if (!next.length) text('👋 Join or comment and I draw you!', 1255, 30, '#c0392b');
  if (next.length) text('Up next: ' + next.join('  •  '), 1255, 28, '#555');
}
function load(src) {
  return new Promise(ok => {
    const i = new Image();
    i.onload = () => ok(i); i.onerror = () => ok(null);
    i.src = src || '/none';
  });
}
const S = 720, Z = 900 / 720, TOP = 110, wait = ms => new Promise(r => setTimeout(r, ms));
const tick = () => new Promise(requestAnimationFrame);
function canvas() {
  const a = document.createElement('canvas'); a.width = a.height = S;
  return [a, a.getContext('2d', { willReadFrequently: true })];
}
function blur(src, r) {
  let cur = src;
  for (const step of [1, S]) {
    const out = new Float32Array(S * S);
    for (let line = 0; line < S; line++) {
      const at = i => cur[(step === 1 ? line * S : line) + Math.max(0, Math.min(S - 1, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < S; i++) {
        out[(step === 1 ? line * S : line) + i * step] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    cur = out;
  }
  return cur;
}
function prepare(img, name) {
  const [color, g] = canvas();
  g.imageSmoothingQuality = 'high';
  if (img) g.drawImage(img, 0, 0, S, S);
  else {
    g.fillStyle = '#ddd'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#333'; g.font = 'bold 340px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(Array.from(name)[0].toUpperCase(), S / 2, S / 2);
  }
  const p = g.getImageData(0, 0, S, S).data;
  const gray = new Float32Array(S * S);
  for (let i = 0; i < gray.length; i++) gray[i] = .3 * p[i*4] + .6 * p[i*4+1] + .1 * p[i*4+2];
  const sorted = Float32Array.from(gray).sort();
  const lo = sorted[(sorted.length * .01) | 0], hi = sorted[(sorted.length * .99) | 0];
  for (let i = 0; i < gray.length; i++)
    gray[i] = Math.max(0, Math.min(255, (gray[i] - lo) * 255 / Math.max(40, hi - lo)));
  const soft = blur(gray, 1), local = blur(gray, 6), wide = blur(gray, 12);
  const noise = new Float32Array(S * S).map(() => Math.random());
  const [shade, sg] = canvas();
  const out = sg.createImageData(S, S), edge = new Uint8Array(S * S);
  for (let i = 0; i < gray.length; i++) {
    const x0 = i % S, y0 = (i / S) | 0;
    const tone = Math.max(0, Math.min(255, soft[i] + 1.1 * (gray[i] - local[i])));
    const dodge = Math.min(1, (soft[i] + 8) / (wide[i] + 8));
    let v = 255 * Math.pow(tone / 255, .8) * (.6 + .4 * Math.pow(dodge, 2));
    let h = 0;
    for (let k = 0; k < 9; k++) h += noise[Math.min(S - 1, y0 + k) * S + Math.max(0, x0 - k)];
    v = 18 + v * .98 + (h / 9 - .5) * 55 * (1 - v / 255) + (noise[i] - .5) * 5;
    if (v > 205) v += (v - 205) * .8;
    v = Math.max(0, Math.min(250, v));
    out.data[i*4] = v; out.data[i*4+1] = v; out.data[i*4+2] = v * .97; out.data[i*4+3] = 255;
    if (x0 > 1 && x0 < S - 2 && y0 > 1 && y0 < S - 2 &&
        Math.hypot(soft[i+1] - soft[i-1], soft[i+S] - soft[i-S]) > 28) edge[i] = 1;
  }
  sg.putImageData(out, 0, 0);
  const paths = [];
  for (let i = 0; i < edge.length; i++) {
    if (!edge[i]) continue;
    let px = i % S, py = (i / S) | 0; const path = [[px, py]]; edge[i] = 0;
    for (let n = 0; n < 60; n++) {
      let found = false;
      for (let d = 2; d <= 3 && !found; d++)
        for (const [dx, dy] of [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]) {
          const nx = px + dx * d, ny = py + dy * d, j = ny * S + nx;
          if (nx >= 0 && nx < S && ny >= 0 && edge[j]) { px = nx; py = ny; found = true; break; }
        }
      if (!found) break;
      path.push([px, py]);
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) edge[(py + yy) * S + px + xx] = 0;
    }
    if (path.length > 4) paths.push(path);
  }
  return { color, shade, paths };
}
function show(paper, tip) {
  frame(); x.drawImage(paper, -90, TOP, 900, 900);
  if (!tip) return;
  x.save(); x.translate(-90 + tip[0] * Z, TOP + tip[1] * Z); x.rotate(-.7);
  x.fillStyle = '#e8c79a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(34, -13); x.lineTo(34, 13); x.fill();
  x.fillStyle = '#222'; x.beginPath(); x.moveTo(0, 0); x.lineTo(11, -4); x.lineTo(11, 4); x.fill();
  x.fillStyle = '#d99a1e'; x.fillRect(34, -13, 190, 26);
  x.restore();
}
async function timed(ms, count, step, paper) {
  const start = performance.now(); let done = 0, tip;
  while (done < count) {
    await tick();
    const due = warm && (queue.length || free.length) ? count : Math.min(count, Math.ceil(count * (performance.now() - start) / ms));
    while (done < due) tip = step(done++);
    show(paper, tip);
  }
}
function label(v, n) {
  text(Array.from(v.name).slice(0, n).join(''), 1085, 58, v.coins ? '#a86b00' : '#111');
  if (v.handle) text('@' + v.handle, 1135, 32, '#666');
}
async function celebrate(v, paper, length) {
  const bits = Array.from({ length: 120 }, (_, i) => [Math.random() * 720, -Math.random() * 1280,
    4 + Math.random() * 7, ['#e63946', '#ffb703', '#2a9d8f', '#3a86ff', '#ff5d8f'][i % 5]]);
  const start = performance.now();
  while (performance.now() - start < 7000) {
    await tick(); show(paper); label(v, length);
    x.strokeStyle = '#d4a017'; x.lineWidth = 22; x.strokeRect(11, TOP + 11, 698, 878);
    text('👑', TOP + 100, 110, '#000');
    text('Thank you! 🎁 ' + v.coins + ' coins', 1195, 34, '#a86b00');
    for (const b of bits) {
      b[1] += b[2]; if (b[1] > 1280) b[1] = -20;
      x.fillStyle = b[3]; x.fillRect(b[0], b[1], 10, 16);
    }
  }
}
async function draw(v) {
  busy = true; warm = !!v.warm;
  if (!v.warm && !past.some(q => q.id === v.id)) { past.push(v); if (past.length > 12) past.shift(); }
  const art = prepare(await load(v.img), v.name);
  const [paper, g] = canvas();
  g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, S, S);
  g.lineCap = g.lineJoin = 'round';

  // 1. outline sketch: about 9 seconds
  g.strokeStyle = 'rgba(40,40,45,.5)'; g.lineWidth = 1.3;
  await timed(9000, art.paths.length, i => {
    const path = art.paths[i];
    g.beginPath(); path.forEach(([a, b], n) => n ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke();
    return path[path.length - 1];
  }, paper);

  // 2. graphite shading: about 19 seconds
  const moves = [];
  for (let d = 0, row = 0; d < S * 2; d += 14, row++) {
    const a = [Math.min(d, S), Math.max(0, d - S)], b = [Math.max(0, d - S), Math.min(d, S)];
    const [from, to] = row % 2 ? [a, b] : [b, a];
    const at = k => [from[0] + (to[0] - from[0]) * k / 12, from[1] + (to[1] - from[1]) * k / 12];
    for (let k = 0; k < 12; k++) moves.push([at(k), at(k + 1)]);
  }
  g.strokeStyle = g.createPattern(art.shade, 'no-repeat'); g.lineWidth = 24;
  await timed(19000, moves.length, i => {
    const [a, b] = moves[i];
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    return b;
  }, paper);

  // 3. finish and sign the name: about 2 seconds
  g.drawImage(art.shade, 0, 0);
  if (v.coins) for (let k = 1; k <= 20; k++) {   // any gift: colour
    g.globalCompositeOperation = 'color'; g.globalAlpha = k / 20;
    g.drawImage(art.color, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    show(paper); await wait(50);
  }
  const length = Array.from(v.name).length;
  for (let n = 1; n <= length; n++) { show(paper); label(v, n); await wait(2000 / length); }
  if (v.coins) text('Thank you! 🎁 ' + v.coins + ' coins', 1195, 34, '#a86b00');
  if (v.warm) { await wait(1500); busy = false; idle = Date.now(); frame(); return; }
  const spoken = v.name.normalize('NFKC').replace(/[^\\p{L}\\p{N} ]/gu, ' ').trim() || 'friend';
  say(v.coins ? 'Thank you ' + spoken + ' for the gift!' : spoken + ', here is your drawing!');
  if (v.coins >= 100) await celebrate(v, paper, length);
  else await wait(4000);
  busy = false; idle = Date.now(); frame();
}

new EventSource('/events').onmessage = e => {
  const v = JSON.parse(e.data);
  if (v.host) { host = v; return; }
  if (v.coins) {
    const old = queue.find(q => q.id === v.id);
    if (old) old.coins += v.coins; else queue.push(v);
    queue.sort((a, b) => b.coins - a.coins);
  } else if (!free.some(q => q.id === v.id) && !past.some(q => q.id === v.id) && free.length < 20) {
    if (v.chat) free.unshift(v); else free.push(v);
  }
  if (!busy) frame();
};
setInterval(() => {
  if (busy) return;
  if (queue.length) draw(queue.shift());
  else if (free.length) draw(free.shift());
  else if (Date.now() - idle > 3000) {   // warm-up: never a blank screen
    const pool = (host ? [host] : []).concat(past);
    if (pool.length) draw({ ...pool[turn++ % pool.length], coins: 0, warm: true });
  }
}, 500);
frame();
<\/script>`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(':ok\n\n');
    clients.add(res);
    if (USER) res.write(`data: ${JSON.stringify({ host: true, id: USER, name: USER, handle: USER, img: '/img?h=' + encodeURIComponent(USER), coins: 0 })}\n\n`);
    req.on('close', () => clients.delete(res));
  } else if (url.pathname === '/music') {
    fs.readFile('music.mp3', (err, body) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      res.end(body);
    });
  } else if (url.pathname === '/img') {
    try {
      const big = await hdPhoto(url.searchParams.get('h') || '');
      const u = new URL(big || url.searchParams.get('u'));
      if (u.protocol !== 'https:' || !CDN.test(u.hostname)) throw 0;
      const r = await fetch(u, { redirect: 'error' });
      if (!r.ok) throw 0;
      const body = Buffer.from(await r.arrayBuffer());
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(PAGE);
  }
}).listen(PORT, '127.0.0.1', () => console.log('Open http://localhost:' + PORT));

async function goLive() {
  const { TikTokLiveConnection } = await import('tiktok-live-connector');
  const live = new TikTokLiveConnection(USER, { enableExtendedGiftInfo: true });
  live.on('gift', d => {
    const g = d.gift || d.giftDetails || d.extendedGiftInfo || {};
    if ((g.giftType ?? g.type) === 1 && !d.repeatEnd) return; // wait for streak to end
    const coins = (g.diamondCount ?? g.diamond_count ?? d.diamondCount ?? 1) * (d.repeatCount || 1);
    const v = viewer(d, coins);
    console.log('GIFT', v.name, coins);
    send(v);
  });
  live.on('chat', d => send({ ...viewer(d, 0), chat: true }));
  live.on('member', d => send(viewer(d, 0)));
  live.on('error', e => console.log('Error:', e.info || e.message || e));
  let retrying = false;
  const connect = async () => {
    retrying = false;
    try { await live.connect(); console.log('Connected to @' + USER); }
    catch (e) { console.log('Not connected:', e.message); retry(); }
  };
  const retry = () => { if (!retrying) { retrying = true; setTimeout(connect, 30000); } };
  live.on('disconnected', retry);
  connect();
}

if (USER) goLive();
else {
  console.log('DEMO mode: fake viewers');
  const names = ['Aisha', 'Brian', 'Kato', 'Namutebi', 'Okello', 'Sharon'];
  let n = 0;
  setInterval(() => {
    const name = names[n % names.length], coins = [0, 1, 0, 100][n % 4];
    n++;
    send({ id: name, name, img: '', coins });
  }, 6000);
}
