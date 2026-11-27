import { $, h, icon } from "./dom.js";

const tip = () => $("#tip");

/** Muestra la tarjeta flotante `build()` junto al elemento, dentro de la ventana. */
export function attachTip(el, build, rarityClass = "") {
  const show = () => {
    const t = tip();
    t.className = `tip ${rarityClass}`;
    t.replaceChildren(build());
    t.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = t.offsetWidth, th = t.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2;
    x = Math.max(10, Math.min(x, window.innerWidth - tw - 10));
    let y = r.top - th - 12;
    if (y < 10) y = Math.min(r.bottom + 12, window.innerHeight - th - 10);
    t.style.left = `${x}px`;
    t.style.top = `${y}px`;
  };
  const hide = () => (tip().hidden = true);
  el.addEventListener("click", hide);
  el.addEventListener("pointerenter", show);
  el.addEventListener("pointerleave", hide);
  // Solo con foco de teclado: al cerrar un modal el foco vuelve al botón y no debe reaparecer la tarjeta.
  el.addEventListener("focusin", () => el.matches(":focus-visible") && show());
  el.addEventListener("focusout", hide);
}
export { h, icon };
