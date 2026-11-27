/* MagicLab · operaciones puras sobre los datos (notas, alertas, eventos, enlaces). Sin DOM. */

const STORAGE_KEY = "magiclab.data.v1";
const MAGIC_ITEM_ID = "magic-almacen";
const MAGIC_ITEM_TITLE = "✨ Almacén mágico";
const ALERT_WARM_MS = 6 * 3600e3; // transición inicial a amarillo
const ALERT_SOON_MS = 2 * 3600e3; // transición a naranja suave
const ALERT_NOW_MS = 20 * 60e3;   // naranja intenso + pulso activo
const ALERT_RING_MS = 10 * 60e3;  // cuánto tiempo "suena" una alerta tras su hora antes de reprogramarse

const pad = (n) => String(n).padStart(2, "0");
const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const str = (v, max = 5000) => (typeof v === "string" ? v.slice(0, max) : "");
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => {
  const [y, m, d] = String(k).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const todayKey = () => dateKey(new Date());
const isValidDate = (k) => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;

function cleanUrl(v) {
  if (typeof v !== "string") return "";
  let s = v.trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return "";
    s = "https://" + s;
  }
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}

/* ---------- Alertas ---------- */
function nextTrigger(a, from = Date.now()) {
  if (!a.time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)) return 0;
  const [hh, mm] = a.time.split(":").map(Number);
  const rep = a.repeat || {};
  if (rep.mode === "once") {
    if (!rep.date) return 0;
    const d = parseKey(rep.date);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm, 0, 0).getTime();
  }
  const days = rep.mode === "daily" ? [0, 1, 2, 3, 4, 5, 6] : Array.isArray(rep.days) ? rep.days : [];
  const base = new Date(from);
  for (let i = 0; i < 8; i++) {
    const c = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, hh, mm, 0, 0);
    if (c.getTime() > from && days.includes(c.getDay())) return c.getTime();
  }
  return 0;
}

/** 'ok' | 'warm' | 'soon' | 'now' | 'off' */
function urgencyOf(it, now = Date.now()) {
  if (it.enabled === false || it.done) return "off";
  if (it.fired) return "now";
  if (!it.next) return "ok";
  const left = it.next - now;
  if (left <= ALERT_NOW_MS) return "now";
  if (left <= ALERT_SOON_MS) return "soon";
  if (left <= ALERT_WARM_MS) return "warm";
  return "ok";
}

/**
 * Avanza las alertas cuya hora ya pasó (y llevan sonando ALERT_RING_MS):
 *  - "una vez" → se marca como cumplida (done).
 *  - repetitivas → se calcula la siguiente ocurrencia.
 * Devuelve true si algo cambió (para que quien llame persista los datos).
 */
function advanceAlerts(data, now = Date.now()) {
  let changed = false;
  for (const it of data.items || []) {
    if (!it || it.type !== "alert" || it.enabled === false || it.done) continue;
    if (!it.next) {
      const n = nextTrigger(it, now);
      if (n) { it.next = n; changed = true; }
      continue;
    }
    if (it.next + ALERT_RING_MS > now) continue;
    if (it.repeat?.mode === "once") {
      it.done = true;
      it.next = 0;
    } else {
      it.next = nextTrigger(it, now);
    }
    it.fired = false;
    changed = true;
  }
  return changed;
}

/* ---------- Eventos ---------- */
function birthdayKey(dateStr, year) {
  const md = dateStr.slice(5);
  const fixed = md === "02-29" && !isLeap(year) ? "02-28" : md;
  return `${String(year).padStart(4, "0")}-${fixed}`;
}
function occursOn(ev, key) {
  if (!ev?.date) return false;
  if (ev.type !== "birthday") return ev.date === key;
  return birthdayKey(ev.date, Number(key.slice(0, 4))) === key;
}
function nextOccurrence(ev, fromKey = todayKey()) {
  if (!ev?.date) return null;
  if (ev.type !== "birthday") return ev.date >= fromKey ? ev.date : null;
  const y = Number(fromKey.slice(0, 4));
  const k = birthdayKey(ev.date, y);
  return k >= fromKey ? k : birthdayKey(ev.date, y + 1);
}

/* ---------- Datos ---------- */
const blank = () => ({ layout: 2, items: [], events: [], settings: { sound: true, dockId: "", dockW: 24 } });
const findItem = (data, id) => data.items.find((i) => i && i.id === id);
const topZ = (data) => data.items.reduce((m, i) => Math.max(m, Number(i?.z) || 1), 1);
const place = (data, base) => ({
  x: +(0.04 + Math.random() * 0.55).toFixed(3),
  y: +(0.08 + Math.random() * 0.5).toFixed(3),
  w: 11.5,
  rot: +(Math.random() * 6 - 3).toFixed(1),
  z: topZ(data) + 1,
  pin: Math.floor(Math.random() * 4),
  ...base,
});

function ensureShape(data) {
  if (!data || typeof data !== "object") return blank();
  if (!Array.isArray(data.items)) data.items = [];
  if (!Array.isArray(data.events)) data.events = [];
  if (!data.settings || typeof data.settings !== "object") data.settings = blank().settings;
  return data;
}

function magicItem(data, itemId) {
  const id = itemId || MAGIC_ITEM_ID;
  let it = findItem(data, id);
  if (!it && id === MAGIC_ITEM_ID) {
    it = place(data, { id, type: "links", title: MAGIC_ITEM_TITLE, links: [] });
    data.items.push(it);
  }
  return it && it.type === "links" ? it : findItem(data, MAGIC_ITEM_ID) || magicItem(data, MAGIC_ITEM_ID);
}

function apply(data, op) {
  if (!op || typeof op !== "object") return false;
  switch (op.type) {
    case "note.add": {
      if (findItem(data, op.id)) return false;
      const base = { id: op.id || uid(), title: str(op.title, 120) };
      if (op.kind === "tasks") {
        const list = (Array.isArray(op.tasks) ? op.tasks : [])
          .map((t) => (typeof t === "string" ? { id: uid(), text: str(t, 300).trim(), done: false } : { id: t.id || uid(), text: str(t.text, 300).trim(), done: !!t.done }))
          .filter((t) => t.text)
          .slice(0, 300);
        data.items.push(place(data, { ...base, type: "tasks", tasks: list }));
      } else {
        data.items.push(place(data, { ...base, type: "note", body: str(op.body, 20000) }));
      }
      return true;
    }
    case "note.update": {
      const it = findItem(data, op.id);
      if (!it || it.type === "alert") return false;
      if ("title" in op) it.title = str(op.title, 120);
      if ("body" in op && it.type === "note") it.body = str(op.body, 20000);
      if (Array.isArray(op.tasks) && it.type === "tasks") {
        it.tasks = op.tasks
          .map((t) => ({ id: t.id || uid(), text: str(t.text, 300).trim(), done: !!t.done }))
          .filter((t) => t.text);
      }
      return true;
    }
    case "note.convert": {
      const it = findItem(data, op.id);
      if (!it || (it.type !== "note" && it.type !== "tasks")) return false;
      if (op.to === "tasks" && it.type === "note") {
        const lines = str(it.body, 20000).split("\n").map((s) => s.trim()).filter(Boolean);
        it.type = "tasks";
        it.tasks = lines.map((text) => ({ id: uid(), text: text.slice(0, 300), done: false }));
        delete it.body;
        return true;
      }
      if (op.to === "note" && it.type === "tasks") {
        it.type = "note";
        it.body = (it.tasks || []).map((t) => t.text).join("\n");
        delete it.tasks;
        return true;
      }
      return false;
    }
    case "item.delete": {
      const n = data.items.length;
      data.items = data.items.filter((i) => i && i.id !== op.id);
      if (data.settings.dockId === op.id) data.settings.dockId = "";
      return data.items.length !== n;
    }
    case "note.pin": {
      const it = op.id ? findItem(data, op.id) : null;
      if (op.id && (!it || it.type === "alert")) return false;
      data.settings.dockId = op.id || "";
      return true;
    }
    case "task.toggle": {
      const it = findItem(data, op.id);
      const task = it?.tasks?.find((x) => x.id === op.taskId);
      if (!task) return false;
      task.done = typeof op.done === "boolean" ? op.done : !task.done;
      return true;
    }
    case "task.add": {
      const it = findItem(data, op.id);
      const text = str(op.text, 300).trim();
      if (!it || it.type !== "tasks" || !text || it.tasks.some((x) => x.id === op.taskId)) return false;
      it.tasks.push({ id: op.taskId || uid(), text, done: false });
      return true;
    }
    case "task.clearDone": {
      const it = findItem(data, op.id);
      if (!it || it.type !== "tasks") return false;
      const before = it.tasks.length;
      it.tasks = it.tasks.filter((t) => !t.done);
      return it.tasks.length !== before;
    }
    case "alert.add": {
      if (findItem(data, op.id)) return false;
      const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(op.time) ? op.time : "08:00";
      let mode = ["once", "daily", "days"].includes(op.repeat?.mode) ? op.repeat.mode : "daily";
      const days = Array.isArray(op.repeat?.days)
        ? [...new Set(op.repeat.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
        : [];
      if (mode === "days" && !days.length) mode = "daily";
      const date = isValidDate(op.repeat?.date) ? op.repeat.date : "";
      if (mode === "once" && !date) mode = "daily";
      const it = place(data, {
        id: op.id || uid(), type: "alert", title: str(op.title, 120), body: str(op.body, 2000), time,
        repeat: { mode, days, date }, enabled: true, done: false, fired: false, snoozed: false, next: 0,
      });
      it.next = nextTrigger(it);
      if (mode === "once" && it.next <= Date.now()) return false;
      data.items.push(it);
      return true;
    }
    case "alert.update": {
      const it = findItem(data, op.id);
      if (!it || it.type !== "alert") return false;
      if ("title" in op) it.title = str(op.title, 120);
      if ("body" in op) it.body = str(op.body, 2000);
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(op.time)) it.time = op.time;
      if (op.repeat && typeof op.repeat === "object") {
        let mode = ["once", "daily", "days"].includes(op.repeat.mode) ? op.repeat.mode : "daily";
        const days = Array.isArray(op.repeat.days)
          ? [...new Set(op.repeat.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
          : [];
        if (mode === "days" && !days.length) mode = "daily";
        const date = isValidDate(op.repeat.date) ? op.repeat.date : "";
        if (mode === "once" && !date) mode = "daily";
        it.repeat = { mode, days, date };
      }
      it.fired = false;
      it.done = false;
      it.next = it.enabled !== false ? nextTrigger(it) : 0;
      return true;
    }
    case "alert.toggle": {
      const it = findItem(data, op.id);
      if (!it || it.type !== "alert") return false;
      const enabled = typeof op.enabled === "boolean" ? op.enabled : it.enabled === false;
      it.enabled = enabled;
      it.fired = false;
      it.snoozed = false;
      it.done = false;
      it.next = enabled ? nextTrigger(it) : 0;
      return true;
    }
    case "event.add": {
      if (data.events.some((e) => e.id === op.id)) return false;
      const title = str(op.title, 120).trim();
      if (!title || !isValidDate(op.date)) return false;
      data.events.push({
        id: op.id || uid(), date: op.date, title, text: str(op.text, 5000),
        type: op.kind === "birthday" ? "birthday" : "event", created: op.at || Date.now(),
      });
      return true;
    }
    case "event.delete": {
      const n = data.events.length;
      data.events = data.events.filter((e) => e.id !== op.id);
      return data.events.length !== n;
    }
    case "link.add": {
      const url = cleanUrl(op.url);
      if (!url) return false;
      if (data.items.some((i) => i?.type === "links" && i.links?.some((l) => l.id === op.id))) return false;
      const box = magicItem(data, op.itemId);
      box.links.push({ id: op.id || uid(), label: str(op.label, 120), title: str(op.title, 160), url });
      return true;
    }
    case "links.bulkAdd": {
      const list = Array.isArray(op.links) ? op.links : [];
      if (!list.length) return false;
      const box = magicItem(data, op.itemId);
      const existingUrls = new Set(box.links.map((l) => l.url));
      let added = 0;
      for (const item of list) {
        const url = cleanUrl(item.url);
        if (!url || existingUrls.has(url)) continue;
        existingUrls.add(url);
        box.links.push({ id: item.id || uid(), label: str(item.label, 120), title: str(item.title, 160), url });
        added++;
      }
      return added > 0;
    }
    case "link.update": {
      for (const it of data.items) {
        const l = it?.type === "links" && it.links?.find((x) => x.id === op.id);
        if (!l) continue;
        if ("label" in op) l.label = str(op.label, 120);
        if ("title" in op) l.title = str(op.title, 160);
        if ("url" in op) {
          const url = cleanUrl(op.url);
          if (url) l.url = url;
        }
        return true;
      }
      return false;
    }
    case "link.delete": {
      for (const it of data.items) {
        if (it?.type !== "links" || !it.links?.some((x) => x.id === op.id)) continue;
        it.links = it.links.filter((x) => x.id !== op.id);
        return true;
      }
      return false;
    }
    default:
      return false;
  }
}

function applyAll(data, ops) {
  const d = ensureShape(data);
  let changed = false;
  for (const op of ops || []) changed = apply(d, op) || changed;
  return { data: d, changed };
}

export const MagicOps = {
  STORAGE_KEY, MAGIC_ITEM_ID, MAGIC_ITEM_TITLE, ALERT_WARM_MS, ALERT_SOON_MS, ALERT_NOW_MS, ALERT_RING_MS,
  uid, cleanUrl, nextTrigger, urgencyOf, advanceAlerts, occursOn, nextOccurrence, birthdayKey,
  dateKey, parseKey, todayKey, isValidDate, blank, ensureShape, apply, applyAll,
};
