/* Carrossel do topo da home. Sem script, os destaques ficam em rolagem lateral. Para sozinho no primeiro toque, clique ou foco. */
(function (w, d) {
  "use strict";
  var c = d.querySelector("[data-carro]"); if (!c) return;
  var pista = c.querySelector(".pista"), S = [].slice.call(pista.children), pts = [].slice.call(c.querySelectorAll("[data-ir]")), pausa = c.querySelector("[data-pausa]");
  var i = 0, timer = 0, parado = false, calmo = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function marca(n) {
    i = n; S.forEach(function (s, k) { if (k === n) s.removeAttribute("inert"); else s.setAttribute("inert", ""); });
    pts.forEach(function (p, k) { if (k === n) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current"); });
  }
  function ir(n) { n = (n + S.length) % S.length; pista.scrollTo({ left: S[n].offsetLeft - pista.offsetLeft, behavior: calmo ? "auto" : "smooth" }); marca(n); }
  function toca() { clearInterval(timer); timer = parado ? 0 : setInterval(function () { if (!d.hidden) ir(i + 1); }, Number(c.dataset.carro) * 1000); if (pausa) { pausa.textContent = parado ? "▶" : "❚❚"; pausa.setAttribute("aria-label", parado ? "Continuar passando os destaques" : "Pausar os destaques"); } }
  function para() { if (!parado) { parado = true; toca(); } }
  c.querySelector(".ctrl").hidden = false;
  c.querySelector("[data-ant]").addEventListener("click", function () { para(); ir(i - 1); });
  c.querySelector("[data-prox]").addEventListener("click", function () { para(); ir(i + 1); });
  pts.forEach(function (p, k) { p.addEventListener("click", function () { para(); ir(k); }); });
  pausa.addEventListener("click", function () { parado = !parado; toca(); });
  pista.addEventListener("pointerdown", para); pista.addEventListener("wheel", function (e) { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) para(); }, { passive: true });
  c.addEventListener("focusin", function (e) { if (e.target !== pausa) para(); });
  var t = 0; pista.addEventListener("scroll", function () { clearTimeout(t); t = setTimeout(function () { var n = Math.round(pista.scrollLeft / pista.clientWidth); if (n !== i && S[n]) marca(n); }, 140); }, { passive: true });
  w.addEventListener("resize", function () { pista.scrollTo({ left: S[i].offsetLeft - pista.offsetLeft }); });
  parado = calmo; marca(0); toca();
})(window, document);
