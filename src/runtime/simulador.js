/* Simulador: resposta na hora, antes de pedir contato. Regras em site.config.json (mcmv). Renda e saldo digitados não vão para medição nem saem da página. */
(function (w, d) {
  "use strict";
  var M = (w.MV_CONFIG || {}).sim; if (!M) return;
  var rs = function (n) { return "R$ " + Math.round(n).toLocaleString("pt-BR"); };
  function mil(n) { return Math.floor(n / 1000) * 1000; }
  function valor(t) { return Number(String(t || "").replace(/,\d{0,2}$/, "").replace(/\D/g, "")) || 0; }
  function faixaDe(renda) { return M.faixas.filter(function (f) { return renda <= f[1]; })[0] || null; }
  function conta(renda, cotista) {
    var f = faixaDe(renda); if (!f) return null;
    var tx = M.juros.filter(function (j) { return renda <= j[0]; })[0][cotista ? 1 : 2], j = tx / 1200, n = M.prazo;
    var parcela = renda * M.comprometimento, fator = j / (1 - Math.pow(1 + j, -n));
    return { faixa: f[0], teto: f[2], juros: tx, fator: fator, max: Math.min(parcela / fator, f[2] * M.cota) };
  }
  function imovel(c, preco, recursos) { var fin = mil(Math.min(c.max, preco * M.cota)); return { fin: fin, parcela: fin * c.fator, falta: Math.max(0, preco - fin - recursos) }; }
  function rendaForm(r) { var L = [2200, 2850, 4000, 5700, 7000, 10000], R = (w.MV_CONFIG || {}).rendas || []; for (var i = 0; i < L.length; i++) if (r <= L[i]) return R[i]; return R[6]; }
  w.MVSim = Object.freeze({ conta: conta, imovel: imovel, rendaForm: rendaForm });

  function el(tag, cls, txt) { var e = d.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function linha(ul, a, b) { var li = el("li"); li.appendChild(el("span", "", a)); li.appendChild(el("b", "", b)); ul.appendChild(li); }
  function preencher(renda, slug) {
    var op = rendaForm(renda), s = d.getElementById("l-renda"), p = d.getElementById("l-proj"), f = d.getElementById("mv-lead-form"), t = d.getElementById("mv-wag-tpl");
    if (s) s.value = op; if (p && slug) p.value = slug; if (f) f.setAttribute("data-nota", "Simulação de renda");
    // O cadastro do WhatsApp já abre com a faixa escolhida.
    if (t && t.content) [].forEach.call(t.content.querySelectorAll("#mv-wag-renda option"), function (o) { if (o.textContent === op) o.setAttribute("selected", ""); else o.removeAttribute("selected"); });
  }
  function cta(txt) { var a = el("a", "btn", txt); a.href = "#formulario"; a.setAttribute("data-intent", "request_conditions"); a.setAttribute("data-nota", "Simulação de renda"); return a; }
  function medir(n) { if (w.MVMeasure) w.MVMeasure.emit("mv_simulation", "consideration", { placement: "content", result_count: n }); }

  d.querySelectorAll("[data-sim]").forEach(function (f) {
    var out = f.parentNode.querySelector("[data-sim-saida]"), slug = f.getAttribute("data-sim"), P = f.elements;
    ["renda", "recursos"].forEach(function (n) { if (P[n]) P[n].addEventListener("input", function () { var v = valor(P[n].value); P[n].value = v ? v.toLocaleString("pt-BR") : ""; }); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var renda = valor(P.renda.value), rec = P.recursos ? valor(P.recursos.value) : 0, zona = P.zona ? P.zona.value : "", msg = f.querySelector("[data-sim-msg]");
      if (renda < 500) { msg.textContent = "Informe a renda da família por mês."; P.renda.setAttribute("aria-invalid", "true"); P.renda.focus(); return; }
      msg.textContent = ""; P.renda.removeAttribute("aria-invalid"); out.textContent = "";
      var c = conta(renda, P.cotista.checked), h = el("h3"), ul = el("ul", "lin"), L = [], alvo = "";
      h.tabIndex = -1; out.appendChild(h);
      if (!c) { h.textContent = "Sua renda passa do limite do programa"; out.appendChild(el("p", "sub", "O Minha Casa, Minha Vida vai até " + rs(M.faixas[M.faixas.length - 1][1]) + " de renda familiar. Há outras linhas de crédito: o corretor compara as opções com você.")); }
      else if (slug) {
        var o = M.imoveis.filter(function (x) { return x.s === slug; })[0];
        if (o.p > c.teto) { h.textContent = "O preço passa do teto da " + c.faixa; out.appendChild(el("p", "sub", "Este apartamento começa em " + rs(o.p) + " e o teto da sua faixa é " + rs(c.teto) + ". Somar a renda de outra pessoa pode mudar a faixa.")); }
        else {
          var r = imovel(c, o.p, rec); h.textContent = "Você pode financiar cerca de " + rs(r.fin);
          linha(ul, "Parcela estimada", rs(r.parcela) + " por mês"); linha(ul, "Sua faixa", c.faixa); if (rec) linha(ul, "FGTS e poupança", rs(rec)); linha(ul, "Falta para a entrada", r.falta ? rs(r.falta) : "Nada, pela estimativa"); out.appendChild(ul);
        }
        if (o.r && renda < o.r) out.appendChild(el("p", "sub", "A renda de referência deste empreendimento começa em " + rs(o.r) + ". Você pode somar a renda de quem vai comprar junto."));
      } else {
        h.textContent = "Você pode financiar até " + rs(mil(c.max)); linha(ul, "Parcela estimada", "até " + rs(mil(c.max) * c.fator) + " por mês"); linha(ul, "Sua faixa", c.faixa); if (rec) linha(ul, "FGTS e poupança", rs(rec)); out.appendChild(ul);
        var todos = M.imoveis.filter(function (x) { return x.p <= c.teto && (!x.r || x.r <= renda); }).map(function (x) { return { x: x, r: imovel(c, x.p, rec) }; }).sort(function (a, b) { return a.r.falta - b.r.falta || a.x.p - b.x.p; });
        L = todos.filter(function (o) { return !zona || o.x.z === zona; });
        var fora = zona && !L.length && todos.length; if (fora) L = todos;
        if (L.length) {
          out.appendChild(el("h4", "", fora ? "Não há opção na " + zona + " com essa renda. Veja em outras regiões" : L.length === 1 ? "1 empreendimento para a sua renda" : L.length + " empreendimentos para a sua renda"));
          var g = el("div", "sim-l");
          L.slice(0, 4).forEach(function (o) {
            var a = el("a", "sim-c"); a.href = "/empreendimentos/" + o.x.s + "/"; a.appendChild(el("b", "", o.x.n)); a.appendChild(el("span", "", o.x.l));
            a.appendChild(el("span", "", "A partir de " + rs(o.x.p))); a.appendChild(el("strong", "", o.r.falta ? "Falta " + rs(o.r.falta) + " para a entrada" : "Entrada coberta, pela estimativa"));
            if (!o.x.r) a.appendChild(el("span", "", "Renda de referência sob consulta")); g.appendChild(a);
          });
          out.appendChild(g); alvo = L.length === 1 ? L[0].x.s : "";
        } else out.appendChild(el("p", "sub", "Nenhum empreendimento tem renda de referência de até " + rs(renda) + ". Somar a renda de quem vai comprar junto costuma resolver."));
      }
      if (c) {
        var av = []; if (M.subsidioAte >= renda) av.push("Você ainda pode ter desconto do governo, que reduz a entrada. O máximo é " + rs(M.subsidio) + " e cai conforme a renda sobe. O valor sai na análise do banco.");
        if (renda > M.his2) av.push("Acima de " + rs(M.his2) + " de renda, a compra para morar é nas unidades HMP ou sem limite de renda (R2V). Elas podem custar mais que o preço inicial.");
        av.forEach(function (t) { out.appendChild(el("p", "sim-av", t)); });
      }
      out.appendChild(cta("Enviar minha simulação"));
      if (c) out.appendChild(el("p", "priv", "Estimativa, não é aprovação de crédito. Juros de " + String(c.juros).replace(".", ",") + "% ao ano em " + M.prazo / 12 + " anos, parcela de até " + M.comprometimento * 100 + "% da renda e até " + M.cota * 100 + "% do imóvel financiado. Não inclui seguros, taxas, correção pela TR nem custos de cartório."));
      preencher(renda, slug || alvo); out.hidden = false; h.focus({ preventScroll: true }); h.scrollIntoView({ block: "center" }); medir(L.length);
    });
    f.querySelector("button").disabled = false;
  });
})(window, document);
