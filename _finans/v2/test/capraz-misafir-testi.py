"""Çapraz test: tarayıcıdaki finans modülünün ürettiği GERÇEK belge (sahte-veritabani.json) PostgreSQL'e konur,
misafir_paketim() ile okunur. JS'nin otel kimliği (sade) ile SQL'in finans_sade() aynı sonucu vermeli; misafir yalnız
kendi paketini görmeli. Yerel/test PostgreSQL. CANLIDA ÇALIŞTIRMAYIN.
Kullanım: PGHOST=… PGPORT=… PGUSER=postgres python3 capraz-misafir-testi.py <repo kökü> <sahte-veritabani.json>"""
import sys, os, json, subprocess, uuid
KOK, VERI = sys.argv[1], sys.argv[2]
T = json.load(open(VERI, encoding='utf-8'))
DB = 'fv2_capraz_' + uuid.uuid4().hex[:6]; S = []
def ok(a, k, x=''): S.append(('GEÇTİ' if k else 'KALDI', a, '' if k else str(x)[:400]))
def q(sql, rol=None):
    pre = ['-c', f'SET ROLE {rol};'] if rol else []
    r = subprocess.run(['psql', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', DB, *pre, '-c', sql], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr)
    return r.stdout.strip()
def lit(x): return "'" + json.dumps(x, ensure_ascii=False).replace("'", "''") + "'"
def slit(x): return "'" + str(x).replace("'", "''") + "'"
subprocess.run(['createdb', DB], check=True)
try:
    q("""DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid primary key, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid $$;
      GRANT USAGE ON SCHEMA auth TO authenticated, anon; GRANT USAGE ON SCHEMA public TO authenticated, anon;
      CREATE TABLE public.kullanici_rolleri(user_id uuid, rol text);
      CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      CREATE TABLE storage.objects(id bigserial primary key, bucket_id text, name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE TABLE public.kafileler(id uuid primary key, kod text, ad text, aktif boolean, oteller jsonb);
      CREATE TABLE public.kafile_katilimcilar(id bigint primary key, kafile_id uuid, musteri_id text, erisim text, odalar jsonb);""")
    for f in ['20261224164009_finans_modulu', '20261225124120_finans_test_ortami', '20261225142624_finans_v16_rol_ve_toplu_silme', '20261231210000_finans_v2_belge', '20261231230000_finans_v2_misafir_dekont']:
        r = subprocess.run(['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', os.path.join(KOK, '_supabase/sql', f + '.sql')], capture_output=True, text=True)
        ok('geçiş: ' + f, r.returncode == 0, r.stderr)
    # tarayıcı testindeki sentetik grup: kafile kimliği uuid'e çevrilir (belgede de aynı değişiklik)
    G = {k['id']: str(uuid.uuid5(uuid.NAMESPACE_DNS, k['id'])) for k in T['kafileler']}
    belge = next(b for b in T['finans_belge'] if b['id'] == 3)['veri']
    metin = json.dumps(belge, ensure_ascii=False)
    for eski, yeni in G.items(): metin = metin.replace('"' + eski + '"', '"' + yeni + '"')
    belge = json.loads(metin)
    for k in T['kafileler']: q(f"INSERT INTO public.kafileler VALUES ('{G[k['id']]}', {slit(k['kod'])}, {slit(k['ad'])}, {str(k['aktif']).lower()}, {lit(k['oteller'])}::jsonb)")
    for k in T['kafile_katilimcilar']: q(f"INSERT INTO public.kafile_katilimcilar VALUES ({int(k['id'])}, '{G[k['kafile_id']]}', {slit(k['musteri_id'])}, 'e{int(k['id'])}', '{{}}')")
    q(f"UPDATE public.finans_belge SET veri = {lit(belge)}::jsonb WHERE id = 3")
    kat = {k['yolcuId']: k for k in belge['katilim']}; pk = {p['id']: p for p in belge['paketler']}
    def mis(*eri): return json.loads(q(f"select public.misafir_paketim('OCAK27', array[{','.join(slit(e) for e in eri)}])", 'anon'))
    m = mis("e1")
    ok('Mevcut yolcu (kişisel bağlantı e1): paketi tarayıcıdaki atamayla aynı', m and m[0]['paket'] and m[0]['paket']['ad'] == pk[kat['1']['paketId']]['ad'], m)
    ok('Otel kimliği JS ve SQL’de aynı çözülüyor (kafileler.oteller → Mekke Test Oteli)', m[0]['paket']['mekke']['otel'] and m[0]['paket']['mekke']['otel']['ad'] == 'Mekke Test Oteli' and m[0]['paket']['mekke']['otel']['adres'] == 'Test Cad. 1', m[0]['paket']['mekke'])
    ok('Medine Test Oteli de çözüldü', (m[0]['paket']['medine']['otel'] or {}).get('ad') == 'Medine Test Oteli', m[0]['paket']['medine'])
    yur = next((y for y, k in kat.items() if pk.get(k.get('paketId'), {}).get('ad') == '14 günlük yürüme mesafeli' and k.get('durum') != 'iptal'), None)
    my = mis('e' + yur)
    ok('Finans otel listesine eklenen otel (Excel Yürüme Oteli) misafire çözüldü', (my[0]['paket']['mekke']['otel'] or {}).get('ad') == 'Excel Yürüme Oteli', my[0]['paket']['mekke'])
    ok('Uçuş bilgisi tarayıcıdaki paketle aynı', my[0]['paket']['donusUcusu']['kalkis'] == pk[kat[yur]['paketId']]['ucusDonusKalkis'], my[0]['paket']['donusUcusu'])
    tum = json.dumps(mis(*['e' + y for y in list(kat)[:10]]), ensure_ascii=False)
    ok('10 kişinin çıktısında fiyat, satış, TC, pasaport, firma yok', not any(x in tum for x in ['fiyat', 'satis', 'kimlik', 'firma', 'Harem', '"tc"']) and not any(str(k.get('kimlik', {}).get('tc', '@@')) in tum for k in kat.values()), tum[:300])
    ok('Eski grup kodu + yanlış erişim: bilgi yok', mis('yanlis') == [])
finally:
    if not os.environ.get('SAKLA'): subprocess.run(['dropdb', DB])
    else: print('DB', DB)
for d, a, x in S: print(f'{d} | {a}' + (f' :: {x}' if x else ''))
g = sum(1 for s in S if s[0] == 'GEÇTİ'); print(f'TOPLAM: {g} geçti, {len(S) - g} kaldı'); sys.exit(0 if g == len(S) else 1)
