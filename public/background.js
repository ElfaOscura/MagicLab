// MagicLab · service worker (Manifest V3)
// - Abre el panel en una ventana al pulsar el icono.
// - Es el ÚNICO escritor de `chinchetaData` y de la cola `pendingOps` (así no hay carreras).
importScripts("shared/ops.js");

const CHINCHETA_ORIGIN = "https://elfaoscura.github.io/";
const EXT_ORIGIN = chrome.runtime.getURL("");

chrome.action.onClicked.addListener(() => {
  chrome.windows.create({
    url: chrome.runtime.getURL("index.html?mode=window"),
    type: "normal",
    width: 1360,
    height: 860,
  });
});

// Cola secuencial: cada mensaje espera al anterior.
let chain = Promise.resolve();
const serial = (fn) => {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
};

async function updateBadge(data) {
  const alerts = (data?.items || []).filter((i) => i?.type === "alert");
  const urgent = alerts.filter((a) => MagicOps.urgencyOf(a) === "now").length;
  await chrome.action.setBadgeText({ text: urgent ? String(urgent) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#a855f7" });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const fromChincheta = !!sender.tab?.url?.startsWith(CHINCHETA_ORIGIN);
  const fromExtension = !!sender.url?.startsWith(EXT_ORIGIN);

  if (msg?.type === "CHINCHETA_SYNC" && fromChincheta && msg.payload?.data) {
    serial(async () => {
      await chrome.storage.local.set({ chinchetaData: msg.payload });
      await updateBadge(msg.payload.data);
    }).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String(e) }));
    return true; // respuesta asíncrona
  }

  if (msg?.type === "OP_ENQUEUE" && fromExtension && msg.op?.type) {
    serial(async () => {
      const { pendingOps = [] } = await chrome.storage.local.get("pendingOps");
      pendingOps.push({ ...msg.op, opId: msg.op.opId || MagicOps.uid(), at: Date.now() });
      await chrome.storage.local.set({ pendingOps: pendingOps.slice(-200) });
    }).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }

  if (msg?.type === "OPS_ACK" && fromChincheta && Array.isArray(msg.ids)) {
    serial(async () => {
      const { pendingOps = [] } = await chrome.storage.local.get("pendingOps");
      const done = new Set(msg.ids);
      await chrome.storage.local.set({ pendingOps: pendingOps.filter((o) => !done.has(o.opId)) });
    }).then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }

  if (msg?.type === "OPS_DISCARD" && fromExtension) {
    serial(() => chrome.storage.local.set({ pendingOps: [] })).then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
