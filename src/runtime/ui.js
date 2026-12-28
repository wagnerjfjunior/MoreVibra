(function (w, d) {
  "use strict";
  d.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-mv-open-prefs]"); if (b && w.MVConsent) w.MVConsent.open(); });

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
    var total = 0, espera = 0, ultimo = "", todos = d.getElementById("f-todos"), LIMITE = 9, aberto = !todos;
    function emitir(ev, p) { p.result_count = total; p.placement = "content"; if (w.MVMeasure) w.MVMeasure.emit(ev, "consideration", p); }
    function medir(dim, val) { emitir("mv_catalog_filter", { filter_dimension: dim, filter_value: val }); }
    // Só o estado da busca é medido: nunca o texto digitado nem a renda escolhida.
    if (txt) txt.addEventListener("input", function () { clearTimeout(espera); espera = setTimeout(function () { var t = norm(txt.value.trim()); if (t === ultimo) return; ultimo = t; emitir("mv_catalog_search", { search_state: t ? "active" : "cleared" }); }, 800); });
    if (qt) qt.addEventListener("change", function () { filtrar(); medir("bedrooms", qt.value || "all"); });
    function filtrar() {
      var n = 0, semRenda = 0, t = norm(txt ? txt.value.trim() : ""), r = renda ? Number(renda.value) : 0, q = qt ? qt.value : "";
      var curto = !aberto && !t && !r && !q && !F.zona && !F.pe;
      cards.forEach(function (c) {
        var x = c.dataset, base = (!t || norm(x.busca).indexOf(t) > -1) && (!F.zona || x.zona === F.zona) && (!q || x.quartos.indexOf(q) > -1) && (!F.pe || x.pe === "1");
        var ok = base && (!r || (x.renda && Number(x.renda) <= r));
        if (base && r && !x.renda) semRenda++;
        if (ok) n++; c.hidden = !ok || (curto && n > LIMITE);
      });
      total = n; if (todos) todos.hidden = !curto || n <= LIMITE;
      conta.textContent = (n === 0 ? "Nenhum empreendimento com esses filtros. Amplie a renda ou a região." : n === 1 ? "1 empreendimento" : n + " empreendimentos") + (semRenda ? " · " + semRenda + " com renda sob consulta" : "");
    }
    [txt, renda, qt].forEach(function (i) { if (i) i.addEventListener(i.tagName === "SELECT" ? "change" : "input", filtrar); });
    d.querySelectorAll("[data-zona]").forEach(function (b) { if (b.tagName !== "BUTTON") return; b.addEventListener("click", function () {
      F.zona = b.dataset.zona; d.querySelectorAll("button[data-zona]").forEach(function (o) { o.setAttribute("aria-pressed", o === b); }); filtrar(); medir("zone", F.zona ? F.zona.toLowerCase().replace(" ", "_") : "all"); }); });
    var pe = d.getElementById("f-pe"); if (pe) pe.addEventListener("click", function () { F.pe = !F.pe; pe.setAttribute("aria-pressed", F.pe); filtrar(); medir("walk_to_station", F.pe ? "yes" : "all"); });
    if (todos) todos.addEventListener("click", function () { aberto = true; filtrar(); var p = cards[LIMITE]; if (p) p.focus(); });
    var ver = d.getElementById("f-ver"); if (ver) ver.addEventListener("click", function () { d.getElementById("imoveis").scrollIntoView(); });
    filtrar();
  }
})(window, document);
