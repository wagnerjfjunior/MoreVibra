/* MV · formulário de captação (interface). Usa o adaptador Form49 e o telefone RESF.
 * Não copia o JavaScript da Greenn. Sem backend intermediário. Nenhum valor digitado vai para
 * dataLayer, GA4, Clarity, URL ou console. Com leadEndpoint vazio o formulário NÃO envia nada
 * e NÃO conta lead: só oferece um link explícito para o WhatsApp. */
(function (w, d) {
  "use strict";
  var C = w.MV_CONFIG || {}, F = C.form || {}, M = F.msgs || {};
  var REQUIRED = { nome: true, email: true, telefone: true, projeto: true, renda: true };
  var PAGE = d.documentElement.getAttribute("data-nome") || "MoreVibra";
  var THANKS = "/obrigado/";

  // Fail-closed (MV-QA-01): o HTML nasce com fieldset e botão desabilitados, method=post, action=about:blank,
  // onsubmit="return false" e CSP form-action 'none'. Só aqui, depois de TODOS os listeners e dependências
  // montados, o formulário é liberado. Qualquer falha deixa-o desabilitado e oferece só o WhatsApp.
  function arm(f) {
    var fs = f.querySelector("[data-mv-lead-fs]"), b = f.querySelector('button[type="submit"]'), l = f.querySelector(".form-wa");
    f.removeAttribute("data-mv-closed");
    if (fs) fs.disabled = false;
    if (b) b.disabled = false;
    // O link de WhatsApp contextual nasce VISÍVEL no HTML (funciona sem runtime); com o formulário ativo
    // ele volta a ser só o fallback de erro/endpoint vazio.
    if (l) l.hidden = true;
  }
  function closed(f) {
    try {
      var fs = f.querySelector("[data-mv-lead-fs]"), b = f.querySelector('button[type="submit"]');
      // Re-desabilita mesmo que o bind tenha chegado a liberar algo; o flag também barra o handler de submit.
      f.setAttribute("data-mv-closed", "1");
      if (fs) fs.disabled = true;
      if (b) b.disabled = true;
      var m = f.querySelector(".form-msg"), l = f.querySelector(".form-wa");
      if (m) { m.textContent = M.err || ""; m.className = "form-msg err"; }
      if (l) { var t = String(M.waForm || "").replace("{project}", PAGE); l.href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(t); l.hidden = false; }
    } catch (e) {}
  }
  function init() {
    var f = d.getElementById("mv-lead-form");
    if (!f || f.getAttribute("data-mv-bound")) return;
    f.setAttribute("data-mv-bound", "1");
    try {
      if (!w.MVForm49 || !w.MVPhone) throw new Error("dependencias");
      bind(f);
      arm(f);
    } catch (e) { closed(f); }
  }
  function bind(f) {
    var $ = function (n) { return f.elements[n]; };
    var msg = f.querySelector(".form-msg"), btn = f.querySelector('button[type="submit"]'), waLink = f.querySelector(".form-wa");
    var country = $("pais"), phone = $("telefone_display"), locked = false, sending = false;
    // A captação real não é habilitada em previews/hosts alternativos.
    var endpoint = Array.isArray(C.hosts) && C.hosts.indexOf(w.location.hostname) !== -1 ? C.leadEndpoint : "";
    var adapter = w.MVForm49 ? w.MVForm49.create({ endpoint: endpoint, ackValidator: typeof w.MVLeadAck === "function" ? w.MVLeadAck : w.MVForm49.validateAck }) : null;
    var idleLabel = btn ? btn.textContent : "";
    var updRevision=0;
    d.addEventListener('mv:consent-changed',function(){if(!w.MVConsent?.allowed('upd') || !w.MVUPD || !w.MVUPD.allowed())updRevision++;});

    function say(t, cls) { msg.textContent = t || ""; msg.className = "form-msg " + (cls || ""); }
    function projName(slug) {
      var C = w.MVForm49 && w.MVForm49.contract;
      if (!C || !slug || slug === C.undecided || !Object.prototype.hasOwnProperty.call(C.projects, slug)) return "";
      return C.projects[slug];
    }
    function waHref() {
      var sel = $("project"), p = projName(sel && sel.value) || "";
      var text = String(M.waForm || "").replace("{project}", p || PAGE);
      return "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(text);
    }
    function showWa() { if (!waLink) return; waLink.href = waHref(); var sel = $("project"); waLink.setAttribute("data-project", projName(sel && sel.value) || "hub"); waLink.hidden = false; }
    function setBusy(b) { sending = b; if (btn) { btn.disabled = b || locked; btn.textContent = b ? (M.sending || "…") : idleLabel; } }
    function lock() { locked = true; if (btn) btn.disabled = true; }
    function bad(el) { if (el) el.setAttribute("aria-invalid", "true"); }

    function syncCountry() {
      var c = country.value;
      phone.placeholder = c === "BR" ? "(11) 99999-9999" : c === "OTHER" ? "+ 86 138 0000 0000" : (F.phoneLocal || "");
      phone.setAttribute("autocomplete", c === "OTHER" ? "tel" : "tel-national");
    }
    country.addEventListener("change", syncCountry);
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

    function collect() {
      var pr = $("project");
      return { nome: $("nome").value, email: $("email").value, renda: $("renda").value, projeto: pr ? pr.value : "" };
    }
    function validate() {
      var d0 = collect(), errs = [], P = w.MVPhone;
      Array.prototype.forEach.call(f.querySelectorAll("[aria-invalid]"), function (e) { e.removeAttribute("aria-invalid"); });
      if (REQUIRED.nome && d0.nome.trim().length < 2) { errs.push(M.name); bad($("nome")); }
      var ev = d0.email.trim();
      if ((REQUIRED.email && !ev) || (ev && !$("email").validity.valid)) { errs.push(M.email); bad($("email")); }
      var tel = P ? P.normalizeE164(phone.value, country.value) : "";
      if (!tel) { errs.push(country.value === "BR" ? M.phoneBr : country.value === "OTHER" ? M.phoneOther : M.phoneCountry); bad(phone); }
      var C = w.MVForm49 && w.MVForm49.contract;
      if (REQUIRED.projeto && (!d0.projeto || !C || !Object.prototype.hasOwnProperty.call(C.projects, d0.projeto))) { errs.push(M.project); bad($("project")); }
      if (REQUIRED.renda && (!C || C.rendas.indexOf(d0.renda) === -1)) { errs.push(M.renda); bad($("renda")); }
      d0.telefone = tel;
      return { errs: errs, data: d0 };
    }

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (f.getAttribute("data-mv-closed") || sending || locked) return;
      say("");
      if (waLink) waLink.hidden = true;
      var hp = $("website");
      if (hp && hp.value) { say(M.err, "err"); return; }
      var v = validate();
      if (v.errs.length) { say(v.errs[0], "err"); var first = f.querySelector('[aria-invalid="true"]'); if (first && first.focus) first.focus(); return; }
      if (!adapter || endpoint !== w.MVForm49.contract.endpoint) {
        // Endpoint não habilitado nesta versão: nada é enviado e nada conta como lead.
        say(M.fallback, "ok"); showWa(); return;
      }
      // Snapshot comercial IMUTÁVEL, não PII, capturado após validar e antes do POST. O sucesso usa
      // só ele: mudar o select durante a requisição ou limpar o formulário não altera a atribuição.
      var de = d.documentElement.dataset || {};
      var snap = Object.freeze({
        project: v.data.projeto === (w.MVForm49.contract.undecided) ? "" : v.data.projeto,
        page_identity: String(de.mvPageIdentity || "mv_hub"), product_identity: String(de.mvProductIdentity || "mv_portfolio"),
        lang: d.documentElement.lang === "zh-Hans" ? "zh-Hans" : "pt-BR"
      });
      var updAtSubmit = !!(w.MVConsent?.allowed('upd') && w.MVUPD && w.MVUPD.allowed()), updAtRevision = updRevision;
      if (w.MVUPD) w.MVUPD.clear();
      setBusy(true); say(M.sending);
      var origin = w.MVAttribution ? w.MVAttribution.fields({ project: projName(v.data.projeto) || PAGE, placement: "form_49", intent: f.getAttribute("data-nota") || "contact" }) : [];
      adapter.send(v.data, origin).then(async function (r) {
        setBusy(false);
        if (r.state === "confirmed") {
          // ACK semântico confirmado: grava o marcador de consumo único e vai para a rota limpa.
          // mv_lead_success NÃO é emitido aqui: só a página /obrigado/ consome o marcador e emite.
          var updAccepted = !!(updAtSubmit && updRevision === updAtRevision && w.MVConsent?.allowed('upd') && w.MVUPD.allowed());
          lock(); f.reset(); syncCountry();
          var fs = f.querySelector("[data-mv-lead-fs]");
          if (fs) fs.disabled = true;
          say(M.ok, "ok");
          // MV-QA-04: sem marcador gravado (storage bloqueado/cheio/recusado) NÃO há redirect: a /obrigado/
          // seria neutra e a conversão se perderia. Mantém a confirmação inline acessível e o formulário
          // travado (evita reenvio manual). Nenhum lead é emitido e nada vai para a URL.
          var wrote = false;
          try { wrote = !!(w.MVLeadMarker && w.MVLeadMarker.write(snap) === true); } catch (e2) {}
          if (wrote) {
            try {
              var binding = w.MVLeadMarker.takeWrittenBinding(snap);
              if (binding && w.MVUPD && updAccepted) await w.MVUPD.stage({ack:true,binding:binding,email:v.data.email,phone:v.data.telefone,consentAtSubmit:true});
              if (w.MVGW && updAccepted) await w.MVGW.stage({ack:true,email:v.data.email,phone:v.data.telefone,consentAtSubmit:true});
            } catch (_) {}
            w.location.assign(THANKS);
          } else if (w.MVUPD) w.MVUPD.clear();
        } else if (r.state === "unconfirmed") {
          // O servidor respondeu 2xx, mas sem confirmação válida: não é sucesso e não é erro.
          // Bloqueia novo envio neste documento para não duplicar o cadastro.
          lock(); say(M.unconfirmed, "ok"); showWa();
        } else if (r.state === "timeout") { say(M.timeout, "err"); showWa(); }
        else if (r.state === "error_network") { say(M.errNet, "err"); showWa(); }
        else { say(M.err, "err"); showWa(); }
      });
    });
    // O botão que trouxe a pessoa ao formulário (ex.: "Planta: 37 m²") vai ao CRM como motivo.
    d.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("a[data-nota]"); if (a) f.setAttribute("data-nota", a.getAttribute("data-nota")); });
    syncCountry();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init, { once: true }); else init();
})(window, document);
