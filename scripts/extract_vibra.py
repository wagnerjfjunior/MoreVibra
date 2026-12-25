#!/usr/bin/env python3
"""Extrai fatos das páginas públicas da Vibra para data/empreendimentos.json.
Uso: python3 -I scripts/extract_vibra.py <pasta com html baixado> <saida.json>
Regra RESF: campo ausente na origem fica null e entra em `lacunas`. Nada é inferido."""
import sys, re, json, glob, os, html
from bs4 import BeautifulSoup as B
SRC, OUT = sys.argv[1], sys.argv[2]
sp = lambda t: re.sub(r'\s+', ' ', html.unescape(t or '')).strip()
txt = lambda e: sp(e.get_text(' ', strip=True)) if e else None
def money(t):
    m = re.search(r'R\$\s*([\d.]+)(?:,(\d{2}))?', t or '')
    return float(m[1].replace('.', '') + '.' + (m[2] or '00')) if m else None
home = B(open(f'{SRC}/home.html', encoding='utf8').read(), 'html.parser')
cards = {}
for a in home.select('a[href*="/produtos/"]'):
    slug = a['href'].rstrip('/').split('/')[-1]
    t = txt(a) or ''
    if len(t) > len(cards.get(slug, {}).get('texto', '')):
        cards[slug] = {'texto': t}
rows = []
for f in sorted(glob.glob(f'{SRC}/*.html')):
    slug = os.path.basename(f)[:-5]
    if slug == 'home': continue
    s = B(open(f, encoding='utf8').read(), 'html.parser')
    m = s.select_one('main.product')
    if not m: print('SEM MAIN', slug); continue
    ld = {}
    for x in s.select('script[type="application/ld+json"]'):
        try: j = json.loads(x.string)
        except Exception: continue
        for n in (j.get('@graph') or [j]):
            for t in (n['@type'] if isinstance(n['@type'], list) else [n['@type']]): ld.setdefault(t, n)
    ac = ld.get('ApartmentComplex', {}); wp = ld.get('WebPage', {})
    infos = [txt(li) for li in m.select('#informacoes li')]
    pode = txt(m.select_one('#pode')) or ''
    proj = m.select_one('#projeto'); pt = txt(proj) or ''
    def campo(n, ate):
        r = re.search(n + r':\s*(.*?)\s*(?=' + ate + ')', pt)
        return r[1].strip() if r and r[1].strip() else None
    ate = r'Número de|Total de|Elevadores:|Andares:|O EMPREENDIMENTO|EM ATEN|\*|$'
    gal = []
    seen = set()
    for b in m.select('button[data-gallery]'):
        i = b.select_one('img')
        if not i: continue
        u = i.get('src') or i.get('data-src')
        if not u or u in seen: continue
        seen.add(u); gal.append({'grupo': b['data-gallery'], 'legenda': sp(i.get('alt')), 'url': u})
    loc = m.select_one('#localizacao'); lt = txt(loc.select_one('header') if loc else None) or ''
    e1 = re.search(r'Endereço do terreno:\s*(.*?)(?=\s*Endereço da loja:|\s*Ver no Google|$)', lt)
    e2 = re.search(r'Endereço da loja:\s*(.*?)(?=\s*Ver no Google|$)', lt)
    pontos = []
    for li in (loc.select('li') if loc else []):
        r = re.match(r'(.+?)\s*\((\d+) minutos? de (Caminhando|Carro)\)', txt(li) or '')
        if r: pontos.append({'nome': r[1], 'min': int(r[2]), 'modo': 'a pé' if r[3] == 'Caminhando' else 'de carro'})
    faq = [{'q': sp(q['name']), 'a': sp(re.sub('<[^>]+>', ' ', q['acceptedAnswer']['text']))} for q in ld.get('FAQPage', {}).get('mainEntity', [])]
    ban = m.select_one('.product__banner')
    legal = re.search(r'((?:O EMPREENDIMENTO|EMPREENDIMENTO|EM ATEN)[\s\S]*)', pt)
    rows.append(dict(slug=slug, fonte=f'https://www.vibraresidencial.com.br/produtos/{slug}/', modificado=wp.get('dateModified'),
        titulo=txt(ban.select_one('h1')) if ban else ac.get('name'), banner=txt(ban), infos=infos,
        renda=money((re.search(r'Renda familiar.{0,20}R\$\s*[\d.]+', pode) or re.search(r'Renda familiar.{0,20}R\$\s*[\d.]+', txt(ban) or '') or [None])[0]),
        subsidio=(re.search(r'Subsídio de até (R\$ [\d.]+ mil)', pode) or [None, None])[1],
        preco_pagina=(re.search(r'Preço do produto a partir de (R\$ [\d.,]+ mil|R\$ [\d.,]+)', pode) or [None, None])[1],
        preco_legal=money((re.search(r'PARTIR DE R\$\s*[\d.,]+', pt, re.I) or [None])[0]),
        teto_legal=money((re.search(r'M[ÁA]XIMO DE VENDA DE R\$\s*[\d.,]+', pt, re.I) or [None])[0]),
        endereco=e1[1].strip(' ,') if e1 else None, loja=e2[1].strip(' ,') if e2 else None,
        postal=ac.get('address'), geo=ac.get('geo'),
        torres=campo('Número de torres', ate), unidades=campo('Total de unidades', ate), elevadores=campo('Elevadores', ate),
        andares=campo('Andares', ate), quartos=campo('Número de quartos', ate), vagas=campo('Número de vagas', ate),
        lazer=[(txt(li) or '').strip('• ') for li in m.select('#lazer li')], pontos=pontos, faq=faq,
        texto=txt(m.select_one('#sobre')), mais=txt(m.select_one('#legal')), legal=legal[1] if legal else None,
        hero=(ban.select_one('img') or {}).get('src') if ban else None, galeria=gal, card=cards.get(slug, {}).get('texto')))
json.dump(rows, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(len(rows))
