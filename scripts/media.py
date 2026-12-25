#!/usr/bin/env python3
"""Baixa as imagens oficiais e gera WebP em public/img/<slug>/. Grava data/midia.json. Retomável."""
import json, os, io, sys, urllib.request
from urllib.parse import quote, unquote
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageOps, ImageCms
Image.MAX_IMAGE_PIXELS = 400_000_000
E = json.load(open('data/empreendimentos.json', encoding='utf8')); D = 'public/img'
def pega(u): return urllib.request.urlopen(quote(unquote(u), safe=':/%'), timeout=120).read()
def job(a):
    slug, base, url, larg, q = a
    alvo = [f'{D}/{slug}/{base}-{w}.webp' for w in larg]
    try:
        if not all(os.path.exists(x) for x in alvo):
            im = Image.open(io.BytesIO(pega(url)))
            if im.format == 'JPEG': im.draft('RGB', (max(larg)*2, max(larg)*2))
            icc = im.info.get('icc_profile'); im = ImageOps.exif_transpose(im)
            if im.mode in ('RGBA','LA','P'):
                im = im.convert('RGBA'); f = Image.new('RGB', im.size, 'white'); f.paste(im, mask=im.split()[3]); im = f
            elif icc:
                try: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
                except Exception: pass
            im = im.convert('RGB'); os.makedirs(f'{D}/{slug}', exist_ok=True)
            for w, x in zip(larg, alvo):
                y = im.copy(); y.thumbnail((w, 1400), Image.LANCZOS); y.save(x, 'WEBP', quality=q, method=4)
        r = []
        for x in alvo:
            with Image.open(x) as i: r.append({'src': x[6:], 'w': i.width, 'h': i.height})
        return slug, base, url, r, None
    except Exception as ex: return slug, base, url, None, repr(ex)[:120]
jobs = []
for e in E:
    jobs.append((e['slug'], 'capa', e['hero'], (640, 1280) if not e['vendido'] else (640,), 68))
    if e['vendido']: continue
    n = {'lazer': 0, 'fachada': 0, 'planta': 0}
    for i, f in enumerate(e['fotos']):
        if f['url'] == e['hero']: continue
        lim = {'lazer': 7, 'fachada': 1, 'planta': 12}[f['g']]
        if n[f['g']] >= lim: continue
        n[f['g']] += 1; jobs.append((e['slug'], f"{f['g']}-{n[f['g']]:02d}", f['url'], (960,), 72 if f['g'] == 'planta' else 66))
print(len(jobs), flush=True)
M, F = {}, []
with ProcessPoolExecutor(4) as p:
    for k, (s, b, u, r, err) in enumerate(p.map(job, jobs)):
        if err: F.append([s, b, u, err])
        else: M.setdefault(s, {})[b] = {'url': u, 'v': r}
        if k % 40 == 0: print(k, flush=True)
json.dump({'midia': M, 'falhas': F}, open('data/midia.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('falhas', F)
