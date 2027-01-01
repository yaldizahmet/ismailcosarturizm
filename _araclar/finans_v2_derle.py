"""Yeni finans modülünü (Umre Finans V1.6 – 5 menü) derler.
  canlı: admin-finans-v2.html       → finans belgesi 3
  test : admin-finans-v2-test.html  → finans belgesi 4 (kırmızı TEST şeridi; canlı finansı etkilemez)
Kaynak: _finans/v2/kaynak/  (modül katmanları; 00-sayfa.html yalnız stil için)
        _finans/v2/ismailcosar-baglantisi.js  (gerçek sistem bağlantısı: kafileler, kafile_katilimcilar, musteriler, finans_belge 3/4)
Eski modül (admin-finans.html, admin-finans-test.html, _finans/kaynak) bu betikle DEĞİŞMEZ.
Kullanım: python3 _araclar/finans_v2_derle.py
Ayrı test veritabanı (isteğe bağlı; ücretsiz ayrı Supabase projesi): sayfa repo'ya EKLENMEZ, yalnız yerelde açılır:
  TEST_SUPABASE_URL=https://xxxx.supabase.co TEST_SUPABASE_ANAHTAR=sb_publishable_... python3 _araclar/finans_v2_derle.py --ayri-test
  → admin-finans-v2-ayri-test.html (belge 4, o projeye bağlanır). Bu dosyayı commit etmeyin.
"""
import re
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
K = KOK / '_finans' / 'v2'
KAYNAK = K / 'kaynak'
MODUL = ['01-temel', '02-maliyet-motoru', '03-finans-motoru', '04-veri-katmani', '05-yetki', '06-excel', '07-raporlar',
         '08-arayuz-cekirdek', '09-arayuz-grup', '09b-hazir-program', '10-arayuz-finans', '11-arayuz-aktarim', '11b-grup-exceli', '11c-yolcu-exceli', '11d-hazir-paket', '11e-kayit-makbuz', '11f-belgeler', '12-baslat']
HEDEFLER = [
    ('admin-finans-v2.html', 3, 'Finans ve Maliyet – İsmail Coşar Turizm'),
    ('admin-finans-v2-test.html', 4, 'TEST · Finans ve Maliyet – İsmail Coşar Turizm'),
]


def oku(ad):
    m = (K / ad).read_text(encoding='utf-8')
    kapanis = '</style' if ad.endswith('.css') else '</script'
    if kapanis in m.lower():
        raise SystemExit(f'{ad}: içinde {kapanis} var')
    return m.rstrip()


def modul():
    parca = ['/* İsmail Coşar Turizm – Umre Finans ve Maliyet modülü V1.6 – kaynak: _finans/v2/kaynak */', '(function(){', '"use strict";']
    for ad in MODUL:
        js = (KAYNAK / f'{ad}.js').read_text(encoding='utf-8')
        parca.append(f'/* ---- {ad} ---- */')
        parca.append('\n'.join(l for l in js.split('\n') if l.strip() != "'use strict';"))
    parca.append('})();')
    js = '\n'.join(parca)
    if '</script' in js.lower():
        raise SystemExit('modül: içinde </script var')
    sayfa = (KAYNAK / '00-sayfa.html').read_text(encoding='utf-8')
    m = re.search(r'<style id="uf-stil">\n?(.*?)</style>', sayfa, re.S)
    if not m:
        raise SystemExit('00-sayfa.html: uf-stil bulunamadı')
    return m.group(1).rstrip(), js


def derle(dosya, belge, baslik, ayri=''):
    (css, js), bag = modul(), oku('ismailcosar-baglantisi.js')
    sayfa = f'''<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{baslik}</title>
<link rel="icon" href="favicon.ico">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script>window.__ufBelge = {belge};{ayri}</script>
<style>
html,body{{margin:0;background:#fff}}
.ust-serit{{display:flex;align-items:center;gap:12px;padding:8px 14px;background:#14285a;color:#fff;font:14px system-ui,-apple-system,"Segoe UI",sans-serif}}
.ust-serit a{{color:#fff;opacity:.85;text-decoration:none}}
.ust-serit b{{font-weight:600}}
#umre-finans{{max-width:1400px;margin:0 auto;padding:8px 12px 40px}}
</style>
<style id="uf-stil">
{css}
</style>
</head>
<body>
<div class="ust-serit"><a href="admin.html">← Admin paneli</a><b>Finans ve Maliyet</b><a href="admin-finans.html" style="margin-left:auto;font-size:12.5px" title="Eski finans modülündeki kayıtlar (değiştirilmedi)">Eski finans kayıtları</a></div>
<div id="umre-finans"><p style="font:14px system-ui,sans-serif;color:#6b7590">Yükleniyor…</p></div>
<script id="uf-modul">
{js}
</script>
<script id="uf-baglanti">
{bag}
</script>
</body>
</html>
'''
    (KOK / dosya).write_text(sayfa, encoding='utf-8')
    print(f'{dosya} yazıldı ({len(sayfa.encode()) // 1024} KB, belge {belge})')


if __name__ == '__main__':
    import os, sys, json
    if '--ayri-test' in sys.argv:
        url, anahtar = os.environ.get('TEST_SUPABASE_URL', ''), os.environ.get('TEST_SUPABASE_ANAHTAR', '')
        if not url.startswith('https://') or not anahtar or 'wpkjxwbvewwgdclbsdya' in url:
            raise SystemExit('TEST_SUPABASE_URL (ayrı test projesi, canlı proje DEĞİL) ve TEST_SUPABASE_ANAHTAR (publishable) gerekli')
        derle('admin-finans-v2-ayri-test.html', 4, 'AYRI TEST · Finans ve Maliyet', ' window.__ufTestVeritabani = ' + json.dumps({'url': url, 'anahtar': anahtar}) + ';')
    else:
        for h in HEDEFLER:
            derle(*h)
