// Estado persistente en localStorage para MagicLab (vista independiente)
import { MagicOps as Ops } from "./ops.js";

const KEYS = {
  DATA: "magiclab.data.v1",
  META: "magiclab.meta.v1",
  CATS: "magiclab.categories.v1",
  PREFS: "magiclab.prefs.v1",
};

const DEFAULT_PREFS = {
  particles: true,
  searchEngine: "ecosia",
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.warn(`[MagicLab] Error leyendo ${key}:`, e);
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[MagicLab] Error guardando ${key}:`, e);
  }
}

const blankData = () => Ops.blank();

export const state = {
  data: blankData(),
  meta: {},
  categories: [],
  prefs: { ...DEFAULT_PREFS },
  view: { notes: [], alerts: [], events: [], links: [], categories: [], dockId: "" },
};

const subs = new Set();
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach((fn) => fn(state.view, state));

function rebuild() {
  const base = structuredClone(state.data || blankData());
  base.items = (base.items || []).filter(Boolean);
  base.events = (base.events || []).filter(Boolean);
  base.settings = base.settings || { dockId: "" };

  const dockId = base.settings.dockId || "";

  for (const it of base.items) {
    if (it.type === "alert" && it.enabled !== false && !it.done && !it.fired && !it.next) {
      it.next = Ops.nextTrigger(it);
    }
    // Sincroniza estado de nota fijada para que el modal y la tarjeta coincidan siempre
    it.pinned = it.id === dockId;
  }

  const links = [];
  for (const it of base.items) {
    if (it.type !== "links") continue;
    for (const l of it.links || []) {
      links.push({ ...l, itemId: it.id, itemTitle: it.title || "" });
    }
  }

  const magicId = Ops.MAGIC_ITEM_ID;
  const notes = base.items
    .filter((i) => i.type !== "alert" && i.id !== magicId)
    .sort((a, b) => Number(b.id === dockId) - Number(a.id === dockId) || (b.z || 0) - (a.z || 0));

  const alerts = base.items.filter((i) => i.type === "alert");

  state.view = {
    notes,
    alerts,
    events: base.events,
    links,
    categories: state.categories,
    dockId,
  };
}

function refresh() {
  rebuild();
  emit();
}

export function init() {
  const savedData = readJSON(KEYS.DATA, null);
  state.data = Ops.ensureShape(savedData && typeof savedData === "object" ? savedData : blankData());
  if (Ops.advanceAlerts(state.data)) writeJSON(KEYS.DATA, state.data); // alertas que vencieron con la página cerrada
  state.meta = readJSON(KEYS.META, {});
  state.categories = readJSON(KEYS.CATS, []);
  state.prefs = { ...DEFAULT_PREFS, ...readJSON(KEYS.PREFS, {}) };

  // Sincronización entre múltiples pestañas abiertas de MagicLab
  window.addEventListener("storage", (e) => {
    if (e.key === KEYS.DATA) state.data = Ops.ensureShape(readJSON(KEYS.DATA, blankData()));
    else if (e.key === KEYS.META) state.meta = readJSON(KEYS.META, {});
    else if (e.key === KEYS.CATS) state.categories = readJSON(KEYS.CATS, []);
    else if (e.key === KEYS.PREFS) state.prefs = { ...DEFAULT_PREFS, ...readJSON(KEYS.PREFS, {}) };
    else return;
    refresh();
  });

  refresh();
}

function persistData() {
  writeJSON(KEYS.DATA, state.data);
}

/** Aplica varias operaciones y persiste/redibuja UNA sola vez (importaciones y borrados masivos). */
export function enqueueMany(ops) {
  const list = (ops || []).filter(Boolean).map((op) => ({ ...op, opId: Ops.uid(), at: Date.now() }));
  if (!list.length) return;
  const res = Ops.applyAll(structuredClone(state.data), list);
  state.data = res.data;
  persistData();
  refresh();
}

/** Aplica una operación sobre el estado local y lo persiste inmediatamente en localStorage. */
export function enqueue(op) {
  enqueueMany([op]);
}

/** Reprograma / cumple las alertas cuya hora ya pasó. Se llama cada segundo desde main.js. */
export function tickAlerts() {
  const draft = structuredClone(state.data);
  if (!Ops.advanceAlerts(draft)) return;
  state.data = draft;
  persistData();
  refresh();
}

export function setMeta(id, patch) {
  state.meta = { ...state.meta, [id]: { ...(state.meta[id] || {}), ...patch } };
  writeJSON(KEYS.META, state.meta);
  refresh();
}

export function setMetaMany(patches) {
  const next = { ...state.meta };
  for (const [id, patch] of Object.entries(patches || {})) next[id] = { ...(next[id] || {}), ...patch };
  state.meta = next;
  writeJSON(KEYS.META, state.meta);
  refresh();
}

export function dropMeta(id) {
  dropMetaMany([id]);
}

export function dropMetaMany(ids) {
  const next = { ...state.meta };
  for (const id of ids || []) delete next[id];
  state.meta = next;
  writeJSON(KEYS.META, state.meta);
  refresh();
}

export function setCategories(nextCategories) {
  state.categories = Array.isArray(nextCategories) ? nextCategories : [];
  writeJSON(KEYS.CATS, state.categories);
  refresh();
}

export function setPrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  writeJSON(KEYS.PREFS, state.prefs);
  emit();
}

export function exportBackup() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state.data,
    meta: state.meta,
    categories: state.categories,
    prefs: state.prefs,
  };
}

export function importBackup(payload) {
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(payload) || !isObj(payload.data) || !Array.isArray(payload.data.items)) return false;
  state.data = Ops.ensureShape(payload.data);
  state.meta = isObj(payload.meta) ? payload.meta : {};
  state.categories = Array.isArray(payload.categories) ? payload.categories : [];
  state.prefs = { ...DEFAULT_PREFS, ...(isObj(payload.prefs) ? payload.prefs : {}) };
  persistData();
  writeJSON(KEYS.META, state.meta);
  writeJSON(KEYS.CATS, state.categories);
  writeJSON(KEYS.PREFS, state.prefs);
  refresh();
  return true;
}
