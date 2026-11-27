// Utilidades DOM. Todo el texto entra por textContent (nunca innerHTML) y los estilos dinámicos
// se aplican por CSSOM (style.setProperty), que es compatible con una CSP sin 'unsafe-inline'.
import { LUCIDE_ICONS } from "./vendor/lucide-icons.js";
import { MagicOps } from "./ops.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export const $ = (sel, root = document) => root.querySelector(sel);

export function h(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k === "vars") for (const [n, val] of Object.entries(v)) node.style.setProperty(n, val);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (["value", "checked", "disabled", "selected"].includes(k)) node[k] = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

/** Icono Lucide como <svg> (dibuja con currentColor). */
export function icon(name, cls = "") {
  const nodes = LUCIDE_ICONS[name] || LUCIDE_ICONS.sparkles;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `ico ${cls}`.trim());
  for (const [tag, attrs] of nodes) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}
export const hasIcon = (name) => name in LUCIDE_ICONS;

/** Campo de formulario con etiqueta. */
export function field(labelText, control, hint) {
  const id = control.id || `f-${Math.random().toString(36).slice(2, 8)}`;
  if (!control.id && "id" in control) control.id = id;
  return h("div", { class: "field" }, h("label", { for: control.id || id, text: labelText }), control, hint && h("span", { class: "hint", text: hint }));
}

/**
 * Botón de dos pasos: el primer clic pide confirmación (sin usar confirm() nativo).
 * Con `label: ""` es un botón solo-icono: en lugar de cambiar el texto se marca con la clase `is-armed`.
 */
export function confirmButton({ label, confirmLabel = "¿Seguro?", cls = "btn btn-danger", iconName = "trash-2", onConfirm }) {
  const iconOnly = !label;
  let armed = 0;
  const text = iconOnly ? null : h("span", { text: label });
  const btn = h("button", { type: "button", class: cls }, icon(iconName), text);
  const reset = () => {
    armed = 0;
    btn.classList.remove("is-armed");
    if (text) text.textContent = label;
  };
  btn.addEventListener("click", () => {
    if (armed) {
      clearTimeout(armed);
      reset();
      return onConfirm();
    }
    btn.classList.add("is-armed");
    if (text) text.textContent = confirmLabel;
    armed = setTimeout(reset, 3000);
  });
  return btn;
}

export function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), 3200);
}

export const uid = () => MagicOps.uid();

const REL = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
export function relTime(ms) {
  const diff = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(diff);
  if (abs < 45) return "ahora mismo";
  if (abs < 3600) return REL.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return REL.format(Math.round(diff / 3600), "hour");
  return REL.format(Math.round(diff / 86400), "day");
}
