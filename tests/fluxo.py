"""Fluxo no navegador contra dist/, no host canônico simulado e com a Greenn simulada. Nenhum lead real. Uso: python3 tests/fluxo.py"""
import json, os, re, sys, urllib.parse as u
from playwright.sync_api import sync_playwright as P
H = 'https://www.morevibraresidencial.com.br'; DIST = os.path.join(os.path.dirname(__file__), '..', 'dist'); falhas = []
def ok(n, c, x=''):
    print('ok  ' if c else 'ERRO', n, x if not c else ''); falhas.append(n) if not c else None
TIPO = {'html':'text/html','js':'text/javascript','css':'text/css','webp':'image/webp','svg':'image/svg+xml','woff2':'font/woff2'}
def ctx(b, ack=True, st=200, **k):
    c = b.new_context(**k); e = {'posts': [], 'ext': [], 'err': [], 'wa': []}
    def rota(r):
        x = r.request.url; p = u.urlparse(x)
        if x.startswith(H):
            f = DIST + p.path + ('index.html' if p.path.endswith('/') else '')
            return r.fulfill(path=f, content_type=TIPO.get(f.rsplit('.', 1)[-1], 'text/plain')) if os.path.isfile(f) else r.fulfill(status=404, body='')
        if 'form/register' in x:
            d = dict(re.findall(r'name="([^"]+)"\r\n\r\n([^\r]*)', r.request.post_data or '')); e['posts'].append(d)
            l = {'id': 7, 'register_form': 49 if ack else 48, 'status': 'active', 'origin': 'Cadastro formulario', 'name': d.get('nome'), 'email': d.get('email'), 'phone': d.get('telefone')}
            return r.fulfill(status=st, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps({'lead': l}))
        if 'wa.me' in x: e['wa'].append(u.unquote(x)); return r.fulfill(content_type='text/html', body='<p>wa</p>')
        e['ext'].append(x); r.abort()
    c.route('**/*', rota); g = c.new_page(); g.on('pageerror', lambda m: e['err'].append(str(m))); return c, g, e
def evs(g): return g.evaluate("(window.dataLayer||[]).filter(x=>x.event).map(x=>x)")
def nomes(g): return [x['event'] for x in evs(g)]
def modal(g):
    g.click('.wa-float'); g.fill('#mv-wag-nome', 'Ana Teste'); g.fill('#mv-wag-email', 'ana@exemplo.com'); g.fill('#mv-wag-tel', '11912345678'); g.select_option('#mv-wag-renda', index=3); g.select_option('#mv-wag-motivo', 'visita'); g.click('#mv-wag-form button[type=submit]')
with P() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'])
    c, g, e = ctx(b); g.goto(H + '/empreendimentos/vibra-lapa/?utm_source=google&utm_medium=cpc&gclid=abc123'); g.wait_for_timeout(500)
    ok('nada externo antes do aceite', not e['ext'], e['ext']); ok('sem link direto ao WhatsApp', g.eval_on_selector_all('a[href*="wa.me"]', 'a=>a.length') == 0)
    g.click('[data-mv-accept]'); g.wait_for_timeout(300); ok('GTM após aceite', any('gtm.js?id=GTM-5ZBCMZTK' in x for x in e['ext']), e['ext']); ok('aceite e page_view', {'mv_consent_accept', 'mv_page_view'} <= set(nomes(g)), nomes(g))
    g.click('.wa-float'); ok('título do modal', 'Vibra Lapa' in g.inner_text('#mv-wag-t')); g.click('#mv-wag-form button[type=submit]'); ok('valida vazio', 'nome' in g.inner_text('[data-wag-msg]') and not e['posts']); g.keyboard.press('Escape'); ok('ESC fecha sem lead', g.query_selector('.mv-wag') is None and not e['posts'])
    ok('foto do intent', [x for x in evs(g) if x['event'] == 'mv_intent'][-1]['contact_channel'] == 'whatsapp')
    modal(g); g.wait_for_timeout(4000); d = e['posts'][0] if e['posts'] else {}
    ok('um POST só', len(e['posts']) == 1, e['posts']); ok('campos do lead', d.get('form_id') == '49' and d.get('renda') == 'De R$ 2.850 a R$ 4.000' and d.get('project_name') == 'Vibra Lapa' and d.get('form_placement') == 'whatsapp_modal' and d.get('intent_type') == 'visita' and d.get('conversion_page') == '/empreendimentos/vibra-lapa/' and d.get('gclid') == 'abc123' and d.get('utm_source') == 'google', d)
    print('    ', d); ok('WhatsApp abriu uma vez com a origem', len(e['wa']) == 1 and '5511967221975' in e['wa'][0] and 'página Vibra Lapa' in e['wa'][0] and '/empreendimentos/vibra-lapa/' in e['wa'][0], e['wa']); print('    ', e['wa'])
    t = [q for q in c.pages if '/obrigado/' in q.url]; ok('passou por /obrigado/ com conversão única', bool(t) and nomes(t[0]).count('mv_lead_success') == 1, [q.url for q in c.pages]);
    if t: s = [x for x in evs(t[0]) if x['event'] == 'mv_lead_success'][0]; print('    ', s); ok('lead sem dado pessoal', not re.search('ana|exemplo|9123', json.dumps(s), re.I) and s['project_name'] == 'Vibra Lapa')
    ok('sem erro de script', not e['err'], e['err'])
    # funil: início e tentativa levam o empreendimento, no formulário e no modal (ACK inválido mantém a página)
    c, g, e = ctx(b, False); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-accept]'); modal(g); g.wait_for_timeout(800)
    f = {x['event']: (x.get('project_name'), x.get('placement')) for x in evs(g)}; ok('funil do modal', f.get('mv_form_start') == f.get('mv_form_submit_attempt') == ('Vibra Belenzinho', 'whatsapp_modal'), f)
    c, g, e = ctx(b, False); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-accept]'); g.fill('#l-nome', 'Ana Teste'); g.fill('#l-tel', '11912345678'); g.fill('#l-mail', 'ana@exemplo.com'); g.select_option('#l-renda', index=2); g.click('#mv-lead-form button[type=submit]'); g.wait_for_timeout(800)
    f = {x['event']: (x.get('project_name'), x.get('placement')) for x in evs(g)}; ok('funil do formulário', f.get('mv_form_start') == f.get('mv_form_submit_attempt') == ('Vibra Belenzinho', 'form_49'), f)
    # página geral + formulário + recusa de cookies
    c, g, e = ctx(b, viewport={'width': 390, 'height': 844}); g.goto(H + '/minha-casa-minha-vida/?gclid=zzz'); g.click('[data-mv-reject]'); g.fill('#l-nome', 'Ana Teste'); g.fill('#l-tel', '(11) 91234-5678'); g.fill('#l-mail', 'ana@exemplo.com')
    g.click('#mv-lead-form button[type=submit]'); ok('renda obrigatória', 'renda' in g.inner_text('#mv-lead-form .form-msg') and not e['posts'], g.inner_text('#mv-lead-form .form-msg')); g.select_option('#l-renda', 'Não informar'); g.click('#mv-lead-form button[type=submit]'); g.wait_for_url('**/obrigado/'); g.wait_for_timeout(400); d = e['posts'][0]
    ok('recusou: origem não vai, página sim', 'gclid' not in d and 'event_id' not in d and d['project_name'] == 'Minha Casa, Minha Vida', d); print('    ', d); ok('recusou: sem GTM e sem evento', not e['ext'] and 'mv_lead_success' not in nomes(g), e['ext'])
    c, g, e = ctx(b, viewport={'width': 390, 'height': 844}); g.goto(H + '/regioes/zona-leste/'); g.click('[data-mv-reject]'); modal(g); g.wait_for_timeout(3500); ok('modal em página de região', len(e['wa']) == 1 and 'página Zona Leste' in e['wa'][0], e['wa'])
    for a, st, n in ((False, 200, 'ACK inválido'), (True, 500, 'HTTP 500')):
        c, g, e = ctx(b, a, st); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-reject]'); modal(g); g.wait_for_timeout(1500); ok(n + ': WhatsApp não abre', not e['wa'] and 'belenzinho' in g.url and g.inner_text('[data-wag-msg]') != '', e['wa'])
    # catálogo, planta e medição
    c, g, e = ctx(b); g.goto(H + '/'); g.click('[data-mv-accept]'); g.click('button[data-zona="Zona Sul"]'); g.fill('#f-texto', 'campo'); g.wait_for_timeout(1000); f = {x['event']: x for x in evs(g)}
    ok('filtro e busca', f.get('mv_catalog_filter', {}).get('filter_value') == 'zona_sul' and f.get('mv_catalog_search', {}).get('search_state') == 'active' and 'campo' not in json.dumps(f), list(f))
    g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[role=tab]:nth-child(3)'); g.click('.planta .btn'); ok('planta gera intenção', [x for x in evs(g) if x['event'] == 'mv_intent'][-1]['intent_type'] == 'request_plan'); ok('nota da planta', 'Planta' in (g.get_attribute('#mv-lead-form', 'data-nota') or ''))
    g.goto(H + '/politicadeprivacidade/'); g.click('[data-mv-open-prefs]'); ok('reabre preferências', g.is_visible('[data-mv-consent]')); ok('sem erro de script (2)', not e['err'], e['err'])
    if len(sys.argv) > 1:
        for w, h, n in ((390, 844, 'm'), (1360, 850, 'd')):
            c, g, e = ctx(b, viewport={'width': w, 'height': h})
            for r, k in (('/', 'home'), ('/empreendimentos/vibra-belenzinho/', 'prod'), ('/politicadeprivacidade/', 'pol'), ('/minha-casa-minha-vida/', 'mcmv')):
                g.goto(H + r); g.wait_for_timeout(300)
                if k == 'home': g.screenshot(path=f'{sys.argv[1]}/{n}-banner.png'); g.click('[data-mv-reject]')
                ok(f'{n} {k} sem rolagem lateral', g.evaluate('document.documentElement.scrollWidth-innerWidth') <= 0)
                if k == 'prod': g.screenshot(path=f'{sys.argv[1]}/{n}-prod.png'); g.click('.wa-float'); g.wait_for_timeout(200); g.screenshot(path=f'{sys.argv[1]}/{n}-modal.png'); g.keyboard.press('Escape'); g.locator('#formulario').scroll_into_view_if_needed(); g.evaluate("document.querySelector('#formulario').scrollIntoView()"); g.wait_for_timeout(700); g.screenshot(path=f'{sys.argv[1]}/{n}-form.png')
                if k == 'pol': g.screenshot(path=f'{sys.argv[1]}/{n}-pol.png')
print('FALHAS:', falhas); sys.exit(bool(falhas))
