// Genera los recursos gráficos: pared de roca (SVG sin tiling visible), grano e icono (SVG).
// Uso: node tools/gen-assets.mjs
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const S = 512;

// PRNG determinista para que el resultado sea reproducible
let seed = 20261127;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const hash = (x, y) => {
  let h = ((x % S) * 374761393 + (y % S) * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};
const jit = (x, y, amp = 5) => [(hash(x, y) - 0.5) * 2 * amp, (hash(y + 7, x + 3) - 0.5) * 2 * amp];

// ---------- Pared de roca ----------
const rows = [78, 96, 84, 90, 80, 84]; // suman 512
const palettes = [
  ["#33296a", "#1c1638"], ["#2c2658", "#171232"], ["#392d72", "#1e1844"],
  ["#262b5e", "#141836"], ["#31235b", "#190f33"], ["#27316a", "#151b40"],
];
let defs = palettes.map((p, i) => `<linearGradient id="g${i}" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient>`).join("");
// camino redondeado (como un adoquín) pasando por los puntos medios de cada arista
const rounded = (pts) => {
  const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const f = (p) => p.map((v) => v.toFixed(1)).join(" ");
  let d = "M" + f(mid(pts[n - 1], pts[0]));
  for (let i = 0; i < n; i++) d += `Q${f(pts[i])} ${f(mid(pts[i], pts[(i + 1) % n]))}`;
  return d + "Z";
};
let stones = "", y = 0;
for (const rh of rows) {
  let x = Math.floor(rnd() * 120);
  const start = x;
  while (x < start + S) {
    let w = 78 + Math.floor(rnd() * 90);
    if (start + S - (x + w) < 70) w = start + S - x;
    const x0 = x, x1 = x + w, y0 = y, y1 = y + rh;
    // esquinas compartidas (mismo ruido que el vecino) + puntos intermedios propios por arista
    const c = (px, py) => { const [dx, dy] = jit(px, py, 9); return [px + dx, py + dy]; };
    const m = (a, b, k) => { const t = 0.35 + rnd() * 0.3; return [a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * k, a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * k]; };
    const A = c(x0, y0), B = c(x1, y0), C = c(x1, y1), D = c(x0, y1);
    const pts = [A, m(A, B, 7), B, m(B, C, 7), C, m(C, D, 7), D, m(D, A, 7)];
    const grad = Math.floor(rnd() * palettes.length);
    const d = rounded(pts);
    let speck = "";
    for (let k = 0; k < 14; k++) {
      const sx = x0 + 8 + rnd() * (w - 16), sy = y0 + 8 + rnd() * (rh - 16), r = 0.6 + rnd() * 1.8;
      speck += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(1)}" fill="${rnd() > 0.5 ? "#cbbcff" : "#05030c"}" fill-opacity="${(0.07 + rnd() * 0.12).toFixed(2)}"/>`;
    }
    const cx = (x0 + x1) / 2 + (rnd() - 0.5) * 30, cy = (y0 + y1) / 2 + (rnd() - 0.5) * 20;
    const crack = rnd() > 0.5
      ? `<path d="M${cx.toFixed(1)} ${cy.toFixed(1)}l${(rnd() * 16 - 8).toFixed(1)} ${(rnd() * 14).toFixed(1)}l${(rnd() * 14 - 7).toFixed(1)} ${(rnd() * 12).toFixed(1)}l${(rnd() * 10 - 5).toFixed(1)} ${(rnd() * 8).toFixed(1)}" fill="none" stroke="#05030c" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`
      : "";
    for (const ox of [-S, 0, S]) {
      stones += `<g transform="translate(${ox} 0)">` +
        `<path d="${d}" fill="url(#g${grad})" stroke="#05030c" stroke-width="7" stroke-linejoin="round"/>` +
        `<path d="${d}" fill="none" stroke="#05030c" stroke-opacity=".55" stroke-width="3" transform="translate(2 2.4)"/>` +
        `<path d="${d}" fill="none" stroke="#c9b8ff" stroke-opacity=".2" stroke-width="2" transform="translate(-1.8 -1.8)"/>` +
        speck + crack + `</g>`;
    }
    x = x1;
  }
  y += rh;
}
const stoneSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<defs>${defs}</defs>
<rect width="${S}" height="${S}" fill="#05030c"/>${stones}</svg>`;
writeFileSync(resolve(root, "public/img/stone.svg"), stoneSvg);

// ---------- Grano de roca (ruido que enlaza sin costuras) ----------
writeFileSync(resolve(root, "public/img/grain.svg"), `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="4" stitchTiles="stitch"/>
<feColorMatrix values="0 0 0 0 .75  0 0 0 0 .7  0 0 0 0 1  0 0 0 1.6 -.55"/></filter>
<rect width="256" height="256" filter="url(#n)" opacity=".55"/></svg>`);

// ---------- Icono ----------
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#2563eb"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#e9d5ff" stop-opacity=".9"/><stop offset="1" stop-color="#e9d5ff" stop-opacity="0"/></radialGradient>
</defs>
<rect x="6" y="6" width="116" height="116" rx="34" fill="url(#bg)"/>
<rect x="6" y="6" width="116" height="116" rx="34" fill="none" stroke="#c4b5fd" stroke-opacity=".7" stroke-width="3"/>
<circle cx="64" cy="58" r="44" fill="url(#glow)"/>
<path d="M64 24l9.5 21.5L96 48l-17 15.5L83.5 87 64 75 44.5 87 49 63.5 32 48l22.5-2.5z" fill="#fff" stroke="#ede9fe" stroke-width="4" stroke-linejoin="round"/>
<circle cx="57" cy="55" r="3.2" fill="#6d28d9"/><circle cx="71" cy="55" r="3.2" fill="#6d28d9"/>
<path d="M60.5 62q3.5 3.2 7 0" fill="none" stroke="#6d28d9" stroke-width="2.6" stroke-linecap="round"/>
<path d="M99 90l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z" fill="#bae6fd"/>
<path d="M26 92l1.8 4.4 4.4 1.8-4.4 1.8L26 104.4l-1.8-4.4-4.4-1.8 4.4-1.8z" fill="#ddd6fe"/>
</svg>`;
writeFileSync(resolve(root, "public/img/icon.svg"), iconSvg);

console.log("assets ok");
