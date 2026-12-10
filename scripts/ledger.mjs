// Draws assets in the Chronicle's vintage style from live GitHub data:
//   ledger.svg  - repositories, stars, followers, contributions this year, top languages
// Usage: GITHUB_TOKEN=... node scripts/ledger.mjs <user> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";

const [user = "Gorachand22", outDir = "dist"] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;
const headers = { "User-Agent": "chronicle-ledger", Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };

async function api(path) {
  const r = await fetch(`https://api.github.com${path}`, { headers });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}

async function contributionsThisYear() {
  if (!token) return null;
  const r = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers,
    body: JSON.stringify({ query: `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{totalContributions}}}}`, variables: { u: user } }),
  });
  const j = await r.json();
  return j?.data?.user?.contributionsCollection?.contributionCalendar?.totalContributions ?? null;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const profile = await api(`/users/${user}`);
const repos = (await api(`/users/${user}/repos?per_page=100&type=owner`)).filter((r) => !r.fork);
const stars = repos.reduce((a, r) => a + r.stargazers_count, 0);
const langBytes = {};
for (const r of repos) {
  try {
    for (const [lang, bytes] of Object.entries(await api(`/repos/${user}/${r.name}/languages`))) langBytes[lang] = (langBytes[lang] ?? 0) + bytes;
  } catch { /* empty repo */ }
}
const totalBytes = Object.values(langBytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, 5);
const contributions = await contributionsThisYear();

const INKS = ["#7b2d26", "#5b3a29", "#8b5e3c", "#b8925a", "#3b2a1e"];
const rows = [
  ["Works in the catalogue", repos.length],
  ["Stars awarded", stars],
  ["Loyal readers (followers)", profile.followers],
  ["Contributions, past year", contributions ?? "—"],
  ["Member since", new Date(profile.created_at).getFullYear()],
];

const W = 900, H = 230;
let barX = 520;
const bar = langs.map(([l, b], i) => {
  const w = Math.max(4, Math.round((b / totalBytes) * 330));
  const s = `<rect x="${barX}" y="78" width="${w}" height="14" fill="${INKS[i]}"/>`;
  barX += w;
  return s;
}).join("");
const legend = langs.map(([l, b], i) =>
  `<g transform="translate(${520 + (i % 2) * 170}, ${118 + Math.floor(i / 2) * 26})"><rect width="12" height="12" y="-10" fill="${INKS[i]}"/><text x="20" class="v">${esc(l)} <tspan class="k">${((b / totalBytes) * 100).toFixed(1)}%</tspan></text></g>`
).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="The Ledger: ${repos.length} repositories, ${stars} stars, ${profile.followers} followers">
  <defs>
    <linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7efdc"/><stop offset="1" stop-color="#e6d4ac"/></linearGradient>
    <filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 .35  0 0 0 0 .24  0 0 0 0 .12  0 0 0 .14 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <style>
      .h { font: bold 20px Georgia, 'Times New Roman', serif; letter-spacing: 3px; fill: #3b2a1e; }
      .k { font: 15px Georgia, serif; fill: #7a5232; }
      .v { font: 15px Georgia, serif; fill: #3b2a1e; }
      .n { font: bold 16px 'Courier New', monospace; fill: #7b2d26; }
      .row { opacity: 0; animation: write .6s ease-out forwards; }
      @keyframes write { from { opacity: 0; transform: translateX(-6px) } to { opacity: 1; transform: none } }
      .bar { animation: grow 1.6s .4s ease-out both; transform-origin: 520px 0; }
      @keyframes grow { from { transform: scaleX(0) } to { transform: scaleX(1) } }
    </style>
  </defs>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="4" fill="url(#p)" stroke="#3b2a1e" stroke-width="1.6"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="4" fill="#fff" filter="url(#g)"/>
  <rect x="9" y="9" width="${W - 18}" height="${H - 18}" fill="none" stroke="#7a5232" stroke-width=".7"/>
  <text x="40" y="50" class="h">THE LEDGER</text>
  <text x="520" y="50" class="h">INKS MOST USED</text>
  <line x1="40" y1="60" x2="460" y2="60" stroke="#3b2a1e" stroke-width=".8"/>
  <line x1="520" y1="60" x2="860" y2="60" stroke="#3b2a1e" stroke-width=".8"/>
  ${rows.map(([k, v], i) => `<g class="row" style="animation-delay:${0.15 * i}s"><text x="40" y="${92 + i * 26}" class="k">${esc(k)}</text><text x="300" y="${92 + i * 26}" class="k">${".".repeat(14)}</text><text x="440" y="${92 + i * 26}" text-anchor="end" class="n">${esc(v)}</text></g>`).join("\n  ")}
  <g class="bar">${bar}</g>
  ${legend}
  <text x="${W - 30}" y="${H - 22}" text-anchor="end" class="k" font-size="11">Updated ${new Date().toISOString().slice(0, 10)}</text>
</svg>
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/ledger.svg`, svg);
console.log(`ledger.svg: ${repos.length} repos, ${stars} stars, langs ${langs.map((l) => l[0]).join(",")}, contributions ${contributions}`);
