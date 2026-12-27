#!/usr/bin/env python3
"""bruto.json -> data/empreendimentos.json. Regra: conflito ou lacuna vira null + registro em `alertas`; nada é inferido."""
import json, re, sys, unicodedata
SRC, OUT = sys.argv[1], sys.argv[2]
RENOMEIA = {'estacao-sao-mateus': 'vibra-estacao-sao-mateus', 'parque-cidade-universitaria': 'vibra-parque-cidade-universitaria', 'vibra-estacao-vila-prudente-2': 'vibra-estacao-vila-prudente'}
# Conflitos conferidos à mão na origem em 23/12/2026
SEM_ESTACAO = {'vibra-estacao-oratorio': 'origem aponta Socorro (Esmeralda), na zona sul', 'vibra-campo-limpo': 'origem aponta Vila Sônia como "próximo"', 'vibra-estacao-giovanni': 'página diz 6 min de transporte público; card diz a pé',
    'parque-cidade-universitaria': 'diz 5 min a pé do Butantã; coordenada fica a ~3,4 km em linha reta', 'vibra-paes-de-barros': 'diz 9 min a pé da Juventus-Mooca; coordenada fica a ~1,7 km em linha reta', 'vibra-jardim-bonfiglioli': 'diz 10 min a pé da Vila Sônia; coordenada fica a ~2,3 km em linha reta'}
# Pontos de interesse com tempo incompatível, conferidos em 27/12/2026
SEM_PONTO = {'vibra-vista-butanta': ('Parque Villa Lobos', 'diz 14 min a pé; coordenada fica a ~3 km em linha reta'),
    'vibra-veleiros': ('Represa Guarapiranga', 'diz 5 min a pé; o Rio Bonito, na mesma rua, diz 6 min de carro'), 'vibra-rio-bonito': ('Represa Guarapiranga', 'diz 6 min de carro; o Veleiros, na mesma rua, diz 5 min a pé')}
CONFERIR = {'vibra-conselheiro-carrao': '15 min a pé para ~1,4 km em linha reta: conferir', 'vibra-vila-romana': '10 min a pé para ~1 km em linha reta: conferir'}
SEM_ENDERECO = {'estacao-sao-mateus': 'número 15997 repete o da loja na Av. Sapopemba', 'vibe-vila-olimpia': 'bairro, CEP e coordenada apontam Embu das Artes', 'bios-santo-amaro': 'numeração não conferida'}
ROT = {'espaco':'Espaço','salao':'Salão','salão':'Salão'}
def cap(t):
    t = re.sub(r'\s+', ' ', t).strip()
    small = {'de','do','da','dos','das','e','em','com'}
    if t.isupper() or t.islower(): t = ' '.join(w if i and w in small else w[:1].upper()+w[1:] for i, w in enumerate(t.lower().split()))
    t = re.sub(r'(?<=\w)-([a-zà-ú])', lambda x: '-' + x[1].upper(), t)
    for a, b in (('Espaco','Espaço'),('Minucupal Integrado Ae','Municipal Integrado'),('Salao','Salão'),('Implantacao','Implantação'),('Fachhada','Fachada'),('Petcare','Pet care'),('PetCare','Pet care'),('PetPlace','Pet place'),('Sportbar','Sport bar')): t = t.replace(a, b)
    return t
def dinheiro(t): return float(t.replace('.', '')) if t else None
out = []
for r in json.load(open(SRC, encoding='utf8')):
    al = []; s = r['slug']; card = r['card'] or ''; I = ' | '.join(r['infos'])
    st = re.search(r'(Pronto|Em obras|Lançamento|Breve lançamento)( e 100% vendido)?', r['infos'][-1])
    estagio, vendido = st[1], bool(st[2]) or '100% vendido' in card
    zona = re.search(r'(Zona (?:Leste|Oeste|Sul|Norte)|Centro)', r['infos'][-1])[1]
    nome = cap(r['titulo'].split(' Zona ')[0]) if r['titulo'] else s
    m = re.search(r'((?:Vibra|Vibe|Bios) .+?)(?= \d(?: e \d)? quartos| A \d+ min| Ao lado| Próximo| Apês|$)', card); nome = m[1].strip() if m else nome
    q = re.search(r'(\d)(?: e (\d))? quartos', I); quartos = [int(x) for x in q.groups() if x] if q else []
    if not quartos: al.append('tipologia não informada na origem')
    var = 'com' if 'Com varanda' in I else 'opcao' if 'Opção de varanda' in I else 'sem' if 'Sem varanda' in I else None
    vaga = 'opcao' if 'Opção com vaga' in I else 'sem' if 'Sem vaga' in I else None
    e = re.search(r'A (\d+) minuto\(s\)(?: de (Caminhando|Carro|Transporte público))? do\(a\) Estação (.+?)(?: \||$)', I)
    est = None
    if e and s not in SEM_ESTACAO:
        modo = e[2] or ('Caminhando' if 'a pé' in card else 'Carro' if 'de carro' in card else None)
        n = re.sub(r'^(FUTURA )?ESTAÇÃO ', lambda x: 'Futura ' if x[1] else '', e[3]).strip()
        l = re.search(r'\(Linha ([^)]+)\)', n); n = cap(re.sub(r'\s*\(.*', '', n))
        if 'JOCKE' in n.upper(): n = 'Futura estação Parque Chácara do Jockey'
        n = re.sub(r'-(\w)', lambda x: '-' + x[1].upper(), n)
        if modo in ('Caminhando', 'Carro'): est = {'nome': n, 'linha': l[1] if l else None, 'min': int(e[1]), 'modo': 'a pé' if modo == 'Caminhando' else 'de carro'}
    if s in SEM_ESTACAO: al.append('estação omitida: ' + SEM_ESTACAO[s])
    if s in CONFERIR: al.append(CONFERIR[s])
    p = re.search(r'a partir de R\$ ([\d.]+)', card); preco = dinheiro(p[1]) if p else None
    if vendido or estagio == 'Breve lançamento': preco = None
    if preco and r['preco_legal'] and preco != r['preco_legal']: al.append(f"preço da vitrine R$ {preco:.0f} difere do texto legal R$ {r['preco_legal']:.0f}")
    end = r['endereco'] or ''; pa = r['postal'] or {}; partes = [x.strip() for x in end.split(',')]
    bairro = partes[2].split('/')[0] if len(partes) > 2 and not partes[2].startswith('São Paulo') else None
    cep = pa.get('postalCode'); rua = pa.get('streetAddress')
    if cep and not re.match(r'(0[1-5]\d{3}|08[0-4]\d{2})-', cep): al.append(f'CEP fora de São Paulo na origem ({cep})'); cep = None
    geo = r['geo']
    if s in SEM_ENDERECO: al.append('endereço omitido: ' + SEM_ENDERECO[s]); rua = cep = geo = None
    if s == 'vibe-vila-olimpia': bairro = 'Vila Olímpia'
    if rua and rua.isupper(): rua = cap(rua)
    loja = r['loja'] if not vendido else None
    if s == 'vibra-vila-ema' and loja: loja = 'Avenida Professor Luiz Ignácio Anhaia Mello, 3500'; al.append('loja: campo diz 35000, FAQ da origem diz 3500; usado 3500')
    if s == 'vibra-parque-vila-sonia': al.append('loja nº 443 aqui, nº 433 nos demais: confirmar')
    if loja:
        n = re.match(r'(.+?), ([^,]+) - São Paulo/SP, (\d+)$', loja)
        if n: loja = f'{n[1]}, {n[3]} · {n[2]}'
    L = (r['legal'] or '') + ' ' + (r['vagas'] or '')
    his = {}
    for k, rx in {'HIS-1': r'(\d+)\s+UNIDADES\s+HIS[- ]?1', 'HIS-2': r'(\d+)\s+UNIDADES\s+HIS[- ]?2', 'HMP': r'(\d+)\s+UNIDADES\s+HMP', 'R2V': r'(\d+)\s+UNIDADES\s+R2V'}.items():
        x = re.search(rx, L, re.I)
        if x: his[k] = int(x[1])
    cats = [c for c, rx in (('HIS-1', r'HIS[- ]?1'), ('HIS-2', r'HIS[- ]?2'), ('HMP', r'HMP'), ('R2V', r'R2V')) if re.search(rx, L, re.I)]
    num = lambda t: int(re.match(r'\d[\d.]*', t)[0].replace('.', '')) if t and re.match(r'\d', t) else None
    if his and sum(his.values()) != num(r['unidades']):
        if not vendido: al.append(f"soma HIS/HMP/R2V {sum(his.values())} difere do total {r['unidades']}: quantidades omitidas")
        his = {}
    fotos = []
    for g in r['galeria']:
        leg = cap(g['legenda'])
        if g['grupo'] == 'Plantas':
            a = re.search(r'(\d{2})\s*(?:m|M|$)', g['legenda'])
            tipo = 'implantacao' if re.search('implanta|terreno', leg, re.I) else 'planta'
            fotos.append({'g': 'planta', 'tipo': tipo, 'area': int(a[1]) if a and tipo == 'planta' else None, 'url': g['url'],
                          'leg': (f'{int(a[1])} m²' + (' com closet' if 'loset' in leg else '') + (f" · {re.search('Final [0-9]+', leg)[0]}" if 'Final' in leg else '')) if a and tipo == 'planta' else ('Implantação' if tipo == 'implantacao' else 'Planta')})
        else: fotos.append({'g': g['grupo'].lower(), 'leg': leg, 'url': g['url']})
    areas = sorted({f['area'] for f in fotos if f.get('area')})
    pontos = []
    for x in r['pontos']:
        n = cap(x['nome'])
        if n == SEM_PONTO.get(s, ('',))[0]: continue
        if not any(y['nome'] == n for y in pontos): pontos.append({**x, 'nome': n})
    if s in SEM_PONTO: al.append(f'ponto omitido: {SEM_PONTO[s][0]}: {SEM_PONTO[s][1]}')
    out.append(dict(slug=RENOMEIA.get(s, s), slug_origem=s, nome=nome, estagio=estagio, vendido=vendido, zona=zona, bairro=bairro, quartos=quartos, varanda=var, vaga=vaga,
        estacao=est, preco=preco, renda=r['renda'] if not vendido else None, areas=areas, rua=rua, cep=cep, geo={'lat': geo['latitude'], 'lng': geo['longitude']} if geo else None, loja=loja,
        torres=num(r['torres']), unidades=num(r['unidades']), vagas=num(r['vagas']) if vaga == 'opcao' and (num(r['vagas']) or 0) > 1 else None,
        categorias=cats, his=his or None, lazer=[cap(x) for x in r['lazer'] if x], pontos=sorted(pontos, key=lambda x: (x['modo'] != 'a pé', x['min']))[:8],
        hero=r['hero'], fotos=fotos, fonte=r['fonte'], modificado=r['modificado'], coletado='2026-12-23', alertas=al))
json.dump(out, open(OUT, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
