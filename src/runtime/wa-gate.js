/* MV · WA-GATE: nenhuma saída para o WhatsApp abre antes de um cadastro confirmado (Form 49, ACK semântico).
 * Reusa o adaptador Form49, o telefone RESF, o marcador S04-C e o consentimento/UPD já existentes.
 * O motivo escolhido compõe a mensagem do WhatsApp e, desde a Rev. 5 do contrato, vai ao CRM como intent_type. Um POST por tentativa, sem reenvio automático.
 * Fluxo: modal -> ACK válido -> marcador + handoff -> /obrigado/ (conversão uma vez, conforme consentimento)
 * -> WhatsApp abre uma vez (aba nova; se o navegador bloquear, a mesma aba) + botão "Abrir WhatsApp". */
(function (w, d) {
  "use strict";
  var C = w.MV_CONFIG || {};
  // Na /obrigado/ (build em pt) o idioma do lead confirmado escolhe o conjunto zh: textos, mensagens, país padrão e template.
  function alt() { return d.documentElement.lang === "zh-Hans" && !!C.waGateAlt; }
  function g() { return alt() ? C.waGateAlt : (C.waGate || {}); }
  function m() { return (alt() ? C.formAlt && C.formAlt.msgs : C.form && C.form.msgs) || {}; }
  var KEY = "mv.wa.handoff.v1", TTL = 10 * 60 * 1000, THANKS = "/obrigado/", FLUSH_MS = 1500;
  var WA_RE = /^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//;
  var modal = null, opener = null, sending = false, locked = false, hidden = [];

  function store() { try { return w.sessionStorage || null; } catch (e) { return null; } }
  function say(t, cls) { var m = modal && modal.querySelector("[data-wag-msg]"); if (m) { m.textContent = t || ""; m.className = "form-msg " + (cls || ""); } }
  function zh() { return d.documentElement.lang === "zh-Hans"; }

  /* ---------- 1. Neutralização: nenhum link direto utilizável antes da confirmação ---------- */
  function neutralize(a) {
    var h = a.getAttribute("href");
    if (WA_RE.test(String(h || ""))) { a.setAttribute("data-mv-wa-href", h); a.setAttribute("href", "#whatsapp"); }
    if (a.hasAttribute("data-mv-wa-href")) {
      a.setAttribute("data-mv-wa-gate", "1"); a.setAttribute("aria-haspopup", "dialog"); a.removeAttribute("target");
    }
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches("a[href]")) neutralize(root);
    Array.prototype.forEach.call(root.querySelectorAll("a[href]"), neutralize);
  }
  scan(d);
  try {
    new MutationObserver(function (list) {
      list.forEach(function (r) {
        if (r.type === "attributes") neutralize(r.target);
        else Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) scan(n); });
      });
    }).observe(d.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["href"] });
  } catch (e) {}
  d.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[data-mv-wa-gate]") : null;
    if (!a) return;
    e.preventDefault();
    openModal(a);
  }, true);

  /* ---------- 2. Modal ---------- */
  // Nome legível de onde a pessoa clicou: o empreendimento ou o título curto da página (data-page).
  function pageName(a) {
    var p = a && a.getAttribute("data-project");
    return p && p !== "hub" ? p : (a && a.getAttribute("data-page")) || "MoreVibra";
  }
  function slugOf(name) {
    var P = w.MVForm49 && w.MVForm49.contract && w.MVForm49.contract.projects;
    if (!P || !name) return "";
    for (var k in P) if (Object.prototype.hasOwnProperty.call(P, k) && P[k] === name) return k;
    return "";
  }
  function lockBackground() {
    hidden = [];
    Array.prototype.forEach.call(d.body.children, function (n) {
      if (n === modal || n.nodeName === "SCRIPT" || n.nodeName === "TEMPLATE" || n.hasAttribute("data-mv-consent")) return;
      hidden.push([n, n.hasAttribute("inert")]); n.setAttribute("inert", "");
    });
    d.documentElement.classList.add("mv-wag-open");
  }
  function unlockBackground() {
    hidden.forEach(function (x) { if (!x[1]) x[0].removeAttribute("inert"); });
    hidden = []; d.documentElement.classList.remove("mv-wag-open");
  }
  function closeModal() {
    if (!modal) return;
    unlockBackground();
    d.removeEventListener("keydown", onKey, true);
    modal.parentNode.removeChild(modal); modal = null;
    var o = opener; opener = null;
    try { if (o && o.focus && d.contains(o)) o.focus(); } catch (e) {}
  }
  function onKey(e) {
    if (!modal) return;
    if (e.key === "Escape") { e.preventDefault(); if (!sending) closeModal(); return; }
    if (e.key !== "Tab") return;
    var f = Array.prototype.filter.call(modal.querySelectorAll("button, input, select, a[href]"), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null && x.getAttribute("tabindex") !== "-1"; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function openModal(a) {
    if (modal) return;
    locked = false; sending = false;
    var tpl = d.getElementById(alt() ? "mv-wag-tpl-alt" : "mv-wag-tpl");
    if (!tpl || !tpl.content) return; // fail-closed: sem modal não há saída
    opener = a;
    var frag = tpl.content.cloneNode(true);
    modal = frag.querySelector(".mv-wag");
    modal.setAttribute("data-project", a.getAttribute("data-project") || "hub");
    modal.querySelector("[data-wag-title]").textContent = String(g().title || "").replace("{page}", pageName(a));
    d.body.appendChild(frag);
    modal.hidden = false;
    lockBackground();
    d.addEventListener("keydown", onKey, true);
    modal.addEventListener("click", function (e) { if (e.target === modal && !sending) closeModal(); });
    modal.querySelector("[data-wag-close]").addEventListener("click", function () { if (!sending) closeModal(); });
    bindForm(modal.querySelector("#mv-wag-form"), a);
    // Toque (iOS): focar o input por código, dentro de overlay fixo, desalinha o cursor. Foca o painel; o toque no campo abre o teclado.
    var coarse = false; try { coarse = !!(w.matchMedia && w.matchMedia("(pointer: coarse)").matches); } catch (e) {}
    var box = modal.querySelector(".mv-wag-box"), n = modal.querySelector("#mv-wag-nome");
    if (coarse && box) { box.setAttribute("tabindex", "-1"); box.focus(); } else if (n) n.focus();
  }

  /* ---------- 3. Formulário (mesmo pipeline do lead-form.js) ---------- */
  function waUrl(nome, reasonVal, page) {
    var r = (g().reasons || []).filter(function (x) { return x[0] === reasonVal; })[0] || [];
    var clean = String(nome).replace(/\s+/g, " ").trim();
    var pt = "Olá, sou " + clean + ". Acessei a página " + page + " no MoreVibra e gostaria de " + (r[1] || "") + ".\n\nPágina: " + w.location.origin + w.location.pathname;
    var text = zh() ? String(g().msg || "").replace("{nome}", clean).replace("{page}", page).replace("{motivo}", r[2] || "") + "\n(" + pt + ")" : pt;
    return "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(text);
  }
  function bindForm(f, a) {
    var $ = function (n) { return f.elements[n]; };
    var country = $("pais"), phone = $("telefone_display"), btn = f.querySelector('button[type="submit"]'), manual = f.querySelector("[data-wag-manual]");
    var idle = btn.textContent, updRevision = 0, F49 = w.MVForm49;
    var endpoint = Array.isArray(C.hosts) && C.hosts.indexOf(w.location.hostname) !== -1 ? C.leadEndpoint : "";
    var adapter = F49 ? F49.create({ endpoint: endpoint, ackValidator: typeof w.MVLeadAck === "function" ? w.MVLeadAck : F49.validateAck }) : null;
    d.addEventListener("mv:consent-changed", function () { if (!w.MVConsent || !w.MVConsent.allowed("upd") || !w.MVUPD || !w.MVUPD.allowed()) updRevision++; });
    function bad(el) { if (el) el.setAttribute("aria-invalid", "true"); }
    function busy(b) { sending = b; btn.disabled = b || locked; btn.textContent = b ? (m().sending || "…") : idle; }
    function syncCountry() {
      var c = country.value;
      phone.placeholder = c === "BR" ? "(11) 99999-9999" : c === "OTHER" ? "+ 86 138 0000 0000" : ((alt() ? C.formAlt : C.form) || {}).phoneLocal || "";
      phone.setAttribute("autocomplete", c === "OTHER" ? "tel" : "tel-national");
    }
    country.addEventListener("change", syncCountry); syncCountry();
    phone.addEventListener("input", function () {
      var raw = String(phone.value || "").trim(), P = w.MVPhone;
      if (!P) return;
      if (raw.charAt(0) === "+" || raw.slice(0, 2) === "00") {
        var full = raw.replace(/\D/g, "").slice(raw.slice(0, 2) === "00" ? 2 : 0), sel = P.data[country.value];
        if (country.value !== "OTHER" && (!sel || full.indexOf(sel[0]) !== 0)) {
          var hits = Object.keys(P.data).filter(function (k) { return /^[A-Z]{2}$/.test(k) && full.indexOf(P.data[k][0]) === 0 && P.normalizeE164(raw, k); });
          if (hits.length === 1) country.value = hits[0]; else if (P.normalizeE164(raw, "OTHER")) country.value = "OTHER";
          syncCountry();
        }
        return;
      }
      if (country.value === "BR" && /^[\d\s().-]+$/.test(raw) && raw.charAt(0) !== "0" && raw.replace(/\D/g, "").length <= 11) phone.value = P.formatBrazil(raw);
    });

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (sending || locked) return;
      say("");
      var hp = $("website"); if (hp && hp.value) { say(m().err, "err"); return; }
      Array.prototype.forEach.call(f.querySelectorAll("[aria-invalid]"), function (x) { x.removeAttribute("aria-invalid"); });
      var errs = [], P = w.MVPhone, nome = $("nome").value, email = $("email").value.trim(), reason = $("motivo").value, renda = $("renda").value;
      if (String(nome).trim().length < 2) { errs.push(m().name); bad($("nome")); }
      if (!email || !$("email").validity.valid) { errs.push(m().email); bad($("email")); }
      var tel = P ? P.normalizeE164(phone.value, country.value) : "";
      if (!tel) { errs.push(country.value === "BR" ? m().phoneBr : country.value === "OTHER" ? m().phoneOther : m().phoneCountry); bad(phone); }
      if (!(g().reasons || []).some(function (x) { return x[0] === reason; })) { errs.push(g().msgReason); bad($("motivo")); }
      if (F49 && F49.contract.rendas.indexOf(renda) === -1) { errs.push(m().renda); bad($("renda")); }
      if (errs.length) { say(errs[0], "err"); var first = f.querySelector('[aria-invalid="true"]'); if (first) first.focus(); return; }
      // Fail-closed: sem endpoint habilitado neste host nada é enviado, nada conta como lead e o WhatsApp não abre.
      if (!adapter || !F49 || endpoint !== F49.contract.endpoint) { say(g().off, "err"); return; }
      var slug = slugOf(a.getAttribute("data-project")), page = pageName(a);
      var de = d.documentElement.dataset || {};
      var snap = Object.freeze({
        project: slug, page_identity: String(de.mvPageIdentity || "mv_hub"), product_identity: String(de.mvProductIdentity || "mv_portfolio"),
        lang: d.documentElement.lang === "zh-Hans" ? "zh-Hans" : "pt-BR"
      });
      var url = waUrl(nome, reason, page);
      var updAtSubmit = !!(w.MVConsent && w.MVConsent.allowed("upd") && w.MVUPD && w.MVUPD.allowed()), updAtRevision = updRevision;
      if (w.MVUPD) w.MVUPD.clear();
      busy(true); say(m().sending);
      var origin = w.MVAttribution ? w.MVAttribution.fields({ project: page, placement: "whatsapp_modal", intent: reason }) : [];
      adapter.send({ nome: nome, email: email, telefone: tel, renda: renda, projeto: slug || F49.contract.undecided }, origin).then(async function (r) {
        busy(false);
        if (r.state === "confirmed") {
          var updAccepted = !!(updAtSubmit && updRevision === updAtRevision && w.MVConsent && w.MVConsent.allowed("upd") && w.MVUPD && w.MVUPD.allowed());
          locked = true; btn.disabled = true; f.reset();
          // Handoff ANTES do marcador: sem handoff gravado não há marcador, logo nenhuma conversão sem continuidade.
          var okH = writeHandoff(url), okM = false;
          if (okH) { try { okM = !!(w.MVLeadMarker && w.MVLeadMarker.write(snap) === true); } catch (e2) {} }
          if (okH && okM) {
            say(g().opening, "ok");
            try {
              var binding = w.MVLeadMarker.takeWrittenBinding(snap);
              if (binding && w.MVUPD && updAccepted) await w.MVUPD.stage({ ack: true, binding: binding, email: email, phone: tel, consentAtSubmit: true });
              if (w.MVGW && updAccepted) await w.MVGW.stage({ ack: true, email: email, phone: tel, consentAtSubmit: true });
            } catch (_) {}
            w.location.assign(THANKS);
            return;
          }
          // Lead confirmado, mas sem armazenamento de sessão: nada de redirect e nada de conversão (QA-04).
          // O clique do usuário abre o WhatsApp.
          dropHandoff(); if (w.MVUPD) w.MVUPD.clear();
          say(g().okManual, "ok");
          manual.hidden = false;
          manual.addEventListener("click", function () { openWa(url, null); });
        } else if (r.state === "unconfirmed") { locked = true; btn.disabled = true; say(m().unconfirmed, "err"); }
        else if (r.state === "timeout") say(m().timeout, "err");
        else if (r.state === "error_network") say(m().errNet, "err");
        else say(m().err, "err");
      });
    });
  }

  /* ---------- 4. Handoff (sessionStorage; sem PII em URL, dataLayer ou console) ---------- */
  function writeHandoff(url) {
    var s = store(); if (!s) return false;
    try { s.setItem(KEY, JSON.stringify({ v: 1, at: Date.now(), url: url, tried: false })); return s.getItem(KEY) !== null; } catch (e) { return false; }
  }
  function readHandoff() {
    var s = store(); if (!s) return null;
    try {
      var o = JSON.parse(s.getItem(KEY) || "null");
      if (!o || o.v !== 1 || typeof o.at !== "number" || Date.now() - o.at > TTL || o.at > Date.now() + 60000 || !WA_RE.test(String(o.url || ""))) { s.removeItem(KEY); return null; }
      return o;
    } catch (e) { try { s.removeItem(KEY); } catch (_) {} return null; }
  }
  function markTried(h) { var s = store(); if (!s) return; h.tried = true; try { s.setItem(KEY, JSON.stringify(h)); } catch (e) {} }
  function dropHandoff() { var s = store(); if (s) try { s.removeItem(KEY); } catch (e) {} }

  function openWa(url, onBlocked) {
    var win = null; try { win = w.open(url, "_blank"); } catch (e) {}
    if (win) { try { win.opener = null; } catch (e2) {} dropHandoff(); return true; }
    if (onBlocked) onBlocked(); else w.location.assign(url);
    return false;
  }
  // Navegação na mesma aba só depois de a fila de tags do GTM esvaziar (a conversão não pode ser cortada).
  function leave(url) {
    var done = false, t0 = Date.now();
    function go() { if (done) return; done = true; w.location.assign(url); }
    // O GTM carrega assíncrono em cada documento: espera (limitado) ele existir, depois a fila esvaziar.
    // Sem consentimento ele nunca carrega: o teto de FLUSH_MS evita atraso indefinido.
    (function wait() {
      if (done) return;
      var dl = w.dataLayer;
      if (w.google_tag_manager && Array.isArray(dl)) { dl.push({ event: "mv_wa_gate_flush", eventCallback: go, eventTimeout: FLUSH_MS }); setTimeout(go, FLUSH_MS + 100); return; }
      if (Date.now() - t0 >= FLUSH_MS) { go(); return; }
      setTimeout(wait, 100);
    })();
  }

  /* ---------- 5. /obrigado/ ---------- */
  function thanksFlow() {
    var root = d.querySelector("[data-mv-thanks]"); if (!root) return;
    var h = readHandoff(); if (!h) return;
    var wrap = root.querySelector(".wrap") || root;
    var msg = d.createElement("p"); msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite"); msg.className = "mv-wag-status";
    var btn = d.createElement("button"); btn.type = "button"; btn.className = "btn mv-wag-go mv-wag-open"; btn.textContent = g().button || "WhatsApp"; btn.hidden = true;
    wrap.insertBefore(btn, wrap.firstChild); wrap.insertBefore(msg, btn);
    function showButton(t) { msg.textContent = t; btn.hidden = false; }
    btn.addEventListener("click", function () {
      var cur = readHandoff() || h;
      openWa(cur.url, function () { btn.hidden = true; msg.textContent = g().going || ""; w.location.assign(cur.url); });
    });
    // Voltar do WhatsApp (bfcache) restaura a página sem reexecutar: devolve o botão.
    w.addEventListener("pageshow", function (e) { if (e.persisted && readHandoff()) showButton(g().again || ""); });
    if (h.tried) { showButton(g().again || ""); return; }
    markTried(h);
    msg.textContent = g().opening || "";
    var win = null; try { win = w.open(h.url, "_blank"); } catch (e) {}
    if (win) { try { win.opener = null; } catch (e2) {} dropHandoff(); showButton(g().opened || ""); return; }
    // Popup bloqueado (sem gesto do usuário): segue na mesma aba. O handoff fica (tried) para o botão ao voltar.
    msg.textContent = g().blocked || ""; btn.hidden = false;
    leave(h.url);
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", thanksFlow, { once: true }); else thanksFlow();
})(window, document);
