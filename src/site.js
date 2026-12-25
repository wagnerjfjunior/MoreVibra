(function () {
  "use strict";
  var C = window.MV || {}, d = document, w = window, KEY = "mv.consent.v1", TOQUE = "mv.toque.v1", LEAD = "mv.lead.pending.v1";
  var html = d.documentElement.dataset;
  function ler(s, k) { try { return JSON.parse(w[s].getItem(k)); } catch (e) { return null; } }
  function gravar(s, k, v) { try { w[s].setItem(k, JSON.stringify(v)); } catch (e) {} }
  function apagar(s, k) { try { w[s].removeItem(k); } catch (e) {} }

  /* Consentimento: tudo negado por padrão; o GTM só é baixado depois do aceite. */
  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" });
  var cons = ler("localStorage", KEY), carregado = false, fila = [];
  function permitido() { return !!(cons && cons.aceito === true); }
  function carregar() {
    if (!permitido() || carregado) return;
    carregado = true;
    gtag("consent", "update", { ad_storage: "granted", ad_user_data: "denied", ad_personalization: "granted", analytics_storage: "granted" });
    guardarToque();
    /* gtm.js primeiro: a tag do Google inicia antes dos eventos que estavam na fila. */
    if (C.gtm) w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    fila.splice(0).forEach(function (e) { w.dataLayer.push(e); });
    if (!C.gtm) return;
    var s = d.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(C.gtm); d.head.appendChild(s);
  }
  function evento(nome, x) {
    var e = Object.assign({ event: nome, mv_event_version: 1, page_identity: html.pagina, product_identity: html.produto || "portfolio", route: location.pathname }, x || {});
    if (permitido()) w.dataLayer.push(e); else if (!cons) fila.push(e);
  }
  var faixa = d.getElementById("consentimento");
  function escolher(sim) {
    var antes = permitido(); cons = { aceito: sim, em: Date.now() }; gravar("localStorage", KEY, cons); faixa.hidden = true;
    if (sim) carregar(); else { fila = []; apagar("sessionStorage", TOQUE); if (antes) location.reload(); }
  }
  if (faixa) {
    faixa.hidden = !!cons;
    faixa.addEventListener("click", function (e) { var b = e.target.closest("[data-consent]"); if (b) escolher(b.dataset.consent === "sim"); });
    d.querySelectorAll("[data-abrir-consent]").forEach(function (b) { b.addEventListener("click", function () { faixa.hidden = false; faixa.querySelector("button").focus(); }); });
  }

  /* Origem: último toque não direto da sessão, só com aceite. */
  var CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "gclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid"];
  function guardarToque() {
    var q = new URLSearchParams(location.search), t = {}, ref = "";
    try { ref = d.referrer ? new URL(d.referrer).hostname : ""; } catch (e) {}
    if (ref === location.hostname) return;
    CAMPOS.forEach(function (k) { var v = q.get(k); if (v && v.length < 300) t[k] = v; });
    var campanha = Object.keys(t).length > 0;
    if (!campanha && !ref && ler("sessionStorage", TOQUE)) return;
    if (ref) t.original_referrer = ref;
    t.landing_page = location.pathname; gravar("sessionStorage", TOQUE, t);
  }

  /* carregar antes: no retorno de quem já aceitou, o aceite chega ao GTM antes do primeiro evento. */
  carregar();
  evento("mv_page_view");
  d.addEventListener("click", function (e) {
    var a = e.target.closest("[data-intent]"); if (!a) return;
    evento("mv_intent", { intent_type: a.dataset.intent, placement: a.dataset.local || "page" });
    var f = d.getElementById("lead"); if (f && a.dataset.nota) f.dataset.nota = a.dataset.nota;
  });

  /* Obrigado: a conversão dispara uma vez e só com marcador de ACK. */
  if (html.pagina === "obrigado") {
    var m = ler("sessionStorage", LEAD);
    if (m && Date.now() - m.em < 6e5) { evento("mv_lead_success", { project_name: m.projeto, form_provider: "greenn", mv_event_id: m.id }); apagar("sessionStorage", LEAD); }
  }

  /* Plantas */
  d.querySelectorAll("[data-plantas]").forEach(function (box) {
    var L = JSON.parse(box.querySelector("script").textContent), abas = [].slice.call(box.querySelectorAll("[role=tab]"));
    var img = box.querySelector("img"), h = box.querySelector("h3"), b = box.querySelector(".btn");
    function ir(i, foco) {
      var p = L[i]; abas.forEach(function (x, k) { x.setAttribute("aria-selected", k === i); x.tabIndex = k === i ? 0 : -1; });
      img.src = p.src; img.width = p.w; img.height = p.h; img.alt = p.alt; h.textContent = p.t; b.dataset.nota = "Planta: " + p.t; if (p.wa) b.href = p.wa;
      if (foco) abas[i].focus();
    }
    abas.forEach(function (a, i) {
      a.addEventListener("click", function () { ir(i); });
      a.addEventListener("keydown", function (e) { var n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n) { e.preventDefault(); ir((i + n + L.length) % L.length, true); } });
    });
  });

  /* Filtro */
  var g = d.querySelector("[data-filtro]");
  if (g) {
    var cards = [].slice.call(g.querySelectorAll(".card")), conta = d.getElementById("conta"), F = { zona: "", pe: false };
    var norm = function (s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); };
    var txt = d.getElementById("f-texto"), renda = d.getElementById("f-renda"), qt = d.getElementById("f-quartos");
    function filtrar() {
      var n = 0, semRenda = 0, t = norm(txt ? txt.value.trim() : ""), r = renda ? Number(renda.value) : 0, q = qt ? qt.value : "";
      cards.forEach(function (c) {
        var x = c.dataset, base = (!t || norm(x.busca).indexOf(t) > -1) && (!F.zona || x.zona === F.zona) && (!q || x.quartos.indexOf(q) > -1) && (!F.pe || x.pe === "1");
        var ok = base && (!r || (x.renda && Number(x.renda) <= r));
        if (base && r && !x.renda) semRenda++;
        c.hidden = !ok; if (ok) n++;
      });
      conta.textContent = (n === 0 ? "Nenhum empreendimento com esses filtros. Amplie a renda ou a região." : n === 1 ? "1 empreendimento" : n + " empreendimentos") + (semRenda ? " · " + semRenda + " com renda sob consulta" : "");
    }
    [txt, renda, qt].forEach(function (i) { if (i) i.addEventListener(i.tagName === "SELECT" ? "change" : "input", filtrar); });
    d.querySelectorAll("[data-zona]").forEach(function (b) { if (b.tagName !== "BUTTON") return; b.addEventListener("click", function () {
      F.zona = b.dataset.zona; d.querySelectorAll("button[data-zona]").forEach(function (o) { o.setAttribute("aria-pressed", o === b); }); filtrar(); evento("mv_catalog_filter", { filter_name: "zona", filter_value: F.zona || "todas" }); }); });
    var pe = d.getElementById("f-pe"); if (pe) pe.addEventListener("click", function () { F.pe = !F.pe; pe.setAttribute("aria-pressed", F.pe); filtrar(); });
    var ver = d.getElementById("f-ver"); if (ver) ver.addEventListener("click", function () { evento("mv_catalog_search", { income_filter: renda.value ? "yes" : "no" }); d.getElementById("imoveis").scrollIntoView(); });
    filtrar();
  }

  /* Formulário Greenn: mesmo ACK estrito do RESF. Sem form_id, nada é enviado nem simulado. */
  var f = d.getElementById("lead"); if (!f) return;
  var erro = f.querySelector(".erro"), ok = f.querySelector(".ok"), bt = f.querySelector("button[type=submit]"), pais = f.elements.pais, tel = f.elements.telefone, travado = false, iniciou = false;
  function digitos(v) { return v.replace(/\D/g, ""); }
  function e164() {
    var v = tel.value.trim(), n = digitos(v);
    if (pais.value === "BR" && !/^(\+|00)/.test(v)) return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(n) ? "+55" + n : null;
    if (/^00/.test(v)) n = n.slice(2); else if (!/^\+/.test(v)) return null;
    return /^[1-9]\d{7,14}$/.test(n) ? "+" + n : null;
  }
  pais.addEventListener("change", function () { tel.placeholder = pais.value === "BR" ? "(11) 91234-5678" : "+351 912 345 678"; });
  f.addEventListener("focusin", function () { if (!iniciou) { iniciou = true; evento("mv_form_start"); } });
  function falha(c, m) { [].forEach.call(f.elements, function (x) { x.removeAttribute("aria-invalid"); }); erro.textContent = m; if (c) { c.setAttribute("aria-invalid", "true"); c.focus(); } }
  var limpo = function (s) { return String(s).normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase(); };
  function ack(b, s) {
    var l = b && b.lead;
    return !!(l && Number.isSafeInteger(l.id) && l.id > 0 && l.register_form === s.form && l.status === "active" && l.origin === "Cadastro formulario" &&
      limpo(l.name) === limpo(s.nome) && limpo(l.email) === limpo(s.email) && digitos(String(l.phone)) === digitos(s.tel));
  }
  f.addEventListener("submit", async function (ev) {
    ev.preventDefault(); if (travado) return; ok.textContent = ""; falha(null, "");
    if (f.elements.site.value) return;
    var nome = f.elements.nome.value.trim(), email = f.elements.email.value.trim(), t = e164();
    if (nome.length < 3) return falha(f.elements.nome, "Escreva seu nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return falha(f.elements.email, "Confira o e-mail: falta algo no endereço.");
    if (!t) return falha(tel, pais.value === "BR" ? "Confira o telefone: use DDD e número." : "Comece o número com + e o código do país.");
    var renda = f.elements.renda;
    if (!renda.value) return falha(renda, "Escolha a faixa de renda. Se preferir, marque “Não informar”.");
    evento("mv_form_submit_attempt");
    var G = C.greenn || {};
    if (!G.form_id || C.hosts.indexOf(location.hostname) < 0) { ok.textContent = "Dados conferidos. O envio ainda não está ativo neste endereço."; return; }
    travado = true; bt.disabled = true; bt.textContent = "Enviando...";
    var ac = new AbortController(), to = setTimeout(function () { ac.abort(); }, 15000), p = new FormData(), projeto = html.nome || "MoreVibra";
    p.append("tenant_id", G.tenant_id); p.append("form_id", G.form_id); p.append("title", G.title); p.append("nome", nome); p.append("email", email); p.append("telefone", t);
    p.append("project_name", projeto); p.append("renda", renda.value); if (f.dataset.nota) p.append("intent_type", f.dataset.nota);
    var id = w.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    if (permitido()) { p.append("event_id", id); p.append("conversion_page", location.pathname); var tq = ler("sessionStorage", TOQUE) || {}; Object.keys(tq).forEach(function (k) { p.append(k, tq[k]); }); }
    try {
      var r = await fetch(G.endpoint, { method: "POST", body: p, mode: "cors", credentials: "omit", signal: ac.signal });
      if (!r.ok) throw new Error("http");
      var corpo = null; try { corpo = await r.json(); } catch (e) {}
      if (r.status !== 200 || !ack(corpo, { form: Number(G.form_id), nome: nome, email: email, tel: t })) {
        falha(null, "Não conseguimos confirmar o recebimento. Para não duplicar seu cadastro, não vamos reenviar sozinhos. Tente de novo mais tarde."); bt.textContent = "Envio não confirmado"; return;
      }
      gravar("sessionStorage", LEAD, { em: Date.now(), projeto: projeto, id: id }); location.assign("/obrigado/");
    } catch (e) {
      travado = false; bt.disabled = false; bt.textContent = bt.dataset.t; falha(null, "Não foi possível enviar agora. Confira a conexão e tente de novo.");
    } finally { clearTimeout(to); }
  });
})();
