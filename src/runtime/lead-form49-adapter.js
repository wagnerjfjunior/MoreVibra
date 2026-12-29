/* MV · adaptador Greenn Form49. Portado do JDP (lead-form48-adapter.js, rev. 5).
 * Muda: campo renda (lista fechada) e catálogo gerado pelo build. ACK estrito igual ao Form 48. */
(function (w) {
  "use strict";
  var CONTRACT = Object.freeze({
    provider: "greenn", tenantId: "313", formId: "49",
    endpoint: "https://back.gdigital.com.br/form/register",
    fields: Object.freeze(["nome", "email", "telefone", "renda"]),
    projects: Object.freeze(Object.assign({}, (w.MV_CONFIG || {}).projects, { indeciso: "Ainda não decidi" })),
    rendas: Object.freeze(((w.MV_CONFIG || {}).rendas || []).slice()),
    undecided: "indeciso",
    // Rev. 5 (23/12/2026): campos opcionais de origem, já usados no Form 46. Só estas chaves passam; o resto é descartado.
    extra: Object.freeze(["project_name", "form_placement", "intent_type", "mnt-event-id", "event_id", "conversion_page",
      "original_referrer", "landing_page", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
      "traffic_source", "traffic_medium", "traffic_channel", "ga_client_id", "ga_session_id", "ga_session_number",
      "gclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid", "li_fat_id", "fbc", "fbp", "ttp"])
  });
  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var E164_RE = /^\+[1-9]\d{6,14}$/;

  // Valida e monta as entradas do FormData. Campo opcional em branco é omitido (nunca enviado vazio).
  function build(input) {
    var i = input || {}, errors = [], e = [];
    var nome = String(i.nome == null ? "" : i.nome).trim();
    var email = String(i.email == null ? "" : i.email).trim();
    var tel = String(i.telefone == null ? "" : i.telefone).trim();
    var renda = String(i.renda == null ? "" : i.renda).trim();
    var proj = String(i.projeto == null ? "" : i.projeto).trim();
    if (nome.length < 2) errors.push("nome");
    if (!EMAIL_RE.test(email)) errors.push("email");
    if (!E164_RE.test(tel)) errors.push("telefone");
    if (CONTRACT.rendas.indexOf(renda) === -1) errors.push("renda");
    // Empreendimento é obrigatório (decisão PA): escolha explícita ou "indeciso". Slug desconhecido é rejeitado.
    if (!proj || !Object.prototype.hasOwnProperty.call(CONTRACT.projects, proj)) errors.push("projeto");
    if (errors.length) return { ok: false, errors: errors, entries: [] };
    e.push(["tenant_id", CONTRACT.tenantId], ["form_id", CONTRACT.formId], ["nome", nome], ["email", email], ["telefone", tel]);
    e.push(["renda", renda]);
    return { ok: true, errors: [], entries: e };
  }

  // ACK observado em POST real Form49: valida também a identidade do snapshot enviado.
  // Não persiste nem retorna PII/lead.id. Reinscrição aceita = solicitação comercial, não contato novo.
  function validateAck(body, res, sent) {
    var l = body && body.lead;
    if (!l || typeof l !== "object" || Array.isArray(l) || !sent || !res || res.status !== 200) return false;
    if (!Number.isSafeInteger(l.id) || l.id <= 0 || l.register_form !== 49 || l.status !== "active") return false;
    // origin diz como o CONTATO nasceu, não este envio: quem já estava na base volta com "Painel antigo" e outros (visto em 28/12/2026).
    if (typeof l.origin !== "string" || !l.origin.trim()) return false;
    if (typeof l.name !== "string" || typeof l.email !== "string" || typeof l.phone !== "string") return false;
    var name = function (x) { return String(x).normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase(); };
    var email = function (x) { return String(x).trim().toLowerCase(); };
    // O retorno real contém +E.164; aceitar apenas representação internacional com separadores usuais.
    var phone = function (x) { return /^\+[\d\s().-]+$/.test(x) ? "+" + x.replace(/\D/g, "") : ""; };
    return name(l.name) === name(sent.nome) && email(l.email) === email(sent.email) &&
      E164_RE.test(phone(l.phone)) && phone(l.phone) === sent.telefone;
  }

  // opts: { endpoint, fetchImpl, FormDataCtor, AbortControllerCtor, timeoutMs, ackValidator }
  function create(opts) {
    var o = opts || {}, busy = false;
    var timeoutMs = o.timeoutMs || 15000;
    // extra: [[chave, valor], ...] opcional. Entrada fora da allowlist, repetida ou não textual é ignorada, nunca bloqueia.
    function send(input, extra) {
      if (o.endpoint !== CONTRACT.endpoint) return Promise.resolve({ state: "disabled" });
      if (busy) return Promise.resolve({ state: "busy" });
      var b = build(input);
      if (!b.ok) return Promise.resolve({ state: "invalid_input", fields: b.errors });
      var FD = o.FormDataCtor || w.FormData, AC = o.AbortControllerCtor || w.AbortController, doFetch = o.fetchImpl || w.fetch.bind(w);
      var fd = new FD(), sent = {};
      b.entries.forEach(function (x) { fd.append(x[0], x[1]); sent[x[0]] = x[1]; });
      Object.freeze(sent);
      var seen = {};
      (Array.isArray(extra) ? extra : []).forEach(function (x) {
        if (!Array.isArray(x) || CONTRACT.extra.indexOf(x[0]) === -1 || seen[x[0]]) return;
        if (typeof x[1] !== "string" || !x[1] || x[1].length > 1000) return;
        seen[x[0]] = true; fd.append(x[0], x[1]);
      });
      var ctl = AC ? new AC() : null, timer = null, timedOut = false;
      if (ctl) timer = setTimeout(function () { timedOut = true; ctl.abort(); }, timeoutMs);
      busy = true;
      // Sem Content-Type manual (o boundary é automático), sem no-cors e sem proxy.
      var init = { method: "POST", body: fd, mode: "cors", credentials: "omit", cache: "no-store" };
      if (ctl) init.signal = ctl.signal;
      return Promise.resolve().then(function () { return doFetch(CONTRACT.endpoint, init); }).then(function (res) {
        if (!res || !res.ok) return { state: "error_http", status: res ? res.status : 0 };
        if (typeof o.ackValidator !== "function") return { state: "unconfirmed", reason: "ack_unavailable", status: res.status };
        return Promise.resolve().then(function () { return res.json(); }).then(function (body) {
          return o.ackValidator(body, res, sent) === true ? { state: "confirmed", status: res.status } : { state: "unconfirmed", reason: "ack_invalid", status: res.status };
        }).catch(function () { return { state: "unconfirmed", reason: "ack_unreadable", status: res.status }; });
      }, function () {
        // Rede/CORS/timeout: o POST pode ter chegado sem que o navegador consiga ler a resposta.
        return { state: timedOut ? "timeout" : "error_network" };
      }).then(function (r) { busy = false; if (timer) clearTimeout(timer); return r; });
    }
    return { send: send, isBusy: function () { return busy; } };
  }
  w.MVForm49 = Object.freeze({ contract: CONTRACT, build: build, create: create, validateAck: validateAck });
})(typeof window !== "undefined" ? window : globalThis);
