import { h, icon, field, confirmButton, toast, uid } from "./dom.js";
import { openModal } from "./modal.js";
import { enqueue } from "./store.js";
import { MagicOps as Ops } from "./ops.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const MONTHS = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });
const SHORT = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });
const LONG = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
const DOW = ["L", "M", "X", "J", "V", "S", "D"];

const utcDay = (key) => {
  const d = Ops.parseKey(key);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};
const dayDiff = (a, b) => Math.round((utcDay(b) - utcDay(a)) / 864e5);

/** Icono SVG de vela encendida para cumpleaños */
function candleIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "ico");

  const parts = [
    ["path", { d: "M12 2c1.4 1.8 2.2 3 2.2 4.2a2.2 2.2 0 0 1-4.4 0C9.8 5 10.6 3.8 12 2Z" }],
    ["path", { d: "M12 8.5v2" }],
    ["rect", { x: "8.5", y: "10.5", width: "7", height: "10.5", rx: "1.5" }],
    ["path", { d: "M6 21h12" }],
  ];
  for (const [tag, attrs] of parts) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  }
  return svg;
}

function whenLabel(key) {
  const d = dayDiff(Ops.todayKey(), key);
  if (d === 0) return "Hoy";
  if (d === 1) return "Mañana";
  if (d > 1 && d < 7) return `En ${d} días`;
  return SHORT.format(Ops.parseKey(key));
}

export function createEventsPanel() {
  const today = new Date();
  let ym = { y: today.getFullYear(), m: today.getMonth() };
  let selected = null;
  let view = { events: [] };

  const title = h("div", { class: "cal-title" });
  const grid = h("div", { class: "cal-grid", role: "grid" });
  const listTitle = h("div", { class: "panel-head" });
  const list = h("div", { class: "scroll" });

  const move = (n) => {
    const d = new Date(ym.y, ym.m + n, 1);
    ym = { y: d.getFullYear(), m: d.getMonth() };
    renderCal();
  };

  const calBox = h(
    "div",
    { class: "form" },
    h(
      "div",
      { class: "cal-head" },
      h("button", { type: "button", class: "icon-btn", "aria-label": "Mes anterior", onclick: () => move(-1) }, icon("chevron-left")),
      title,
      h("button", { type: "button", class: "icon-btn", "aria-label": "Mes siguiente", onclick: () => move(1) }, icon("chevron-right"))
    ),
    grid
  );

  const el = h(
    "section",
    { class: "panel glass grow", "aria-labelledby": "h-events" },
    h(
      "div",
      { class: "panel-head" },
      h("h2", { id: "h-events" }, icon("calendar-days"), h("span", { text: "Calendario mágico" })),
      h(
        "button",
        {
          type: "button",
          class: "btn btn-primary btn-round",
          title: "Nuevo evento",
          "aria-label": "Nuevo evento",
          onclick: () => openNewEvent(selected || Ops.todayKey()),
        },
        icon("plus")
      )
    ),
    calBox,
    listTitle,
    list
  );

  function eventsOn(key) {
    return view.events.filter((e) => Ops.occursOn(e, key));
  }

  function renderCal() {
    const label = MONTHS.format(new Date(ym.y, ym.m, 1)).replace(" de ", " · ");
    title.textContent = label.charAt(0).toUpperCase() + label.slice(1);
    const first = new Date(ym.y, ym.m, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(ym.y, ym.m + 1, 0).getDate();
    const cells = DOW.map((d) => h("div", { class: "cal-dow", text: d }));
    for (let i = 0; i < lead; i++) cells.push(h("div"));
    const todayKey = Ops.todayKey();

    for (let d = 1; d <= days; d++) {
      const key = Ops.dateKey(new Date(ym.y, ym.m, d));
      const evs = eventsOn(key);
      const dots = evs.slice(0, 3).map((e) => h("i", { class: e.type === "birthday" ? "bd" : "" }));
      cells.push(
        h(
          "button",
          {
            type: "button",
            class: `cal-day${key === todayKey ? " today" : ""}${key === selected ? " selected" : ""}`,
            "aria-label": `${LONG.format(new Date(ym.y, ym.m, d))}${evs.length ? `, ${evs.length} evento(s)` : ""}`,
            "aria-pressed": key === selected,
            onclick: () => {
              selected = key === selected ? null : key;
              renderCal();
              renderList();
            },
          },
          String(d),
          dots.length ? h("span", { class: "cal-dots" }, dots) : null
        )
      );
    }
    grid.replaceChildren(...cells);
  }

  function eventCard(ev, key) {
    const bd = ev.type === "birthday";
    const age = bd ? Number(key.slice(0, 4)) - Number(ev.date.slice(0, 4)) : 0;
    const del = confirmButton({
      label: "",
      cls: "icon-btn danger",
      iconName: "trash-2",
      onConfirm: () => (enqueue({ type: "event.delete", id: ev.id }), toast("Evento eliminado")),
    });
    del.title = "Eliminar (pulsa dos veces)";
    del.setAttribute("aria-label", "Eliminar evento (pulsa dos veces)");

    return h(
      "div",
      { class: `card static ${bd ? "ev-birthday" : "ev-general"}` },
      h("span", { class: "card-ico", title: bd ? "Cumpleaños" : "Evento" }, bd ? candleIcon() : icon("scroll")),
      h(
        "span",
        { class: "card-main" },
        h("div", { class: "card-title", text: ev.title }),
        ev.text ? h("div", { class: "card-text", text: ev.text }) : null,
        bd && age > 0 ? h("div", { class: "card-meta", text: `Cumpleaños · ${age} años` }) : null
      ),
      h(
        "span",
        { class: "card-side" },
        h("span", { class: `event-day${dayDiff(Ops.todayKey(), key) <= 1 ? " soon" : ""}`, text: whenLabel(key) }),
        del
      )
    );
  }

  function renderList() {
    let items;
    if (selected) {
      listTitle.replaceChildren(
        h("h2", {}, icon("scroll"), h("span", { text: LONG.format(Ops.parseKey(selected)) })),
        h("button", { type: "button", class: "btn btn-sm", onclick: () => openNewEvent(selected) }, icon("plus"), "Añadir")
      );
      items = eventsOn(selected).map((e) => eventCard(e, selected));
      if (!items.length) {
        items = [h("div", { class: "empty" }, icon("calendar-plus"), h("span", { text: "Sin eventos este día." }))];
      }
    } else {
      listTitle.replaceChildren(h("h2", {}, icon("star"), h("span", { text: "Próximos eventos" })));
      const t = Ops.todayKey();
      const up = view.events
        .map((e) => ({ e, k: Ops.nextOccurrence(e, t) }))
        .filter((x) => x.k)
        .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : (a.e.created || 0) - (b.e.created || 0)))
        .slice(0, 14);
      items = up.length
        ? up.map((x) => eventCard(x.e, x.k))
        : [h("div", { class: "empty" }, icon("calendar-days"), h("span", { text: "No hay eventos próximos. Crea uno con ✚." }))];
    }
    list.replaceChildren(...items);
  }

  function update(v) {
    view = v;
    renderCal();
    renderList();
  }

  return { el, update };
}

function openNewEvent(dateKey) {
  const title = h("input", { class: "input", maxlength: 120, placeholder: "Nombre del evento…" });
  const date = h("input", { class: "input", type: "date", value: dateKey });
  const text = h("textarea", { class: "textarea", placeholder: "Detalles (opcional)" });
  text.style.minHeight = "80px";
  let kind = "event";

  const seg = h(
    "div",
    { class: "seg", role: "radiogroup", "aria-label": "Tipo de evento" },
    h(
      "label",
      {},
      h("input", { type: "radio", name: "ek", value: "event", checked: true, onchange: () => (kind = "event") }),
      h("span", {}, icon("scroll"), "Evento")
    ),
    h(
      "label",
      {},
      h("input", { type: "radio", name: "ek", value: "birthday", onchange: () => (kind = "birthday") }),
      h("span", {}, candleIcon(), "Cumpleaños")
    )
  );

  const err = h("div", { class: "form-error", role: "alert" });
  const save = () => {
    if (!title.value.trim()) return (err.textContent = "Ponle un nombre al evento.");
    if (!Ops.isValidDate(date.value)) return (err.textContent = "Elige una fecha válida.");
    enqueue({ type: "event.add", id: uid(), kind, title: title.value.trim(), date: date.value, text: text.value.trim() });
    toast("Evento añadido al calendario ✨");
    m.close();
  };

  const m = openModal({
    title: "Nuevo evento",
    iconName: "calendar-plus",
    body: h(
      "form",
      { class: "form", onsubmit: (e) => (e.preventDefault(), save()) },
      seg,
      field("Nombre", title),
      field("Fecha", date),
      field("Detalles", text),
      err
    ),
    footer: [
      h("button", { type: "button", class: "btn", onclick: () => m.close() }, "Cancelar"),
      h("button", { type: "button", class: "btn btn-primary", onclick: save }, icon("check"), "Guardar"),
    ],
  });
}