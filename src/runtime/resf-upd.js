/* RESF-UPD V1 — candidate only. No transport, no CRM changes, no GTM injection. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.RESFCreateUPD = factory;
})(typeof globalThis === 'object' ? globalThis : this, function createUPD(options) {
  'use strict';
  const w = options.window;
  const project = options.project;
  const hosts = {mv: 'www.morevibraresidencial.com.br'};
  const host = hosts[project];
  if (!host || typeof options.hasConsent !== 'function') throw new Error('Invalid UPD configuration');
  const key = project + '.upd.pending.v1';
  const TTL = 60_000, HASH_BUDGET = 350, ID = /^[A-Za-z0-9_-]{8,80}$/, HASH = /^[a-f0-9]{64}$/;
  let active = null, revision = 0, timer, pendingTimer;
  const now = options.now || Date.now;
  function eligible() { return w.location.protocol === 'https:' && w.location.hostname === host; }
  function thanks() { return /^\/obrigado\/?$/.test(w.location.pathname); }
  function allowed() { try { return eligible() && options.hasConsent() === true; } catch (_) { return false; } }
  function erase() {
    try { w.sessionStorage.removeItem(key); return w.sessionStorage.getItem(key) === null; } catch (_) { return false; }
  }
  function clearMemory() { active = null; if (timer !== undefined) w.clearTimeout(timer); timer = undefined; }
  function clear() { revision++; clearMemory(); if (pendingTimer !== undefined) w.clearTimeout(pendingTimer); pendingTimer = undefined; erase(); }
  function emailValue(value) {
    const e = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) return '';
    const [local, domain] = e.split('@');
    const normalized = domain === 'gmail.com' || domain === 'googlemail.com' ? local.replace(/\./g, '') : local;
    return normalized ? normalized + '@' + domain : '';
  }
  function phoneValue(value) { return typeof value === 'string' && /^\+[1-9]\d{9,14}$/.test(value) ? value : ''; }
  async function hash(s) {
    if (!s) return undefined;
    const buf = await w.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2,'0')).join('');
  }
  function validPayload(p) {
    return p && typeof p === 'object' && !Array.isArray(p) && typeof p.sha256_email_address === 'string' &&
      Object.entries(p).every(([k,v]) => (k === 'sha256_email_address' || k === 'sha256_phone_number') && typeof v === 'string' && HASH.test(v));
  }
  function validId(v) { return typeof v === 'string' && ID.test(v); }
  function validEnvelope(o, binding) {
    return o && Object.keys(o).sort().join(',') === 'binding,exp,iat,p,v' && o.v === 1 && validId(o.binding) && o.binding === binding &&
      Number.isSafeInteger(o.iat) && Number.isSafeInteger(o.exp) && o.exp - o.iat === TTL && o.iat <= now() && now() < o.exp && validPayload(o.p);
  }
  // Call only after validated commercial ACK; binding must belong to the existing marker.
  // consentAtSubmit is the explicit consent snapshot; hasConsent also rechecks current permission.
  async function stage({ack, binding, email, phone, consentAtSubmit} = {}) {
    clear(); const run = revision;
    if (ack !== true || consentAtSubmit !== true || !allowed() || thanks() || !validId(binding) || !erase()) return false;
    const e = emailValue(email), p = phoneValue(phone);
    // GA4 web UPD requires email or complete address; this integration has no address.
    if (!e) return false;
    let deadline;
    try {
      const values = await Promise.race([
        Promise.all([hash(e), hash(p)]),
        new Promise(resolve => { deadline = w.setTimeout(() => resolve(null), HASH_BUDGET); })
      ]);
      if (!values || run !== revision || !allowed()) return false;
      const payload = {};
      if (values[0]) payload.sha256_email_address = values[0];
      if (values[1]) payload.sha256_phone_number = values[1];
      if (!validPayload(payload)) return false;
      const iat = now();
      const encoded = JSON.stringify({v:1,binding,iat,exp:iat+TTL,p:payload});
      w.sessionStorage.setItem(key, encoded);
      pendingTimer = w.setTimeout(() => {
        try { if (w.sessionStorage.getItem(key) === encoded) erase(); } catch (_) {}
      }, TTL);
      return true;
    } catch (_) { if (run === revision) clear(); return false; }
    finally { if (deadline !== undefined) w.clearTimeout(deadline); }
  }
  // Call only after the existing marker was successfully consumed/validated, before its lead event.
  // A null binding also clears abandoned state on a direct visit or rejected marker.
  function consume(binding, eventId) {
    revision++; clearMemory();
    if (pendingTimer !== undefined) w.clearTimeout(pendingTimer); pendingTimer = undefined;
    let raw;
    try { raw = w.sessionStorage.getItem(key); } catch (_) { return false; }
    if (!erase() || !allowed() || !thanks() || !validId(binding) || !validId(eventId)) return false;
    try {
      const o = JSON.parse(raw);
      if (!validEnvelope(o,binding)) return false;
      active = {eventId, exp:o.exp, p:Object.freeze({...o.p})};
      timer = w.setTimeout(clearMemory, Math.max(0,o.exp-now()));
      return true;
    } catch (_) { return false; }
  }
  // GTM custom JavaScript calls this only on the matching *_lead_success event.
  // Multiple evaluations of the same GTM event are permitted; other event IDs are rejected.
  function read(eventName,eventId) {
    if (!allowed() || !thanks()) { clear(); return undefined; }
    if (!active || active.exp <= now()) { clearMemory(); return undefined; }
    if (eventName !== project+'_lead_success' || eventId !== active.eventId) return undefined;
    return {...active.p};
  }
  function purgeExpired() {
    if (!allowed()) { clear(); return; }
    try { const raw=w.sessionStorage.getItem(key); if (raw === null) return; const o=JSON.parse(raw); if (!validEnvelope(o,o.binding)) erase(); } catch (_) { erase(); }
  }
  return Object.freeze({stage,consume,read,clear,purgeExpired});
});
