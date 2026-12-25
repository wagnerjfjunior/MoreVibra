/* MV · marcador temporário de confirmação (padrão S04-C do MoreNumTegra, adaptado ao ACK do MV).
 * Só um ACK semanticamente confirmado grava o marcador. Ele é: sem dados pessoais, de consumo único,
 * com versão e TTL de 10 min, e carrega apenas contexto comercial já governado (slug do projeto,
 * identidade da página de origem e idioma). Nunca vai para URL (sem l_, p_id ou query_params). */
(function (w) {
  "use strict";
  var KEY = "mv.lead.ack.v1", VERSION = 1, TTL = 10 * 60 * 1000, SKEW = 60 * 1000;
  var ID_RE = /^[a-z0-9_-]{1,64}$/, SLUG_RE = /^[a-z0-9-]{1,48}$/, NONCE_RE = /^[A-Za-z0-9_-]{8,64}$/;
  var LANGS = ["pt-BR", "zh-Hans"];
  var USED_KEY = "mv.lead.ack.used.v1", USED_MAX = 50;
  // MV-QA-03 · allowlist gerada pelo build (MV_CONFIG.ids = [[page, product, lang], ...]): só combinações
  // que o site realmente publica. Sem lista (config ausente) NADA é aceito (fail-closed).
  function pairs() { var c = w.MV_CONFIG; return c && Array.isArray(c.ids) ? c.ids : []; }
  function coherent(o) {
    var ids = pairs();
    for (var i = 0; i < ids.length; i++) if (ids[i][0] === o.page_identity && ids[i][1] === o.product_identity && ids[i][2] === o.lang) {
      if (o.project === "") return true;
      for (var j = 0; j < ids.length; j++) if (ids[j][1] === o.project && ids[j][1] !== "mv_portfolio") return true;
    }
    return false;
  }
  var KEYS = ["v", "n", "iat", "exp", "project", "page_identity", "product_identity", "lang"];

  function nonce() {
    try { if (w.crypto && w.crypto.randomUUID) return w.crypto.randomUUID(); } catch (e) {}
    return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
  function store() { try { return w.sessionStorage || null; } catch (e) { return null; } }
  function valid(o, now) {
    if (!o || typeof o !== "object" || Array.isArray(o)) return false;
    var ks = Object.keys(o); if (ks.length !== KEYS.length) return false;
    for (var i = 0; i < KEYS.length; i++) if (ks.indexOf(KEYS[i]) === -1) return false;
    if (o.v !== VERSION || typeof o.n !== "string" || !NONCE_RE.test(o.n)) return false;
    if (typeof o.iat !== "number" || typeof o.exp !== "number" || o.exp - o.iat !== TTL) return false;
    if (o.iat > now + SKEW || now >= o.exp) return false;
    if (typeof o.project !== "string" || (o.project !== "" && !SLUG_RE.test(o.project))) return false;
    if (typeof o.page_identity !== "string" || !ID_RE.test(o.page_identity)) return false;
    if (typeof o.product_identity !== "string" || !ID_RE.test(o.product_identity)) return false;
    if (LANGS.indexOf(o.lang) === -1) return false;
    if (o.n.length < 8 || Math.floor(o.iat) !== o.iat || Math.floor(o.exp) !== o.exp) return false;
    return coherent(o);
  }
  // snap: { project, page_identity, product_identity, lang }. Retorna true se gravou.
  function writeBound(snap) {
    var s = store(); if (!s || !snap) return false;
    var now = Date.now();
    var o = { v: VERSION, n: nonce(), iat: now, exp: now + TTL, project: String(snap.project || ""), page_identity: String(snap.page_identity || ""), product_identity: String(snap.product_identity || ""), lang: String(snap.lang || "") };
    if (!valid(o, now)) return false;
    try { s.setItem(KEY, JSON.stringify(o)); return o.n; } catch (e) { return false; }
  }
  var WRITTEN = typeof WeakMap === 'function' ? new WeakMap() : null;
  function write(snap) {
    if (WRITTEN && snap && typeof snap === 'object') WRITTEN.delete(snap);
    var n = writeBound(snap);
    if (n && WRITTEN && snap && typeof snap === 'object') WRITTEN.set(snap,n);
    return !!n;
  }
  function takeWrittenBinding(snap) {
    if (!WRITTEN || !snap || typeof snap !== 'object') return undefined;
    var n = WRITTEN.get(snap); WRITTEN.delete(snap); return n;
  }
  // Registro temporário (sessionStorage, só nonces, limitado) de marcadores já consumidos: barra o replay
  // acidental (cópia restaurada de um marcador consumido). NÃO é anti-adulteração: um cliente malicioso
  // pode limpar o registro ou forjar um marcador novo. Sem backend, esse limite residual é aceito.
  // Entradas [nonce, exp]. Expiradas são descartadas (o marcador delas já não valida). Se não for possível
  // LER ou GRAVAR o registro, ou se ele estiver cheio de entradas ainda válidas, o consumo NÃO é
  // "conversível": a confirmação comercial continua, mas mv_lead_success não é emitido (fail-closed).
  // Limite: o registro é por sessão/aba e best-effort; não é uso único absoluto.
  function usedList(s, now) {
    var a = JSON.parse(s.getItem(USED_KEY) || "[]");
    if (!Array.isArray(a)) throw new Error("ledger");
    // Valida CADA entrada ANTES de descartar expiradas: formato malformado ou legado (strings, [nonce],
    // tipos errados) = ledger indisponível (não converte), sem apagar silenciosamente informação de replay.
    a.forEach(function (x) {
      if (!Array.isArray(x) || x.length !== 2 || typeof x[0] !== "string" || !NONCE_RE.test(x[0]) || typeof x[1] !== "number" || !isFinite(x[1]) || Math.floor(x[1]) !== x[1]) throw new Error("ledger");
    });
    return a.filter(function (x) { return x[1] > now; });
  }
  // Retorna: "used" (replay), "ok" (registrado) ou "unavailable" (não conversível).
  function register(s, n, exp, now) {
    var a; try { a = usedList(s, now); } catch (e) { return "unavailable"; }
    for (var i = 0; i < a.length; i++) if (a[i][0] === n) return "used";
    if (a.length >= USED_MAX) return "unavailable";
    a.push([n, exp]);
    try { s.setItem(USED_KEY, JSON.stringify(a)); return "ok"; } catch (e) { return "unavailable"; }
  }
  // Snapshots devolvidos por consume() COM registro persistido. É a única credencial aceita por
  // measurement.leadSuccess. Não é fronteira de segurança: JS deliberado no cliente pode chamar consume().
  var CONVERTIBLE = typeof WeakSet === "function" ? new WeakSet() : null;
  var BINDINGS = typeof WeakMap === 'function' ? new WeakMap() : null;
  function bindingOf(snap) { return BINDINGS && isConsumed(snap) ? BINDINGS.get(snap) : undefined; }
  function isConsumed(snap) { return !!(CONVERTIBLE && snap && typeof snap === "object" && CONVERTIBLE.has(snap)); }
  // Consumo único: remove ANTES de validar. Devolve o contexto ou null (ausente/expirado/adulterado).
  function consume() {
    var s = store(); if (!s) return null;
    var raw = null; try { raw = s.getItem(KEY); s.removeItem(KEY); } catch (e) { return null; }
    if (raw == null) return null;
    var o; try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!valid(o, Date.now())) return null;
    var r = register(s, o.n, o.exp, Date.now());
    if (r === "used") return null;
    var snap = Object.freeze({ project: o.project, page_identity: o.page_identity, product_identity: o.product_identity, lang: o.lang });
    if (r === "ok" && CONVERTIBLE) { CONVERTIBLE.add(snap); if (BINDINGS) BINDINGS.set(snap, o.n); }
    return snap;
  }
  w.MVLeadMarker = Object.freeze({ key: KEY, ttlMs: TTL, write: write, takeWrittenBinding: takeWrittenBinding, consume: consume, isConsumed: isConsumed, bindingOf: bindingOf });
})(window);
