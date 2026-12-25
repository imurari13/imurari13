// Draws every image in ../assets from live GitHub data. No dependencies.
//   node scripts/build.mjs            fetch data, then draw
//   node scripts/build.mjs --cached   redraw from scripts/data.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const USER = process.env.GITHUB_REPOSITORY_OWNER || 'imurari13';
const at = p => new URL(p, import.meta.url);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const n1 = v => Math.round(v * 10) / 10;

// ---------- data ----------
async function api(path) {
  const headers = { 'User-Agent': 'profile-city', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch(`https://api.github.com${path}`, { headers });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}
let repos;
if (process.argv.includes('--cached')) repos = JSON.parse(readFileSync(at('data.json')));
else {
  const list = (await api(`/users/${USER}/repos?per_page=100&sort=pushed`))
    .filter(r => !r.fork && r.name.toLowerCase() !== USER.toLowerCase());
  repos = await Promise.all(list.map(async r => {
    const langs = r.language ? await api(`/repos/${USER}/${r.name}/languages`) : {};
    return { name: r.name, lang: r.language, pushed: r.pushed_at, bytes: Object.values(langs).reduce((a, b) => a + b, 0) };
  }));
  writeFileSync(at('data.json'), JSON.stringify(repos, null, 1) + '\n');
}

// ---------- shared ----------
const font = w => `@font-face{font-family:Overpass;font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(at(`overpass-${w}.woff2`)).toString('base64')})}`;
const base = `${font(600)}${font(800)}text{font-family:Overpass,'Segoe UI',Helvetica,Arial,sans-serif;font-weight:600}.b{font-weight:800}`;
const calm = '@media(prefers-reduced-motion:reduce){*{animation:none!important}}';
const svg = (w, h, title, css, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(title)}</title><style>${base}${css}${calm}</style><defs><clipPath id="frame"><rect width="${w}" height="${h}" rx="22"/></clipPath></defs><g clip-path="url(#frame)">${body}</g></svg>\n`;
mkdirSync(at('../assets/'), { recursive: true });
const save = (name, s) => { writeFileSync(at(`../assets/${name}.svg`), s); console.log(name, (s.length / 1024).toFixed(0) + ' KB'); };
function rng(seed) { let s = 7; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

const themes = {
  day: { sky: ['#8fd0ee', '#fdeccb'], ink: '#12303f', sub: '#25495a', sea: ['#3fa7bd', '#1f7f9b'], foam: '#d8f3f2', road: '#59666e', walk: '#e6dfd0', soil: ['#b98d62', '#94693f'], grass: '#86b95a', tree: ['#4f9448', '#37753a'], pane: '#ffffff', paneOff: '#17374a', offA: .22, lit: .75, sign: '#ffffff', cloud: '#ffffff', cloudA: .85,
    lang: { TypeScript: ['#4c9bd4', '#2f77b0', '#a5d3f0'], JavaScript: ['#f3c74a', '#d39f22', '#fbe6a0'], Java: ['#e4694a', '#bd4a30', '#f6ab92'], HTML: ['#f0935a', '#cc6c35', '#f9c7a4'], CSS: ['#58b9a5', '#36937f', '#a9e0d4'], other: ['#b4bcc2', '#8d979e', '#dbe0e3'] } },
  night: { sky: ['#07131c', '#25606b'], ink: '#fff4dc', sub: '#bcd6d8', sea: ['#0f4350', '#08222d'], foam: '#5fa8ad', road: '#17242c', walk: '#33474f', soil: ['#4a3b32', '#33271f'], grass: '#2c5a43', tree: ['#2b6648', '#1b4833'], pane: '#ffd98a', paneOff: '#020a10', offA: .4, lit: 1, sign: '#fff4dc', cloud: '#7fb0b8', cloudA: .16,
    lang: { TypeScript: ['#28618d', '#1a4568', '#3f7dab'], JavaScript: ['#96732a', '#6d501a', '#b8923f'], Java: ['#96432f', '#6d2d1f', '#b95f49'], HTML: ['#955530', '#6c3b1f', '#b57249'], CSS: ['#2f7568', '#1f544a', '#479283'], other: ['#4b5b64', '#35434b', '#677881'] } },
};

// ---------- the city ----------
const HW = 88, HH = 44, OX = 768, OY = 274, N = 5;
const iso = (c, r) => [n1(OX + (c - r) * HW), n1(OY + (c + r) * HH)];
const quad = (c0, r0, c1, r1) => [[c0, r0], [c1, r0], [c1, r1], [c0, r1]].map(p => iso(...p).join()).join(' ');

const cells = [];
for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) cells.push([c, r]);
// Tall towers go on alternate lots, back to front, so none hides another's sign.
cells.sort((a, b) => ((a[0] + a[1]) % 2) - ((b[0] + b[1]) % 2) || a[0] + a[1] - b[0] - b[1] || Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]) || b[0] - a[0]);
const built = repos.filter(r => r.bytes > 0).sort((a, b) => b.bytes - a.bytes);
const shown = built.slice(0, N * N);
const newest = shown.reduce((a, b) => (a.pushed > b.pushed ? a : b));
const lots = new Map(cells.map((c, i) => [c.join(), shown[i]]));
const heightOf = r => Math.round(26 + 170 * Math.sqrt(r.bytes / shown[0].bytes));

function tree(x, y, t, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-1.5 0h3v-9h-3z" fill="${t.soil[1]}"/><circle cy="-17" r="10" fill="${t.tree[1]}"/><circle cx="-2.5" cy="-19" r="7.5" fill="${t.tree[0]}"/></g>`;
}
function tower(repo, c, r, t, i) {
  const [x, y] = iso(c + .84, r + .84), w = 60, h = heightOf(repo), rand = rng(repo.name);
  const [L, R, T] = t.lang[repo.lang] || t.lang.other;
  const top = (z, k) => `M0 ${-z}L${k} ${-z - k / 2}L0 ${-z - k}L${-k} ${-z - k / 2}Z`;
  const days = (Date.now() - new Date(repo.pushed)) / 864e5, glow = days < 60 ? .8 : days < 200 ? .55 : .3;
  let off = '', on = '', blink = '';
  for (let wy = -h + 12; wy < -14; wy += 15) for (let k = 0; k < 4; k++) {
    const d = `M${-w + 7 + k * 12.5} ${wy}h8v8h-8z`;
    if (rand() > glow) off += d; else if (rand() < .16 && blink.length < 800) blink += `<path class="w" style="animation-delay:${n1(-rand() * 9)}s" d="${d}" fill="${t.pane}"/>`; else on += d;
  }
  let doorOff = '';
  // Keep the sign on the part of the wall that buildings in front leave visible.
  const front = (dc, dr) => { const f = lots.get(`${c + dc},${r + dr}`); return f ? heightOf(f) : 0; };
  const room = Math.min(h - 16, h + 38 - front(1, 1), h + 30 - front(1, 0));
  const px = Math.min(21, room / (repo.name.length * .62)), signed = h > 80 && px > 9.5;
  if (!signed) for (let wy = -h + 12; wy < -14; wy += 15) for (let k = 0; k < 4; k++) (rand() < glow ? on2 : off2).push(`M${6 + k * 12.5} ${wy}h8v8h-8z`);
  function flush(a) { const s = a.join(''); a.length = 0; return s; }
  const rOn = flush(on2), rOff = flush(off2);
  let roof;
  if (h > 150) roof = `<g transform="translate(0 ${-h - 15})"><path d="M-30 0L0 15V-1L-30 -16Z" fill="${L}"/><path d="M30 0L0 15V-1L30 -16Z" fill="${R}"/><path d="M0 -1L30 -16L0 -31L-30 -16Z" fill="${T}"/><path d="M0 -16V-52" stroke="${t.sign}" stroke-width="2.5"/><circle class="k" cy="-54" r="4" fill="#ff5a3c"/></g>`;
  else if (i % 3 === 0) roof = `<g transform="translate(0 ${-h - 30})"><path d="M-12 0V-14A12 5 0 0 1 12 -14V0A12 5 0 0 1 -12 0Z" fill="${R}"/><ellipse cy="-14" rx="12" ry="5" fill="${T}"/></g>`;
  else if (i % 3 === 1) roof = tree(-16, -h - 28, t, .8) + tree(10, -h - 24, t, .9);
  else roof = `<path d="M-22 ${-h - 28}l16 8v-9l-16 -8zM2 ${-h - 28}l16 -8v-9l-16 8z" fill="${L}"/>`;
  const crane = repo === newest ? `<g transform="translate(34 ${-h - 28})" fill="none" stroke="#ff6a3d" stroke-width="4"><path d="M0 6V-62M-4 -50H4M-4 -34H4M-4 -18H4"/><g class="cr"><path d="M-20 -62H66M0 -76L56 -62M0 -76L-18 -62M0 -62V-76" stroke-width="3"/><path d="M50 -62V-30" stroke="${t.sign}" stroke-width="1.6"/><path d="M43 -30h14v10h-14z" fill="${t.sign}" stroke="none"/></g></g>` : '';
  return `<g transform="translate(${x} ${y})"><g class="up" style="animation-delay:${n1((c + r) * .13)}s">` +
    `<path d="M0 0L${-w} ${-w / 2}V${-h - w / 2}L0 ${-h}Z" fill="${L}"/><path d="M0 0L${w} ${-w / 2}V${-h - w / 2}L0 ${-h}Z" fill="${R}"/><path d="${top(h, w)}" fill="${T}"/>` +
    `<g transform="skewY(26.565)"><path d="${off}" fill="${t.paneOff}" opacity="${t.offA}"/><path d="${on}" fill="${t.pane}" opacity="${t.lit}"/>${blink}</g>` +
    `<g transform="skewY(-26.565)">${signed ? `<text class="b" transform="translate(${n1(30 + px * .35)} ${-h + 8}) rotate(-90)" text-anchor="end" font-size="${n1(px)}" fill="${t.sign}">${esc(repo.name)}</text>` : `<path d="${rOff}" fill="${t.paneOff}" opacity="${t.offA}"/><path d="${rOn}" fill="${t.pane}" opacity="${t.lit}"/>`}</g>` +
    roof + crane + `</g></g>`;
}
const on2 = [], off2 = [];

function city(mode) {
  const t = themes[mode], night = mode === 'night', rand = rng('sky');
  let css = `.up{animation:up .9s cubic-bezier(.2,1.2,.4,1) both;transform-origin:0 0}@keyframes up{from{transform:scaleY(0)}}.w{animation:w 9s steps(1) infinite}@keyframes w{50%{opacity:.15}}.k{animation:k 2s infinite}@keyframes k{50%{opacity:.15}}.cr{animation:cr 9s ease-in-out infinite alternate;transform-origin:0 -62px}@keyframes cr{to{transform:scaleX(-.55)}}.cl{animation:cl 70s linear infinite}@keyframes cl{from{transform:translateX(-340px)}to{transform:translateX(1400px)}}.pl{animation:pl 34s linear infinite}@keyframes pl{from{transform:translateX(1320px)}to{transform:translateX(-620px)}}.bt{animation:bt 60s linear infinite}@keyframes bt{from{transform:translate(-120px,560px)}to{transform:translate(620px,840px)}}.wv{animation:wv 5s ease-in-out infinite alternate}@keyframes wv{to{transform:translateX(22px)}}.st{animation:k 4s infinite}`;
  let b = `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${t.sky[0]}"/><stop offset="1" stop-color="${t.sky[1]}"/></linearGradient><linearGradient id="q" x2="0" y2="1"><stop stop-color="${t.sea[0]}"/><stop offset="1" stop-color="${t.sea[1]}"/></linearGradient></defs><rect width="1280" height="780" fill="url(#s)"/>`;
  if (night) {
    for (let i = 0; i < 70; i++) b += `<circle ${i % 6 ? '' : `class="st" style="animation-delay:${n1(-rand() * 4)}s" `}cx="${n1(rand() * 1280)}" cy="${n1(rand() * 330)}" r="${n1(.8 + rand() * 1.3)}" fill="#fff" opacity="${n1(.3 + rand() * .7)}"/>`;
    b += `<circle cx="1130" cy="130" r="46" fill="#fff0c9"/><circle cx="1116" cy="118" r="9" fill="#ecd9a6"/><circle cx="1144" cy="142" r="13" fill="#ecd9a6"/><circle cx="1140" cy="106" r="5" fill="#ecd9a6"/>`;
  } else b += `<circle cx="1130" cy="130" r="80" fill="#fff6d6" opacity=".5"/><circle cx="1130" cy="130" r="52" fill="#ffd766"/>`;
  const cloud = (y, s, d) => `<g class="cl" style="animation-delay:${d}s"><path transform="translate(0 ${y}) scale(${s})" d="M20 60a24 24 0 0 1 6-47a38 38 0 0 1 70-6a30 30 0 0 1 48 16a19 19 0 0 1 4 37z" fill="${t.cloud}" opacity="${t.cloudA}"/></g>`;
  b += cloud(250, 1.2, -12) + cloud(70, .8, -52) + cloud(200, .9, -36);
  // distant hills, then sea
  b += `<path d="M0 430Q140 340 300 405T640 380T960 400T1280 360V480H0Z" fill="${t.sea[0]}" opacity=".45"/><rect y="425" width="1280" height="355" fill="url(#q)"/>`;
  let waves = ''; for (let i = 0; i < 34; i++) waves += `M${Math.round(rand() * 1240)} ${Math.round(445 + rand() * 325)}h${Math.round(18 + rand() * 44)}`;
  b += `<path class="wv" d="${waves}" stroke="${t.foam}" stroke-width="2.5" stroke-linecap="round" opacity=".5"/>`;
  const boat = `<path d="M-26 0H26L17 13H-19Z" fill="#e8502f"/><path d="M-1 -3V-42L22 -3ZM-5 -3V-34L-20 -3Z" fill="${t.sign}"/>`;
  b += `<g class="bt" style="animation-delay:-14s">${boat}</g>`;
  // plane with banner
  b += `<g class="pl" style="animation-delay:-9s"><path d="M0 40l26 -9h52q14 2 14 9t-14 9H26z" fill="#e8502f"/><path d="M36 40h26l16 22H64zM76 34l12 -20h12l-8 22z" fill="${t.sign}"/><path d="M92 40h34" stroke="${t.ink}" stroke-width="1.5"/><path d="M126 20H552l-14 20l14 20H126z" fill="${t.sign}"/><text class="b" x="146" y="48" font-size="24" fill="#12303f">Java · Spring Boot · React · Node</text></g>`;
  // island
  const m = .22, lo = -m, hi = N + m, [lx, ly] = iso(lo, hi), [fx, fy] = iso(hi, hi), [rx, ry] = iso(hi, lo), D = 30;
  b += `<path d="M${lx - 14} ${ly + D}L${fx} ${fy + D + 8}L${rx + 14} ${ry + D}" fill="none" stroke="${t.foam}" stroke-width="7" stroke-linejoin="round" opacity=".6"/><path d="M${lx} ${ly}L${fx} ${fy}V${fy + D}L${lx} ${ly + D}Z" fill="${t.soil[0]}"/><path d="M${rx} ${ry}L${fx} ${fy}V${fy + D}L${rx} ${ry + D}Z" fill="${t.soil[1]}"/><polygon points="${quad(lo, lo, hi, hi)}" fill="${t.grass}"/><polygon points="${quad(-.1, -.1, N + .1, N + .1)}" fill="${t.road}"/>`;
  const carCols = ['#ff6a3d', '#ffd14d', '#ffffff', '#4cc2d6'];
  const car = (id, a, z, dur, delay, col, flip) => {
    const [x0, y0] = iso(...a), [x1, y1] = iso(...z);
    css += `.c${id}{animation:c${id} ${dur}s linear ${delay}s infinite}@keyframes c${id}{0%{transform:translate(${x0}px,${y0}px);opacity:0}4%,96%{opacity:1}to{transform:translate(${x1}px,${y1}px);opacity:0}}`;
    return `<g class="c${id}"><g${flip ? ' transform="scale(-1 1)"' : ''}><path d="M-10 -5L2 1V-6L-10 -12Z" fill="${col}"/><path d="M2 1L8 -2V-9L2 -6Z" fill="${col}"/><path d="M2 1L8 -2V-9L2 -6Z" opacity=".3"/><path d="M-10 -12L-4 -15L8 -9L2 -6Z" fill="${col}"/><path d="M-7 -13L-2 -15.500L5 -12L0 -9.500Z" fill="#fff" opacity=".45"/>${night ? '<circle cx="5" cy="-4" r="2.4" fill="#fff3b8"/>' : ''}</g></g>`;
  };
  let i = 0;
  for (let r = 0; r < N; r++) {
    if (r) b += car(r, r % 2 ? [0, r - .04] : [N, r + .05], r % 2 ? [N, r - .04] : [0, r + .05], 9 + r * 2, -r * 3, carCols[r - 1]);
    for (let c = 0; c < N; c++) {
      const repo = lots.get(`${c},${r}`);
      b += `<polygon points="${quad(c + .1, r + .1, c + .9, r + .9)}" fill="${repo ? t.walk : t.grass}"/>`;
      if (repo) b += tower(repo, c, r, t, i++);
      else for (const [dc, dr, s] of [[.3, .3, 1], [.7, .35, .8], [.35, .72, .9], [.68, .7, 1.1]]) b += tree(...iso(c + dc, r + dr), t, s);
    }
  }
  b += car(8, [0, N], [N, N], 13, -5, '#ff6a3d') + car(9, [N, 0], [N, N], 12, -2, '#ffd14d', 1);
  // words
  b += `<text class="b" x="60" y="172" font-size="104" letter-spacing="-3" fill="${t.ink}">Murari</text><text x="64" y="222" font-size="34" fill="${t.ink}">Full-stack developer and designer</text><text x="64" y="264" font-size="28" fill="${t.sub}">Hyderabad, India</text>`;
  const seen = [...new Set(shown.map(r => r.lang))].filter(l => t.lang[l]).slice(0, 5);
  b += `<g transform="translate(1036 ${752 - seen.length * 27})">${seen.map((l, k) => `<rect y="${k * 27 + 6}" x="60" width="18" height="18" rx="4" fill="${t.lang[l][0]}" stroke="#fff" stroke-opacity=".5"/><text x="90" y="${k * 27 + 22}" font-size="21" fill="#fff">${esc(l)}</text>`).join('')}</g>`;
  save(`city-${mode}`, svg(1280, 780, `A living city of ${shown.length} buildings, one for each of Murari's GitHub repositories with code`, css, b));
}
city('day'); city('night');

// ---------- stack as a metro map ----------
function metro(mode) {
  const night = mode === 'night', bg = night ? '#0d1f27' : '#f3f0e6', ink = night ? '#fff4dc' : '#12303f';
  const lines = [
    ['Java', '#d9583a', ['Java', 'Spring Boot', 'Security', 'Hibernate', 'JSP']],
    ['Web', '#2f82c0', ['TypeScript', 'React', 'Next.js', 'Vite', 'Tailwind']],
    ['Server', '#26856f', ['Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'Redis']],
    ['Mobile + AI', '#b57d0c', ['Android', 'Firebase', 'Gemini', 'Ollama', 'OpenAI']],
  ];
  const X = [290, 510, 730, 950, 1160], drop = [0, 0, 74, 74, 0], G = 134;
  let css = '', b = `<rect width="1280" height="640" fill="${bg}"/><path d="M-40 420C180 330 260 560 520 470S800 120 1000 190S1200 60 1330 90" fill="none" stroke="${night ? '#143a47' : '#cfe6e8'}" stroke-width="74"/>`;
  const park = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="30" fill="${night ? '#17382f' : '#d6e5bd'}"/>`;
  b += park(330, 20, 330, 44) + park(1010, 515, 230, 100) + park(40, 560, 300, 60);
  lines.forEach(([name, col, stops], i) => {
    const y = 84 + i * G, D = 74, y2 = y + D;
    // flat, 45 degrees down, flat, 45 degrees up, flat
    const pts = [[60, y], [583, y], [583 + D, y2], [1018, y2], [1018 + D, y], [1230, y]];
    const path = 'M' + pts.map(p => p.join(' ')).join('L'), diag = D * Math.SQRT2;
    const total = 523 + diag + (1018 - 583 - D) + diag + (1230 - 1018 - D);
    const dist = x => x <= 583 ? x - 60 : x <= 1018 ? 523 + diag + x - 583 - D : 523 + diag + 1018 - 583 - D + diag + x - 1018 - D;
    b += `<path d="${path}" fill="none" stroke="${col}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`;
    stops.forEach((s, k) => { const sy = y + drop[k]; b += `<circle cx="${X[k]}" cy="${sy}" r="15" fill="${bg}" stroke="${ink}" stroke-width="6"/><text class="b" x="${X[k]}" y="${sy + 50}" text-anchor="middle" font-size="28" fill="${ink}">${s}</text>`; });
    for (let c = 0; c < 3; c++) {
      css += `.t${i}${c}{offset-path:path('${path}');animation:t${i}${c} ${15 + i * 2}s ease-in-out ${-i * 5 - 2}s infinite alternate}@keyframes t${i}${c}{${X.map((x, k) => `${k * 22}%,${k * 22 + 9}%{offset-distance:${n1((dist(x) + (c - 1) * 40) / total * 100)}%}`).join('')}100%{offset-distance:${n1((dist(X[4]) + (c - 1) * 40) / total * 100)}%}}`;
      b += `<g class="t${i}${c}"><rect x="-18" y="-15" width="36" height="30" rx="7" fill="${ink}"/><rect x="-12" y="-8" width="24" height="16" rx="3" fill="#ffd14d"/></g>`;
    }
    b += `<rect x="34" y="${y - 25}" width="${name.length > 8 ? 176 : 124}" height="50" rx="12" fill="${col}"/><text class="b" x="${name.length > 8 ? 122 : 96}" y="${y + 9}" text-anchor="middle" font-size="27" fill="#fff">${name}</text>`;
  });
  save(`metro-${mode}`, svg(1280, 640, 'My stack as a metro map. ' + lines.map(l => `${l[0]}: ${l[2].join(', ')}`).join('. '), css, b));
}
metro('day'); metro('night');

// ---------- portfolio banner and contact buttons ----------
{
  const rand = rng('launch'); let stars = '';
  for (let i = 0; i < 60; i++) stars += `<circle cx="${n1(rand() * 1280)}" cy="${n1(rand() * 260)}" r="${n1(.8 + rand() * 1.4)}" fill="#fff" opacity="${n1(.3 + rand() * .7)}"/>`;
  const puff = [[-150, 34], [-104, 46], [-52, 54], [0, 60], [54, 54], [108, 46], [156, 34]].map(([x, r], i) => `<circle class="s" style="animation-delay:${-i * .7}s" cx="${980 + x}" cy="${352 - r * .3}" r="${r}" fill="${i % 2 ? '#fff4dc' : '#f7d9b0'}"/>`).join('');
  save('portfolio', svg(1280, 340, 'Portfolio: one rocket launch, told as a 3D scroll film',
    `.r{animation:r 9s cubic-bezier(.6,0,.8,.4) infinite}@keyframes r{0%,18%{transform:none}22%{transform:translateX(2px)}26%{transform:translateX(-2px)}75%,100%{transform:translateY(-520px)}}.f{animation:f .18s infinite alternate;transform-origin:980px 262px}@keyframes f{from{transform:scaleY(.8)}to{transform:scaleY(1.15)}}.s{animation:s 5s ease-in-out infinite alternate}@keyframes s{to{transform:translateY(-14px)}}`,
    `<defs><linearGradient id="d" x2="0" y2="1"><stop stop-color="#0a1c2b"/><stop offset=".6" stop-color="#8c3b33"/><stop offset="1" stop-color="#f08a4b"/></linearGradient></defs><rect width="1280" height="340" fill="url(#d)"/>${stars}<path d="M0 340V300L160 262L330 304L520 270L760 312L1280 286V340Z" fill="#2a1a22"/><path d="M1064 340V84h16V340M1064 110l16 26l-16 26l16 26l-16 26l16 26l-16 26l16 26M1064 96h-46" fill="none" stroke="#2a1a22" stroke-width="6"/>
<g class="r"><g class="f"><path d="M954 262Q980 400 1006 262Z" fill="#ff6a3d"/><path d="M966 262Q980 340 994 262Z" fill="#ffd766"/></g><path d="M946 214L916 262H950ZM1014 214L1044 262H1010Z" fill="#c9482c"/><path d="M980 44Q1020 92 1016 170L1008 262H952L944 170Q940 92 980 44Z" fill="#fff4dc"/><path d="M980 44Q1020 92 1016 170L1008 262H980Z" fill="#e3cfab"/><path d="M980 44Q1002 70 1010 104H950Q958 70 980 44Z" fill="#e8502f"/><circle cx="980" cy="146" r="17" fill="#1f6f8b" stroke="#12303f" stroke-width="6"/></g>${puff}
<text class="b" x="60" y="130" font-size="62" letter-spacing="-1.5" fill="#fff">Watch the lift-off</text><text x="62" y="178" font-size="28" fill="#fff4dc">My portfolio, told as one 3D rocket launch</text><rect x="60" y="212" width="246" height="58" rx="12" fill="#fff4dc"/><text class="b" x="183" y="250" text-anchor="middle" font-size="26" fill="#12303f">Open portfolio →</text>`));
  for (const [id, label, col] of [['linkedin', 'LinkedIn', '#1f6f8b'], ['email', 'Email me', '#c9482c']])
    save(`link-${id}`, svg(300, 76, label, '', `<rect width="300" height="76" fill="${col}"/><text class="b" x="150" y="48" text-anchor="middle" font-size="30" fill="#fff">${label}</text>`));
}

// ---------- project cards ----------
const env = (x, y, s = 1, c = '#fff', k = '#12303f') => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-34" y="-23" width="68" height="46" rx="5" fill="${c}"/><path d="M-32 -20L0 6L32 -20" fill="none" stroke="${k}" stroke-width="4" stroke-linejoin="round"/></g>`;
const cards = {
  marcon: ['MARCON', ['Attendance, leave and', 'video meetings for teams'], 'React · Express · MongoDB', '#1f6f8b', '#175a72',
    `.h{animation:r 10s linear infinite}.m{animation:r 2s linear infinite}@keyframes r{to{transform:rotate(360deg)}}.p{animation:p 6s infinite}@keyframes p{0%,20%{opacity:.25}35%,90%{opacity:1}}`,
    `<g transform="translate(490 150)"><circle r="92" fill="#12303f" opacity=".3" cx="7" cy="9"/><circle r="92" fill="#fff4dc"/><circle r="78" fill="none" stroke="#12303f" stroke-width="7" stroke-dasharray="4 36.840" stroke-dashoffset="2"/><g class="h"><path d="M0 8V-44" stroke="#12303f" stroke-width="10" stroke-linecap="round"/></g><g class="m"><path d="M0 14V-62" stroke="#e8502f" stroke-width="5" stroke-linecap="round"/></g><circle r="8" fill="#e8502f"/></g><g transform="translate(412 296)">${[0, 1, 2, 3].map(i => `<g class="p" style="animation-delay:${i * .7}s" transform="translate(${i * 52} 0)"><circle cy="-16" r="11" fill="#ffd14d"/><path d="M-18 18a18 18 0 0 1 36 0z" fill="#ffd14d"/></g>`).join('')}</g>`],
  murarimail: ['MurariMail', ['Email campaigns written', 'by AI on your own machine'], 'Next.js · Ollama · Postgres', '#c9482c', '#ab3820',
    `.f{animation:f 5s ease-in infinite}@keyframes f{0%{transform:translate(0,0) scale(.2);opacity:0}15%{opacity:1}to{transform:translate(190px,-210px) rotate(16deg) scale(1.15)}}.g{animation:g 1.6s infinite alternate}@keyframes g{to{opacity:.35}}`,
    `${[0, 1, 2, 3].map(i => `<g class="f" style="animation-delay:${-i * 1.25}s;transform-origin:450px 230px">${env(450, 230)}</g>`).join('')}<path d="M386 306V246q0 -12 12 -12H506q12 0 12 12V306z" fill="#12303f"/><rect x="400" y="248" width="104" height="44" rx="5" fill="#fff4dc"/><path d="M364 306H540l-10 16H374z" fill="#0b212d"/><path class="g" d="M414 262h58M414 276h38" stroke="#c9482c" stroke-width="7" stroke-linecap="round"/>`],
  mailallay: ['MailAllay', ['Campaigns with delivery, open', 'and click tracking'], 'TypeScript · Amazon SES', '#e5ae2f', '#cc9620',
    `.g{animation:g 4s ease-in-out infinite alternate;transform-origin:0 286px}@keyframes g{from{transform:scaleY(.35)}}.o{animation:o 3s ease-out infinite;transform-origin:505px 108px}@keyframes o{from{transform:scale(.5);opacity:.9}to{transform:scale(2.1);opacity:0}}`,
    `<circle class="o" cx="505" cy="108" r="42" fill="none" stroke="#12303f" stroke-width="5"/><circle class="o" style="animation-delay:-1.5s" cx="505" cy="108" r="42" fill="none" stroke="#12303f" stroke-width="5"/>${env(505, 108, 1.15)}${[90, 62, 104, 78, 120].map((h, i) => `<rect class="g" style="animation-delay:${-i * .9}s" x="${412 + i * 36}" y="${286 - h}" width="26" height="${h}" rx="4" fill="${i % 2 ? '#fff4dc' : '#12303f'}"/>`).join('')}<path d="M400 290H600" stroke="#12303f" stroke-width="6" stroke-linecap="round"/>`],
  ecommerce: ['E-commerce', ['A full store with admin and', 'customer roles'], 'Java · Spring Boot · Hibernate', '#2f8a77', '#24705f',
    `.b1{animation:b 8s linear infinite}@keyframes b{0%{transform:translateX(414px);opacity:0}8%{opacity:1}to{transform:translateX(680px);opacity:1}}.r{animation:r 2s linear infinite}@keyframes r{to{transform:rotate(360deg)}}`,
    `${[0, 1, 2, 3].map(i => `<g class="b1" style="animation-delay:${-i * 2}s"><path d="M-32 252v-${54 + i % 2 * 18}h64v${54 + i % 2 * 18}z" fill="${['#ffd14d', '#e4694a'][i % 2]}"/><path d="M-7 252v-${54 + i % 2 * 18}h14v${54 + i % 2 * 18}z" fill="#fff4dc" opacity=".75"/></g>`).join('')}<path d="M424 252V96q0 -16 16 -16H544q16 0 16 16V252H528V160H456V252Z" fill="#12303f"/><path d="M414 118H570l-10 -42H424z" fill="#fff4dc"/><path d="M446 76h26v42h-29zM496 76h24v42h-24z" fill="#e4694a"/><rect x="378" y="252" width="262" height="42" fill="#0d2833"/>${[406, 458, 510, 562, 614].map(x => `<g transform="translate(${x} 273)"><g class="r"><circle r="15" fill="#b9cfcf"/><path d="M-15 0H15" stroke="#0d2833" stroke-width="4"/></g></g>`).join('')}`],
  deltarev: ['Delta Rev Tech', ['Scan a textbook, get lessons', 'and an AI tutor'], 'Android · Firebase · Gemini', '#3d7fb5', '#2f6997',
    `.s{animation:s 2.6s ease-in-out infinite alternate}@keyframes s{to{transform:translateY(112px)}}.c{animation:c 5s infinite}@keyframes c{0%,35%{opacity:0;transform:translateY(12px)}45%,92%{opacity:1;transform:none}to{opacity:0}}`,
    `<rect x="418" y="34" width="148" height="272" rx="22" fill="#12303f"/><rect x="428" y="48" width="128" height="244" rx="12" fill="#fff4dc"/><g fill="#12303f">${(() => { const q = rng('qr2'); let s = ''; for (let a = 0; a < 9; a++) for (let c = 0; c < 9; c++) { const f = (a < 3 && c < 3) || (a < 3 && c > 5) || (a > 5 && c < 3); if (f ? !(a % 6 === 1 && c % 6 === 1) : q() > .5) s += `M${442 + c * 11} ${66 + a * 11}h11v11h-11z`; } return `<path d="${s}"/>`; })()}</g><path class="s" d="M434 62H550" stroke="#e8502f" stroke-width="6" stroke-linecap="round"/><g class="c"><path d="M440 202h82q12 0 12 12v14q0 12 -12 12H462l-14 12v-12h-8z" fill="#3d7fb5"/><path d="M456 221h60" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g><g class="c" style="animation-delay:.6s"><rect x="470" y="256" width="74" height="24" rx="12" fill="#ffd14d"/></g>`],
  oneten: ['1to10X', ['Webinars and live events site', 'with interactive 3D'], 'JavaScript · HTML · CSS', '#26323c', '#1a242c',
    `.u{animation:u 5s ease-in-out infinite;transform-origin:0 288px}@keyframes u{0%{transform:scaleY(0)}35%,85%{transform:none}to{transform:scaleY(0)}}.a{animation:a 5s ease-in-out infinite}@keyframes a{0%,25%{opacity:0;transform:translateY(20px)}45%,85%{opacity:1;transform:none}to{opacity:0}}`,
    `${Array.from({ length: 10 }, (_, i) => `<rect class="u" style="animation-delay:${n1(i * .09)}s" x="${372 + i * 22}" y="${268 - i * 17}" width="16" height="${20 + i * 17}" rx="3" fill="${i === 9 ? '#ff6a3d' : i % 2 ? '#ffd14d' : '#f0b93a'}"/>`).join('')}<path d="M366 292H596" stroke="#fff4dc" stroke-width="5" stroke-linecap="round"/><text class="b a" x="574" y="100" text-anchor="end" font-size="64" fill="#ff6a3d">10x</text>`],
};
for (const [id, [title, desc, stack, bg, dark, css, art]] of Object.entries(cards)) {
  const ink = id === 'mailallay' ? '#12303f' : '#fff';
  save(`card-${id}`, svg(640, 340, `${title}: ${desc.join(' ')}. ${stack}`, css,
    `<rect width="640" height="340" fill="${bg}"/><path d="M366 340Q330 170 420 0H640V340Z" fill="${dark}"/>${art}<text class="b" x="32" y="78" font-size="48" letter-spacing="-1" fill="${ink}">${title}</text>${desc.map((d, i) => `<text x="34" y="${126 + i * 33}" font-size="25" fill="${ink}">${d}</text>`).join('')}<text class="b" x="34" y="304" font-size="21" fill="${ink}">${stack}</text>`));
}
