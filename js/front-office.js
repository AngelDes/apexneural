import { createSessionPartner } from "./session-partner.js";

function $(id) {
  return document.getElementById(id);
}

const partner = createSessionPartner($);

partner.init().catch((err) => {
  const el = $("load-error");
  el.hidden = false;
  el.textContent = err.message;
});
