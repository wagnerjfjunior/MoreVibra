/* MV Consent V3: gerenciador único, vanilla e consent-first.
 * Referência funcional: MoreNumTegra consent-v3.js (adaptado, não copiado às cegas).
 * Contratos públicos: window.MVConsent, chave mv.consent.v3, flag window.__mvClarityLoaded.
 * Os quatro sinais do Consent Mode começam "denied". Analytics e marketing são preferências separadas. */
(function (w, d) {
  "use strict";
  if (w.MVConsent) return;
  var C = w.MV_CONFIG || {};
  var KEY = "mv.consent.v3";
  var DAYS = 365, TTL = DAYS * 86400000;
  var GTM = C.gtmId || "", CLARITY = C.clarityId || "";
  var HOSTS = Array.isArray(C.hosts) ? C.hosts : [];
  // Só o host canônico mede. Previews, localhost e o apex não carregam GTM nem Clarity.
  var live = HOSTS.indexOf(w.location.hostname) !== -1;
  var PUBLIC_SUFFIXES = ["com.br", "net.br", "org.br", "gov.br", "edu.br"];
  var state = null, gtmStarted = false, clarityStarted = false, ui = null, manage = null, opened = false;
  var zero = { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };

  w.dataLayer = w.dataLayer || [];
  function gtag() { w.dataLayer.push(arguments); }
  function flags(p) {
    return {
      analytics_storage: p && p.analytics ? "granted" : "denied",
      ad_storage: p && p.marketing ? "granted" : "denied",
      ad_user_data: p && p.marketing ? "granted" : "denied",
      ad_personalization: p && p.marketing ? "granted" : "denied"
    };
  }
  // MV-QA-02 · tentativa de supressão do GA4 pelo mecanismo documentado window["ga-disable-<ID>"].
  // O ID vem SOMENTE de config.ga4Id (sem fallback, sem ID no runtime; o build falha se ele faltar com GTM
  // configurado). Regra: o GA4 só fica liberado quando host canônico E analytics autorizado. Revogar só
  // marketing NÃO desliga o GA4. Ordem: a flag nasce LIGADA antes do consent default e é reavaliada ANTES
  // de qualquer limpeza (save/storage). A flag PRETENDE suprimir; o efeito no Analytics Native / hits
  // user_engagement ainda NÃO está comprovado pelo fornecedor (homologação real pendente).
  var GA = /^G-[A-Z0-9]{6,12}$/.test(String(C.ga4Id || "")) ? String(C.ga4Id) : "";
  function gate(p) {
    if (!GA) return;
    try { w["ga-disable-" + GA] = !(live && p && p.analytics === true); } catch (e) {}
  }
  gate(null);
  gtag("consent", "default", zero);
  w.dataLayer.push({ event: "default_consent", analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });

  // Chave antiga (v1, "granted"/"denied") nunca concede nada: é apagada. A atribuição por UTM
  // não é mais persistida pelo site (o Google tag lê a URL só depois do consentimento).
  try { w.localStorage.removeItem("mv.consent.v1"); } catch (e) {}
  try { w.sessionStorage.removeItem("mv.toque.v1"); w.sessionStorage.removeItem("mv.lead.pending.v1"); } catch (e) {}

  // Aviso que cita a Meta: só existe com a Meta ligada no config. Marketing aceito antes dele não libera a Meta,
  // e o aceite de e-mail/telefone (UPD) dado só para o Google também não vale para os dois.
  var META = !!(C.gateway && C.gateway.key), UPDN = META ? 3 : 2;
  function parse(raw) {
    try {
      var p = JSON.parse(raw);
      if (!p || p.version !== 3 || typeof p.analytics !== "boolean" || typeof p.marketing !== "boolean" || !Number.isSafeInteger(p.savedAt) || !Number.isSafeInteger(p.expiresAt)) return null;
      if (p.savedAt > Date.now() || p.expiresAt !== p.savedAt + TTL || p.expiresAt <= Date.now()) return null;
      return { version: 3, analytics: p.analytics, marketing: p.marketing, upd: p.updNotice===UPDN && p.upd===true && p.analytics && p.marketing, updNotice:p.updNotice===UPDN?UPDN:0, metaNotice:p.metaNotice===1?1:0, originNotice:p.originNotice===1?1:0, savedAt: p.savedAt, expiresAt: p.expiresAt };
    } catch (e) { return null; }
  }
  // Tombstone de revogação (sessionStorage, só reduz permissões): usado quando não dá para regravar nem apagar
  // o registro em localStorage. Um registro salvo ANTES da revogação nunca concede mais do que o tombstone.
  var REV_KEY = "mv.consent.v3.revoked";
  function tomb() {
    try {
      var t = JSON.parse(w.sessionStorage.getItem(REV_KEY));
      if (t && Number.isSafeInteger(t.at) && typeof t.analytics === "boolean" && typeof t.marketing === "boolean") return t;
    } catch (e) {}
    return null;
  }
  // peek(): distingue "leitura indisponível" (null) de "registro ausente/inválido" ({ rec: null }).
  function peek() { try { return { rec: parse(w.localStorage.getItem(KEY)) }; } catch (e) { return null; } }
  function grants(rec, p) { return !!rec && ((rec.analytics && !p.analytics) || (rec.marketing && !p.marketing) || (rec.upd && !p.upd)); }
  function read() {
    var r; try { r = parse(w.localStorage.getItem(KEY)); } catch (e) { return null; }
    var t = r && tomb();
    if (t && r.savedAt <= t.at) r = { version: 3, analytics: r.analytics && t.analytics, marketing: r.marketing && t.marketing, upd:!!(r.upd && t.upd===true && t.analytics && t.marketing), updNotice:r.updNotice, metaNotice:r.metaNotice, originNotice:r.originNotice, savedAt: r.savedAt, expiresAt: r.expiresAt };
    return r;
  }
  function allowed(kind) { if (kind === "meta") return !!(META && live && state && state.marketing === true && state.metaNotice === 1); return !!(live && state && state[kind] === true); }

  // Domínios candidatos para apagar cookies. Nunca usa slice(-2): em .com.br isso seria o sufixo público.
  function cookieDomains(host) {
    var out = ["", host, "." + host], labels = String(host).split(".");
    for (var i = 1; i <= labels.length - 2; i++) {
      var cand = labels.slice(i).join(".");
      if (cand.indexOf(".") === -1 || PUBLIC_SUFFIXES.indexOf(cand) !== -1) continue;
      out.push("." + cand);
    }
    return out;
  }
  var COOKIE_RE = /^(?:_ga(?:_|$)|_gid$|_gat(?:_|$)|_gcl_|_clck$|_clsk$|_fbp$|_fbc$)/;
  var STORAGE_RE = /^(?:_ga|_gcl|_clck|_clsk|clarity)/i;
  function cleanup() {
    try {
      var names = d.cookie.split(";").map(function (x) { return x.split("=")[0].trim(); }).filter(function (k) { return COOKIE_RE.test(k); });
      var domains = cookieDomains(w.location.hostname);
      names.forEach(function (name) {
        domains.forEach(function (domain) {
          d.cookie = name + "=; Max-Age=0; path=/; SameSite=Lax" + (domain ? "; domain=" + domain : "");
        });
      });
    } catch (e) {}
    // Cada storage é acessado dentro do seu próprio try (o getter pode lançar SecurityError): falha de um
    // não impede o outro nem o restante da revogação (apply/consent update/Clarity/UI).
    ["localStorage", "sessionStorage"].forEach(function (name) {
      var s;
      try { s = w[name]; } catch (e) { return; }
      try {
        var drop = [];
        for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k && STORAGE_RE.test(k)) drop.push(k); }
        drop.forEach(function (k) { s.removeItem(k); });
      } catch (e) {}
    });
  }

  function clarityConsent(p) {
    if (typeof w.clarity !== "function") return;
    var s = flags(p);
    try { w.clarity("consentv2", { ad_Storage: s.ad_storage, analytics_Storage: s.analytics_storage }); } catch (e) {}
    if (!p || !p.analytics) { try { w.clarity("consent", false); } catch (e) {} }
  }
  function maskForms() {
    // Mesmo contrato da tag Clarity do GTM: todo formulário é mascarado antes da gravação.
    try { var f = d.querySelectorAll("form"); for (var n = 0; n < f.length; n++) f[n].setAttribute("data-clarity-mask", "true"); } catch (e) {}
  }
  function loadClarityPartial() {
    // A tag do GTM só inicia o Clarity com analytics E marketing. Para só analytics o site carrega
    // o mesmo projeto uma única vez, com publicidade explicitamente negada.
    if (!live || !CLARITY || clarityStarted || !state || !state.analytics || state.marketing) return;
    clarityStarted = true;
    try { if (w.__mvClarityLoaded || d.querySelector("script[src*='clarity.ms/tag/']")) return; } catch (e) {}
    w.__mvClarityLoaded = true;
    maskForms();
    if (d.readyState === "loading" && d.addEventListener) d.addEventListener("DOMContentLoaded", maskForms);
    if (typeof w.clarity !== "function") w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
    clarityConsent(state);
    var j = d.createElement("script"); j.async = true; j.src = "https://www.clarity.ms/tag/" + encodeURIComponent(CLARITY);
    j.setAttribute("data-mv-clarity-partial", "");
    d.head.appendChild(j);
  }
  function loadGTM() {
    // Fail-closed: sem ID válido do GA4 o gate não funciona; então o GTM não carrega.
    if (!live || !GTM || !GA || gtmStarted) return;
    gtmStarted = true;
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    var j = d.createElement("script"); j.async = true; j.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(GTM);
    j.setAttribute("data-mv-gtm-v3", "");
    j.onload = function () { gate(state); if (state) gtag("consent", "update", flags(state)); clarityConsent(state); };
    d.head.appendChild(j);
  }
  // Velocidade real do visitante (RESF): arquivo único do núcleo, só depois do aceite de análise.
  var wvStarted = false;
  function loadWV() {
    if (!live || wvStarted) return;
    wvStarted = true;
    var j = d.createElement("script"); j.async = true; j.src = "/resf-web-vitals.js?v=1";
    j.setAttribute("data-resf-site", "mv");
    d.head.appendChild(j);
  }
  function same(a, b) { return !!a === !!b && (!a || (a.analytics === b.analytics && a.marketing === b.marketing && !!a.upd===!!b.upd)); }
  function announce(p) {
    // Os gatilhos legados do GTM recebem "accept" só no aceite total; preferências granulares
    // nunca disparam o evento antigo de conceder tudo.
    if (!p) return;
    var f = flags(p);
    var event = p.analytics && p.marketing ? "mv_consent_accept" : !p.analytics && !p.marketing ? "mv_consent_reject" : "mv_consent_preferences";
    w.dataLayer.push({
      event: event, mv_consent_version: 3, mv_consent_analytics: p.analytics, mv_consent_marketing: p.marketing,
      analytics_storage: f.analytics_storage, ad_storage: f.ad_storage, ad_user_data: f.ad_user_data, ad_personalization: f.ad_personalization
    });
  }
  function apply(p, notify) {
    var previous = state;
    state = p;
    gate(p);
    gtag("consent", "update", flags(p));
    if (!live) return;
    if (p && (p.analytics || p.marketing)) loadGTM();
    if (p && p.analytics) loadWV();
    if (p && p.analytics && !p.marketing) loadClarityPartial();
    clarityConsent(p);
    if (notify || (p && !previous && gtmStarted)) announce(p);
    if (notify && !same(previous, p)) d.dispatchEvent(new Event("mv:consent-changed"));
  }

  // Aviso de origem (23/12/2026): aceite anterior a ele segue valendo para análise e anúncios, mas não libera a origem
  // da visita na Green Sales (attribution.js). O banner volta, com a novidade em destaque, até nova escolha.
  function staleNotice(p) { return !!p && (p.analytics || p.marketing) && (p.originNotice !== 1 || (META && p.marketing && p.metaNotice !== 1)); }
  function syncUPDPreference() {
    if (!ui) return;
    var a=ui.querySelector("[data-mv-analytics]"), m=ui.querySelector("[data-mv-marketing]"), u=ui.querySelector("[data-mv-upd]");
    if (!a || !m || !u) return;
    u.disabled=!(a.checked && m.checked);
    if (u.disabled) u.checked=false;
  }
  function refreshUI() {
    if (!ui) return;
    ui.hidden = !!state && !opened && !staleNotice(state);
    var news = ui.querySelector("[data-mv-origin-news]"); if (news) news.hidden = !staleNotice(state);
    if (manage) manage.hidden = !ui.hidden;
    var a = ui.querySelector("[data-mv-analytics]"), m = ui.querySelector("[data-mv-marketing]");
    if (a) a.checked = !!(state && state.analytics);
    if (m) m.checked = !!(state && state.marketing);
    var u=ui.querySelector("[data-mv-upd]"); if(u)u.checked=!!(state&&state.upd);
    syncUPDPreference();
  }
  function reopen() {
    if (!ui) return;
    opened = true; refreshUI(); ui.hidden = false;
    var options = ui.querySelector("[data-mv-options]"); if (options) options.hidden = true;
    var custom = ui.querySelector("[data-mv-custom]"); if (custom) custom.setAttribute("aria-expanded", "false");
    var rej = ui.querySelector("[data-mv-reject]"); if (rej) rej.focus({ preventScroll: true });
  }
  function save(analytics, marketing, upd) {
    var prior = state, now = Date.now();
    var p = { version: 3, analytics: analytics === true, marketing: marketing === true, upd:upd===true&&analytics===true&&marketing===true, updNotice:UPDN, metaNotice:META?1:0, originNotice:1, savedAt: now, expiresAt: now + TTL };
    var persisted = false;
    try { w.localStorage.setItem(KEY, JSON.stringify(p)); persisted = true; } catch (e) {}
    var revoked = !!prior && ((prior.analytics && !p.analytics) || (prior.marketing && !p.marketing) || (prior.upd && !p.upd));
    // Revogar só o UPD (e-mail/telefone em hash) não descarrega tag nem apaga cookie: sem reload, o formulário preenchido não se perde.
    var tagRevoked = !!prior && ((prior.analytics && !p.analytics) || (prior.marketing && !p.marketing));
    // Revoga primeiro: a flag ga-disable é aplicada ANTES da limpeza. Ela pretende suprimir novos envios do
    // GA4 (efeito no fornecedor não comprovado); o que já estiver enfileirado no navegador não é
    // comprovadamente cancelado (por isso a página recarrega em seguida, quando seguro).
    gate(p);
    // Se NÃO gravou, o registro anterior (possivelmente concedido) ainda pode estar no storage. Fail-closed:
    // tenta apagá-lo e, se ainda concede mais que a nova escolha, grava o tombstone de sessão. Só recarrega
    // se a releitura não concede mais que p; do contrário NÃO recarrega (o reload reabriria o consentimento
    // antigo) e mantém a supressão em memória. Com storage totalmente inacessível não há persistência:
    // a escolha vale só neste documento e o banner/aviso de armazenamento aparece.
    // Erro de LEITURA não é ausência comprovada: só é seguro recarregar se (a) a releitura funcionou e não
    // resta registro mais permissivo, ou (b) o tombstone foi gravado e CONFIRMADO por releitura. Caso
    // contrário não recarrega. O tombstone é por aba/sessão: não sincroniza se o armazenamento
    // compartilhado estiver indisponível. Nada disso depende de backend.
    var safeReload = true;
    try {
      if (!persisted && revoked) {
        safeReload = false;
        try { w.localStorage.removeItem(KEY); } catch (e) {}
        var v = peek();
        if (v && !grants(v.rec, p)) safeReload = true;
        else {
          try { w.sessionStorage.setItem(REV_KEY, JSON.stringify({ at: now, analytics: p.analytics, marketing: p.marketing, upd:p.upd===true })); } catch (e) {}
          var t = tomb();
          safeReload = !!t && t.at === now && t.analytics === p.analytics && t.marketing === p.marketing && !!t.upd===!!p.upd;
        }
      } else if (persisted) { try { w.sessionStorage.removeItem(REV_KEY); } catch (e) {} }
    } catch (e) { safeReload = false; }
    // Falha de limpeza nunca impede a revogação em memória, o consent update, o Clarity nem a UI.
    try { if (tagRevoked) cleanup(); } catch (e) {}
    apply(p, !same(prior, p));
    // Mesma escolha, aviso novo: avisa os scripts da página sem repetir o evento de consentimento no GTM.
    if (live && staleNotice(prior) && same(prior, p)) d.dispatchEvent(new Event("mv:consent-changed"));
    opened = false; refreshUI();
    if (manage && !manage.hidden) manage.focus({ preventScroll: true });
    if (!persisted && ui) {
      var note = ui.querySelector("[data-mv-storage-warning]");
      if (note) { note.hidden = false; ui.hidden = false; opened = true; if (manage) manage.hidden = true; }
    }
    // Um script de terceiros já carregado não pode ser descarregado: recarrega para que o gate o impeça.
    if (tagRevoked && safeReload) w.location.reload();
    return true;
  }
  function mount() {
    if (ui) return;
    ui = d.querySelector("[data-mv-consent]");
    manage = d.querySelector("[data-mv-manage]");
    if (!ui) return;
    var on = function (sel, fn) { var el = ui.querySelector(sel); if (el) el.addEventListener("click", fn); };
    on("[data-mv-accept]", function () { save(true, true, true); });
    on("[data-mv-reject]", function () { save(false, false); });
    on("[data-mv-custom]", function () {
      var o = ui.querySelector("[data-mv-options]"); o.hidden = !o.hidden; this.setAttribute("aria-expanded", String(!o.hidden));
    });
    ["[data-mv-analytics]", "[data-mv-marketing]"].forEach(function (sel) {
      var el=ui.querySelector(sel); if (el) el.addEventListener("change", syncUPDPreference);
    });
    on("[data-mv-save]", function () {
      save(ui.querySelector("[data-mv-analytics]").checked, ui.querySelector("[data-mv-marketing]").checked, ui.querySelector("[data-mv-upd]").checked);
    });
    if (manage) manage.addEventListener("click", reopen);
    refreshUI();
  }

  w.MVConsent = Object.freeze({
    get: function () { return state ? Object.assign({}, state) : null; },
    allowed: allowed, save: save, signals: function () { return flags(state); },
    open: reopen, version: 3, cookieDomains: cookieDomains
  });
  apply(read(), false);
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", mount, { once: true }); else mount();
  w.addEventListener("storage", function (e) {
    // key === null: outra aba chamou localStorage.clear(); reavalia (registro sumiu = revogação).
    if (e.key !== null && e.key !== KEY) return;
    var p = read(), previous = state;
    if (same(previous, p)) return;
    var revoked = !!previous && ((previous.analytics && !(p && p.analytics)) || (previous.marketing && !(p && p.marketing)));
    gate(p);
    if (revoked) cleanup();
    apply(p, true); opened = false; refreshUI();
    if (revoked) w.location.reload();
  });
  // Botão Voltar: a página restaurada da memória guarda o aceite antigo e o Pixel já carregado.
  // Se a pessoa recusou em outra página, corta o aviso antes do Pixel ouvi-lo e recarrega sem as tags.
  w.addEventListener("pageshow", function (e) {
    if (!e.persisted || !state) return;
    var p = read();
    if (!((state.analytics && !(p && p.analytics)) || (state.marketing && !(p && p.marketing)))) return;
    e.stopImmediatePropagation();
    gate(p); cleanup(); w.location.reload();
  });
})(window, document);
