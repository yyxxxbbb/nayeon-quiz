#!/usr/bin/env python3
"""퀴즈 빌드: src/(템플릿·검사·엔진·화면) + 팩 1개 → HTML 파일 1개.

  python3 build.py                              # packs/pack-ch11.js → index.html (GitHub Pages 가 서빙하는 파일)
  python3 build.py packs/다른팩.js               # 팩을 바꿔 index.html 로 빌드
  python3 build.py packs/다른팩.js other/index.html   # 다른 위치로 빌드 (아이콘·manifest 도 같은 폴더에 둘 것)
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
pack = sys.argv[1] if len(sys.argv) > 1 else 'packs/pack-ch11.js'
out = sys.argv[2] if len(sys.argv) > 2 else 'index.html'
rd = lambda f: open(os.path.join(ROOT, f) if not os.path.isabs(f) else f, encoding='utf8').read()
cut = lambda s: s.split('if (typeof module')[0]          # node 테스트용 꼬리는 빼고 넣는다

p = rd(pack)
assert '/* PACK-BEGIN */' in p and '/* PACK-END */' in p, '팩 파일에 PACK-BEGIN / PACK-END 표시가 없습니다'
field = lambda k, d='': (re.search(r'["\']?' + k + r'["\']?\s*:\s*"([^"]*)"', p) or [None, d])[1]
title = field('title', '퀴즈')
name = re.sub(r'^[^\w가-힣]+', '', field('brand', title)).strip() or title    # 홈 화면 이름: 상단 이름에서 앞의 이모지 제거

t = rd('src/template.html')
for k, v in (('/*DATA*/', p), ('/*VALIDATE*/', cut(rd('src/validate.js'))), ('/*ENGINE*/', cut(rd('src/engine.js'))), ('/*UI*/', rd('src/ui.js'))):
    assert k in t, k
    t = t.replace(k, v)

# 웹 배포용 머리말: 홈 화면에 추가하면 앱처럼(전체 화면·아이콘) 열리게 한다
head = f'''<title>{title}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#ffffff">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="{name}">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">'''
assert '<title>퀴즈</title>' in t
t = t.replace('<title>퀴즈</title>', head, 1)

out_abs = out if os.path.isabs(out) else os.path.join(ROOT, out)
open(out_abs, 'w', encoding='utf8').write(t)
if os.path.dirname(out_abs) == ROOT:
    manifest = {"name": name, "short_name": name, "start_url": "./", "scope": "./", "display": "standalone", "background_color": "#ffffff", "theme_color": "#ffffff",
                "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"}]}
    json.dump(manifest, open(os.path.join(ROOT, 'manifest.webmanifest'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print(out, len(t.encode('utf8')), 'bytes ·', title, '·', name)
