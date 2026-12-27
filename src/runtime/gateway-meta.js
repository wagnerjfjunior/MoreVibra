/* MV · SWL Tracking Gateway (Meta Conversions API, lado servidor).
 * Portado do MoreNumTegra (src-greenn/preview/gateway-meta.js, homologado em 16/12/2026). Mesmas regras:
 * nada sem consentimento de marketing dado depois do aviso que cita a Meta; e-mail/telefone só em SHA-256 e com o aceite
 * específico; nunca query string, nome, renda ou texto livre. O event_id publicado no dataLayer é o mesmo do servidor:
 * o Pixel (GTM) usa esse ID e a Meta conta o evento uma vez.
 * Muda: host, projeto, endpoint e Pixel vêm de MV_CONFIG; sem pixel configurado o módulo não faz nada. */
(function (w, d) {
  "use strict";
  var HOST = "www.morevibraresidencial.com.br", G = (w.MV_CONFIG || {}).gateway || {};
  if (w.MVGW || !w.location || w.location.hostname !== HOST || w.location.protocol !== "https:" || !G.key) return;

  var ENDPOINT = G.endpoint + "?k=" + encodeURIComponent(G.key);
  var PROJECT = G.project;
  var STAGE_KEY = "mv.gw.lead.v1";
  var TTL = 60000;
  var FBP_WAIT_MS = 1500;
  var FBP_POLL_MS = 100;
  var HASH_BUDGET = 350;
  var DEFAULT_PRODUCT = "mv_portfolio";
  var ID_RE = /^[A-Za-z0-9_-]{16,128}$/;
  var HASH_RE = /^[a-f0-9]{64}$/;
  var FBP_RE = /^fb\.\d\.\d{10,13}\.\d{1,20}$/;
  var FBC_RE = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_-]{1,500}$/;
  var LABEL_RE = /^[A-Za-z0-9_ .:\-]{1,120}$/;
  var sent = Object.create(null);
  var pageDone = false;
  var thanks = /^\/obrigado\/?$/.test(w.location.pathname);
  var stageTimer;
  var queue = [];
  var waitTimer;
  var waitUntil = 0;

  function marketingOk() {
    try { return !!(w.MVConsent && w.MVConsent.allowed("meta")); } catch (_) { return false; }
  }
  function updOk() {
    try {
      return !!(w.MVConsent && w.MVConsent.allowed("analytics") && w.MVConsent.allowed("marketing") &&
        w.MVConsent.allowed("upd") && w.MVConsent.signals().ad_user_data === "granted");
    } catch (_) { return false; }
  }
  function uuid() {
    var c = w.crypto;
    if (c && c.randomUUID) return c.randomUUID();
    var b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function cookie(name) {
    try {
      var parts = (d.cookie || "").split(";");
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i].replace(/^\s+/, "");
        if (p.indexOf(name + "=") === 0) return decodeURIComponent(p.slice(name.length + 1));
      }
    } catch (_) {}
    return "";
  }
  function fbp() { var v = cookie("_fbp"); return FBP_RE.test(v) ? v : ""; }
  function fbc() {
    var v = cookie("_fbc");
    if (FBC_RE.test(v)) return v;
    try {
      var id = new URLSearchParams(w.location.search).get("fbclid");
      if (id && /^[A-Za-z0-9_-]{1,500}$/.test(id)) return "fb.1." + Date.now() + "." + id;
    } catch (_) {}
    return "";
  }
  function props() {
    var ds = (d.documentElement && d.documentElement.dataset) || {}, out = {};
    if (ds.mvPageIdentity && LABEL_RE.test(ds.mvPageIdentity)) out.page_identity = ds.mvPageIdentity;
    if (ds.mvProductIdentity && ds.mvProductIdentity !== DEFAULT_PRODUCT && LABEL_RE.test(ds.mvProductIdentity)) out.development = ds.mvProductIdentity;
    return out;
  }
  function exactProject() {
    var ds = (d.documentElement && d.documentElement.dataset) || {};
    return !!ds.mvProductIdentity && ds.mvProductIdentity !== DEFAULT_PRODUCT;
  }
  function push(o) { try { (w.dataLayer = w.dataLayer || []).push(o); } catch (_) {} }

  // Hash unico (SHA-256 hex minusculo) sobre o valor ja normalizado, como a Meta exige.
  function emailNorm(v) {
    var e = typeof v === "string" ? v.trim().toLowerCase() : "";
    return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : "";
  }
  // Telefone: so digitos com codigo do pais, sem "+" (formato Meta). Entrada vem em E.164 do formulario.
  function phoneNorm(v) {
    var p = typeof v === "string" ? v.replace(/\D/g, "") : "";
    return /^[1-9]\d{9,14}$/.test(p) ? p : "";
  }
  function sha256(s) {
    if (!s) return Promise.resolve(undefined);
    return w.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }

  function savedAt() {
    var state = null;
    try { state = w.MVConsent.get(); } catch (_) {}
    return state && Number.isSafeInteger(state.savedAt) ? state.savedAt : 0;
  }
  // Monta o corpo no momento do evento (event_id, occurred_at, fbc de clique). Nao envia.
  function build(name, id, extra, at) {
    if (!marketingOk() || typeof id !== "string" || !ID_RE.test(id)) return null;
    var key = name + ":" + id;
    if (sent[key]) return null;
    sent[key] = 1;
    var saved = savedAt();
    if (!saved) return null;
    var body = {
      schema_version: 1,
      project_key: PROJECT,
      event_name: name,
      event_id: id,
      occurred_at: at || new Date().toISOString(),
      source_url: w.location.origin + w.location.pathname,
      consent: { marketing_granted: true, version: "v3", record_ref: "v3:" + saved },
      properties: props()
    };
    var c = fbc();
    if (c) body.fbc = c;
    if (extra && HASH_RE.test(extra.em || "")) body.em = extra.em;
    if (extra && HASH_RE.test(extra.ph || "")) body.ph = extra.ph;
    return body;
  }
  // Envia o corpo ja montado; le _fbp (e o _fbc do cookie, se ja existir) so agora.
  function deliver(body) {
    var b = fbp(), cc = cookie("_fbc");
    if (b) body.fbp = b;
    if (FBC_RE.test(cc)) body.fbc = cc;
    try {
      w.fetch(ENDPOINT, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
        keepalive: true, credentials: "omit", mode: "cors"
      }).catch(function () {});
    } catch (_) {}
  }
  function post(name, id, extra) {
    var body = build(name, id, extra, null);
    if (!body) return false;
    deliver(body);
    return true;
  }

  // PageView/ViewContent: o _fbp so nasce depois que o Pixel carrega (disparado pelo push no dataLayer).
  function dropQueue() {
    queue = [];
    if (waitTimer !== undefined) { w.clearTimeout(waitTimer); waitTimer = undefined; }
  }
  function flush() {
    var items = queue;
    dropQueue();
    if (!marketingOk()) return;
    for (var i = 0; i < items.length; i++) {
      var saved = savedAt();
      if (!saved) continue;
      items[i].consent.record_ref = "v3:" + saved;
      deliver(items[i]);
    }
  }
  function poll() {
    waitTimer = undefined;
    if (!queue.length) return;
    if (!marketingOk()) { dropQueue(); return; }
    if (fbp() || Date.now() >= waitUntil) flush();
    else waitTimer = w.setTimeout(poll, FBP_POLL_MS);
  }
  function postWhenFbp(name, id) {
    var body = build(name, id, null, new Date().toISOString());
    if (!body) return false;
    if (fbp()) { deliver(body); return true; }
    queue.push(body);
    if (waitTimer === undefined) {
      waitUntil = Date.now() + FBP_WAIT_MS;
      waitTimer = w.setTimeout(poll, FBP_POLL_MS);
    }
    return true;
  }

  function clearStage() {
    if (stageTimer !== undefined) { w.clearTimeout(stageTimer); stageTimer = undefined; }
    try { w.sessionStorage.removeItem(STAGE_KEY); } catch (_) {}
  }
  function takeStage() {
    var raw = null;
    try { raw = w.sessionStorage.getItem(STAGE_KEY); w.sessionStorage.removeItem(STAGE_KEY); } catch (_) { return null; }
    if (!raw) return null;
    try {
      var o = JSON.parse(raw), now = Date.now();
      if (!o || o.v !== 1 || !Number.isSafeInteger(o.iat) || !Number.isSafeInteger(o.exp) || o.exp - o.iat !== TTL || o.iat > now || now >= o.exp) return null;
      var out = {};
      if (HASH_RE.test(o.em || "")) out.em = o.em;
      if (HASH_RE.test(o.ph || "")) out.ph = o.ph;
      return out.em || out.ph ? out : null;
    } catch (_) { return null; }
  }
  // Chamado pelo formulário e pelo modal SÓ depois do ACK valido da Green, com o aceite especifico (upd) vigente no envio.
  function stage(a) {
    clearStage();
    if (!a || a.ack !== true || a.consentAtSubmit !== true || thanks || !updOk()) return Promise.resolve(false);
    var e = emailNorm(a.email), p = phoneNorm(a.phone);
    if (!e && !p) return Promise.resolve(false);
    var deadline;
    var timeout = new Promise(function (resolve) { deadline = w.setTimeout(function () { resolve(null); }, HASH_BUDGET); });
    return Promise.race([Promise.all([sha256(e), sha256(p)]), timeout]).then(function (v) {
      w.clearTimeout(deadline);
      if (!v || !updOk()) return false;
      var iat = Date.now(), o = { v: 1, iat: iat, exp: iat + TTL };
      if (v[0]) o.em = v[0];
      if (v[1]) o.ph = v[1];
      if (!o.em && !o.ph) return false;
      try { w.sessionStorage.setItem(STAGE_KEY, JSON.stringify(o)); } catch (_) { return false; }
      stageTimer = w.setTimeout(clearStage, TTL);
      return true;
    }).catch(function () { w.clearTimeout(deadline); clearStage(); return false; });
  }

  function lead(o) {
    var id = String(o.mv_event_id || "");
    if (!thanks || !ID_RE.test(id)) return;
    var extra = updOk() ? takeStage() : (clearStage(), null);
    post("Lead", id, extra);
  }
  function onPush(o) {
    if (!o || typeof o !== "object" || typeof o.event !== "string") return;
    if (o.event === "mv_intent" && o.contact_channel === "whatsapp") post("Contact", String(o.mv_event_id || ""), null);
    else if (o.event === "mv_lead_success") lead(o);
  }
  function hook() {
    var dl = w.dataLayer = w.dataLayer || [];
    // Race na pagina de obrigado: o evento de lead pode ter sido empilhado antes deste script carregar.
    if (thanks) for (var i = 0; i < dl.length; i++) { try { if (dl[i] && dl[i].event === "mv_lead_success") onPush(dl[i]); } catch (_) {} }
    var orig = dl.push;
    dl.push = function () {
      var r = orig.apply(this, arguments);
      for (var i = 0; i < arguments.length; i++) { try { onPush(arguments[i]); } catch (_) {} }
      return r;
    };
  }
  function pageEvents() {
    if (pageDone || !marketingOk()) return;
    pageDone = true;
    var id = uuid();
    if (postWhenFbp("PageView", id)) push({ event: "mv_gw_pageview", mv_gw_event_id: id });
    if (exactProject()) {
      var v = uuid();
      if (postWhenFbp("ViewContent", v)) push({ event: "mv_gw_viewcontent", mv_gw_event_id: v });
    }
  }

  d.addEventListener("mv:consent-changed", function () { if (!updOk()) clearStage(); if (!marketingOk()) dropQueue(); else pageEvents(); });
  w.addEventListener("pagehide", function () { if (queue.length) flush(); });
  d.addEventListener("visibilitychange", function () { if (d.visibilityState === "hidden" && queue.length) flush(); });
  w.addEventListener("pageshow", function (e) { if (e.persisted) clearStage(); });
  w.MVGW = Object.freeze({ stage: stage });

  function start() { hook(); pageEvents(); }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})(window, document);
