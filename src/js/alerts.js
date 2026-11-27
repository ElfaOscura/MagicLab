import { h, icon, field, confirmButton, toast, uid } from "./dom.js";
import { openModal } from "./modal.js";
import { attachTip } from "./tooltip.js";
import { enqueue } from "./store.js";
import { MagicOps as Ops } from "./ops.js";

const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTH = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function repeatLabel(r = {}) {
  if (r.mode === "once") {
    if (!r.date) return "Una vez";
    const d = Ops.parseKey(r.date);
    return `Una vez · ${d.getDate()} ${MONTH[d.getMonth()]}`;
  }
  const days = r.mode === "days" ? r.days || [] : [0, 1, 2, 3, 4, 5, 6];
  if (days.length === 7) return "Todos los días";
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) return "Entre semana";
  return [1, 2, 3, 4, 5, 6, 0]
    .filter((d) => days.includes(d))
    .map((d) => DOW[d])
    .join(", ");
}

function fmtLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const hh = Math.floor((s % 86400) / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (d) return `${d} d ${hh} h`;
  if (hh) return `${hh} h ${mm} min`;
  return `${mm} min ${String(ss).padStart(2, "0")} s`;
}

function countdown(it, now = Date.now()) {
  if (it.done) return "Cumplida";
  if (it.enabled === false) return "En pausa";
  if (it.fired || (it.next && it.next <= now)) return "¡Suena ahora!";
  if (!it.next) return "Programada";
  return `Faltan ${fmtLeft(it.next - now)}`;
}

function alertTip(it) {
  const on = it.enabled !== false;
  return h(
    "div",
    {},
    h(
      "div",
      { class: "tip-top" },
      h("span", { class: "tip-ico" }, icon(on ? "bell-ring" : "bell-off")),
      h(
        "div",
        {},
        h("div", { class: "tip-name", text: (it.title || "").trim() || "Alerta arcana" }),
        h("div", { class: "tip-kind", text: `${it.time || "--:--"} · ${repeatLabel(it.repeat)}` })
      )
    ),
    it.body ? [h("hr"), h("div", { class: "tip-desc", text: it.body })] : null,
    h("div", { class: "tip-foot" }, h("b", { text: countdown(it) }), h("span", { text: "Clic para editar" }))
  );
}

export function createAlertsPanel() {
  const count = h("span", { class: "count" });
  const grid = h("div", { class: "scroll bells-grid" });
  let cells = [];

  const el = h(
    "section",
    { class: "panel glass", "aria-labelledby": "h-alerts" },
    h(
      "div",
      { class: "panel-head" },
      h("h2", { id: "h-alerts" }, icon("bell-ring"), h("span", { text: "Campanas de aviso" })),
      count,
      h(
        "button",
        {
          type: "button",
          class: "btn btn-primary btn-round",
          title: "Nueva alerta",
          "aria-label": "Nueva alerta",
          onclick: () => openAlertModal(null),
        },
        icon("plus")
      )
    ),
    grid
  );

  function paint(cell, now = Date.now()) {
    const u = Ops.urgencyOf(cell.it, now);
    cell.el.className = `bell-item urg-${u}`;
  }

  function update(view) {
    const sorted = [...view.alerts].sort(
      (a, b) => Number(b.enabled !== false) - Number(a.enabled !== false) || (a.next || Infinity) - (b.next || Infinity)
    );
    const active = sorted.filter((a) => a.enabled !== false && !a.done).length;
    count.textContent = sorted.length ? `${active}/${sorted.length}` : "";

    if (!sorted.length) {
      cells = [];
      grid.classList.remove("bells-grid");
      grid.replaceChildren(
        h("div", { class: "empty" }, icon("bell"), h("span", { text: "Sin campanas activas. Añade una con ✚." }))
      );
      return;
    }

    grid.classList.add("bells-grid");
    cells = sorted.map((it) => {
      const on = it.enabled !== false;
      const btn = h(
        "button",
        {
          type: "button",
          class: "bell-item",
          "aria-label": `${(it.title || "").trim() || "Alerta"} a las ${it.time || "--:--"}`,
          onclick: () => openAlertModal(it),
        },
        h("span", { class: "bell-ico" }, icon(on ? "bell-ring" : "bell-off")),
        h("span", { class: "bell-time", text: it.time || "--:--" })
      );
      attachTip(btn, () => alertTip(it));
      const cell = { it, el: btn };
      paint(cell);
      return cell;
    });

    grid.replaceChildren(...cells.map((c) => c.el));
  }

  const tick = () => cells.forEach((c) => paint(c));
  return { el, update, tick };
}

function openAlertModal(existing) {
  const editing = !!existing;
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);

  const title = h("input", {
    class: "input",
    maxlength: 120,
    value: existing?.title || "",
    placeholder: "¿Qué hay que recordar?",
  });
  const body = h("input", {
    class: "input",
    maxlength: 300,
    value: existing?.body || "",
    placeholder: "Detalle o conjuro (opcional)",
  });
  const time = h("input", {
    class: "input",
    type: "time",
    value: existing?.time || `${String(now.getHours()).padStart(2, "0")}:00`,
  });
  const date = h("input", {
    class: "input",
    type: "date",
    value: existing?.repeat?.date || Ops.todayKey(),
  });

  let mode = existing?.repeat?.mode || "once";
  const initialDays = Array.isArray(existing?.repeat?.days) ? existing.repeat.days : [1, 2, 3, 4, 5];

  const dateField = field("Fecha", date);
  const daysBox = h(
    "div",
    { class: "days", role: "group", "aria-label": "Días de la semana" },
    ...[1, 2, 3, 4, 5, 6, 0].map((d) =>
      h(
        "label",
        { class: "day-chip", title: DOW[d] },
        h("input", { type: "checkbox", value: d, checked: initialDays.includes(d) }),
        h("span", { text: ["D", "L", "M", "X", "J", "V", "S"][d] })
      )
    )
  );
  const daysField = field("Días", daysBox);

  const sync = () => {
    dateField.hidden = mode !== "once";
    daysField.hidden = mode !== "days";
  };

  const seg = h(
    "div",
    { class: "seg", role: "radiogroup", "aria-label": "Repetición" },
    ...[
      ["once", "Una vez"],
      ["daily", "Cada día"],
      ["days", "Días…"],
    ].map(([v, l]) =>
      h(
        "label",
        {},
        h("input", {
          type: "radio",
          name: "mode",
          value: v,
          checked: v === mode,
          onchange: () => ((mode = v), sync()),
        }),
        h("span", { text: l })
      )
    )
  );
  sync();

  const err = h("div", { class: "form-error", role: "alert" });
  const save = () => {
    if (!title.value.trim()) return (err.textContent = "Ponle un nombre a la alerta.");
    if (!time.value) return (err.textContent = "Elige una hora.");
    const days = [...daysBox.querySelectorAll("input:checked")].map((i) => Number(i.value));
    if (mode === "days" && !days.length) return (err.textContent = "Elige al menos un día.");
    if (mode === "once" && !date.value) return (err.textContent = "Elige una fecha.");
    if (mode === "once" && Ops.nextTrigger({ time: time.value, repeat: { mode, date: date.value } }) <= Date.now()) {
      return (err.textContent = "Esa fecha y hora ya pasaron.");
    }

    const payload = {
      title: title.value.trim(),
      body: body.value.trim(),
      time: time.value,
      repeat: { mode, days, date: mode === "once" ? date.value : "" },
    };

    if (editing) {
      enqueue({ type: "alert.update", id: existing.id, ...payload });
      toast("Campana actualizada 🔔");
    } else {
      enqueue({ type: "alert.add", id: uid(), ...payload });
      toast("Campana creada 🔔");
    }
    m.close();
  };

  const isEnabled = existing?.enabled !== false;
  const footerBtns = [];
  if (editing) {
    footerBtns.push(
      confirmButton({
        label: "Eliminar",
        onConfirm: () => {
          enqueue({ type: "item.delete", id: existing.id });
          toast("Alerta eliminada");
          m.close();
        },
      }),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          onclick: () => {
            enqueue({ type: "alert.toggle", id: existing.id, enabled: !isEnabled });
            toast(isEnabled ? "Campana en pausa" : "Campana activada 🔔");
            m.close();
          },
        },
        icon(isEnabled ? "bell-off" : "bell-ring"),
        isEnabled ? "Pausar" : "Activar"
      )
    );
  }
  footerBtns.push(
    h("span", { class: "spacer" }),
    h("button", { type: "button", class: "btn", onclick: () => m.close() }, "Cancelar"),
    h("button", { type: "button", class: "btn btn-primary", onclick: save }, icon("check"), editing ? "Guardar" : "Crear")
  );

  const m = openModal({
    title: editing ? "Configurar campana" : "Nueva campana de aviso",
    iconName: "bell-ring",
    body: h(
      "form",
      { class: "form", onsubmit: (e) => (e.preventDefault(), save()) },
      field("Nombre", title),
      field("Detalle", body),
      h(
        "div",
        { class: "row" },
        field("Hora", time),
        h("div", { class: "field" }, h("span", { class: "label", text: "Repetir" }), seg)
      ),
      dateField,
      daysField,
      err
    ),
    footer: footerBtns,
  });
}