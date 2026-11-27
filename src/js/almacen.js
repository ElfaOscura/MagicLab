// Almacén de Objetos Mágicos: favicons, categorías, indicador de actividad, gestor unificado y efecto líquido.
import { h, icon, hasIcon, field, confirmButton, toast, uid } from "./dom.js";
import { openModal } from "./modal.js";
import { attachTip } from "./tooltip.js";
import {
  enqueue,
  enqueueMany,
  setMeta,
  setMetaMany,
  dropMeta,
  dropMetaMany,
  setCategories,
  exportBackup,
  importBackup,
  state,
} from "./store.js";
import { MagicOps as Ops } from "./ops.js";

export const RARITIES = [
  ["common", "Común"],
  ["rare", "Rara"],
  ["epic", "Épica"],
  ["legendary", "Legendaria"],
];
const RARITY_NAME = Object.fromEntries(RARITIES);

/** Iconos verificados en src/js/vendor/lucide-icons.js */
export const ICONS = {
  "flask-conical": "Poción",
  "test-tube-diagonal": "Elixir",
  gem: "Gema",
  scroll: "Pergamino",
  "key-round": "Llave",
  "wand-sparkles": "Varita",
  "book-open": "Grimorio",
  crown: "Corona",
  shield: "Escudo",
  compass: "Brújula",
  feather: "Pluma",
  lamp: "Lámpara",
  orbit: "Orbe",
  telescope: "Catalejo",
  hourglass: "Reloj de arena",
  amphora: "Ánfora",
  map: "Mapa",
  mail: "Carta sellada",
  music: "Melodía",
  newspaper: "Crónica",
  store: "Bazar",
  coins: "Tesoro",
  package: "Cofre",
  film: "Visión",
  camera: "Cristal de recuerdos",
  "gamepad-2": "Reliquia lúdica",
  palette: "Paleta arcana",
  "graduation-cap": "Sombrero sabio",
  lightbulb: "Chispa de ideas",
  ghost: "Espíritu",
  cat: "Familiar",
  moon: "Fragmento de luna",
  flame: "Llama eterna",
  "flower-2": "Flor encantada",
  castle: "Castillo",
  puzzle: "Enigma",
  globe: "Portal web",
  "code-xml": "Runa de código",
  folder: "Archivo",
  "message-circle": "Mensajero",
  rocket: "Impulso",
  heart: "Amuleto",
  sparkles: "Destello",
};
const ICON_KEYS = Object.keys(ICONS);

const HOST_RULES = [
  [/youtube|youtu\.be|twitch|vimeo|netflix/, "film"],
  [/mail|gmail|outlook|proton/, "mail"],
  [/spotify|music|soundcloud|deezer/, "music"],
  [/maps|earth|waze/, "map"],
  [/docs|drive|notion|wiki|medium|dev\.to/, "scroll"],
  [/news|times|bbc|cnn|reddit|elpais/, "newspaper"],
  [/amazon|ebay|shop|store|etsy|aliexpress|mercadolibre/, "store"],
  [/github|gitlab|stackoverflow|codepen/, "code-xml"],
  [/calendar|clock|time/, "hourglass"],
  [/chat|whatsapp|telegram|discord|slack/, "message-circle"],
  [/photo|flickr|instagram|pinterest/, "camera"],
  [/game|steam|itch|epicgames/, "gamepad-2"],
  [/bank|pay|paypal|finan/, "coins"],
  [/learn|edu|course|udemy|coursera|khan/, "graduation-cap"],
  [/translate|dictionary|rae\.es/, "book-open"],
  [/weather|clima|tiempo/, "moon"],
  [/figma|canva|design|dribbble|behance/, "palette"],
];

const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function hashOf(s) {
  let x = 0;
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x;
}

function faviconUrlOf(url) {
  const host = hostOf(url);
  if (!host) return "";
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}

/** Carga opcional de GSAP para el efecto líquido en botones */
let gsapLib = null;
import("gsap")
  .then((mod) => {
    gsapLib = mod.gsap || mod.default || mod;
  })
  .catch(() => {
    gsapLib = null;
  });

function attachLiquidEffect(btn) {
  btn.classList.add("btn-liquid");
  const blob = h("span", { class: "liquid-blob", "aria-hidden": "true" });
  btn.append(blob);

  const moveBlob = (e) => {
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (gsapLib) {
      gsapLib.to(blob, {
        x,
        y,
        xPercent: -50,
        yPercent: -50,
        scale: 1.5,
        opacity: 0.9,
        duration: 0.35,
        ease: "power2.out",
        overwrite: "auto",
      });
    } else {
      blob.style.left = `${x}px`;
      blob.style.top = `${y}px`;
      blob.style.opacity = "0.85";
      blob.style.transform = "translate(-50%, -50%) scale(1.45)";
    }
  };

  const hideBlob = () => {
    if (gsapLib) {
      gsapLib.to(blob, {
        scale: 0,
        opacity: 0,
        duration: 0.45,
        ease: "power2.inOut",
        overwrite: "auto",
      });
    } else {
      blob.style.opacity = "0";
      blob.style.transform = "translate(-50%, -50%) scale(0)";
    }
  };

  btn.addEventListener("pointerenter", moveBlob);
  btn.addEventListener("pointermove", moveBlob);
  btn.addEventListener("pointerleave", hideBlob);
  return btn;
}

/** Evalúa si un objeto tiene notificación manual o recordatorio vencido */
function hasPendingActivity(meta) {
  if (!meta) return false;
  if (meta.hasUnread) return true;
  const hours = Number(meta.remindHours) || 0;
  if (hours > 0) {
    const last = Number(meta.lastVisited) || 0;
    if (!last || Date.now() - last >= hours * 3600e3) return true;
  }
  return false;
}

export function relicOf(link) {
  const meta = state.meta[link.id] || {};
  const host = hostOf(link.url);
  const hash = hashOf(link.id + host);

  let ic =
    meta.icon && hasIcon(meta.icon)
      ? meta.icon
      : HOST_RULES.find(([re]) => re.test(host))?.[1];
  if (!ic) ic = ICON_KEYS[hash % ICON_KEYS.length];

  const r = hash % 100;
  const rarity = RARITY_NAME[meta.rarity]
    ? meta.rarity
    : r < 50
    ? "common"
    : r < 77
    ? "rare"
    : r < 94
    ? "epic"
    : "legendary";

  const category = state.categories.find((c) => c.id === meta.categoryId) || null;
  const name = (link.label || link.title || host || "Objeto misterioso").trim();
  const desc =
    (meta.desc || "").trim() ||
    (link.title && link.title !== name
      ? link.title
      : `Portal hacia ${host || "tierras desconocidas"}.`);

  return {
    icon: ic,
    rarity,
    name,
    desc,
    host,
    kind: ICONS[ic] || "Reliquia",
    category,
    unread: hasPendingActivity(meta),
    meta,
  };
}

function tipCard(link, r) {
  const catLabel = r.category ? ` · ${r.category.name}` : "";
  const notifLabel = r.unread ? " · Actividad pendiente" : "";
  return h(
    "div",
    {},
    h(
      "div",
      { class: "tip-top" },
      h("span", { class: "tip-ico" }, icon(r.icon)),
      h(
        "div",
        {},
        h("div", { class: "tip-name", text: r.name }),
        h("div", { class: "tip-kind", text: `${r.kind}${catLabel}${notifLabel}` })
      )
    ),
    h("hr"),
    h("div", { class: "tip-desc", text: `«${r.desc}»` }),
    h(
      "div",
      { class: "tip-foot" },
      h("b", { text: r.host }),
      h("span", { text: r.unread ? "Clic para revisar" : "Clic para abrir" })
    )
  );
}

export function createAlmacen() {
  const sub = h("div", { class: "shop-sub" });
  const catBar = h("div", { class: "cat-bar", role: "toolbar", "aria-label": "Filtrar por categoría" });
  const shelves = h("div", { class: "shelves" });

  let allLinks = [];
  let activeCat = "all"; // 'all' | 'none' | categoryId
  let cols = 6;
  let fitRows = 3;

  const btnNewObj = attachLiquidEffect(
    h(
      "button",
      {
        type: "button",
        class: "btn btn-primary btn-sm",
        onclick: () => openEditor(null, activeCat !== "all" && activeCat !== "none" ? activeCat : ""),
      },
      icon("flask-conical"),
      "Nuevo objeto"
    )
  );

  const btnManage = attachLiquidEffect(
    h(
      "button",
      {
        type: "button",
        class: "btn btn-sm",
        onclick: () => openAlmacenManager("bookmarks"),
      },
      icon("folder-open"),
      "Gestionar"
    )
  );

  const el = h(
    "section",
    { class: "shop glass", "aria-labelledby": "h-shop" },
    h(
      "div",
      { class: "shop-head" },
      h(
        "div",
        { class: "sign" },
        h(
          "div",
          { class: "sign-plate" },
          h(
            "h2",
            { id: "h-shop" },
            icon("sparkle"),
            h("span", { text: "Objetos Mágicos" }),
            icon("sparkle")
          )
        ),
        sub
      ),
      h("div", { class: "shop-actions" }, btnManage, btnNewObj)
    ),
    catBar,
    shelves
  );

  function renderCategoryBar() {
    const chips = [];

    const makeChip = ({ id, label, ic, imgUrl, count }) => {
      const visual = imgUrl
        ? h("img", { src: imgUrl, alt: "", style: "width:18px;height:18px;border-radius:5px;object-fit:cover" })
        : icon(ic || "sparkles");

      const btn = h(
        "button",
        {
          type: "button",
          class: `cat-chip${activeCat === id ? " is-active" : ""}`,
          "aria-label": `${label} (${count})`,
          "aria-pressed": String(activeCat === id),
          onclick: () => {
            activeCat = id;
            renderCategoryBar();
            renderShelves();
          },
        },
        visual
      );

      attachTip(btn, () =>
        h(
          "div",
          {},
          h(
            "div",
            { class: "tip-top" },
            h("span", { class: "tip-ico" }, icon(ic || "sparkles")),
            h(
              "div",
              {},
              h("div", { class: "tip-name", text: label }),
              h("div", { class: "tip-kind", text: `${count} objeto${count === 1 ? "" : "s"}` })
            )
          )
        )
      );
      return btn;
    };

    chips.push(
      makeChip({
        id: "all",
        label: "Todos los objetos",
        ic: "sparkles",
        count: allLinks.length,
      })
    );

    const uncategorizedCount = allLinks.filter((l) => !state.meta[l.id]?.categoryId).length;
    if (uncategorizedCount > 0 || state.categories.length > 0) {
      chips.push(
        makeChip({
          id: "none",
          label: "Sin categoría",
          ic: "orbit",
          count: uncategorizedCount,
        })
      );
    }

    if (state.categories.length) {
      chips.push(h("span", { class: "cat-sep", "aria-hidden": "true" }));
      for (const cat of state.categories) {
        const count = allLinks.filter((l) => state.meta[l.id]?.categoryId === cat.id).length;
        chips.push(
          makeChip({
            id: cat.id,
            label: cat.name,
            ic: cat.icon || "folder",
            imgUrl: cat.image || "",
            count,
          })
        );
      }
    }

    chips.push(h("span", { class: "cat-sep", "aria-hidden": "true" }));

    const manageBtn = h(
      "button",
      {
        type: "button",
        class: "cat-chip",
        "aria-label": "Administrar categorías y marcadores",
        onclick: () => openAlmacenManager("categories"),
      },
      icon("settings")
    );
    attachTip(manageBtn, () =>
      h(
        "div",
        {},
        h("div", { class: "tip-name", text: "Categorías y Marcadores" }),
        h("div", { class: "tip-kind", text: "Abrir panel de administración" })
      )
    );
    chips.push(manageBtn);

    catBar.replaceChildren(...chips);
  }

  function buildCenterVisual(link, r) {
    const favUrl = faviconUrlOf(link.url);
    if (!favUrl) return icon(r.icon, "ico-fallback");

    const img = h("img", {
      src: favUrl,
      alt: "",
      class: "relic-favicon",
      loading: "lazy",
    });

    img.addEventListener("error", () => {
      img.replaceWith(icon(r.icon, "ico-fallback"));
    });

    img.addEventListener("load", () => {
      if (img.naturalWidth && img.naturalWidth < 16) {
        img.replaceWith(icon(r.icon, "ico-fallback"));
      }
    });

    return img;
  }

  function buildTopRightBadge(r) {
    const imgSrc = r.category?.image || "";
    const icName = r.category?.icon || r.icon;
    const badgeTitle = r.category ? r.category.name : r.kind;

    if (imgSrc) {
      const img = h("img", { src: imgSrc, alt: "" });
      img.addEventListener("error", () => img.replaceWith(icon(icName)));
      return h("span", { class: "relic-cat-badge", title: badgeTitle }, img);
    }

    return h("span", { class: "relic-cat-badge", title: badgeTitle }, icon(icName));
  }

  function relicEl(link) {
    const r = relicOf(link);

    const a = h(
      "a",
      {
        class: "relic-link",
        href: link.url,
        target: "_blank",
        rel: "noopener noreferrer",
        "aria-label": `${r.name}. ${r.desc}`,
        onclick: () => {
          // Diferido: el re-render no debe sustituir el <a> antes de que el navegador abra el enlace
          setTimeout(() => setMeta(link.id, { hasUnread: false, lastVisited: Date.now() }), 0);
        },
      },
      h(
        "span",
        { class: "relic-orb" },
        buildCenterVisual(link, r),
        buildTopRightBadge(r),
        r.unread
          ? h("span", {
              class: "relic-notif-dot",
              title: "Nuevos mensajes / actividad pendiente",
              "aria-label": "Nuevos mensajes",
            })
          : null
      ),
      h("span", { class: "relic-name", text: r.name })
    );

    const edit = h(
      "button",
      {
        type: "button",
        class: "relic-edit",
        title: "Editar objeto",
        "aria-label": `Editar ${r.name}`,
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          openEditor(link);
        },
      },
      icon("pencil")
    );

    const box = h("div", { class: `relic r-${r.rarity}`, dataset: { id: link.id } }, a, edit);
    attachTip(box, () => tipCard(link, r), `r-${r.rarity}`);
    box.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      openEditor(link);
    });
    return box;
  }

  function filteredLinks() {
    if (activeCat === "all") return allLinks;
    if (activeCat === "none") return allLinks.filter((l) => !state.meta[l.id]?.categoryId);
    return allLinks.filter((l) => state.meta[l.id]?.categoryId === activeCat);
  }

  function renderShelves() {
    const visible = filteredLinks();
    const total = visible.length;
    const rows = Math.max(3, fitRows, Math.ceil((total + 1) / cols));
    const out = [];

    for (let r = 0; r < rows; r++) {
      const slots = [];
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (i < total) slots.push(relicEl(visible[i]));
        else if (i === total) {
          slots.push(
            h(
              "div",
              { class: "slot-empty" },
              h(
                "button",
                {
                  type: "button",
                  title: "Guardar un objeto nuevo",
                  "aria-label": "Guardar un objeto nuevo",
                  onclick: () => openEditor(null, activeCat !== "all" && activeCat !== "none" ? activeCat : ""),
                },
                icon("plus")
              )
            )
          );
        } else {
          slots.push(h("div", { class: "slot-empty" }, h("span", { "aria-hidden": "true" })));
        }
      }
      out.push(
        h(
          "div",
          { class: "shelf" },
          h("div", { class: "slots", vars: { "--cols": cols } }, slots),
          h("div", { class: "plank" })
        )
      );
    }

    shelves.replaceChildren(...out);
    const unreadCount = visible.filter((l) => relicOf(l).unread).length;
    const activeCatObj = state.categories.find((c) => c.id === activeCat);
    sub.replaceChildren(
      h("b", { text: String(total) }),
      ` objeto${total === 1 ? "" : "s"}`,
      activeCatObj ? ` en «${activeCatObj.name}»` : "",
      unreadCount ? ` · ${unreadCount} con actividad nueva` : ""
    );
  }

  function update(view) {
    allLinks = view.links;
    if (activeCat !== "all" && activeCat !== "none" && !state.categories.some((c) => c.id === activeCat)) {
      activeCat = "all";
    }
    renderCategoryBar();
    renderShelves();
  }

  new ResizeObserver(() => {
    const w = shelves.clientWidth - 24;
    const next = Math.max(3, Math.min(12, Math.floor((w + 10) / 112)));
    const rowsFit = Math.max(3, Math.floor(shelves.clientHeight / 136));
    if (next !== cols || rowsFit !== fitRows) {
      cols = next;
      fitRows = rowsFit;
      renderShelves();
    }
  }).observe(shelves);

  return { el, update };
}

/* ---------- Modal: Taller del Alquimista (Crear / Editar Objeto) ---------- */
function openEditor(link, defaultCategoryId = "", onClose = null) {
  const editing = !!link;
  const curMeta = link ? state.meta[link.id] || {} : {};
  const cur = link ? relicOf(link) : { icon: ICON_KEYS[0], rarity: "common", desc: "", unread: false };

  const name = h("input", {
    class: "input",
    maxlength: 120,
    value: link?.label || link?.title || "",
    placeholder: "Nombre del objeto (ej. Gremio de Correo)",
  });
  const url = h("input", {
    class: "input",
    type: "text",
    value: link?.url || "",
    placeholder: "https://ejemplo.com",
    inputmode: "url",
  });
  const desc = h("input", {
    class: "input",
    maxlength: 140,
    value: curMeta.desc || "",
    placeholder: "Descripción breve al pasar el cursor",
  });

  const catSelect = h(
    "select",
    { class: "select" },
    h("option", { value: "", text: "Sin categoría" }),
    ...state.categories.map((c) =>
      h("option", {
        value: c.id,
        text: c.name,
        selected: (curMeta.categoryId || defaultCategoryId) === c.id,
      })
    )
  );

  const remindSelect = h(
    "select",
    { class: "select" },
    ...[
      ["0", "Sin recordatorio automático"],
      ["4", "Avisar cada 4 horas sin visitar"],
      ["12", "Avisar cada 12 horas sin visitar"],
      ["24", "Avisar cada 24 horas sin visitar"],
      ["72", "Avisar cada 3 días sin visitar"],
    ].map(([val, lbl]) =>
      h("option", { value: val, text: lbl, selected: String(curMeta.remindHours || "0") === val })
    )
  );

  const unreadCheck = h("input", {
    type: "checkbox",
    checked: !!curMeta.hasUnread,
  });

  let chosenIcon = cur.icon;
  let chosenRarity = cur.rarity;

  const iconGrid = h(
    "div",
    { class: "icon-grid", role: "radiogroup", "aria-label": "Icono representativo" },
    ...ICON_KEYS.map((k) =>
      h(
        "label",
        { class: "icon-pick", title: ICONS[k] },
        h("input", {
          type: "radio",
          name: "ic",
          value: k,
          checked: k === chosenIcon,
          onchange: () => (chosenIcon = k),
        }),
        h("span", {}, icon(k))
      )
    )
  );

  const rarity = h(
    "div",
    { class: "seg", role: "radiogroup", "aria-label": "Rareza" },
    ...RARITIES.map(([v, l]) =>
      h(
        "label",
        {},
        h("input", {
          type: "radio",
          name: "ra",
          value: v,
          checked: v === chosenRarity,
          onchange: () => (chosenRarity = v),
        }),
        h("span", { text: l })
      )
    )
  );

  const err = h("div", { class: "form-error", role: "alert" });
  let closed = false;

  const finish = (reopen = true) => {
    if (closed) return;
    closed = true;
    m.close();
    if (reopen) {
      setTimeout(() => onClose?.(), 0);
    }
  };

  const save = () => {
    const u = Ops.cleanUrl(url.value);
    if (!u) return (err.textContent = "Introduce una URL válida (http o https).");
    const label = name.value.trim();
    const id = link?.id || uid();

    setMeta(id, {
      icon: chosenIcon,
      rarity: chosenRarity,
      desc: desc.value.trim(),
      categoryId: catSelect.value || "",
      hasUnread: unreadCheck.checked,
      remindHours: Number(remindSelect.value) || 0,
      lastVisited: curMeta.lastVisited || Date.now(),
    });

    if (editing) {
      enqueue({ type: "link.update", id, label, url: u });
      toast("Objeto reforjado ✨");
    } else {
      enqueue({ type: "link.add", id, itemId: Ops.MAGIC_ITEM_ID, label, title: "", url: u });
      toast("Objeto guardado en el almacén ✨");
    }
    finish();
  };

  const m = openModal({
    title: editing ? "Taller del alquimista" : "Nuevo objeto mágico",
    iconName: "flask-conical",
    wide: true,
    body: h(
      "form",
      { class: "form", onsubmit: (e) => (e.preventDefault(), save()) },
      h("div", { class: "row" }, field("Nombre", name), field("Enlace (URL)", url)),
      h("div", { class: "row" }, field("Categoría", catSelect), field("Rareza", rarity)),
      field("Descripción", desc),
      h(
        "div",
        { class: "row" },
        field("Recordatorio de actividad", remindSelect),
        h(
          "div",
          { class: "field" },
          h("span", { class: "label", text: "Notificación visual" }),
          h(
            "label",
            { class: "check-row", style: "cursor:pointer" },
            unreadCheck,
            h("span", { text: "Marcar con nuevos mensajes / pendiente" })
          )
        )
      ),
      h("div", { class: "field" }, h("span", { class: "label", text: "Icono representativo / respaldo" }), iconGrid),
      err
    ),
    footer: [
      editing
        ? confirmButton({
            label: "Desechar",
            onConfirm: () => {
              enqueue({ type: "link.delete", id: link.id });
              dropMeta(link.id);
              toast("Objeto desechado");
              finish();
            },
          })
        : null,
      h("span", { class: "spacer" }),
      h("button", { type: "button", class: "btn", onclick: () => finish() }, "Cancelar"),
      h("button", { type: "button", class: "btn btn-primary", onclick: save }, icon("check"), editing ? "Guardar" : "Guardar objeto"),
    ],
  });
}

/* ---------- Ventana Unificada: Administrador de Categorías y Marcadores ---------- */
function parseBookmarksHtml(htmlText) {
  const doc = new DOMParser().parseFromString(htmlText, "text/html");
  const results = [];

  function walk(dlNode, currentFolder = "") {
    if (!dlNode) return;
    for (const dt of dlNode.children) {
      if (dt.tagName !== "DT") continue;
      const h3 = dt.querySelector(":scope > H3");
      const subDl = dt.querySelector(":scope > DL");
      const anchor = dt.querySelector(":scope > A");

      if (h3 && subDl) {
        const folderName = h3.textContent.trim();
        const isRootBar = /^(barra de marcadores|bookmarks bar|bookmarks menu|menú de marcadores|otros marcadores|other bookmarks)$/i.test(folderName);
        walk(subDl, isRootBar ? currentFolder : folderName || currentFolder);
      } else if (anchor) {
        const url = Ops.cleanUrl(anchor.getAttribute("href") || "");
        if (url) {
          results.push({
            title: anchor.textContent.trim() || hostOf(url),
            url,
            folder: currentFolder,
          });
        }
      }
    }
  }

  const rootDl = doc.querySelector("DL");
  if (rootDl) walk(rootDl, "");
  return results;
}

function guessIconForFolder(folderName) {
  const low = folderName.toLowerCase();
  if (/art|dibuj|ilustr|diseñ|design/.test(low)) return "palette";
  if (/dev|cod|prog|web|git/.test(low)) return "code-xml";
  if (/jueg|game|ocio/.test(low)) return "gamepad-2";
  if (/music|músic|audio|video/.test(low)) return "music";
  if (/estudi|learn|curso|libro|read/.test(low)) return "book-open";
  if (/compra|shop|tienda/.test(low)) return "store";
  if (/trabaj|work|ofic/.test(low)) return "briefcase";
  if (/social|red|chat|mail/.test(low)) return "message-circle";
  return "folder";
}

function openAlmacenManager(initialTab = "bookmarks") {
  let activeTab = initialTab; // 'bookmarks' | 'categories' | 'import'
  let searchQuery = "";
  let filterCat = "all";
  let modalRef = null;
  const selectedIds = new Set();
  const deletedIds = new Set();

  const tabBar = h("div", { class: "seg", role: "tablist", "aria-label": "Secciones de administración" });
  const workspace = h("div", { class: "form" });

  function closeManager() {
    modalRef?.close();
  }

  function openEditorFromManager(targetLink, defaultCategoryId = "") {
    closeManager();
    setTimeout(() => {
      openEditor(targetLink, defaultCategoryId, () => openAlmacenManager("bookmarks"));
    }, 0);
  }

  function getLiveLinks() {
    return state.view.links.filter((l) => !deletedIds.has(l.id));
  }

  function renderTabs() {
    const tabs = [
      ["bookmarks", `Marcadores (${getLiveLinks().length})`, "bookmark"],
      ["categories", `Categorías (${state.categories.length})`, "folder"],
      ["import", "Importar / Respaldo", "folder-open"],
    ];
    tabBar.replaceChildren(
      ...tabs.map(([id, label, ic]) =>
        h(
          "label",
          {},
          h("input", {
            type: "radio",
            name: "mgr-tab",
            value: id,
            checked: activeTab === id,
            onchange: () => {
              activeTab = id;
              renderWorkspace();
            },
          }),
          h("span", {}, icon(ic), label)
        )
      )
    );
  }

  /* ----- PESTAÑA 1: MARCADORES / OBJETOS ----- */
  function renderBookmarksTab() {
    const searchIn = h("input", {
      class: "input",
      type: "search",
      value: searchQuery,
      placeholder: "Buscar marcador por nombre, URL o descripción…",
      oninput: (e) => {
        searchQuery = e.target.value;
        renderListOnly();
      },
    });

    const filterSel = h(
      "select",
      {
        class: "select",
        onchange: (e) => {
          filterCat = e.target.value;
          selectedIds.clear();
          renderListOnly();
        },
      },
      h("option", { value: "all", text: "Todas las categorías", selected: filterCat === "all" }),
      h("option", { value: "none", text: "Sin categoría", selected: filterCat === "none" }),
      ...state.categories.map((c) =>
        h("option", { value: c.id, text: c.name, selected: filterCat === c.id })
      )
    );

    const bulkBar = h("div", { class: "mgr-bulk-bar" });
    const listBox = h("div", { class: "mgr-list" });

    function getCurrentFiltered() {
      return getLiveLinks().filter((l) => {
        const r = relicOf(l);
        const catId = state.meta[l.id]?.categoryId || "";
        if (filterCat === "none" && catId) return false;
        if (filterCat !== "all" && filterCat !== "none" && catId !== filterCat) return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const hay = `${r.name} ${l.url} ${r.desc} ${r.category?.name || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function renderBulkBar(currentItems) {
      const count = selectedIds.size;
      const allSelected = currentItems.length > 0 && currentItems.every((l) => selectedIds.has(l.id));

      const selectAllCb = h("input", {
        type: "checkbox",
        checked: allSelected,
        "aria-label": "Seleccionar todos los visibles",
        onchange: () => {
          if (selectAllCb.checked) currentItems.forEach((l) => selectedIds.add(l.id));
          else currentItems.forEach((l) => selectedIds.delete(l.id));
          renderListOnly();
        },
      });

      const bulkMoveSel = h(
        "select",
        { class: "select", style: "max-width:210px;padding:6px 10px;font-size:13px" },
        h("option", { value: "__keep__", text: "Mover selección a…" }),
        h("option", { value: "", text: "Sin categoría" }),
        ...state.categories.map((c) => h("option", { value: c.id, text: c.name }))
      );

      bulkMoveSel.addEventListener("change", () => {
        if (bulkMoveSel.value === "__keep__" || !selectedIds.size) return;
        const targetCat = bulkMoveSel.value;
        const patches = {};
        for (const id of selectedIds) patches[id] = { categoryId: targetCat };
        setMetaMany(patches);
        toast(`${selectedIds.size} marcador(es) movidos ✨`);
        selectedIds.clear();
        renderTabs();
        renderListOnly();
      });

      const bulkDelBtn = confirmButton({
        label: `Eliminar (${count})`,
        confirmLabel: "¿Confirmar borrado?",
        cls: "btn btn-danger btn-sm",
        iconName: "trash-2",
        onConfirm: () => {
          const ids = [...selectedIds];
          const totalDeleted = ids.length;
          ids.forEach((id) => deletedIds.add(id));
          enqueueMany(ids.map((id) => ({ type: "link.delete", id })));
          dropMetaMany(ids);
          selectedIds.clear();
          toast(`${totalDeleted} marcador(es) eliminados`);
          renderTabs();
          renderListOnly();
        },
      });

      bulkBar.replaceChildren(
        h("label", { style: "display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:13px" }, selectAllCb, `Seleccionados: ${count}`),
        count > 0 ? bulkMoveSel : null,
        count > 0 ? bulkDelBtn : null,
        h("span", { class: "spacer" }),
        h(
          "button",
          {
            type: "button",
            class: "btn btn-primary btn-sm",
            onclick: () => openEditorFromManager(null, filterCat !== "all" && filterCat !== "none" ? filterCat : ""),
          },
          icon("plus"),
          "Añadir marcador"
        )
      );
    }

    function renderListOnly() {
      const currentItems = getCurrentFiltered();
      renderBulkBar(currentItems);

      if (!currentItems.length) {
        listBox.replaceChildren(
          h("div", { class: "empty" }, icon("search"), h("span", { text: "No hay marcadores que coincidan con este filtro." }))
        );
        return;
      }

      listBox.replaceChildren(
        ...currentItems.map((l) => {
          const r = relicOf(l);
          const cb = h("input", {
            type: "checkbox",
            checked: selectedIds.has(l.id),
            "aria-label": `Seleccionar ${r.name}`,
            onchange: () => {
              if (cb.checked) selectedIds.add(l.id);
              else selectedIds.delete(l.id);
              renderBulkBar(currentItems);
            },
          });

          const quickCat = h(
            "select",
            {
              class: "select",
              style: "max-width:165px;padding:6px 10px;font-size:12.5px",
              "aria-label": `Categoría de ${r.name}`,
              onchange: (e) => {
                setMeta(l.id, { categoryId: e.target.value });
                toast("Categoría asignada ✨");
              },
            },
            h("option", { value: "", text: "Sin categoría", selected: !r.meta.categoryId }),
            ...state.categories.map((c) =>
              h("option", { value: c.id, text: c.name, selected: r.meta.categoryId === c.id })
            )
          );

          const editBtn = h(
            "button",
            {
              type: "button",
              class: "icon-btn",
              title: "Editar detalles",
              "aria-label": `Editar ${r.name}`,
              onclick: () => openEditorFromManager(l, ""),
            },
            icon("pencil")
          );

          const delBtn = confirmButton({
            label: "Eliminar",
            confirmLabel: "¿Borrar?",
            cls: "btn btn-danger btn-sm",
            iconName: "trash-2",
            onConfirm: () => {
              deletedIds.add(l.id);
              selectedIds.delete(l.id);
              enqueue({ type: "link.delete", id: l.id });
              dropMeta(l.id);
              toast("Marcador eliminado");
              renderTabs();
              renderListOnly();
            },
          });
          delBtn.title = "Eliminar marcador";

          return h(
            "div",
            { class: "mgr-row" },
            cb,
            h("span", { class: "card-ico", style: "width:30px;height:30px" }, icon(r.icon)),
            h(
              "span",
              { class: "card-main" },
              h("div", { class: "card-title", text: r.name }),
              h("div", { class: "card-meta", text: l.url })
            ),
            quickCat,
            h("span", { class: "row-actions" }, editBtn, delBtn)
          );
        })
      );
    }

    renderListOnly();

    workspace.replaceChildren(
      h("div", { class: "row" }, searchIn, filterSel),
      bulkBar,
      listBox
    );
  }

  /* ----- PESTAÑA 2: CATEGORÍAS ----- */
  function renderCategoriesTab() {
    let editingId = null;
    let chosenIcon = "folder";

    const nameIn = h("input", { class: "input", maxlength: 40, placeholder: "Nombre de la categoría (ej. Diseño, Estudio…)" });
    const imgIn = h("input", { class: "input", type: "url", placeholder: "URL de imagen personalizada (opcional)" });
    const err = h("div", { class: "form-error", role: "alert" });
    const listBox = h("div", { class: "mgr-list" });
    const saveBtn = h("button", { type: "button", class: "btn btn-primary btn-sm" }, icon("plus"), "Crear categoría");
    const cancelEditBtn = h(
      "button",
      {
        type: "button",
        class: "btn btn-sm btn-ghost",
        hidden: true,
        onclick: () => resetCatForm(),
      },
      "Cancelar edición"
    );

    const iconGrid = h(
      "div",
      { class: "icon-grid", role: "radiogroup", "aria-label": "Icono de categoría" },
      ...ICON_KEYS.slice(0, 28).map((k) =>
        h(
          "label",
          { class: "icon-pick", title: ICONS[k] },
          h("input", {
            type: "radio",
            name: "cat-mgr-ic",
            value: k,
            checked: k === chosenIcon,
            onchange: () => (chosenIcon = k),
          }),
          h("span", {}, icon(k))
        )
      )
    );

    function resetCatForm() {
      editingId = null;
      nameIn.value = "";
      imgIn.value = "";
      chosenIcon = "folder";
      const radio = iconGrid.querySelector(`input[value="folder"]`);
      if (radio) radio.checked = true;
      saveBtn.replaceChildren(icon("plus"), "Crear categoría");
      cancelEditBtn.hidden = true;
      err.textContent = "";
    }

    function moveCategory(idx, dir) {
      const target = idx + dir;
      if (target < 0 || target >= state.categories.length) return;
      const next = [...state.categories];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      setCategories(next);
      renderCatList();
    }

    function renderCatList() {
      if (!state.categories.length) {
        listBox.replaceChildren(
          h("div", { class: "note-info", text: "Aún no tienes categorías. Créalas arriba o importa tus marcadores HTML para generarlas automáticamente." })
        );
        return;
      }

      const liveLinks = getLiveLinks();

      listBox.replaceChildren(
        ...state.categories.map((cat, idx) => {
          const itemCount = liveLinks.filter((l) => state.meta[l.id]?.categoryId === cat.id).length;

          const viewItemsBtn = h(
            "button",
            {
              type: "button",
              class: "btn btn-sm btn-ghost",
              title: "Ver marcadores de esta categoría",
              onclick: () => {
                filterCat = cat.id;
                activeTab = "bookmarks";
                renderTabs();
                renderWorkspace();
              },
            },
            `${itemCount} objeto${itemCount === 1 ? "" : "s"}`
          );

          const upBtn = h(
            "button",
            {
              type: "button",
              class: "icon-btn",
              title: "Subir orden",
              disabled: idx === 0,
              onclick: () => moveCategory(idx, -1),
            },
            icon("chevron-left")
          );
          upBtn.style.transform = "rotate(90deg)";

          const downBtn = h(
            "button",
            {
              type: "button",
              class: "icon-btn",
              title: "Bajar orden",
              disabled: idx === state.categories.length - 1,
              onclick: () => moveCategory(idx, 1),
            },
            icon("chevron-right")
          );
          downBtn.style.transform = "rotate(90deg)";

          const editBtn = h(
            "button",
            {
              type: "button",
              class: "icon-btn",
              title: "Editar categoría",
              onclick: () => {
                editingId = cat.id;
                nameIn.value = cat.name;
                imgIn.value = cat.image || "";
                chosenIcon = cat.icon || "folder";
                const radio = iconGrid.querySelector(`input[value="${chosenIcon}"]`);
                if (radio) radio.checked = true;
                saveBtn.replaceChildren(icon("check"), "Guardar cambios");
                cancelEditBtn.hidden = false;
                nameIn.focus();
              },
            },
            icon("pencil")
          );

          const delBtn = confirmButton({
            label: "Eliminar",
            confirmLabel: "¿Borrar?",
            cls: "btn btn-danger btn-sm",
            iconName: "trash-2",
            onConfirm: () => {
              const patches = {};
              for (const l of liveLinks) {
                if (state.meta[l.id]?.categoryId === cat.id) patches[l.id] = { categoryId: "" };
              }
              if (Object.keys(patches).length) setMetaMany(patches);
              setCategories(state.categories.filter((c) => c.id !== cat.id));
              if (editingId === cat.id) resetCatForm();
              renderTabs();
              renderCatList();
              toast("Categoría eliminada (los enlaces pasan a Sin categoría)");
            },
          });

          return h(
            "div",
            { class: "mgr-row" },
            h(
              "span",
              { class: "card-ico", style: "width:32px;height:32px" },
              cat.image
                ? h("img", { src: cat.image, alt: "", style: "width:20px;height:20px;border-radius:5px;object-fit:cover" })
                : icon(cat.icon || "folder")
            ),
            h("span", { class: "card-main" }, h("div", { class: "card-title", text: cat.name })),
            viewItemsBtn,
            h("span", { class: "row-actions" }, upBtn, downBtn, editBtn, delBtn)
          );
        })
      );
    }

    saveBtn.addEventListener("click", () => {
      const cleanName = nameIn.value.trim();
      if (!cleanName) return (err.textContent = "Escribe un nombre para la categoría.");
      const next = [...state.categories];
      if (editingId) {
        const idx = next.findIndex((c) => c.id === editingId);
        if (idx >= 0) next[idx] = { ...next[idx], name: cleanName, icon: chosenIcon, image: imgIn.value.trim() };
        toast("Categoría actualizada ✨");
      } else {
        next.push({ id: uid(), name: cleanName, icon: chosenIcon, image: imgIn.value.trim() });
        toast("Categoría creada ✨");
      }
      setCategories(next);
      resetCatForm();
      renderTabs();
      renderCatList();
    });

    renderCatList();

    workspace.replaceChildren(
      h("div", { class: "row" }, field("Nombre de la categoría", nameIn), field("Imagen miniatura (opcional)", imgIn)),
      h("div", { class: "field" }, h("span", { class: "label", text: "Icono representativo" }), iconGrid),
      err,
      h("div", { style: "display:flex;gap:8px;justify-content:flex-end" }, cancelEditBtn, saveBtn),
      h("hr", { style: "border:0;height:1px;background:rgba(167,139,250,0.25);width:100%" }),
      listBox
    );
  }

  /* ----- PESTAÑA 3: IMPORTAR / RESPALDO ----- */
  function renderImportTab() {
    const fileIn = h("input", { type: "file", accept: ".html,.htm,text/html", class: "input" });
    const backupIn = h("input", { type: "file", accept: ".json,application/json", class: "input" });
    const info = h("div", {
      class: "note-info",
      text: "Importa el archivo HTML de marcadores exportado desde tu navegador: cada carpeta se convertirá en una categoría y sus enlaces se guardarán automáticamente.",
    });

    const importHtmlBtn = h(
      "button",
      {
        type: "button",
        class: "btn btn-primary",
        onclick: async () => {
          const file = fileIn.files?.[0];
          if (!file) {
            info.textContent = "Selecciona primero un archivo bookmarks.html.";
            return;
          }
          const text = await file.text();
          const parsed = parseBookmarksHtml(text);
          if (!parsed.length) {
            info.textContent = "No se encontraron enlaces válidos en ese archivo HTML.";
            return;
          }

          // Ignora los enlaces cuya URL ya está guardada (evita duplicados y meta huérfana)
          const known = new Set(state.view.links.map((l) => l.url));
          const fresh = parsed.filter((item) => {
            if (known.has(item.url)) return false;
            known.add(item.url);
            return true;
          });
          if (!fresh.length) {
            info.textContent = "Todos los enlaces de ese archivo ya estaban guardados.";
            return;
          }

          const catMap = new Map(state.categories.map((c) => [c.name.toLowerCase(), c]));
          const nextCats = [...state.categories];
          for (const item of fresh) {
            if (!item.folder) continue;
            const key = item.folder.slice(0, 40).toLowerCase();
            if (!catMap.has(key)) {
              const newCat = {
                id: uid(),
                name: item.folder.slice(0, 40),
                icon: guessIconForFolder(item.folder),
                image: "",
              };
              catMap.set(key, newCat);
              nextCats.push(newCat);
            }
          }
          if (nextCats.length !== state.categories.length) setCategories(nextCats);

          const bulkList = [];
          const patches = {};
          for (const item of fresh) {
            const id = uid();
            const cat = item.folder ? catMap.get(item.folder.slice(0, 40).toLowerCase()) : null;
            patches[id] = { categoryId: cat ? cat.id : "", icon: cat ? cat.icon : "" };
            bulkList.push({ id, label: item.title, title: item.title, url: item.url });
          }
          setMetaMany(patches);
          enqueue({ type: "links.bulkAdd", itemId: Ops.MAGIC_ITEM_ID, links: bulkList });

          toast(`¡${bulkList.length} marcadores importados! ✨`);
          activeTab = "bookmarks";
          renderTabs();
          renderWorkspace();
        },
      },
      icon("folder-open"),
      "Importar marcadores HTML"
    );

    const exportJsonBtn = h(
      "button",
      {
        type: "button",
        class: "btn",
        onclick: () => {
          const blob = new Blob([JSON.stringify(exportBackup(), null, 2)], { type: "application/json" });
          const a = h("a", { href: URL.createObjectURL(blob), download: `magiclab-backup-${Ops.todayKey()}.json` });
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          toast("Respaldo JSON descargado 📦");
        },
      },
      icon("file-text"),
      "Exportar respaldo JSON"
    );

    const restoreJsonBtn = h(
      "button",
      {
        type: "button",
        class: "btn",
        onclick: async () => {
          const file = backupIn.files?.[0];
          if (!file) {
            info.textContent = "Selecciona primero un archivo de respaldo .json.";
            return;
          }
          try {
            const payload = JSON.parse(await file.text());
            if (importBackup(payload)) {
              deletedIds.clear();
              toast("Respaldo restaurado correctamente ✨");
              renderTabs();
              renderWorkspace();
            } else {
              info.textContent = "El archivo JSON no tiene un formato válido de MagicLab.";
            }
          } catch {
            info.textContent = "El archivo JSON no tiene un formato válido de MagicLab.";
          }
        },
      },
      icon("refresh-cw"),
      "Restaurar JSON"
    );

    workspace.replaceChildren(
      info,
      field("1. Importar desde marcadores del navegador (.html)", fileIn),
      h("div", { style: "display:flex;justify-content:flex-end" }, importHtmlBtn),
      h("hr", { style: "border:0;height:1px;background:rgba(167,139,250,0.25);width:100%" }),
      field("2. Exportar o restaurar copia completa de MagicLab (.json)", backupIn),
      h("div", { style: "display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap" }, exportJsonBtn, restoreJsonBtn)
    );
  }

  function renderWorkspace() {
    if (activeTab === "bookmarks") renderBookmarksTab();
    else if (activeTab === "categories") renderCategoriesTab();
    else renderImportTab();
  }

  renderTabs();
  renderWorkspace();

  modalRef = openModal({
    title: "Administrador de Categorías y Marcadores",
    iconName: "folder-open",
    wide: true,
    body: h("div", { class: "form" }, tabBar, workspace),
    footer: [h("button", { type: "button", class: "btn btn-primary", onclick: closeManager }, icon("check"), "Cerrar")],
  });
}