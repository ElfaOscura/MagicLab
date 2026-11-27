// Genera src/js/vendor/lucide-icons.js a partir de los SVG oficiales de Lucide (licencia ISC).
// Uso:  node tools/build-icons.mjs [ruta/a/lucide/icons]
//   - con "npm i lucide-static" la ruta es node_modules/lucide-static/icons
//   - o clona https://github.com/lucide-icons/lucide y usa su carpeta /icons
// Edita NAMES para añadir o quitar iconos; el resultado no necesita build ni red.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.argv[2] || process.env.LUCIDE_ICONS || "node_modules/lucide-static/icons");

const NAMES = `
wand-sparkles flask-conical flask-round test-tube-diagonal gem scroll key-round book-open book-marked sparkles sparkle
bell bell-off bell-ring calendar-days calendar-plus star pin pin-off plus pencil trash-2 check search cake map-pin map
crown shield swords castle moon sun heart flame leaf coins package store compass feather mail music globe code-xml
link clock x settings eye ghost cat rabbit orbit atom flower-2 gift bookmark list-checks sticky-note image brush
newspaper graduation-cap briefcase wallet shopping-bag tv gamepad-2 headphones camera folder cloud zap telescope
hourglass skull lamp circle-play external-link chevron-left chevron-right refresh-cw amphora candy cherry dices puzzle
lightbulb rocket palette message-circle film folder-open file-text cloud-moon square-pen house copy
`.split(/\s+/).filter(Boolean);

const attrRe = /([a-zA-Z-]+)="([^"]*)"/g;
const out = {};
const missing = [];
for (const name of NAMES) {
  const file = resolve(dir, `${name}.svg`);
  if (!existsSync(file)) { missing.push(name); continue; }
  const svg = readFileSync(file, "utf8");
  const inner = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
  const nodes = [];
  for (const m of inner.matchAll(/<(path|circle|rect|line|polyline|polygon|ellipse)\b([^>]*?)\/?>/g)) {
    const attrs = {};
    for (const a of m[2].matchAll(attrRe)) attrs[a[1]] = a[2];
    nodes.push([m[1], attrs]);
  }
  out[name] = nodes;
}

const body = `// ARCHIVO GENERADO por tools/build-icons.mjs — no editar a mano.
// Iconos de Lucide (https://lucide.dev) · Licencia ISC.
export const LUCIDE_ICONS = ${JSON.stringify(out)};
`;
writeFileSync(resolve(here, "../src/js/vendor/lucide-icons.js"), body);
console.log(`OK: ${Object.keys(out).length} iconos`, missing.length ? `· no encontrados: ${missing.join(", ")}` : "");
