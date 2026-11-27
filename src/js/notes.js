import { h, icon, field, confirmButton, toast, uid } from "./dom.js";
import { openModal } from "./modal.js";
import { attachTip } from "./tooltip.js";
import { enqueue, state } from "./store.js";

const TYPE_ICON = { note: "book-open", tasks: "list-checks", links: "link", image: "image", draw: "brush" };
const TYPE_NAME = { note: "Nota", tasks: "Lista de tareas", links: "Enlaces", image: "Imagen", draw: "Dibujo" };

const titleOf = (n) =>
  (n.title || "").trim() ||
  (n.type === "image" && n.note ? n.note.slice(0, 50) : n.type === "image" ? "Imagen" : "Grimorio sin título");

function taskStats(n) {
  const list = Array.isArray(n.tasks) ? n.tasks : [];
  const done = list.filter((t) => t.done).length;
  return { done, total: list.length };
}

function previewText(n) {
  if (n.type === "note") {
    const txt = (n.body || "").trim();
    return txt ? txt.slice(0, 240) + (txt.length > 240 ? "…" : "") : "Página en blanco";
  }
  if (n.type === "tasks") {
    const list = n.tasks || [];
    if (!list.length) return "Lista vacía";
    return list
      .slice(0, 5)
      .map((t) => `${t.done ? "✓" : "○"} ${t.text}`)
      .join("\n");
  }
  if (n.type === "links") return `${(n.links || []).length} enlace(s) guardados`;
  if (n.type === "image") return (n.note || "Ilustración arcana").slice(0, 180);
  return "Pergamino mágico";
}

function noteTip(n, pinned) {
  const { done, total } = taskStats(n);
  const sub =
    n.type === "tasks"
      ? `${done}/${total} completadas${pinned ? " · Fijada" : ""}`
      : `${TYPE_NAME[n.type] || "Nota"}${pinned ? " · Fijada" : ""}`;

  return h(
    "div",
    {},
    h(
      "div",
      { class: "tip-top" },
      h("span", { class: "tip-ico" }, icon(pinned ? "book-marked" : TYPE_ICON[n.type] || "book-open")),
      h("div", {}, h("div", { class: "tip-name", text: titleOf(n) }), h("div", { class: "tip-kind", text: sub }))
    ),
    h("hr"),
    h("div", { class: "tip-desc", text: previewText(n) }),
    h("div", { class: "tip-foot" }, h("b", { text: pinned ? "Grimorio destacado" : "Tomo arcano" }), h("span", { text: "Clic para abrir" }))
  );
}

function bookItem(n, pinned, open) {
  const { done, total } = taskStats(n);
  const badge =
    n.type === "tasks"
      ? h("span", { class: "book-badge", text: `${done}/${total}` })
      : null;

  const btn = h(
    "button",
    {
      type: "button",
      class: `book-item${pinned ? " is-pinned" : ""}`,
      "aria-label": `${titleOf(n)}${pinned ? " (fijada)" : ""}`,
      onclick: () => open(n),
    },
    pinned ? h("span", { class: "book-star", "aria-hidden": "true" }, icon("star")) : null,
    h("span", { class: "book-ico" }, icon(pinned ? "book-marked" : TYPE_ICON[n.type] || "book-open")),
    h("span", { class: "book-title", text: titleOf(n) }),
    badge
  );

  attachTip(btn, () => noteTip(n, pinned), pinned ? "is-gold" : "");
  return btn;
}

export function createNotesPanel() {
  const count = h("span", { class: "count" });
  const shelf = h("div", { class: "scroll books-shelf" });

  const el = h(
    "section",
    { class: "panel glass grow", "aria-labelledby": "h-notes" },
    h(
      "div",
      { class: "panel-head" },
      h("h2", { id: "h-notes" }, icon("book-open"), h("span", { text: "Grimorio de notas" })),
      count,
      h(
        "button",
        {
          type: "button",
          class: "btn btn-primary btn-round",
          title: "Nuevo tomo",
          "aria-label": "Nueva nota",
          onclick: () => openNewNote(),
        },
        icon("plus")
      )
    ),
    shelf
  );

  function update(view) {
    count.textContent = view.notes.length ? `${view.notes.length}` : "";
    if (!view.notes.length) {
      shelf.classList.remove("books-shelf");
      shelf.replaceChildren(
        h("div", { class: "empty" }, icon("wand-sparkles"), h("span", { text: "Tu estantería está vacía. Crea un tomo con ✚." }))
      );
      return;
    }
    shelf.classList.add("books-shelf");
    shelf.replaceChildren(
      ...view.notes.map((n) => bookItem(n, n.id === view.dockId, openNote))
    );
  }

  return { el, update };
}

/* ---------- Helper de Checklist Interactiva ---------- */
function createChecklistEditor(initialTasks = [], onChange = () => {}) {
  let items = initialTasks.map((t) => ({
    id: t.id || uid(),
    text: String(t.text || ""),
    done: !!t.done,
  }));
  if (!items.length) items.push({ id: uid(), text: "", done: false });

  const listEl = h("div", { class: "checklist" });
  const statsLabel = h("span", { class: "hint" });
  const barFill = h("i");
  const progressBar = h("div", { class: "progress" }, barFill);

  function updateStats() {
    const valid = items.filter((t) => t.text.trim());
    const done = valid.filter((t) => t.done).length;
    const total = valid.length;
    statsLabel.textContent = `${done}/${total} completadas`;
    barFill.style.setProperty("--p", total ? Math.round((done / total) * 100) : 0);
    onChange(getCleanTasks());
  }

  function getCleanTasks() {
    return items
      .map((t) => ({ id: t.id, text: t.text.trim(), done: !!t.done }))
      .filter((t) => t.text);
  }

  function renderRows(focusIndex = -1, cursorPos = null) {
    const rowNodes = items.map((item, idx) => {
      const cb = h("input", {
        type: "checkbox",
        checked: item.done,
        "aria-label": "Marcar tarea como completada",
        onchange: () => {
          item.done = cb.checked;
          row.classList.toggle("is-done", item.done);
          updateStats();
        },
      });

      const input = h("input", {
        type: "text",
        class: "check-input",
        value: item.text,
        maxlength: 300,
        placeholder: "Escribe una tarea… (Enter para añadir, Backspace vacío para borrar)",
        oninput: () => {
          item.text = input.value;
          updateStats();
        },
        onkeydown: (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const next = { id: uid(), text: "", done: false };
            items.splice(idx + 1, 0, next);
            renderRows(idx + 1, 0);
          } else if (e.key === "Backspace" && input.value === "" && items.length > 1) {
            e.preventDefault();
            items.splice(idx, 1);
            const targetIdx = Math.max(0, idx - 1);
            renderRows(targetIdx, items[targetIdx].text.length);
          } else if (e.key === "ArrowUp" && idx > 0) {
            e.preventDefault();
            listEl.children[idx - 1]?.querySelector(".check-input")?.focus();
          } else if (e.key === "ArrowDown" && idx < items.length - 1) {
            e.preventDefault();
            listEl.children[idx + 1]?.querySelector(".check-input")?.focus();
          }
        },
      });

      const delBtn = h(
        "button",
        {
          type: "button",
          class: "icon-btn danger",
          title: "Eliminar ítem",
          "aria-label": "Eliminar ítem",
          onclick: () => {
            if (items.length === 1) {
              items[0].text = "";
              items[0].done = false;
              renderRows(0, 0);
            } else {
              items.splice(idx, 1);
              renderRows(Math.max(0, idx - 1));
            }
          },
        },
        icon("x")
      );

      const row = h("div", { class: `check-row${item.done ? " is-done" : ""}` }, cb, input, delBtn);
      return row;
    });

    listEl.replaceChildren(...rowNodes);
    updateStats();

    if (focusIndex >= 0 && rowNodes[focusIndex]) {
      const targetInput = rowNodes[focusIndex].querySelector(".check-input");
      targetInput?.focus();
      if (typeof cursorPos === "number" && targetInput) {
        targetInput.setSelectionRange(cursorPos, cursorPos);
      }
    }
  }

  const addBtn = h(
    "button",
    {
      type: "button",
      class: "btn btn-sm",
      onclick: () => {
        items.push({ id: uid(), text: "", done: false });
        renderRows(items.length - 1, 0);
      },
    },
    icon("plus"),
    "Añadir tarea"
  );

  const clearDoneBtn = h(
    "button",
    {
      type: "button",
      class: "btn btn-sm btn-ghost",
      onclick: () => {
        const remaining = items.filter((t) => !t.done);
        items = remaining.length ? remaining : [{ id: uid(), text: "", done: false }];
        renderRows();
      },
    },
    icon("trash-2"),
    "Limpiar completadas"
  );

  renderRows();

  const container = h(
    "div",
    { class: "form" },
    h("div", { class: "row" }, statsLabel, h("div", { style: "text-align:right" }, clearDoneBtn)),
    progressBar,
    listEl,
    h("div", {}, addBtn)
  );

  return {
    el: container,
    getTasks: getCleanTasks,
    toText: () => items.map((t) => t.text.trim()).filter(Boolean).join("\n"),
  };
}

/* ---------- Modal: Nueva Nota ---------- */
function openNewNote() {
  let kind = "note";
  const title = h("input", { class: "input", maxlength: 120, placeholder: "Título del tomo…" });
  const body = h("textarea", { class: "textarea", placeholder: "Escribe tu hechizo o anotación…" });
  const bodyField = field("Contenido", body);

  let checklist = createChecklistEditor([]);
  const editorSlot = h("div", {}, bodyField);

  const switchKind = (nextKind) => {
    if (nextKind === kind) return;
    if (nextKind === "tasks") {
      const lines = body.value
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ id: uid(), text, done: false }));
      checklist = createChecklistEditor(lines);
      editorSlot.replaceChildren(checklist.el);
    } else {
      body.value = checklist.toText();
      editorSlot.replaceChildren(bodyField);
    }
    kind = nextKind;
  };

  const seg = h(
    "div",
    { class: "seg", role: "radiogroup", "aria-label": "Formato de nota" },
    ...[
      ["note", "Nota", "scroll"],
      ["tasks", "Lista", "list-checks"],
    ].map(([v, l, ic]) =>
      h(
        "label",
        {},
        h("input", { type: "radio", name: "kind", value: v, checked: v === kind, onchange: () => switchKind(v) }),
        h("span", {}, icon(ic), l)
      )
    )
  );

  const err = h("div", { class: "form-error", role: "alert" });
  const save = () => {
    const t = title.value.trim();
    if (kind === "tasks") {
      const tasks = checklist.getTasks();
      if (!t && !tasks.length) return (err.textContent = "Escribe un título o al menos una tarea.");
      enqueue({ type: "note.add", id: uid(), kind: "tasks", title: t, tasks });
    } else {
      const b = body.value.trim();
      if (!t && !b) return (err.textContent = "Escribe un título o contenido.");
      enqueue({ type: "note.add", id: uid(), kind: "note", title: t, body: b });
    }
    toast("Tomo añadido al grimorio ✨");
    m.close();
  };

  const m = openModal({
    title: "Nuevo tomo del grimorio",
    iconName: "wand-sparkles",
    body: h("form", { class: "form", onsubmit: (e) => (e.preventDefault(), save()) }, seg, field("Título", title), editorSlot, err),
    footer: [
      h("button", { type: "button", class: "btn", onclick: () => m.close() }, "Cancelar"),
      h("button", { type: "button", class: "btn btn-primary", onclick: save }, icon("check"), "Guardar"),
    ],
  });
}

/* ---------- Modal: Ver / Editar Nota ---------- */
function openNote(n) {
  let currentType = n.type;
  const title = h("input", { class: "input", maxlength: 120, value: n.title || "", placeholder: "Sin título" });
  const body = h("textarea", { class: "textarea", value: n.type === "note" ? n.body || "" : "" });
  const bodyField = field("Contenido", body);

  let checklist = currentType === "tasks" ? createChecklistEditor(n.tasks || []) : null;
  const contentSlot = h("div");

  const canConvert = currentType === "note" || currentType === "tasks";
  const convertBtn = canConvert
    ? h(
        "button",
        {
          type: "button",
          class: "btn btn-sm",
          onclick: () => {
            if (currentType === "note") {
              const lines = body.value
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((text) => ({ id: uid(), text, done: false }));
              enqueue({ type: "note.convert", id: n.id, to: "tasks" });
              currentType = "tasks";
              checklist = createChecklistEditor(lines);
              contentSlot.replaceChildren(checklist.el);
              convertBtn.replaceChildren(icon("scroll"), "Convertir a texto");
            } else {
              const text = checklist.toText();
              enqueue({ type: "note.convert", id: n.id, to: "note" });
              currentType = "note";
              body.value = text;
              contentSlot.replaceChildren(bodyField);
              convertBtn.replaceChildren(icon("list-checks"), "Convertir a lista");
            }
          },
        },
        icon(currentType === "note" ? "list-checks" : "scroll"),
        currentType === "note" ? "Convertir a lista" : "Convertir a texto"
      )
    : null;

  if (currentType === "note") {
    contentSlot.append(bodyField);
  } else if (currentType === "tasks") {
    contentSlot.append(checklist.el);
  } else if (currentType === "links") {
    contentSlot.append(
      h(
        "div",
        { class: "link-list" },
        ...(n.links || []).map((l) =>
          h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, icon("external-link"), l.label || l.title || l.url)
        )
      )
    );
  } else {
    contentSlot.append(h("div", { class: "note-info" }, `Nota de tipo «${TYPE_NAME[n.type] || n.type}».`));
  }

  // Sincronización exacta con state.view.dockId para corregir el bug de fijado/desfijado
  let isPinned = state.view.dockId === n.id;
  const pinBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      onclick: () => {
        isPinned = !isPinned;
        enqueue({ type: "note.pin", id: isPinned ? n.id : "" });
        pinBtn.replaceChildren(icon(isPinned ? "pin-off" : "star"), isPinned ? "Desfijar" : "Fijar tomo");
        toast(isPinned ? "Tomo fijado con brillo dorado ⭐" : "Tomo desfijado");
      },
    },
    icon(isPinned ? "pin-off" : "star"),
    isPinned ? "Desfijar" : "Fijar tomo"
  );

  const save = () => {
    const patch = { type: "note.update", id: n.id, title: title.value.trim() };
    if (currentType === "note") patch.body = body.value;
    if (currentType === "tasks" && checklist) patch.tasks = checklist.getTasks();
    enqueue(patch);
    toast("Tomo actualizado ✨");
    m.close();
  };

  const m = openModal({
    title: TYPE_NAME[currentType] || "Nota",
    iconName: isPinned ? "book-marked" : TYPE_ICON[currentType] || "book-open",
    body: h(
      "form",
      { class: "form", onsubmit: (e) => (e.preventDefault(), save()) },
      convertBtn ? h("div", { style: "display:flex;justify-content:flex-end" }, convertBtn) : null,
      field("Título", title),
      contentSlot
    ),
    footer: [
      confirmButton({
        label: "Eliminar",
        onConfirm: () => {
          enqueue({ type: "item.delete", id: n.id });
          toast("Tomo eliminado");
          m.close();
        },
      }),
      pinBtn,
      h("span", { class: "spacer" }),
      h("button", { type: "button", class: "btn btn-primary", onclick: save }, icon("check"), "Guardar"),
    ],
  });
}