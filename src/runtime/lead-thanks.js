/* MV · página /obrigado/. Consome o marcador (uma vez) ANTES de qualquer coisa. Com marcador válido:
 * mostra a confirmação no idioma de origem (funciona sem analytics) e, só se analytics estiver
 * consentido neste momento, emite mv_lead_success uma única vez. Sem marcador (acesso direto,
 * reload, expirado, adulterado): texto neutro e nenhuma conversão. Sem backfill pós-consentimento. */
(function (w, d) {
  "use strict";
  var root = d.querySelector("[data-mv-thanks]");
  if (!root || w.__mvThanksDone) return;
  w.__mvThanksDone = true;
  var snap = w.MVLeadMarker ? w.MVLeadMarker.consume() : null;
  if (!snap) { if (w.MVUPD) w.MVUPD.clear(); return; }
  var zh = snap.lang === "zh-Hans";
  d.documentElement.lang = zh ? "zh-Hans" : "pt-BR";
  Array.prototype.forEach.call(root.querySelectorAll(".thanks-pt"), function (e) { e.hidden = zh; });
  Array.prototype.forEach.call(root.querySelectorAll(".thanks-zh"), function (e) { e.hidden = !zh; });
  Array.prototype.forEach.call(root.querySelectorAll("[data-thanks-ok]"), function (e) { e.hidden = false; });
  Array.prototype.forEach.call(root.querySelectorAll("[data-thanks-neutral]"), function (e) { e.hidden = true; });
  if (w.MVMeasure && w.MVConsent && w.MVConsent.allowed("analytics")) { if (!w.MVMeasure.leadSuccess(snap) && w.MVUPD) w.MVUPD.clear(); }
  else if (w.MVUPD) w.MVUPD.clear();
})(window, document);
