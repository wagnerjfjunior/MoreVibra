"""Meta + gateway ligada em um build temporário; testa e restaura o config. Nada sai para a rede. Uso: python3 tests/meta.py"""
import hashlib, json, os, re, shutil, subprocess, sys, time, urllib.parse as u
from playwright.sync_api import sync_playwright as P
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); os.chdir(R); H = 'https://www.morevibraresidencial.com.br'; falhas = []
def ok(n, c, x=''): print('ok  ' if c else 'ERRO', n, x if not c else ''); falhas.append(n) if not c else None
orig = open('site.config.json', encoding='utf8').read()
try:
    c = json.loads(orig); c['medicao']['gateway']['ativo'] = True; open('site.config.json', 'w', encoding='utf8').write(json.dumps(c, ensure_ascii=False, indent=2))
    subprocess.run(['node', 'scripts/build.mjs'], check=True, stdout=subprocess.DEVNULL); subprocess.run(['node', 'scripts/validate.mjs'], check=True, stdout=subprocess.DEVNULL); shutil.rmtree('/tmp/mv-meta', ignore_errors=True); shutil.copytree('dist', '/tmp/mv-meta')
finally:
    open('site.config.json', 'w', encoding='utf8').write(orig); subprocess.run(['node', 'scripts/build.mjs'], check=True, stdout=subprocess.DEVNULL)
T = {'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css', 'webp': 'image/webp', 'svg': 'image/svg+xml', 'woff2': 'font/woff2'}
def ctx(b, storage=None):
    c = b.new_context(); gw = []
    def rota(r):
        x = r.request.url; p = u.urlparse(x)
        if x.startswith(H):
            f = '/tmp/mv-meta' + p.path + ('index.html' if p.path.endswith('/') else ''); return r.fulfill(path=f, content_type=T.get(f.rsplit('.', 1)[-1], 'text/plain')) if os.path.isfile(f) else r.fulfill(status=404)
        if '/v1/browser-events' in x:
            if r.request.method == 'POST': gw.append((x, json.loads(r.request.post_data)))
            return r.fulfill(status=202, headers={'access-control-allow-origin': H, 'access-control-allow-headers': 'content-type'}, content_type='application/json', body='{}')
        if 'form/register' in x:
            d = dict(re.findall(r'name="([^"]+)"\r\n\r\n([^\r]*)', r.request.post_data or '')); return r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps({'lead': {'id': 7, 'register_form': 49, 'status': 'active', 'origin': 'Cadastro formulario', 'name': d['nome'], 'email': d['email'], 'phone': d['telefone']}}))
        r.fulfill(content_type='text/html', body='x') if 'wa.me' in x else r.abort()
    c.route('**/*', rota)
    if storage: c.add_init_script("if(!localStorage.getItem('mv.consent.v3'))localStorage.setItem('mv.consent.v3',%s)" % json.dumps(json.dumps(storage)))
    return c, c.new_page(), gw
dl = lambda g: g.evaluate("dataLayer.filter(x=>x.event).map(x=>x)")
def form(g):
    g.fill('#l-nome', 'Ana Teste'); g.fill('#l-tel', '11912345678'); g.fill('#l-mail', ' Ana@Exemplo.com '.strip()); g.select_option('#l-renda', index=3); g.click('#mv-lead-form button[type=submit]'); g.wait_for_url('**/obrigado/'); g.wait_for_timeout(1200)
with P() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>'])
    c, g, gw = ctx(b); g.goto(H + '/empreendimentos/vibra-belenzinho/?utm_source=x&fbclid=AbC123'); g.wait_for_timeout(1800); ok('nada antes do aceite', not gw)
    g.click('[data-mv-accept]'); g.wait_for_timeout(2200); n = [x[1]['event_name'] for x in gw]; ok('PageView e ViewContent, uma vez cada', sorted(n) == ['PageView', 'ViewContent'], n)
    e = {x['event']: x for x in dl(g)}; s = {x[1]['event_name']: x[1] for x in gw}
    ok('mesmo ID navegador e servidor', e['mv_gw_pageview']['mv_gw_event_id'] == s['PageView']['event_id'] and e['mv_gw_viewcontent']['mv_gw_event_id'] == s['ViewContent']['event_id'])
    ok('projeto, empreendimento, URL sem query e fbc', s['ViewContent']['project_key'] == 'mv' and s['ViewContent']['properties'] == {'page_identity': 'vibra-belenzinho_project', 'development': 'vibra-belenzinho'} and s['PageView']['source_url'] == H + '/empreendimentos/vibra-belenzinho/' and s['PageView'].get('fbc', '').endswith('.AbC123'), s)
    g.click('.wa-float'); g.wait_for_timeout(300); g.keyboard.press('Escape'); ct = [x[1] for x in gw if x[1]['event_name'] == 'Contact']; ie = [x for x in dl(g) if x['event'] == 'mv_intent'][-1]; ok('Contact com o ID do evento', len(ct) == 1 and ct[0]['event_id'] == ie['mv_event_id'])
    form(g); l = [x[1] for x in gw if x[1]['event_name'] == 'Lead']; ls = [x for x in dl(g) if x['event'] == 'mv_lead_success']
    ok('Lead único, mesmo ID', len(l) == 1 and len(ls) == 1 and l[0]['event_id'] == ls[0]['mv_event_id'], [l, ls])
    h = lambda v: hashlib.sha256(v.encode()).hexdigest(); ok('hash no formato da Meta', bool(l) and l[0].get('em') == h('ana@exemplo.com') and l[0].get('ph') == h('5511912345678'), l)
    t = json.dumps(gw).lower(); ok('sem nome, e-mail, telefone ou renda em claro', not re.search('ana teste|exemplo|91234|r\\$|utm_', t)); k = len(gw); g.reload(); g.wait_for_timeout(1800); ok('recarregar /obrigado/ não repete o Lead', [x[1]['event_name'] for x in gw[k:]] == ['PageView'], [x[1]['event_name'] for x in gw[k:]])
    c, g, gw = ctx(b); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-reject]'); form(g); ok('recusou: nada para a Meta', not gw)
    c, g, gw = ctx(b); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-custom]'); g.check('[data-mv-analytics]'); g.click('[data-mv-save]'); form(g); ok('só análise: nada para a Meta', not gw)
    c, g, gw = ctx(b); g.goto(H + '/empreendimentos/vibra-belenzinho/'); g.click('[data-mv-custom]'); g.check('[data-mv-analytics]'); g.check('[data-mv-marketing]'); g.click('[data-mv-save]'); g.wait_for_timeout(1800); form(g); l = [x[1] for x in gw if x[1]['event_name'] == 'Lead']; ok('sem o aceite específico: Lead sem hash', len(l) == 1 and 'em' not in l[0] and 'ph' not in l[0], l)
    a = int(time.time() * 1000) - 60000; old = {'version': 3, 'analytics': True, 'marketing': True, 'upd': True, 'updNotice': 2, 'originNotice': 1, 'savedAt': a, 'expiresAt': a + 365 * 86400000}
    c, g, gw = ctx(b, old); g.goto(H + '/'); g.wait_for_timeout(1800); ok('aceite antigo não libera a Meta e o banner volta com a novidade', not gw and g.is_visible('[data-mv-consent]') and g.is_visible('[data-mv-origin-news]')); ok('aceite antigo segue valendo para GA4', any(x['event'] == 'mv_page_view' for x in dl(g)))
    g.click('[data-mv-accept]'); g.wait_for_timeout(1800); ok('confirmou: PageView sai', [x[1]['event_name'] for x in gw] == ['PageView'], gw); ok('banner fecha', not g.is_visible('[data-mv-consent]'))
    # Botão Voltar (bfcache): depois de recusar em outra página, o Pixel não pode ouvir o pageshow e a página recarrega.
    V = "setTimeout(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})),0)"; O = "sessionStorage.ouviu='0';addEventListener('pageshow',e=>{if(e.persisted)sessionStorage.ouviu='1'})"
    g.evaluate(O); g.evaluate(V); g.wait_for_timeout(600); ok('voltar com aceite: página segue normal', g.evaluate('sessionStorage.ouviu') == '1')
    g.evaluate(O); k = len(gw); nav = []; g.on('framenavigated', lambda f: nav.append(1)); g.evaluate("(()=>{const k='mv.consent.v3',v=JSON.parse(localStorage[k]);v.analytics=v.marketing=v.upd=false;localStorage[k]=JSON.stringify(v)})()"); g.evaluate(V); g.wait_for_timeout(1800)
    ok('voltar após recusar: recarrega e nada sai', bool(nav) and g.evaluate('sessionStorage.ouviu') == '0' and len(gw) == k)
print('FALHAS:', falhas); sys.exit(bool(falhas))
