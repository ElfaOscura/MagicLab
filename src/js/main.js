import "../css/theme.css";
import "../css/app.css";
import { $, h, icon, toast } from "./dom.js";
import { init, subscribe, state, setPrefs, tickAlerts } from "./store.js";
import { MagicOps as Ops } from "./ops.js";
import { openModal } from "./modal.js";
import { createNotesPanel } from "./notes.js";
import { createAlertsPanel } from "./alerts.js";
import { createEventsPanel } from "./events.js";
import { createAlmacen } from "./almacen.js";
import { createParticles } from "./particles.js";

const SEARCH_ENGINES = {
  ecosia: { label: "Ecosia", url: (q) => `https://www.ecosia.org/search?q=${encodeURIComponent(q)}` },
  google: { label: "Google", url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  duckduckgo: { label: "DuckDuckGo", url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  bing: { label: "Bing", url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  brave: { label: "Brave", url: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}` },
};

/* ---------- Icono propio del proyecto ---------- */
const brandBox = $("#brand-icon");
if (brandBox) {
  const logoImg = h("img", {
    src: `${import.meta.env.BASE_URL}img/icon.svg`,
    alt: "MagicLab",
    class: "brand-svg-logo",
    width: 28,
    height: 28,
  });
  logoImg.addEventListener("error", () => brandBox.replaceChildren(icon("wand-sparkles")));
  brandBox.replaceChildren(logoImg);
}

$("#search-icon")?.append(icon("search"));

/* ---------- Buscador con selector de motor (Ecosia por defecto) ---------- */
const searchForm = $("#search-form");
const engineSelect = h(
  "select",
  {
    id: "search-engine",
    class: "engine-select",
    "aria-label": "Motor de búsqueda",
    title: "Seleccionar motor de búsqueda",
    onchange: (e) => setPrefs({ searchEngine: e.target.value }),
  },
  ...Object.entries(SEARCH_ENGINES).map(([key, cfg]) =>
    h("option", { value: key, text: cfg.label })
  )
);

if (searchForm) {
  searchForm.append(engineSelect);
  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = $("#search-input").value.trim();
    if (!q) return;

    if (/^(https?:\/\/)?([\w-]+\.)+[\w-]{2,}(:\d+)?(\/.*)?$/i.test(q)) {
      const u = Ops.cleanUrl(q);
      if (u) return void (location.href = u);
    }

    const engineKey = state.prefs.searchEngine in SEARCH_ENGINES ? state.prefs.searchEngine : "ecosia";
    location.href = SEARCH_ENGINES[engineKey].url(q);
  });
}

subscribe(() => {
  const currentEngine = state.prefs.searchEngine in SEARCH_ENGINES ? state.prefs.searchEngine : "ecosia";
  if (engineSelect.value !== currentEngine) engineSelect.value = currentEngine;
});

/* ---------- Botón: Fijar como inicio / nueva pestaña ---------- */
async function copyCurrentUrl(url) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    const ta = h("textarea", { value: url, readonly: true });
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

async function openSetHomeModal() {
  const targetUrl = location.href.split(/[?#]/)[0];
  const copied = await copyCurrentUrl(targetUrl);
  if (copied) toast("URL copiada al portapapeles 📋");

  const urlBox = h("input", {
    class: "input",
    type: "text",
    value: targetUrl,
    readonly: true,
    onclick: (e) => e.target.select(),
  });

  const copyBtn = h(
    "button",
    {
      type: "button",
      class: "btn btn-primary",
      onclick: async () => {
        if (await copyCurrentUrl(targetUrl)) toast("URL copiada de nuevo ✨");
      },
    },
    icon("copy"),
    "Copiar URL"
  );

  const browsers = [
    ["Chrome / Brave", "Configuración → Al iniciar → «Abrir una página específica» → pega la URL. Para Nueva Pestaña, usa una extensión ligera como «Custom New Tab URL»."],
    ["Microsoft Edge", "Configuración → Inicio, página principal y nuevas pestañas → «Abrir estas páginas» → pega la URL."],
    ["Mozilla Firefox", "Ajustes → Inicio → «Página de inicio y ventanas nuevas» → «URL personalizadas» → pega la URL."],
  ];

  const guide = h(
    "div",
    { class: "form" },
    h("p", {
      class: "card-text",
      text: "Por seguridad, los navegadores requieren que confirmes manualmente tu página de inicio. Hemos copiado tu enlace exacto:",
    }),
    h("div", { class: "row" }, urlBox, copyBtn),
    h(
      "div",
      { class: "form" },
      ...browsers.map(([name, steps]) =>
        h(
          "div",
          { class: "card static" },
          h("span", { class: "card-ico" }, icon("compass")),
          h("span", { class: "card-main" }, h("div", { class: "card-title", text: name }), h("div", { class: "card-text", text: steps }))
        )
      )
    )
  );

  const m = openModal({
    title: "Fijar como Inicio / Nueva Pestaña",
    iconName: "house",
    wide: true,
    body: guide,
    footer: [h("button", { type: "button", class: "btn btn-primary", onclick: () => m.close() }, icon("check"), "Entendido")],
  });
}

const homeBtn = $("#btn-set-home");
homeBtn?.prepend(icon("house"));
homeBtn?.addEventListener("click", openSetHomeModal);

/* ---------- Paneles ---------- */
const notes = createNotesPanel();
const alerts = createAlertsPanel();
const events = createEventsPanel();
const almacen = createAlmacen();
$("#col-left").append(notes.el, alerts.el);
$("#col-center").append(almacen.el);
$("#col-right").append(events.el);

subscribe((view) => {
  $("#tip").hidden = true;
  notes.update(view);
  alerts.update(view);
  events.update(view);
  almacen.update(view);
});

/* ---------- Partículas de fondo + Estela del cursor por encima de todo ---------- */
const trailCanvas = h("canvas", {
  id: "cursor-trail-canvas",
  "aria-hidden": "true",
});
Object.assign(trailCanvas.style, {
  position: "fixed",
  inset: "0",
  width: "100vw",
  height: "100vh",
  pointerEvents: "none",
  zIndex: "2147483647",
});
document.body.append(trailCanvas);

// Mantiene la estela del cursor incluso encima del #top-layer cuando se abre un <dialog> modal
const modalEl = $("#modal");
if (modalEl) {
  new MutationObserver(() => {
    if (modalEl.open) modalEl.append(trailCanvas);
    else document.body.append(trailCanvas);
  }).observe(modalEl, { attributes: true, attributeFilter: ["open"] });
}

const particles = createParticles($("#magic-canvas"), trailCanvas);
const btnP = $("#btn-particles");
function paintParticles() {
  const on = state.prefs.particles !== false;
  btnP.replaceChildren(icon(on ? "sparkles" : "moon"));
  btnP.setAttribute("aria-pressed", String(on));
  btnP.title = on ? "Desactivar partículas mágicas" : "Activar partículas mágicas";
  particles.setEnabled(on);
}
btnP.addEventListener("click", () => setPrefs({ particles: state.prefs.particles === false }));
subscribe(paintParticles);

/* ---------- Reloj de alertas ---------- */
setInterval(() => {
  if (document.hidden) return;
  tickAlerts(); // reprograma/cumple las que vencieron (si cambia algo, el store redibuja)
  alerts.tick();
}, 1000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tickAlerts();
});

init();