/* MV · origem do lead (atribuição de sessão) para o Form 49.
 * Portado do MoreNumTegra (src-greenn/preview/runtime.js, bloco MNT_ATTRIBUTION, main 66cdcdf9, issue #733).
 * Mesmas regras; mudam só as chaves (mv.*), o domínio e o cookie do GA4 (vem de MV_CONFIG.ga4Id).
 * Nada daqui vai para dataLayer, URL ou console. Falha aqui NUNCA impede o cadastro. */
(function (window, document) {
  "use strict";
  if (window.MVAttribution) return;

  // MV_ATTRIBUTION_BEGIN
  // Aquisição (de onde a visita veio) separada da conversão (onde e quando o formulário foi enviado).
  // - A URL só é lida depois do consentimento; cada categoria guarda apenas os próprios campos.
  // - Um toque é sempre UMA chegada inteira: campos de chegadas diferentes nunca são combinados.
  // - Navegação interna não é toque. Direto não substitui o último toque não direto.
  // - Sessão da aba, janela fixa de 24 h. Nunca guarda query bruta, hash de query, nome, e-mail ou telefone.
  // - Revogar apaga a categoria e deixa uma trava sem identificadores: reconceder não restaura o que foi apagado.
  const ATTRIBUTION_KEY = "mv.attribution.session.v1";
  const ATTRIBUTION_TTL_MS = 24 * 60 * 60 * 1000;
  const ATTRIBUTION_TOUCHES = Object.freeze(["first", "last", "last_non_direct"]);
  const ATTRIBUTION_FIELDS = Object.freeze({
    analytics: Object.freeze(["original_referrer","landing_page","utm_source","utm_medium","utm_campaign","utm_term",
      "utm_content","utm_id","traffic_source","traffic_medium","traffic_channel"]),
    marketing: Object.freeze(["gclid","gbraid","wbraid","fbclid","ttclid","msclkid","li_fat_id"])
  });
  const ATTRIBUTION_CAMPAIGN = Object.freeze([...ATTRIBUTION_FIELDS.analytics.slice(2), ...ATTRIBUTION_FIELDS.marketing]);
  const ATTRIBUTION_KINDS = Object.freeze(Object.keys(ATTRIBUTION_FIELDS));
  let attributionMemory = null; // cópia em texto para quando o sessionStorage não está disponível
  let attributionReadable = true;
  let attributionSynced = false; // este documento já conferiu o consentimento
  let consentForeign = false; // a última mudança veio de outra aba ou documento
  let arrivalAt = Date.now();
  const documentAt = arrivalAt;
  let restoredAt = 0; // última volta deste documento pelo cache de navegação

  // A memória do Consent V3 pode estar velha: uma página restaurada do cache não vê a escolha feita em outra.
  // Ordem de confiança: escolha feita neste documento depois de carregar ou voltar; escolha gravada; e, com o
  // armazenamento ilegível, a memória, desde que a página não tenha voltado do cache. A trava de revogação do
  // Consent V3 na aba restringe qualquer uma que não seja posterior a ela. Sem registro para conferir, nada opcional é liberado.
  function storedConsent() {
    const memory = window.MVConsent?.get?.();
    let record = null;
    try {
      const raw = window.localStorage.getItem("mv.consent.v3");
      try {
        const saved = JSON.parse(raw);
        if (saved?.version === 3 && Number.isSafeInteger(saved.savedAt) && saved.expiresAt > Date.now()) record = saved;
      } catch (_) {}
    } catch (_) { record = memory && restoredAt ? null : memory; }
    if (memory && memory.savedAt >= Math.max(documentAt, restoredAt) && memory.savedAt > (record?.savedAt || 0)) record = memory;
    if (!record) return record;
    let lock = null;
    try { lock = JSON.parse(window.sessionStorage.getItem("mv.consent.v3.revoked")); } catch (_) {}
    return Number.isSafeInteger(lock?.at) && record.savedAt <= lock.at ? {savedAt: lock.at, originNotice: record.originNotice,
      analytics: record.analytics === true && lock.analytics === true,
      marketing: record.marketing === true && lock.marketing === true} : record;
  }

  // Origem e identificadores só vão à Green com aceite dado depois do aviso que cita esse uso (originNotice, Consent V3).
  function consentAllows(kind) {
    if (window.MVConsent?.allowed(kind) !== true) return false;
    const record = storedConsent();
    return record?.[kind] === true && record.originNotice === 1;
  }

  function attributionPath(path) {
    return /^\/(?:[a-z0-9_-]+\/)*$/.test(path) && !/\d{10,}/.test(path) ? path : "";
  }

  function attributionValue(key, raw) {
    const value = typeof raw === "string" ? raw : "";
    if (!value) return "";
    if (ATTRIBUTION_FIELDS.marketing.includes(key)) return /^[A-Za-z0-9_.~-]{1,500}$/.test(value) ? value : "";
    if (key === "original_referrer") return /^https?:\/\/[A-Za-z0-9.-]{1,253}(?::\d{1,5})?$/.test(value) ? value : "";
    if (key === "landing_page") {
      const origin = window.location.origin;
      return value.startsWith(origin + "/") && attributionPath(value.slice(origin.length)) ? value : "";
    }
    return /^[\p{L}\p{N} _.-]{1,120}$/u.test(value) &&
      (!/^[\d .-]+$/.test(value) || value.length < 10 || key === "utm_id") ? value : "";
  }

  // Lê a chegada deste documento. Só devolve valores das categorias autorizadas em `kinds`.
  function readArrival(kinds) {
    const params = new URLSearchParams(window.location.search);
    const param = key => params.getAll(key).length === 1 ? params.get(key) : "";
    let ref = null;
    try { if (document.referrer) ref = new URL(document.referrer); } catch (_) {}
    const raw = {
      original_referrer: ref && /^https?:$/.test(ref.protocol) ? ref.origin : "",
      landing_page: window.location.origin + window.location.pathname,
      traffic_source: param("traffic_source") || param("utm_source"),
      traffic_medium: param("traffic_medium") || param("utm_medium")
    };
    const value = key => attributionValue(key, key in raw ? raw[key] : param(key));
    const arrival = {
      internal: !!ref && (ref.origin === window.location.origin || /(?:^|\.)morevibraresidencial\.com\.br$/.test(ref.hostname)),
      // Qualquer sinal de campanha, mesmo parcial, inválido ou não autorizado, impede tratar a chegada como direta
      // e herdar o anúncio anterior. Daqui só sai o sim ou não; o valor recusado não é guardado.
      direct: !document.referrer && !ATTRIBUTION_CAMPAIGN.some(key => params.has(key)),
      analytics: {}, marketing: {}
    };
    for (const kind of kinds) for (const key of ATTRIBUTION_FIELDS[kind]) {
      const found = value(key);
      if (found) arrival[kind][key] = found;
    }
    return arrival;
  }

  function loadAttribution() {
    let text = null, state = null;
    try { text = window.sessionStorage.getItem(ATTRIBUTION_KEY); attributionReadable = true; }
    catch (_) { attributionReadable = false; }
    try { state = JSON.parse(text || attributionMemory || "null"); } catch (_) {}
    if (!state || state.v !== 1) return null;
    const flags = source => ({analytics: source?.analytics === true, marketing: source?.marketing === true});
    const expires = Number.isSafeInteger(state.expires_at) ? state.expires_at : 0;
    const now = Date.now(), alive = expires > now && expires <= now + ATTRIBUTION_TTL_MS;
    const clean = {v: 1, expires_at: expires, consent_at: Number.isSafeInteger(state.consent_at) ? state.consent_at : 0,
      on_last: alive && state.on_last === true, granted: flags(state.granted), blocked: flags(state.blocked)};
    for (const name of ATTRIBUTION_TOUCHES) {
      const touch = alive ? state[name] : null;
      clean[name] = null;
      if (!touch || !Number.isSafeInteger(touch.at)) continue;
      clean[name] = {at: touch.at, direct: touch.direct === true, analytics: {}, marketing: {}};
      for (const kind of ATTRIBUTION_KINDS) for (const key of ATTRIBUTION_FIELDS[kind]) {
        const found = attributionValue(key, touch[kind]?.[key]);
        if (found) clean[name][kind][key] = found;
      }
    }
    return clean;
  }

  function saveAttribution(state) {
    attributionMemory = JSON.stringify(state);
    if (!attributionReadable) return;
    try { window.sessionStorage.setItem(ATTRIBUTION_KEY, attributionMemory); }
    catch (_) { try { window.sessionStorage.removeItem(ATTRIBUTION_KEY); } catch (_) {} }
  }

  // Roda ao carregar, ao voltar do cache, a cada mudança de consentimento e no envio. Devolve o estado vigente ou null.
  function syncAttribution() {
    const allowed = consentAllows;
    let state = loadAttribution();
    if (!state) {
      if (!ATTRIBUTION_KINDS.some(allowed)) return null;
      state = {v: 1, expires_at: 0, consent_at: 0, on_last: false, granted: {}, blocked: {}, first: null, last: null, last_non_direct: null};
    }
    const touches = () => ATTRIBUTION_TOUCHES.map(name => state[name]).filter(Boolean);
    // Escolha regravada fora deste documento pode ter sido revogação seguida de novo aceite: na dúvida, trava.
    const inMemory = window.MVConsent?.get?.()?.savedAt || 0;
    const consentAt = storedConsent()?.savedAt || inMemory;
    const unseen = state.consent_at > 0 && state.consent_at !== consentAt &&
      (!attributionSynced || consentForeign || inMemory !== consentAt);
    attributionSynced = true;
    consentForeign = false;
    state.consent_at = consentAt;
    for (const kind of ATTRIBUTION_KINDS) {
      if (state.granted[kind] && (unseen || !allowed(kind))) state.blocked[kind] = true;
      state.granted[kind] = allowed(kind);
      if (!allowed(kind) || state.blocked[kind]) for (const touch of touches()) touch[kind] = {};
    }
    const usable = ATTRIBUTION_KINDS.filter(kind => state.granted[kind] && !state.blocked[kind]);
    if (!usable.length) {
      for (const name of ATTRIBUTION_TOUCHES) state[name] = null;
      state.expires_at = 0;
    } else if (Date.now() - arrivalAt < ATTRIBUTION_TTL_MS) observeArrival(state, usable, touches);
    // Só é verdadeiro enquanto a aba está na própria página do último toque.
    state.on_last = !!state.last && state.last.at === arrivalAt;
    saveAttribution(state);
    return state;
  }

  function observeArrival(state, usable, touches) {
    const arrival = readArrival(usable);
    if (arrival.internal) return;
    const type = window.performance?.getEntriesByType?.("navigation")?.[0]?.type;
    const repeated = type === "reload" || type === "back_forward";
    // Recarregar a página do último toque não cria toque; permite completar a categoria aceita depois.
    // UTMs iguais não provam a mesma chegada: voltar no histórico nunca completa outro toque.
    if (type === "reload" && state.on_last && state.last && arrival.analytics.landing_page &&
        JSON.stringify(arrival.analytics) === JSON.stringify(state.last.analytics)) arrivalAt = state.last.at;
    const known = touches().filter(touch => touch.at === arrivalAt);
    for (const touch of known) for (const kind of usable)
      if (!Object.keys(touch[kind]).length) touch[kind] = {...arrival[kind]};
    // Voltar, recarregar ou restaurar do cache não reabre uma campanha antiga nem uma janela vencida.
    if (known.length || (repeated && state.expires_at) || (state.last && arrivalAt < state.last.at)) return;
    const touch = {at: arrivalAt, direct: arrival.direct, analytics: arrival.analytics, marketing: arrival.marketing};
    if (!state.first) { state.first = touch; state.expires_at = arrivalAt + ATTRIBUTION_TTL_MS; }
    state.last = touch;
    if (!touch.direct) state.last_non_direct = touch;
  }

  // O CRM só tem um conjunto de campos de origem: vai inteiro do último toque não direto (ou do direto, se for o único).
  // Primeiro e último toques ficam na sessão até a Greenn ter campos próprios validados.
  function acquisitionForCrm() {
    try {
      const state = syncAttribution();
      const touch = state && (state.last_non_direct || state.last);
      return {...touch?.analytics, ...touch?.marketing, blocked: state?.blocked.marketing === true};
    } catch (_) { return {}; }
  }
  // MV_ATTRIBUTION_END

  // Campos opcionais do Form 49: origem do toque da sessão e conversão da página atual. Devolve [[chave, valor], ...].
  // ctx: { project: nome canônico ou "", placement: "form_49" | "whatsapp_modal", intent: motivo do modal ou "" }
  function fields(ctx) {
    const out = [];
    const put = (key, value) => { if (value) out.push([key, value]); };
    try {
      // RESF: a página do envio faz parte do pedido e vai sempre, em qualquer formulário (só o caminho, sem parâmetros).
      put("conversion_page", attributionPath(window.location.pathname));
      const c = ctx || {};
      put("project_name", c.project);
      put("form_placement", c.placement);
      put("intent_type", c.intent);
      const analytics = consentAllows("analytics"), marketing = consentAllows("marketing");
      const acquisition = acquisitionForCrm(); // antes da saída: sem consentimento, também apaga o que restou
      if (!analytics && !marketing) return out;
      if (analytics) {
        const id = window.crypto?.randomUUID?.();
        put("mnt-event-id", id); // nome do campo no catálogo da Greenn; o prefixo é histórico e comum aos dois sites
        put("event_id", id);
      }
      const gaCookie = "_ga_" + String(window.MV_CONFIG?.ga4Id || "").replace(/^G-/, "");
      const cookies = new Map();
      try {
        for (const pair of document.cookie.split(/;\s*/)) {
          const i = pair.indexOf("="), name = pair.slice(0, i);
          if ((analytics && (name === "_ga" || name === gaCookie)) ||
              (marketing && ["_fbc", "_fbp", "_ttp"].includes(name))) cookies.set(name, pair.slice(i + 1));
        }
      } catch (_) { /* Cookies bloqueados: vale a origem da URL. */ }
      if (analytics) {
        for (const key of ATTRIBUTION_FIELDS.analytics) put(key, acquisition[key]);
        const client = /^GA\d+\.\d+\.(\d+\.\d+)$/.exec(cookies.get("_ga") || "");
        if (client) put("ga_client_id", client[1]);
        const ga = cookies.get(gaCookie) || "";
        const old = /^GS1\.\d+\.(\d+)\.(\d+)(?:\.|$)/.exec(ga);
        const parts = /^GS2\.\d+\./.test(ga) ? ga.split(".").slice(2).join(".").split("$") : [];
        put("ga_session_id", old?.[1] || parts.find(s => /^s\d+$/.test(s))?.slice(1));
        put("ga_session_number", old?.[2] || parts.find(s => /^o\d+$/.test(s))?.slice(1));
      }
      if (marketing) {
        for (const key of ATTRIBUTION_FIELDS.marketing) put(key, acquisition[key]);
        for (const key of ["fbc", "fbp"]) {
          // _fbc carrega o fbclid: depois de uma revogação ele também não volta nesta sessão.
          const value = key === "fbc" && acquisition.blocked ? "" : cookies.get("_" + key);
          if (value && /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_-]{1,500}$/.test(value)) put(key, value);
        }
        const ttp = cookies.get("_ttp");
        if (ttp && /^[A-Za-z0-9_.~-]{1,500}$/.test(ttp)) put("ttp", ttp);
      }
    } catch (_) { /* Metadado opcional nunca impede o cadastro. */ }
    return out;
  }

  try { syncAttribution(); } catch (_) {}
  document.addEventListener("mv:consent-changed", () => { try { syncAttribution(); } catch (_) {} });
  // Captura: precisa rodar antes do ouvinte de storage do Consent V3, que relê a escolha e avisa a página.
  window.addEventListener?.("storage", event => { if (event.key === null || event.key === "mv.consent.v3") consentForeign = true; }, true);
  window.addEventListener?.("pageshow", event => { try { if (event.persisted) { restoredAt = Date.now(); syncAttribution(); } } catch (_) {} }, true); // captura: roda antes do consent.js, que pode interromper o aviso
  window.MVAttribution = Object.freeze({ fields });
})(window, document);
