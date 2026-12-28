// Origem do lead (Form 49). Portado de MoreNumTegra scripts/test-attribution-engine.mjs (issue #733).
// Hermético: roda consent.js e attribution.js REAIS em VM do Node, com DOM, relógio, storage e cookies sintéticos.
// Nenhuma rede, nenhum navegador, nenhum lead real. O envio pelos formulários é coberto por tests/attribution-e2e.py.
// Uso: node tests/attribution.mjs [--mutations]
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import vm from "node:vm";

const read = name => readFileSync(new URL("../src/runtime/" + name, import.meta.url), "utf8");
const CONSENT = read("consent.js"), GA4 = "G-TEST123456";
const ORIGIN = "https://www.morevibraresidencial.com.br", KEY = "mv.attribution.session.v1";
const HOUR = 3600000, GOOGLE = "https://www.google.com/", ARIA = "/empreendimentos/vibra-mooca/";
const A = "?utm_source=google&utm_medium=cpc&utm_campaign=campanha-a&utm_term=lapa&gclid=GCLID_A";
const B = "?utm_source=facebook&utm_medium=paid_social&utm_campaign=campanha-b&fbclid=FBCLID_B";
const CLICK = ["gclid","gbraid","wbraid","fbclid","ttclid","msclkid","li_fat_id"];
const ORIGEM = ["original_referrer","landing_page","utm_source","utm_medium","utm_campaign","utm_term","utm_content","utm_id",
  "traffic_source","traffic_medium","traffic_channel",...CLICK];
// Allowlist do contrato: o motor não pode produzir chave que o adaptador descartaria.
const adapterCtx = {window: {}}; vm.runInNewContext(read("lead-form49-adapter.js"), adapterCtx);
const CATALOG = new Set(adapterCtx.window.MVForm49.contract.extra);
assert.equal(CATALOG.size, 30);
const PERSON = {nome: "Pessoa Sintetica", email: "qa@example.invalid", telefone: "11987654321"};

class Field {
  constructor(value = "") { this.value = value; this.validity = {valid: true}; this.on = {}; this.dataset = {}; }
  addEventListener(k, fn) { this.on[k] = fn; }
  setAttribute() {} removeAttribute() {} focus() {} appendChild() {} append() {}
}

function newTab(runtime, {broken = false, quota = false} = {}) {
  const session = new Map(), local = new Map(), clock = {now: 1766400000000};
  const cookies = {_ga: "GA1.1.123.456", _ga_TEST123456: "GS2.1.s123$o4$g1", _fbp: "fb.1.1700000000000.123"};
  const calls = [];
  const box = (map, isSession) => ({
    get length() { return map.size; }, key: i => [...map.keys()][i] ?? null,
    getItem(k) { if (isSession && broken) throw Error("storage"); return map.get(k) ?? null; },
    setItem(k, v) { if (isSession && (broken || quota)) throw Error("quota"); map.set(k, String(v)); },
    removeItem(k) { if (isSession && broken) throw Error("storage"); map.delete(k); }
  });
  function visit(url, {referrer = "", nav = "navigate", bare = false} = {}) {
    const at = new URL(url, ORIGIN), listeners = {}, reloads = [], redirects = [];
    const winListeners = {}, document = {
      referrer, readyState: "loading", body: null, documentElement: new Field(), head: new Field(),
      get cookie() { return Object.entries(cookies).map(([k, v]) => k + "=" + v).join("; "); },
      set cookie(text) { if (/Max-Age=0/.test(text)) delete cookies[text.split("=")[0]]; },
      addEventListener(k, fn) { (listeners[k] ||= []).push(fn); },
      dispatchEvent(e) { (listeners[e.type] || []).forEach(fn => fn(e)); return true; },
      createElement: () => new Field(), querySelector: () => null, querySelectorAll: () => []
    };
    const ctx = {
      document, URL, URLSearchParams, FormData, AbortController, TextEncoder, console,
      Element: Field, HTMLElement: Field, HTMLFormElement: Field, HTMLSelectElement: Field, HTMLImageElement: Field,
      Event: class { constructor(type) { this.type = type; } }, MutationObserver: class { observe() {} disconnect() {} },
      Date: class extends Date { constructor(...a) { a.length ? super(...a) : super(clock.now); } static now() { return clock.now; } },
      location: {origin: at.origin, protocol: at.protocol, hostname: at.hostname, pathname: at.pathname, search: at.search, href: at.href,
        reload: () => reloads.push(1), assign: x => redirects.push(x)},
      sessionStorage: box(session, true), localStorage: box(local, false), crypto: {randomUUID},
      performance: {getEntriesByType: () => [{type: nav}]},
      addEventListener(k, fn, capture) { const run = e => fn(e); run.capture = capture; (winListeners[k] ||= []).push(run); }, setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame() {},
      MV_CONFIG: {gtmId: "GTM-TEST", clarityId: "", ga4Id: GA4, hosts: [new URL(ORIGIN).hostname]}
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(CONSENT, ctx);
    if (!bare) vm.runInContext(runtime, ctx);
    document.readyState = "complete";
    (listeners.DOMContentLoaded || []).forEach(fn => fn());
    const page = {
      ctx, reloads, redirects,
      consent: (analytics, marketing) => ctx.MVConsent.save(analytics, marketing),
      // Outra aba: grava como o navegador faz e entrega o evento storage (captura antes dos demais).
      foreign: () => (winListeners.storage || []).sort((a, b) => Number(!!b.capture) - Number(!!a.capture)).forEach(fn => fn({key: "mv.consent.v3"})),
      // Como no navegador: stopImmediatePropagation() impede os ouvintes seguintes.
      restore: () => { let stop = false; for (const fn of (winListeners.pageshow || []).sort((a, b) => Number(!!b.capture) - Number(!!a.capture))) { fn({type: "pageshow", persisted: true, stopImmediatePropagation() { stop = true; }}); if (stop) break; } },
      go: path => visit(path, {referrer: at.origin + at.pathname}),
      reload: () => visit(url, {referrer, nav: "reload"}),
      async submit({modal = false} = {}) {
        const list = JSON.parse(JSON.stringify(ctx.MVAttribution.fields({project: "Sequoia", placement: modal ? "whatsapp_modal" : "form_49", intent: modal ? "visita" : "contact"})));
        assert.equal(new Set(list.map(x => x[0])).size, list.length, "chave repetida");
        const p = Object.fromEntries(list); calls.push(p);
        assert.equal(p.project_name, "Sequoia", "contexto comercial sempre presente");
        return p;
      }
    };
    return page;
  }
  return {visit, session, local, clock, cookies, calls, raw: () => session.get(KEY) || "", state: () => JSON.parse(session.get(KEY) || "null")};
}

const none = (p, keys, why) => assert.deepEqual(keys.filter(k => k in p), [], why);
const isA = p => { assert.equal(p.utm_campaign, "campanha-a"); assert.equal(p.gclid, "GCLID_A"); assert(!("fbclid" in p)); };
const isB = p => { assert.equal(p.utm_campaign, "campanha-b"); assert.equal(p.fbclid, "FBCLID_B"); none(p, ["gclid","utm_term"], "sem mistura"); };
// Aceite total já dado antes da chegada.
const accepted = (tab, a = true, m = true) => { const p = tab.visit("/politicadeprivacidade/"); p.consent(a, m); tab.session.clear(); };

const CASES = {
  "navegação interna preserva a chegada e separa a conversão": async t => {
    accepted(t); const p = await t.visit("/" + A, {referrer: GOOGLE}).go(ARIA).go("/regioes/lapa/").submit();
    isA(p); assert.equal(p.landing_page, ORIGIN + "/"); assert.equal(p.original_referrer, "https://www.google.com");
    assert.equal(p.conversion_page, "/regioes/lapa/"); assert.equal(p.traffic_source, "google");
  },
  "segunda campanha: primeiro toque fixo, último atualizado, sem mistura": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += HOUR;
    const p = await t.visit(ARIA + B, {referrer: "https://l.facebook.com/"}).submit(); isB(p);
    assert.equal(p.landing_page, ORIGIN + ARIA);
    const s = t.state(); assert.equal(s.first.marketing.gclid, "GCLID_A"); assert.equal(s.last.marketing.fbclid, "FBCLID_B");
    assert(!s.first.marketing.fbclid && !s.last.marketing.gclid);
  },
  "direto não apaga o último toque não direto": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += HOUR;
    isA(await t.visit(ARIA).submit());
    const s = t.state(); assert.equal(s.last.direct, true); assert.equal(s.last_non_direct.direct, false); assert.equal(s.first.direct, false);
  },
  "somente direto: envia a página de entrada, sem inventar origem": async t => {
    accepted(t); const p = await t.visit("/").submit();
    assert.equal(p.landing_page, ORIGIN + "/"); none(p, ORIGEM.filter(k => k !== "landing_page"), "origem inventada");
    assert.equal(t.state().last_non_direct, null);
  },
  "referência orgânica depois de campanha vira outro toque, sem termo nem clique herdado": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += HOUR;
    const p = await t.visit(ARIA, {referrer: "https://www.bing.com/"}).submit();
    assert.equal(p.original_referrer, "https://www.bing.com"); none(p, ["utm_source","utm_term","gclid","traffic_source"], "herança");
  },
  "recusa total: nada lido, guardado ou enviado; cadastro segue": async t => {
    accepted(t, false, false); const p = await t.visit("/" + A, {referrer: GOOGLE}).go(ARIA).submit();
    none(p, [...ORIGEM,"event_id","ga_client_id","fbp"], "recusa"); assert.equal(t.raw(), "");
  },
  "sem escolha: nada persiste e a origem não é reconstruída em página posterior": async t => {
    const l = t.visit("/" + A, {referrer: GOOGLE}); assert.equal(t.raw(), "");
    const p2 = l.go(ARIA); p2.consent(true, true); none(await p2.submit(), ORIGEM, "origem não observada");
  },
  "consentimento tardio na chegada completa o mesmo toque": async t => {
    const l = t.visit("/" + A, {referrer: GOOGLE}); l.consent(true, false);
    assert(!t.raw().includes("GCLID_A")); assert(t.raw().includes("campanha-a"));
    l.consent(true, true); isA(await l.go(ARIA).submit()); assert.equal(t.state().first.at, t.state().last.at);
  },
  "consentimento tardio após recarregar a chegada": async t => {
    const l = t.visit("/" + A, {referrer: GOOGLE}); l.consent(true, false); t.clock.now += 5000;
    const r = l.reload(); r.consent(true, true); isA(await r.go(ARIA).submit()); assert.equal(t.state().first.at, t.state().last.at);
  },
  "publicidade aceita depois, em outra página, não recupera o clique": async t => {
    const l = t.visit("/" + A, {referrer: GOOGLE}); l.consent(true, false); const p2 = l.go(ARIA); p2.consent(true, true);
    const p = await p2.submit(); assert.equal(p.utm_campaign, "campanha-a"); none(p, CLICK, "clique");
  },
  "só análise": async t => {
    accepted(t, true, false); const p = await t.visit("/" + A, {referrer: GOOGLE}).go(ARIA).submit();
    assert.equal(p.utm_source, "google"); assert(p.event_id); none(p, [...CLICK,"fbp","fbc","ttp"], "marketing"); assert(!t.raw().includes("GCLID_A"));
  },
  "só publicidade": async t => {
    accepted(t, false, true); const p = await t.visit("/" + A, {referrer: GOOGLE}).go(ARIA).submit();
    assert.equal(p.gclid, "GCLID_A"); none(p, ["utm_source","landing_page","original_referrer","event_id","ga_client_id"], "análise");
    assert(!/campanha-a|google|landing/.test(t.raw()));
  },
  "clique pago sem UTM e publicidade recusada não herda a campanha anterior": async t => {
    accepted(t, true, false); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += HOUR;
    const p = await t.visit(ARIA + "?gclid=GCLID_C").submit();
    none(p, ["utm_campaign","gclid"], "campanha anterior"); assert.equal(p.landing_page, ORIGIN + ARIA); assert(!t.raw().includes("GCLID_C"));
  },
  "revogar publicidade apaga na hora; recarregar e reconceder não restaura": async t => {
    accepted(t); const l = t.visit("/?gclid=GCLID_A&fbclid=FBCLID_X", {referrer: GOOGLE}); assert(t.raw().includes("GCLID_A"));
    l.consent(true, false); assert(!/GCLID_A|FBCLID_X/.test(t.raw())); assert.equal(l.reloads.length, 1);
    const r = l.reload(); r.consent(true, true); t.cookies._fbc = "fb.1.1700000000000.FBCLID_X";
    const p = await r.submit(); none(p, [...CLICK,"fbc"], "restaurado"); assert.equal(p.original_referrer, "https://www.google.com");
    const again = t.visit("/?gclid=GCLID_A", {referrer: GOOGLE}); none(await again.submit(), CLICK, "restaurado por nova carga");
  },
  "revogar análise apaga UTMs, referência e entrada": async t => {
    accepted(t); const l = t.visit("/" + A, {referrer: GOOGLE}); l.consent(false, true);
    assert(!/campanha-a|google|landing/.test(t.raw())); const p = await l.reload().submit();
    assert.equal(p.gclid, "GCLID_A"); none(p, ["utm_source","landing_page","original_referrer","event_id"], "análise");
  },
  "revogar tudo deixa só a trava, sem identificadores": async t => {
    accepted(t); const l = t.visit("/" + A, {referrer: GOOGLE}); l.consent(false, false);
    const {consent_at, ...lock} = t.state(); assert.equal(consent_at, t.clock.now);
    assert.deepEqual(lock, {v: 1, expires_at: 0, on_last: false, granted: {analytics: false, marketing: false},
      blocked: {analytics: true, marketing: true}, first: null, last: null, last_non_direct: null});
    const r = l.reload(); r.consent(true, true); none(await r.submit(), ORIGEM, "restaurado");
  },
  "expiração fixa de 24 h, sem renovar e sem reabrir por recarga": async t => {
    accepted(t); const l = t.visit("/" + A, {referrer: GOOGLE}); const end = t.state().expires_at; assert.equal(end - t.clock.now, 24 * HOUR);
    t.clock.now += 23 * HOUR; t.visit(ARIA + B); assert.equal(t.state().expires_at, end); t.clock.now += 2 * HOUR;
    none(await l.go(ARIA).submit(), ORIGEM, "vencido"); assert(!/GCLID_A|FBCLID_B/.test(t.raw()));
    none(await l.reload().submit(), ORIGEM, "reaberto por recarga");
    isB(await t.visit("/" + B).submit()); assert.equal(t.state().first.marketing.fbclid, "FBCLID_B");
  },
  "voltar no histórico não ressuscita a campanha anterior": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += HOUR; t.visit("/" + B); t.clock.now += HOUR;
    isB(await t.visit("/" + A, {referrer: GOOGLE, nav: "back_forward"}).submit());
  },
  "voltar a uma chegada com as mesmas UTMs não empresta o clique dela (revisão #734)": async t => {
    const B2 = A.replace("GCLID_A", "GCLID_B");
    for (const reloadAfter of [false, true]) {
      t.session.clear(); accepted(t, true, false); t.visit("/" + A); t.clock.now += HOUR; t.visit("/" + B2); t.clock.now += HOUR;
      let back = t.visit("/" + A, {nav: "back_forward"}); if (reloadAfter) back = back.reload();
      back.consent(true, true); none(await back.submit(), CLICK, "clique de outra chegada"); assert(!t.raw().includes("GCLID_A"));
    }
  },
  "página restaurada do cache do navegador não vira chegada nova": async t => {
    accepted(t); t.visit("/"); t.clock.now += HOUR; const old = t.visit("/" + A); t.clock.now += HOUR; t.visit("/" + B);
    old.restore(); isB(await old.submit());
    t.session.clear(); accepted(t, true, false); const x = t.visit("/" + A); t.clock.now += HOUR; t.visit("/" + A.replace("GCLID_A", "GCLID_B"));
    t.clock.now += HOUR; x.restore(); const r = x.reload(); r.consent(true, true); none(await r.submit(), CLICK, "clique de outra chegada");
  },
  "campanha parcial ou inválida não herda o anúncio anterior (revisão #734)": async t => {
    accepted(t);
    for (const [q, key, want] of [["utm_campaign=campanha-c&utm_medium=email", "utm_campaign", "campanha-c"], ["traffic_source=parceiro", "traffic_source", "parceiro"],
      ["traffic_channel=email", "traffic_channel", "email"], ["utm_id=77", "utm_id", "77"], ["utm_source=a%40b.com", "utm_source", undefined], ["gclid=x&gclid=y", "gclid", undefined]]) {
      t.visit("/" + A); t.clock.now += 60000; const p = await t.visit(ARIA + "?" + q).submit(); t.clock.now += 60000;
      assert.equal(p[key], want, q); assert.notEqual(p.utm_campaign, "campanha-a", q); assert.notEqual(p.gclid, "GCLID_A", q);
      assert.equal(p.landing_page, ORIGIN + ARIA);
    }
  },
  "revogar e reconceder em página sem o runtime também não restaura": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); t.clock.now += 1000;
    const article = t.visit("/blog/tegra/artigo/", {referrer: ORIGIN + "/", bare: true});
    article.consent(false, false); t.clock.now += 1000; article.consent(true, true); t.clock.now += 1000;
    const p = await article.go(ARIA).submit(); none(p, ORIGEM, "restaurado"); assert(p.event_id); assert(!/GCLID_A|campanha-a/.test(t.raw()));
  },
  "retorno pelo cache após escolha feita fora do runtime (revisão #734)": async t => {
    const GA = ["event_id","mnt-event-id","ga_client_id","fbp"];
    for (const steps of [[[false, false]], [[false, false], [true, true]], [[true, false]], [[false, false], [true, false]]]) for (const pageshow of [true, false]) {
      t.session.clear(); t.cookies._fbp = "fb.1.1700000000000.123"; t.cookies._ga = "GA1.1.123.456"; t.clock.now += HOUR; accepted(t);
      const old = t.visit("/" + A), article = t.visit("/blog/tegra/artigo/", {referrer: ORIGIN + "/", bare: true});
      for (const choice of steps) { t.clock.now += 1000; article.consent(...choice); }
      // O navegador pode ou não avisar o documento guardado; o envio precisa estar certo nos dois casos.
      if (pageshow) old.restore();
      const p = await old.submit(), [analytics, marketing] = steps.at(-1), label = JSON.stringify([steps, pageshow]);
      none(p, ORIGEM, label);
      if (!analytics) none(p, GA, label); else assert(p.event_id, label);
      if (!marketing) none(p, ["fbp"], label);
      assert(!t.raw().includes("GCLID_A"), label);
    }
  },
  ...Object.fromEntries(["read", "write"].flatMap(fault => [[false, false], [true, false], [false, true]].map(([analytics, marketing]) =>
    [`retorno pelo cache com falha de armazenamento (${fault}), escolha ${analytics}/${marketing} (3ª revisão #734)`, async t => {
      accepted(t); const old = t.visit("/" + A); t.clock.now += 1000;
      const article = t.visit("/blog/tegra/artigo/", {referrer: ORIGIN + "/", bare: true}), blocked = () => { throw Error("storage"); };
      if (fault === "write") article.ctx.localStorage.setItem = article.ctx.localStorage.removeItem = blocked;
      article.consent(analytics, marketing); t.clock.now += 1000;
      if (fault === "read") old.ctx.localStorage.getItem = blocked; else assert(t.session.has("mv.consent.v3.revoked"));
      old.restore();
      t.cookies._fbp = "fb.1.1700000000000.123"; // revogar apaga o cookie; reposto para provar que quem decide é a escolha
      let p = await old.submit(); none(p, ORIGEM, fault); assert(!t.raw().includes("GCLID_A"));
      // Sem leitura não há como confirmar nenhuma categoria; com a trava, vale a categoria mantida.
      const kept = fault === "write"; assert.equal("event_id" in p, kept && analytics); assert.equal("fbp" in p, kept && marketing);
      // Escolha explícita posterior neste documento volta a valer, sem ressuscitar a origem.
      t.clock.now += 1000; t.cookies._fbp = "fb.1.1700000000000.123"; old.consent(true, true); p = await old.submit();
      none(p, ORIGEM, fault + " reaceite"); assert(p.event_id && p.fbp);
    }]))),
  "gravação do consentimento indisponível: a escolha feita aqui vale": async t => {
    const l = t.visit("/" + A), blocked = () => { throw Error("storage"); }; l.ctx.localStorage.setItem = blocked;
    l.consent(true, true); isA(await l.submit()); t.clock.now += 1000;
    l.consent(false, false); none(await l.submit(), [...ORIGEM, "event_id", "fbp"], "recusa aqui"); t.clock.now += 1000;
    l.consent(true, true); const p = await l.submit(); none(p, CLICK, "revogado aqui"); assert(p.event_id);
  },
  "retorno pelo cache sem mudança de escolha preserva a origem": async t => {
    accepted(t); const old = t.visit("/" + A); t.clock.now += 1000; t.visit("/blog/tegra/artigo/", {referrer: ORIGIN + "/", bare: true});
    old.restore(); const p = await old.submit(); isA(p); assert(p.event_id);
  },
  "regravar a mesma escolha nesta página preserva a origem": async t => {
    accepted(t); const l = t.visit("/" + A); t.clock.now += 1000; l.consent(true, true); isA(await l.submit());
  },
  "outra aba recusa e reaceita em parte: evento storage não restaura": async t => {
    accepted(t); const l = t.visit("/" + A); const other = t.visit("/blog/tegra/artigo/", {bare: true});
    t.clock.now += 1000; other.consent(false, false); t.clock.now += 1000; other.consent(true, false); l.foreign();
    none(await l.submit(), ORIGEM, "outra aba");
  },
  "localStorage ilegível: vale a escolha em memória": async t => {
    const l = t.visit("/" + A); l.ctx.localStorage.getItem = () => { throw Error("bloqueado"); }; l.consent(true, true); isA(await l.submit());
    t.session.clear(); accepted(t); t.clock.now += 1000; const m = t.visit("/" + A); m.ctx.localStorage.getItem = l.ctx.localStorage.getItem;
    isA(await m.submit()); // lida ao carregar e sem volta do cache: a memória basta
  },
  "aceite anterior ao aviso de origem não libera a Green até nova escolha": async t => {
    const at = t.clock.now - 1000, old = {version: 3, analytics: true, marketing: true, upd: true, updNotice: 2, savedAt: at, expiresAt: at + 365 * 86400000};
    const optional = [...ORIGEM, "event_id", "mnt-event-id", "ga_client_id", "ga_session_id", "ga_session_number", "fbp", "fbc", "ttp"];
    t.local.set("mv.consent.v3", JSON.stringify(old));
    const l = t.visit("/" + A, {referrer: GOOGLE}); assert.equal(l.ctx.MVConsent.allowed("analytics"), true, "análise segue valendo");
    let p = await l.submit(); none(p, optional, "aviso antigo"); assert.equal(p.conversion_page, "/", "a página do envio não depende de aceite"); assert.equal(t.raw(), "");
    // Mesma escolha, agora sob o aviso novo: vale na hora e acompanha a navegação.
    const m = t.visit("/" + A, {referrer: GOOGLE}), before = m.ctx.dataLayer.filter(e => e.event === "mv_consent_accept").length;
    t.clock.now += 1000; m.ctx.MVConsent.save(true, true, true); assert.equal(m.ctx.dataLayer.filter(e => e.event === "mv_consent_accept").length, before, "evento do GTM não repetido");
    p = await m.go(ARIA).submit(); isA(p); assert(p.event_id && p.fbp && p.ga_client_id);
  },
  "sem registro confirmado do aviso, nada opcional é enviado (B4 da #735)": async t => {
    const optional = [...ORIGEM, "event_id", "mnt-event-id", "ga_client_id", "fbp"], blocked = () => { throw Error("bloqueado"); };
    const at = t.clock.now - 1000, valid = {version: 3, analytics: true, marketing: true, originNotice: 1, savedAt: at, expiresAt: at + 365 * 86400000};
    const legacy = {...valid}; delete legacy.originNotice;
    const run = async (api, record, unreadable) => {
      t.session.clear(); t.local.clear(); if (record) t.local.set("mv.consent.v3", JSON.stringify(record));
      const l = t.visit("/" + A, {referrer: GOOGLE}); t.session.clear();
      l.ctx.MVConsent = {allowed: () => true, ...api}; if (unreadable) l.ctx.localStorage.getItem = blocked;
      return l.submit();
    };
    for (const api of [{}, {get: () => undefined}, {get: () => null}, {get: () => legacy}]) for (const [record, unreadable] of [[null, false], [null, true], [legacy, false], [legacy, true], [valid, true]]) {
      const p = await run(api, record, unreadable); none(p, optional, JSON.stringify([Object.keys(api), !!record?.originNotice, unreadable]));
    }
    isA(await run({}, valid, false)); isA(await run({get: () => valid}, null, true)); // registro atual gravado, ou em memória com leitura falha
  },
  "página do envio vai sem escolha e com recusa, sem parâmetros": async t => {
    const l = t.visit(ARIA + A, {referrer: GOOGLE}); let p = await l.submit();
    assert.equal(p.conversion_page, ARIA); none(p, ORIGEM, "sem escolha");
    const m = t.visit(ARIA + A, {referrer: GOOGLE}); m.consent(false, false); p = await m.submit();
    assert.equal(p.conversion_page, ARIA); none(p, ORIGEM, "recusa"); assert(!p.event_id && !p.ga_client_id && !p.fbp);
  },
  "UTM com referência do próprio site não é toque": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); isA(await t.visit(ARIA + B, {referrer: ORIGIN + "/"}).submit());
  },
  "storage quebrado: cadastro e chegada corrente funcionam": async (t, make) => {
    for (const mode of [{broken: true}, {quota: true}]) {
      const s = make(mode), l = s.visit("/" + A, {referrer: GOOGLE}); l.consent(true, true); isA(await l.submit());
      assert.equal(s.raw(), ""); none(await l.go(ARIA).submit(), ORIGEM, "sem storage não há continuidade");
    }
  },
  "storage quebrado: reconceder na mesma página não restaura o clique revogado": async (t, make) => {
    for (const mode of [{broken: true}, {quota: true}]) {
      const l = make(mode).visit("/" + A, {referrer: GOOGLE}); l.consent(true, true); l.consent(true, false); l.consent(true, true);
      const p = await l.submit(); none(p, CLICK, "restaurado"); assert.equal(p.utm_campaign, "campanha-a");
    }
  },
  "conteúdo adulterado no storage é descartado": async t => {
    accepted(t); t.visit("/" + A, {referrer: GOOGLE}); const s = t.state();
    s.last_non_direct.analytics = {utm_source: "a@b.com", landing_page: "https://mal.example/x", original_referrer: "https://x.y/?t=1", extra: "1"};
    s.last_non_direct.marketing = {gclid: "x\ny"}; t.session.set(KEY, JSON.stringify(s));
    none(await t.visit(ARIA, {referrer: ORIGIN + "/"}).submit(), [...ORIGEM,"extra"], "adulterado");
    for (const junk of ["{", "[]", "1", '{"v":2}', '{"v":1,"first":7}']) { t.session.set(KEY, junk); await t.visit(ARIA, {referrer: ORIGIN + "/"}).submit(); }
  },
  "sem PII, query bruta ou parâmetro desconhecido": async t => {
    accepted(t);
    const p = await t.visit("/?utm_source=" + encodeURIComponent(PERSON.email) + "&utm_medium=11987654321&utm_campaign=ok&email=" +
      encodeURIComponent(PERSON.email) + "&nome=Pessoa&gclid=a&gclid=b&segredo=XYZ", {referrer: GOOGLE + "search?q=pessoa+sintetica"}).go(ARIA).submit();
    none(p, ["utm_source","utm_medium","gclid","segredo"], "inseguro"); assert.equal(p.utm_campaign, "ok"); assert.equal(p.original_referrer, "https://www.google.com");
    assert(!/@|1198765|Pessoa|segredo|XYZ|\?|search|pessoa/.test(t.raw()), t.raw());
  },
  "modal WhatsApp usa a mesma origem": async t => {
    accepted(t); const p = await t.visit("/" + A, {referrer: GOOGLE}).go(ARIA).submit({modal: true}); isA(p); assert.equal(p.form_placement, "whatsapp_modal");
  },
  "host fora de produção não cria estado": async t => {
    const l = t.visit("https://previa.vercel.app/" + A, {referrer: GOOGLE}); l.consent(true, true); assert.equal(t.raw(), "");
  },
  "nenhuma chave fora do catálogo comprovado da Greenn": async t => {
    accepted(t); t.cookies._fbc = "fb.1.1700000000000.FBCLID_B"; t.cookies._ttp = "tt";
    for (const q of [A, B]) await t.visit("/" + q + "&gbraid=g&wbraid=w&ttclid=t&msclkid=m&li_fat_id=l&utm_id=1&utm_content=c&traffic_channel=paid").submit();
    for (const p of t.calls) for (const k of Object.keys(p)) assert(CATALOG.has(k), "chave fora do catálogo: " + k);
  }
};

async function suite(source) {
  const failed = [];
  for (const [name, run] of Object.entries(CASES)) {
    try { await run(newTab(source), options => newTab(source, options)); }
    catch (error) { failed.push([name, error]); }
  }
  return failed;
}

const SOURCE = read("attribution.js"), total = Object.keys(CASES).length;
const failures = await suite(SOURCE);
for (const [name, error] of failures) console.error("FAIL", name, "\n", error.stack.split("\n").slice(0, 6).join("\n"));
if (failures.length) process.exitCode = 1;
console.log(failures.length ? "FAIL" : "PASS", "attribution.js", total - failures.length + "/" + total, "casos");

// Cada defeito plantado precisa ser acusado; mutação que passa significa teste cego.
if (process.argv.includes("--mutations") && !process.exitCode) {
  const MUTANTS = {
    "direto substitui": ["if (!touch.direct) state.last_non_direct", "state.last_non_direct"],
    "primeiro toque móvel": ["if (!state.first) {", "{"],
    "sem trava de revogação": ["state.blocked[kind] = true;", ";"],
    "sem expiração": ["const now = Date.now(), alive = expires > now &&", "const now = Date.now(), alive = true ||"],
    "navegação interna vira toque": ["if (arrival.internal) return;", ""],
    "voltar reabre campanha": ["if (known.length || (repeated && state.expires_at) || (state.last && arrivalAt < state.last.at)) return;", "if (known.length || (state.last && arrivalAt < state.last.at)) return;"],
    "sem reação à mudança de consentimento": ['document.addEventListener("mv:consent-changed", () => { try { syncAttribution(); } catch (_) {} });', ""],
    "fbc volta após revogação": ['key === "fbc" && acquisition.blocked ? "" : ', ""],
    "clique recusado parece direto": ['!ATTRIBUTION_CAMPAIGN.some(', '!["utm_source"].some('],
    "lê categoria não autorizada": ["for (const kind of kinds) for (const key of ATTRIBUTION_FIELDS[kind]) {\n      const found = value(key);", "for (const kind of ATTRIBUTION_KINDS) for (const key of ATTRIBUTION_FIELDS[kind]) {\n      const found = value(key);"],
    "voltar completa outro toque": ['if (type === "reload" && state.on_last && state.last', "if (repeated && state.last"],
    "recarga sem prova de ser o último toque": ['type === "reload" && state.on_last &&', 'type === "reload" &&'],
    "cache do navegador reabre campanha": [" || (state.last && arrivalAt < state.last.at)) return;", ") return;"],
    "restauração do cache não registrada": ["if (event.persisted) { restoredAt = Date.now(); syncAttribution(); }", ""],
    "só sinal válido conta como campanha": ["ATTRIBUTION_CAMPAIGN.some(key => params.has(key))", "ATTRIBUTION_CAMPAIGN.some(key => value(key))"],
    "ignora escolha feita fora do runtime": ["(unseen || !allowed(kind))", "(!allowed(kind))"],
    "confia só na memória do consentimento": ["return record?.[kind] === true && record.originNotice === 1;", "return true;"],
    "aceita aviso antigo": ["return record?.[kind] === true && record.originNotice === 1;", "return record?.[kind] === true;"],
    "libera sem registro": ["return record?.[kind] === true && record.originNotice === 1;", "return record === undefined || (record?.[kind] === true && record.originNotice === 1);"],
    "ignora a trava de revogação da aba": ["Number.isSafeInteger(lock?.at) && record.savedAt <= lock.at ?", "false ?"],
    "memória antiga vale após voltar do cache": ["record = memory && restoredAt ? null : memory;", "record = memory;"],
    "descarta a escolha feita neste documento": ["memory.savedAt >= Math.max(documentAt, restoredAt) &&", "false &&"],
    "não percebe memória velha": [" || inMemory !== consentAt);", ");"],
    "não percebe outra aba": ["(!attributionSynced || consentForeign ||", "(!attributionSynced ||"],
    "armazenamento ilegível bloqueia tudo": ["record = memory && restoredAt ? null : memory;", "record = null;"],
    "regravação local vira revogação": [" &&\n      (!attributionSynced || consentForeign || inMemory !== consentAt);", ";"],
    "falha de storage sem memória": ["text || attributionMemory ||", "text ||"],
    "storage sem validação": ["const found = attributionValue(key, touch[kind]?.[key]);", "const found = touch[kind]?.[key];"]
  };
  let killed = 0;
  for (const [name, [from, to]] of Object.entries(MUTANTS)) {
    const source = SOURCE; assert.equal(source.split(from).length, 2, "alvo da mutação não é único: " + name);
    const failed = await suite(source.replace(from, () => to));
    if (failed.length) killed++; else { process.exitCode = 1; console.error("SOBREVIVEU", name); }
  }
  console.log("Mutações acusadas:", killed + "/" + Object.keys(MUTANTS).length);
}
