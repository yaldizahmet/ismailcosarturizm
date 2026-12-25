"""Finans modülünü derler.
  canlı: _finans/kaynak/* → admin-finans.html       (V1.5, 25.12.2026'da canlıya alındı; belge 1)
  test : _finans/kaynak/* → admin-finans-test.html  (aynı kaynak; belge 2 = canlının kopyası, yeni değişiklikler önce burada denenir)
Geri dönüş: 'canli' satırında kaynak klasörünü _finans/kaynak-v14 yapıp derleyin (V1.4 dondurulmuş hâli).

Umre Finans V1.4 kaynakları (00–07) değiştirilmeden birleştirilir; yalnızca:
  - <head>'e noindex ve supabase-js eklenir,
  - 07'nin sonundaki init() çağrısı 08-supabase.js'e bırakılır (veri sunucudan gelince başlar),
  - "veriler bu tarayıcıda saklanır" notu gerçeğe göre değiştirilir.
Kullanım: python3 _araclar/finans_derle.py
"""
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
HEDEFLER = {
    'canli': (KOK / '_finans' / 'kaynak', 'admin-finans.html', 1, 'Finans ve Maliyet Yönetimi – İsmail Coşar Turizm'),
    'test': (KOK / '_finans' / 'kaynak', 'admin-finans-test.html', 2, 'TEST · Finans V1.5 – İsmail Coşar Turizm'),
}


def degistir(metin, eski, yeni, ad):
    if metin.count(eski) != 1:
        raise SystemExit(f'{ad}: beklenen metin bulunamadı ya da birden fazla: {eski[:60]!r}')
    return metin.replace(eski, yeni)


def derle(hedef):
    K, dosya, belge, baslik = HEDEFLER[hedef]
    KATMANLAR = sorted(p.stem for p in K.glob('[0-9][0-9]-*.js'))
    sayfa = (K / '00-sayfa.html').read_text(encoding='utf-8')
    sayfa = degistir(sayfa, '<meta charset="utf-8">',
                     '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">\n'
                     '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>\n'
                     f'<script>window.__ufBelge = {belge};</script>', '00')
    sayfa = degistir(sayfa, '<title>Umre Finans V1.4 – İsmail Coşar Turizm</title>',
                     f'<title>{baslik}</title>', '00')
    parcalar = [sayfa.rstrip('\n')]
    for ad in KATMANLAR:
        js = (K / f'{ad}.js').read_text(encoding='utf-8')
        if ad == '07-arayuz':
            js = degistir(js, '\ninit();', '\nwindow.__ufInit = init;', ad)
            js = degistir(js, 'Veriler bu tarayıcıda yerel olarak saklanır (localStorage). Düzenli olarak JSON yedeği alın. Farklı bilgisayar/tarayıcıda veriler görünmez.',
                          'Veriler İsmail Coşar Turizm veritabanında saklanır; her değişiklik işlem geçmişine yazılır ve önceki hâller sunucuda korunur. Ek güvence için ara sıra JSON yedeği alabilirsiniz.', ad)
        if '</script' in js.lower():
            raise SystemExit(f'{ad}: içinde </script var')
        parcalar.append(f'<script id="uf-{ad[3:]}">\n{js.rstrip()}\n</script>')
    parcalar.append('</body>\n</html>\n')
    cikti = '\n'.join(parcalar)
    (KOK / dosya).write_text(cikti, encoding='utf-8')
    print(f'{dosya} yazıldı ({len(cikti.encode()) // 1024} KB, {len(KATMANLAR)} katman)')


if __name__ == '__main__':
    for h in HEDEFLER:
        derle(h)
