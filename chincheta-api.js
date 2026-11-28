/* ============================================================
   Chincheta API v1
   Lee y escribe los datos de Chincheta desde OTRO proyecto que viva
   en el mismo origen (p. ej. elfaoscura.github.io/OtroProyecto/).

   Uso (en el otro proyecto):
     <script src="/Chincheta/js/api/chincheta-api.js"></script>
     ChinchetaAPI.addNote({ title: 'Comprar pan', body: '2 barras' });

   Es independiente del resto de la app (no necesita nada más) y trabaja
   directamente sobre localStorage ('chincheta:datos:v1'). Si Chincheta está
   abierta en otra pestaña, se actualiza sola al recibir los cambios.
   Documentación completa: docs/API.md
   ============================================================ */
(function (root) {
  'use strict';

  const API_VERSION = 1;
  const STORAGE_KEY = 'chincheta:datos:v1'; // = STORAGE_KEY de js/core/config.js
  const LAYOUT = 2;                          // = LAYOUT_VERSION de js/core/config.js
  const NOTE_W = 11.5;
  const CREATABLE = ['note', 'tasks', 'links', 'alert']; // los dibujos e imágenes subidas viven en IndexedDB: no se crean ni borran desde aquí

  /* ---------- utilidades ---------- */
  const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const uid = () => (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  const fail = (msg) => { throw new Error('[ChinchetaAPI] ' + msg); };

  function cleanUrl(v) {
    if (typeof v !== 'string') return '';
    let s = v.trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) {
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return '';
      s = 'https://' + s;
    }
    try { const u = new URL(s); return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : ''; } catch (e) { return ''; }
  }
  function isDateKey(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const [y, m, d] = v.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }
  const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

  /* ---------- almacenamiento ---------- */
  function read() {
    let raw = null;
    try { raw = root.localStorage.getItem(STORAGE_KEY); } catch (e) { fail('localStorage no está disponible'); }
    if (!raw) return { layout: LAYOUT, items: [], events: [], settings: { sound: true, dockId: '' } };
    let data;
    try { data = JSON.parse(raw); } catch (e) { fail('Los datos guardados están dañados'); }
    if (!data || typeof data !== 'object') fail('Los datos guardados no son válidos');
    if (!Array.isArray(data.items)) data.items = [];
    if (!Array.isArray(data.events)) data.events = [];
    if (!data.settings || typeof data.settings !== 'object') data.settings = { sound: true, dockId: '' };
    if (data.items.length && data.layout !== LAYOUT) fail('Abre Chincheta una vez para actualizar el formato de tus datos');
    data.layout = LAYOUT;
    return data;
  }
  function write(data) {
    try { root.localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) { fail('No se pudo guardar (¿almacenamiento lleno?)'); }
  }
  /** Lee los datos, aplica el cambio y los guarda, todo seguido. */
  function mutate(fn) { const data = read(); const out = fn(data); write(data); return out; }

  /* ---------- alertas (misma lógica que js/features/alerts.js) ---------- */
  function nextTrigger(a, from) {
    from = from || Date.now();
    const [hh, mm] = a.time.split(':').map(Number);
    if (a.repeat.mode === 'once') {
      if (!a.repeat.date) return 0;
      const [y, m, d] = a.repeat.date.split('-').map(Number);
      return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
    }
    const days = a.repeat.mode === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : a.repeat.days;
    const base = new Date(from);
    for (let i = 0; i < 8; i++) {
      const c = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, hh, mm, 0, 0);
      if (c.getTime() > from && days.indexOf(c.getDay()) !== -1) return c.getTime();
    }
    return 0;
  }
  /** repeat: 'once' (con date) | 'daily' | 'days' (con days: 0=domingo … 6=sábado) */
  function alertSchedule(o, prev) {
    const time = o.time !== undefined ? o.time : prev && prev.time;
    if (!isTime(time)) fail("'time' debe tener el formato HH:MM (24 h)");
    const mode = o.repeat !== undefined ? o.repeat : prev ? prev.repeat.mode : 'daily';
    if (['once', 'daily', 'days'].indexOf(mode) === -1) fail("'repeat' debe ser 'once', 'daily' o 'days'");
    let date = '', days = [];
    if (mode === 'once') {
      date = o.date !== undefined ? o.date : prev && prev.repeat.date;
      if (!isDateKey(date)) fail("'date' (AAAA-MM-DD) es obligatorio con repeat: 'once'");
    }
    if (mode === 'days') {
      const src = o.days !== undefined ? o.days : prev && prev.repeat.days;
      days = Array.isArray(src) ? Array.from(new Set(src.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort() : [];
      if (!days.length) fail("'days' necesita al menos un día (0=domingo … 6=sábado) con repeat: 'days'");
    }
    const sched = { time, repeat: { mode, days, date } };
    if (mode === 'once' && nextTrigger(sched) <= Date.now()) fail('La fecha y hora de la alerta ya pasaron');
    return sched;
  }
  function scheduleAlert(it) {
    it.fired = false; it.snoozed = false; it.done = false;
    it.next = it.enabled ? nextTrigger(it) : 0;
  }

  /* ---------- crear notas ---------- */
  /** Busca un hueco razonable en el tablero (posición como fracción 0–1). */
  function slot(items) {
    let best = { x: 0.06, y: 0.1 }, bestD = -1;
    for (let i = 0; i < 14; i++) {
      const c = { x: 0.04 + Math.random() * 0.66, y: 0.06 + Math.random() * 0.55 };
      const d = items.reduce((m, it) => Math.min(m, Math.hypot(it.x - c.x, it.y - c.y)), 9);
      if (d > bestD) { best = c; bestD = d; }
    }
    return best;
  }
  function baseItem(data, type, o) {
    const { x, y } = slot(data.items);
    return {
      id: uid(), type, title: str(o.title, 120), x, y, w: NOTE_W,
      rot: Math.round((Math.random() * 6 - 3) * 10) / 10,
      z: data.items.reduce((m, i) => Math.max(m, Number(i.z) || 1), 1) + 1,
      pin: Math.floor(Math.random() * 4), imageUrl: cleanUrl(o.imageUrl),
    };
  }
  const taskList = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 300).map((t) =>
    typeof t === 'string' ? { id: uid(), text: str(t, 300), done: false }
      : { id: str(t && t.id, 80) || uid(), text: str(t && t.text, 300), done: !!(t && t.done) });
  const linkList = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 300).map((l) => {
    const o = typeof l === 'string' ? { url: l } : l || {};
    return { id: str(o.id, 80) || uid(), label: str(o.label, 120), title: str(o.title, 160), url: cleanUrl(o.url) };
  }).filter((l) => l.url);

  function create(type, o, fill) {
    o = o || {};
    return mutate((data) => {
      const it = baseItem(data, type, o);
      fill(it, data);
      data.items.push(it);
      return clone(it);
    });
  }

  /* ---------- API pública ---------- */
  const api = {
    version: API_VERSION,

    /* Lectura */
    getAll() { const d = read(); return clone({ items: d.items, events: d.events }); },
    /** type: 'note' | 'tasks' | 'links' | 'image' | 'draw' | 'alert' (opcional) */
    getItems(type) { return clone(read().items.filter((i) => !type || i.type === type)); },
    getItem(id) { const it = read().items.find((i) => i.id === id); return it ? clone(it) : null; },
    getAlerts() { return this.getItems('alert'); },
    /** range: { from: 'AAAA-MM-DD', to: 'AAAA-MM-DD' } (opcional). Los cumpleaños se guardan con su fecha original y se repiten cada año. */
    getEvents(range) {
      range = range || {};
      return clone(read().events.filter((e) => (!range.from || e.date >= range.from) && (!range.to || e.date <= range.to)));
    },

    /* Notas */
    addNote(o) { return create('note', o, (it) => { it.body = str(o && o.body, 20000); }); },
    addTasks(o) { return create('tasks', o, (it) => { it.tasks = taskList(o && o.tasks); }); },
    addLinks(o) { return create('links', o, (it) => { it.links = linkList(o && o.links); }); },
    /** Cambia campos de una nota/lista/alerta existente. Campos permitidos según el tipo (ver docs/API.md). */
    updateItem(id, patch) {
      patch = patch || {};
      return mutate((data) => {
        const it = data.items.find((i) => i.id === id);
        if (!it) fail('No existe ningún elemento con id ' + id);
        if (CREATABLE.indexOf(it.type) === -1) fail("No se pueden modificar elementos de tipo '" + it.type + "' desde la API");
        if (patch.title !== undefined) it.title = str(patch.title, 120);
        if (patch.imageUrl !== undefined) it.imageUrl = cleanUrl(patch.imageUrl);
        if (it.type === 'note' && patch.body !== undefined) it.body = str(patch.body, 20000);
        if (it.type === 'tasks' && patch.tasks !== undefined) it.tasks = taskList(patch.tasks);
        if (it.type === 'links' && patch.links !== undefined) it.links = linkList(patch.links);
        if (it.type === 'alert') {
          if (patch.body !== undefined) it.body = str(patch.body, 2000);
          if (patch.enabled !== undefined) it.enabled = !!patch.enabled;
          Object.assign(it, alertSchedule(patch, it));
          scheduleAlert(it);
        }
        return clone(it);
      });
    },
    removeItem(id) {
      return mutate((data) => {
        const it = data.items.find((i) => i.id === id);
        if (!it) return false;
        if (CREATABLE.indexOf(it.type) === -1) fail("No se pueden borrar elementos de tipo '" + it.type + "' desde la API (sus imágenes están en IndexedDB)");
        data.items = data.items.filter((i) => i.id !== id);
        if (data.settings.dockId === id) data.settings.dockId = '';
        return true;
      });
    },
    /** Añade una tarea a una lista de tareas existente. */
    addTask(listId, text) {
      return mutate((data) => {
        const it = data.items.find((i) => i.id === listId && i.type === 'tasks');
        if (!it) fail('No existe ninguna lista de tareas con id ' + listId);
        if (!Array.isArray(it.tasks)) it.tasks = [];
        const task = { id: uid(), text: str(text, 300), done: false };
        it.tasks.push(task);
        return clone(task);
      });
    },
    setTaskDone(listId, taskId, done) {
      return mutate((data) => {
        const it = data.items.find((i) => i.id === listId && i.type === 'tasks');
        const task = it && it.tasks.find((t) => t.id === taskId);
        if (!task) fail('No existe esa tarea');
        task.done = done !== false;
        return clone(task);
      });
    },

    /* Alertas: { title, body, time: 'HH:MM', repeat: 'once'|'daily'|'days', date: 'AAAA-MM-DD', days: [0..6] } */
    addAlert(o) {
      o = o || {};
      if (!str(o.title, 120).trim()) fail("'title' es obligatorio");
      return create('alert', o, (it) => {
        Object.assign(it, { body: str(o.body, 2000) }, alertSchedule(o, null), { enabled: o.enabled !== false, done: false, fired: false, snoozed: false, next: 0 });
        scheduleAlert(it);
      });
    },

    /* Eventos del calendario: { date: 'AAAA-MM-DD', title, text, type: 'event' | 'birthday' } */
    addEvent(o) {
      o = o || {};
      if (!isDateKey(o.date)) fail("'date' debe ser AAAA-MM-DD");
      const title = str(o.title, 120).trim();
      if (!title) fail("'title' es obligatorio");
      return mutate((data) => {
        const ev = { id: uid(), date: o.date, title, text: str(o.text, 5000), type: o.type === 'birthday' ? 'birthday' : 'event', created: Date.now() };
        data.events.push(ev);
        return clone(ev);
      });
    },
    updateEvent(id, patch) {
      patch = patch || {};
      return mutate((data) => {
        const ev = data.events.find((e) => e.id === id);
        if (!ev) fail('No existe ningún evento con id ' + id);
        if (patch.date !== undefined) { if (!isDateKey(patch.date)) fail("'date' debe ser AAAA-MM-DD"); ev.date = patch.date; }
        if (patch.title !== undefined) { const t = str(patch.title, 120).trim(); if (!t) fail("'title' no puede quedar vacío"); ev.title = t; }
        if (patch.text !== undefined) ev.text = str(patch.text, 5000);
        if (patch.type !== undefined) ev.type = patch.type === 'birthday' ? 'birthday' : 'event';
        return clone(ev);
      });
    },
    removeEvent(id) {
      return mutate((data) => {
        const n = data.events.length;
        data.events = data.events.filter((e) => e.id !== id);
        return data.events.length < n;
      });
    },

    /** Avisa cuando OTRA pestaña (p. ej. Chincheta) cambia los datos. Devuelve una función para dejar de escuchar. */
    onChange(cb) {
      const fn = (e) => { if (e.key === STORAGE_KEY || e.key === null) cb(); };
      root.addEventListener('storage', fn);
      return () => root.removeEventListener('storage', fn);
    },
  };

  root.ChinchetaAPI = Object.freeze(api);
})(typeof window !== 'undefined' ? window : globalThis);
