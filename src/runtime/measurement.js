/* MV · instrumentação semântica (dataLayer).
 * Só emite com host canônico + consentimento de analytics. Nenhum PII, texto livre, selected_unit
 * ou identificador de lead entra no dataLayer. Cada evento redefine TODO o contexto (anti-resíduo). */
(function (w, d) {
  "use strict";
  if (w.__mvMeasurementBound) return;
  w.__mvMeasurementBound = true;
  var V = 1, N = "not_applicable";
  var ENUMS = Object.freeze({
    section_target: ["portfolio", "project", "projects", "region", "guide"],
    placement: ["header_nav", "hero", "content", "floating", "footer", "form_49", "whatsapp_modal"],
    component_type: ["not_applicable", "logo", "navigation", "area_selector", "gallery", "floorplan", "siteplan", "faq"],
    intent_type: ["whatsapp_contact", "request_conditions", "request_project_conditions", "request_plan", "request_location"]
  });
  var PLACE_MAP = { header: "header_nav", hero: "hero", floating: "floating", content: "content", form: "form_49" };

  function uuid() {
    try { if (w.crypto && w.crypto.randomUUID) return w.crypto.randomUUID(); } catch (e) {}
    return "mv-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }
  function pageMeta() {
    var s = d.documentElement.dataset || {};
    return {
      page_identity: String(s.mvPageIdentity || "mv_home"),
      product_identity: String(s.mvProductIdentity || "mv_portfolio"),
      route: String(s.mvRoute || (w.location && w.location.pathname) || "/")
    };
  }
  function isProject() { return pageMeta().product_identity !== "mv_portfolio"; }
  function ok() { return !!(w.MVConsent && w.MVConsent.allowed("analytics")); }
  // Nome comercial canônico para eventos: vem do contrato do adaptador; vazio, "hub" ou "indeciso" = N
  // (indecisão NÃO é empreendimento). Valor desconhecido/manipulado também vira N.
  function proj(slugOrName) {
    var v = String(slugOrName || "").trim(), C = w.MVForm49 && w.MVForm49.contract;
    if (!v || v === "hub" || !C || v === C.undecided) return N;
    if (Object.prototype.hasOwnProperty.call(C.projects, v)) return C.projects[v];
    for (var k in C.projects) if (k !== C.undecided && C.projects[k] === v) return v;
    return N;
  }

  // Linha de base completa: o dataLayer do GTM é "pegajoso", então todo campo é reescrito a cada evento.
  function emit(event, funnel, p, eventId) {
    if (!ok()) return false;
    var o = {
      event: event, mv_event_id: eventId || uuid(), mv_event_version: V,
      page_identity: N, product_identity: N, route: N,
      funnel_stage: funnel, placement: N, intent_type: N, contact_channel: N,
      project_name: N, offer_name: N, component_type: N, section_target: N, selected_area_m2: null,
      filter_dimension: N, filter_value: N, result_count: null, search_state: N, search_location: N, faq_item: N,
      // Família do formulário: reescrita em TODO evento para o dataLayer "pegajoso" não herdar valores.
      // Sentinelas: string "not_applicable" (form_provider, form_name, lead_method, form_id). form_id é
      // número 49 só nos eventos de formulário; fora deles vale a sentinela string.
      form_provider: N, form_id: N, form_name: N, lead_method: N
    };
    var m = pageMeta(); for (var a in m) o[a] = m[a];
    for (var k in p) o[k] = p[k];
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push(o);
    return true;
  }
  function el(t) { return t && t.nodeType === 1 ? t : t && t.parentElement || null; }

  // page_view: exatamente um por documento consentido (inclui o primeiro aceite de analytics).
  function pageView() {
    if (w.__mvPageViewSent || !ok()) return;
    w.__mvPageViewSent = true;
    emit("mv_page_view", "discovery", { placement: "content" });
  }

  function placementOf(t) {
    if (t.closest("header.topo")) return "header_nav";
    if (t.closest(".hero") || t.closest(".abre")) return "hero";
    if (t.closest(".wa-float") || t.closest(".barra")) return "floating";
    if (t.closest("footer")) return "footer";
    return "content";
  }
  function section(target, place, extra) {
    if (ENUMS.section_target.indexOf(target) === -1 || ENUMS.placement.indexOf(place) === -1) return false;
    var o = { section_target: target, placement: place, component_type: "navigation" };
    for (var k in extra) o[k] = extra[k];
    if (ENUMS.component_type.indexOf(o.component_type) === -1) return false;
    return emit("mv_section_click", "consideration", o);
  }
  function intent(type, channel, place, project) {
    if (ENUMS.intent_type.indexOf(type) === -1) return false;
    return emit("mv_intent", "intent", { intent_type: type, contact_channel: channel, placement: place, project_name: proj(project) });
  }

  function onClick(e) {
    var x = el(e.target); if (!x || !ok()) return;
    var wa = x.closest("a[data-wa]");
    if (wa) { intent("whatsapp_contact", "whatsapp", PLACE_MAP[wa.getAttribute("data-place")] || placementOf(wa), wa.getAttribute("data-project")); return; }
    var a = x.closest("a[href]"); if (!a) return;
    var href = a.getAttribute("href") || "", it = a.getAttribute("data-intent");
    if (it && href === "#formulario") { intent(it, "form", placementOf(a), pageMeta().product_identity); return; }
    if (href.charAt(0) === "#") return;
    var u; try { u = new URL(a.href, w.location.origin); } catch (err) { return; }
    if (u.origin !== w.location.origin) return;
    var clean = function (p) { return p.replace(/\/+$/, "") || "/"; };
    var path = clean(u.pathname);
    if (path === clean(w.location.pathname)) return;
    if (path === "/") { section("portfolio", placementOf(a), { component_type: a.classList.contains("marca") ? "logo" : "navigation" }); return; }
    if (path === "/empreendimentos") { section("projects", placementOf(a), {}); return; }
    if (/^\/regioes\/[a-z-]+$/.test(path)) { section("region", placementOf(a), {}); return; }
    if (path === "/minha-casa-minha-vida" || path === "/apartamento-na-planta") { section("guide", placementOf(a), {}); return; }
    if (/^\/empreendimentos\/[a-z0-9-]+$/.test(path)) section("project", placementOf(a), { project_name: proj(path.split("/").pop()) });
    // Um clique é uma tentativa de navegação, não prova de chegada.
  }

  // Formulário: lê só o enum de projeto (nunca valores digitados).
  function formEl(t) { return t && t.closest ? t.closest("#mv-lead-form,#mv-wag-form") : null; }
  function formProject() {
    var f = d.getElementById("mv-lead-form"); if (!f) return "";
    var sel = f.querySelector('[name="project"]');
    return (sel && sel.value) || f.getAttribute("data-project") || "";
  }
  var started = (typeof WeakSet === "function") ? new WeakSet() : { has: function () { return false; }, add: function () {} };
  var FORM = { contact_channel: "form", form_provider: "greenn", form_id: 49, form_name: "MoreVibra", placement: "form_49" };
  function formCtx(f) {
    var wa = f.id === "mv-wag-form", o = { project_name: proj(wa ? pageMeta().product_identity : formProject()) };
    for (var k in FORM) o[k] = FORM[k];
    if (wa) o.placement = "whatsapp_modal";
    return o;
  }
  function start(f) { if (!f || started.has(f)) return; started.add(f); emit("mv_form_start", "intent", formCtx(f)); }
  function onFieldInteraction(e) {
    var t = el(e.target); if (!t || !ok()) return;
    // O modal chama focus() ao abrir, inclusive no timer. Não contar esse foco como início.
    if (e.type === "focusin" && t.closest && t.closest("#mv-wag-form")) return;
    if (t.matches && t.matches('input:not([type="hidden"]):not([name="website"]),select,textarea')) start(formEl(t));
  }
  function onSubmit(e) {
    var f = formEl(el(e.target)); if (!f || !ok()) return;
    start(f);
    emit("mv_form_submit_attempt", "intent", formCtx(f));
  }
  // mv_lead_success: SÓ na rota /obrigado/, a partir do marcador consumido (snapshot imutável, não PII).
  // Nunca relê o formulário. snap = { project, page_identity, product_identity, lang } já validado.
  var ID_RE = /^[a-z0-9_-]{1,64}$/;
  function leadSuccess(snap) {
    if (w.__mvLeadSuccessSent || !ok() || !snap) return false;
    // MV-QA-03: só na rota /obrigado/ (nunca emite em "/", hub ou página de projeto) e só com par
    // page/product/idioma publicado pelo build. Não é defesa contra cliente malicioso.
    var pm = pageMeta(), path = String(w.location && w.location.pathname || "").replace(/\/+$/, "");
    if (path !== "/obrigado" || pm.route.replace(/\/+$/, "") !== "/obrigado") return false;
    // Só o fluxo de consumo (lead-marker.consume com registro persistido) produz um snapshot aceito.
    // Chamada direta com objeto avulso, sem marcador, é rejeitada. Não é antifraude contra JS deliberado.
    if (!w.MVLeadMarker || typeof w.MVLeadMarker.isConsumed !== "function" || !w.MVLeadMarker.isConsumed(snap)) return false;
    if (!ID_RE.test(String(snap.page_identity)) || !ID_RE.test(String(snap.product_identity))) return false;
    if (snap.lang !== "pt-BR" && snap.lang !== "zh-Hans") return false;
    var ids = (w.MV_CONFIG && w.MV_CONFIG.ids) || [], okPair = false, okProj = snap.project === "";
    for (var i = 0; i < ids.length; i++) {
      if (ids[i][0] === snap.page_identity && ids[i][1] === snap.product_identity && ids[i][2] === snap.lang) okPair = true;
      if (snap.project !== "" && ids[i][1] === snap.project && ids[i][1] !== "mv_portfolio") okProj = true;
    }
    if (!okPair || !okProj) return false;
    w.__mvLeadSuccessSent = true;
    var o = { project_name: proj(snap.project), page_identity: snap.page_identity, product_identity: snap.product_identity, lead_method: "green_form_49" };
    for (var k in FORM) o[k] = FORM[k];
    var id = uuid();
    try { if (w.MVUPD) w.MVUPD.consume(w.MVLeadMarker.bindingOf(snap), id); } catch (_) {}
    return emit("mv_lead_success", "lead", o, id);
  }

  d.addEventListener("click", onClick, true);
  d.addEventListener("focusin", onFieldInteraction, true);
  d.addEventListener("input", onFieldInteraction, true);
  d.addEventListener("pointerdown", onFieldInteraction, true);
  d.addEventListener("submit", onSubmit, true);
  d.addEventListener("mv:consent-changed", pageView);
  pageView();
  w.MVMeasure = Object.freeze({ ENUMS: ENUMS, emit: emit, leadSuccess: leadSuccess });
})(window, document);
