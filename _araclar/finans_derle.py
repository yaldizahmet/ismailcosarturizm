"""Finans modülünü derler: _finans/kaynak/* → admin-finans.html

Umre Finans V1.4 kaynakları (00–07) değiştirilmeden birleştirilir; yalnızca:
  - <head>'e noindex ve supabase-js eklenir,
  - 07'nin sonundaki init() çağrısı 08-supabase.js'e bırakılır (veri sunucudan gelince başlar),
  - "veriler bu tarayıcıda saklanır" notu gerçeğe göre değiştirilir.
Kullanım: python3 _araclar/finans_derle.py
"""
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
K = KOK / '_finans' / 'kaynak'
KATMANLAR = ['01-motor-cekirdek', '02-teklif-motoru', '03-veri-erisim', '04-yetki',
             '05-excel', '06-raporlama', '07-arayuz', '08-supabase', '09-baglanti']


def degistir(metin, eski, yeni, ad):
    if metin.count(eski) != 1:
        raise SystemExit(f'{ad}: beklenen metin bulunamadı ya da birden fazla: {eski[:60]!r}')
    return metin.replace(eski, yeni)


def main():
    sayfa = (K / '00-sayfa.html').read_text(encoding='utf-8')
    sayfa = degistir(sayfa, '<meta charset="utf-8">',
                     '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">\n'
                     '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>', '00')
    sayfa = degistir(sayfa, '<title>Umre Finans V1.4 – İsmail Coşar Turizm</title>',
                     '<title>Finans ve Maliyet Yönetimi – İsmail Coşar Turizm</title>', '00')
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
    (KOK / 'admin-finans.html').write_text(cikti, encoding='utf-8')
    print(f'admin-finans.html yazıldı ({len(cikti.encode()) // 1024} KB)')


if __name__ == '__main__':
    main()
