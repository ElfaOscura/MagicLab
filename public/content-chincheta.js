// MagicLab · content script que vive DENTRO de Chincheta (https://elfaoscura.github.io/Chincheta/*).
//
// Usa la API oficial de Chincheta (public/chincheta-api.js, cargada antes que este archivo), tal y como
// recomienda docs/API.md: no se interpreta el formato de localStorage salvo en UN punto, la nota fijada
// (`settings.dockId`), que la API aún no expone.
//   1) LEE con ChinchetaAPI.getAll() y envía la instantánea al service worker (Chincheta → MagicLab).
//   2) ESCRIBE las operaciones que el panel haya encolado con ChinchetaAPI.add*/update*/remove*
//      y recarga Chincheta (su estado vive en memoria y se sobrescribiría si no se recargara).
//
// Nota MV3: un content script vive en un "mundo aislado"; no puede interceptar localStorage.setItem de la
// página. Por eso se vigila el valor con un sondeo barato + eventos focus/visibilitychange/storage.
(() => {
  "use strict";
  const API = globalThis.ChinchetaAPI;
  if (!API || !globalThis.MagicOps) return;
  const { STORAGE_KEY: KEY, MAGIC_ITEM_ID, MAGIC_ITEM_TITLE } = MagicOps;
  const LEDGER_KEY = "magiclab:ledger"; // propio de MagicLab: operaciones ya aplicadas + equivalencia de ids
  const POLL_MS = 2000;

  let lastRaw = null;
  let timer = 0;
  let applying = false;

  const alive = () => {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  };
  const stop = () => clearInterval(timer); // la extensión se recargó/actualizó: este script queda huérfano
  const readRaw = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };
  const readDockId = () => {
    try {
      return JSON.parse(readRaw())?.settings?.dockId || "";
    } catch {
      return "";
    }
  };
  const send = (msg) => {
    if (!alive()) {
      stop();
      return Promise.resolve(null);
    }
    return chrome.runtime.sendMessage(msg).catch(() => null);
  };

  /* ---------- 1) Chincheta → MagicLab ---------- */
  function pushSnapshot(force = false) {
    if (applying) return Promise.resolve();
    const raw = readRaw();
    if (!force && raw === lastRaw) return Promise.resolve();
    lastRaw = raw;
    if (!raw) return Promise.resolve();
    let all;
    try {
      all = API.getAll();
    } catch (e) {
      console.warn("[MagicLab]", e.message); // p. ej. formato antiguo: abrir Chincheta una vez
      return Promise.resolve();
    }
    return send({
      type: "CHINCHETA_SYNC",
      payload: {
        v: 2,
        syncedAt: new Date().toISOString(),
        sourceUrl: location.href,
        data: { layout: 2, items: all.items, events: all.events, settings: { dockId: readDockId() } },
      },
    });
  }

  /* ---------- 2) MagicLab → Chincheta (vía ChinchetaAPI) ---------- */
  const loadLedger = () => {
    try {
      const l = JSON.parse(localStorage.getItem(LEDGER_KEY));
      return { ops: Array.isArray(l?.ops) ? l.ops : [], ids: l?.ids && typeof l.ids === "object" ? l.ids : {} };
    } catch {
      return { ops: [], ids: {} };
    }
  };
  const saveLedger = (l) => {
    try {
      localStorage.setItem(LEDGER_KEY, JSON.stringify({ ops: l.ops.slice(-500), ids: l.ids }));
    } catch {
      /* no crítico */
    }
  };

  /** Nota de enlaces que respalda el Almacén mágico (la API no deja elegir ids de nota: se busca por título). */
  const findMagic = () => API.getItems("links").find((i) => i.title === MAGIC_ITEM_TITLE);
  const findLinkOwner = (linkId) => API.getItems("links").find((i) => (i.links || []).some((l) => l.id === linkId));

  /** Aplica UNA operación con la API. Lanza si la API rechaza algo (formato antiguo, fecha pasada…). */
  function applyOne(op, st) {
    const rid = (id) => st.ids[id] || id; // id que dio el panel → id real de Chincheta
    switch (op.type) {
      case "note.add": {
        const it = op.kind === "tasks" ? API.addTasks({ title: op.title, tasks: op.tasks }) : API.addNote({ title: op.title, body: op.body });
        st.ids[op.id] = it.id;
        return;
      }
      case "note.update": {
        const patch = { title: op.title };
        if ("body" in op) patch.body = op.body;
        API.updateItem(rid(op.id), patch);
        return;
      }
      case "item.delete":
        API.removeItem(rid(op.id));
        return;
      case "note.pin": {
        // Único acceso directo: la API no expone la nota fijada (settings.dockId).
        const raw = readRaw();
        const data = raw ? JSON.parse(raw) : null;
        const id = op.id ? rid(op.id) : "";
        if (!data || data.layout !== 2 || (id && !data.items.some((i) => i.id === id && i.type !== "alert"))) return;
        data.settings = { ...(data.settings || {}), dockId: id };
        localStorage.setItem(KEY, JSON.stringify(data));
        return;
      }
      case "task.toggle":
        API.setTaskDone(rid(op.id), rid(op.taskId), op.done !== false);
        return;
      case "task.add": {
        const t = API.addTask(rid(op.id), op.text);
        st.ids[op.taskId] = t.id;
        return;
      }
      case "alert.add": {
        const r = op.repeat || {};
        const it = API.addAlert({ title: op.title, body: op.body, time: op.time, repeat: r.mode, date: r.date, days: r.days });
        st.ids[op.id] = it.id;
        return;
      }
      case "alert.toggle":
        API.updateItem(rid(op.id), { enabled: op.enabled !== false });
        return;
      case "event.add": {
        const ev = API.addEvent({ date: op.date, title: op.title, text: op.text, type: op.kind });
        st.ids[op.id] = ev.id;
        return;
      }
      case "event.delete":
        API.removeEvent(rid(op.id));
        return;
      case "link.add": {
        if (findLinkOwner(op.id)) return; // ya existe
        const link = { id: op.id, label: op.label, title: op.title, url: op.url };
        const owner = op.itemId && op.itemId !== MAGIC_ITEM_ID ? API.getItem(rid(op.itemId)) : findMagic();
        if (!owner) {
          const it = API.addLinks({ title: MAGIC_ITEM_TITLE, links: [link] });
          st.ids[MAGIC_ITEM_ID] = it.id;
        } else API.updateItem(owner.id, { links: [...(owner.links || []), link] });
        return;
      }
      case "link.update": {
        const owner = findLinkOwner(op.id);
        if (!owner) return;
        const links = owner.links.map((l) => (l.id === op.id ? { ...l, ...(("label" in op) && { label: op.label }), ...(("title" in op) && { title: op.title }), ...(("url" in op) && { url: op.url }) } : l));
        API.updateItem(owner.id, { links });
        return;
      }
      case "link.delete": {
        const owner = findLinkOwner(op.id);
        if (owner) API.updateItem(owner.id, { links: owner.links.filter((l) => l.id !== op.id) });
        return;
      }
      default:
        return;
    }
  }

  let banner = null;
  function showBanner(text) {
    if (!text) return hideBanner();
    if (!banner) {
      const host = document.createElement("div");
      host.id = "magiclab-banner";
      const root = host.attachShadow({ mode: "closed" });
      const style = document.createElement("style");
      style.textContent =
        ".b{position:fixed;z-index:2147483647;right:16px;bottom:16px;display:flex;gap:10px;align-items:center;" +
        "padding:10px 14px;border-radius:16px;background:#1b1240;color:#ede9fe;border:1px solid #a78bfa;" +
        "box-shadow:0 0 22px #8b5cf666;font:600 13px system-ui,sans-serif}" +
        "button{all:unset;cursor:pointer;padding:6px 12px;border-radius:999px;background:#8b5cf6;color:#fff;font-weight:700}" +
        "button:hover{background:#a78bfa}";
      const box = document.createElement("div");
      box.className = "b";
      const txt = document.createElement("span");
      const btn = document.createElement("button");
      btn.textContent = "Aplicar y recargar";
      btn.addEventListener("click", () => drain(true));
      box.append(txt, btn);
      root.append(style, box);
      document.documentElement.append(host);
      banner = { host, txt };
    }
    banner.txt.textContent = text;
  }
  function hideBanner() {
    banner?.host.remove();
    banner = null;
  }

  /** Aplica la cola de operaciones. Si Chincheta está a la vista y el usuario no lo ha pedido, solo avisa. */
  async function drain(force) {
    if (applying || !alive()) return;
    let pendingOps = [];
    try {
      ({ pendingOps = [] } = await chrome.storage.local.get("pendingOps"));
    } catch {
      return stop();
    }
    if (!pendingOps.length) return hideBanner();
    if (document.hidden === false && !force) return showBanner(`✨ MagicLab: ${pendingOps.length} cambio(s) pendiente(s)`);

    applying = true;
    const st = loadLedger();
    const acked = [];
    let changed = false;
    let blocked = false;
    for (const op of pendingOps) {
      if (st.ops.includes(op.opId)) { acked.push(op.opId); continue; } // idempotente: ya aplicada antes
      try {
        applyOne(op, st);
        st.ops.push(op.opId);
        acked.push(op.opId);
        changed = true;
      } catch (e) {
        if (/Abre Chincheta una vez/.test(e.message)) { blocked = true; break; } // se reintentará
        console.warn("[MagicLab] operación descartada:", op.type, e.message);
        acked.push(op.opId);
      }
    }
    saveLedger(st);
    applying = false;
    if (blocked && !acked.length) return showBanner("✨ MagicLab: abre Chincheta una vez para actualizar su formato");
    await pushSnapshot(true); // primero los datos nuevos…
    await send({ type: "OPS_ACK", ids: acked }); // …y después se vacía la cola (sin parpadeos en el panel)
    hideBanner();
    if (changed) location.reload(); // al recargar, Chincheta lee los datos nuevos
  }

  /* ---------- Arranque ---------- */
  pushSnapshot(true);
  drain(true); // el panel puede haber dejado cambios mientras Chincheta estaba cerrada
  timer = setInterval(() => {
    if (!alive()) return stop();
    pushSnapshot();
  }, POLL_MS);

  window.addEventListener("storage", () => pushSnapshot());
  window.addEventListener("focus", () => pushSnapshot());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) drain(true); // oculta: recargar no molesta a nadie
    else pushSnapshot();
  });
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.pendingOps) drain(false);
    });
  } catch {
    /* contexto invalidado */
  }
})();
