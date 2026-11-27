import { $, h, icon } from "./dom.js";

let current = null;

/** Abre el <dialog> único con una tarjeta de cristal. Devuelve { close }. */
export function openModal({ title, iconName = "sparkles", body, footer, wide = false }) {
  const dlg = $("#modal");
  const tip = $("#tip");
  if (tip) tip.hidden = true;
  if (dlg.open) dlg.close();
  dlg.className = `modal${wide ? " wide" : ""}`;
  const close = () => dlg.open && dlg.close();
  const card = h(
    "div",
    { class: "modal-card glass" },
    h(
      "div",
      { class: "modal-head" },
      h("h2", {}, icon(iconName), h("span", { text: title })),
      h("button", { type: "button", class: "icon-btn", "aria-label": "Cerrar", onclick: close }, icon("x"))
    ),
    h("div", { class: "modal-body" }, body),
    footer && h("div", { class: "modal-foot" }, footer)
  );
  dlg.replaceChildren(card);
  if (!current) {
    // clic en el fondo oscuro cierra el modal
    dlg.addEventListener("click", (e) => e.target === dlg && dlg.close());
    // El evento "close" llega de forma asíncrona: si ya se abrió otro modal, no hay que vaciarlo.
    dlg.addEventListener("close", () => {
      if (!dlg.open) dlg.replaceChildren();
    });
    current = true;
  }
  dlg.showModal();
  const first = card.querySelector("input:not([type=radio]):not([type=checkbox]), textarea");
  first?.focus();
  return { close };
}
