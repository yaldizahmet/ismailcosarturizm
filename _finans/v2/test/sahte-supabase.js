/* TEST İÇİN SAHTE supabase-js (yalnız tarayıcı testinde CDN isteğinin yerine verilir). Sentetik veri.
   finans_v2_kaydet kuralları SQL'deki fonksiyonun aynısıdır (rol, silme yasağı, iptal geri dönüşü, sürüm). */
(function () {
  const M = window.__mock = window.__mockBaslangic ? JSON.parse(JSON.stringify(window.__mockBaslangic)) : { tablolar: {}, rol: 'yonetici' };
  M.log = []; M.ihlal = []; M.ekleme = {}; M.rpcHata = [];
  const T = M.tablolar;
  const kopya = x => JSON.parse(JSON.stringify(x));
  const IZIN = { muhasebe: ['firmalar', 'hizmetler', 'maliyetler', 'hesaplar', 'tahsilatlar', 'odemeler', 'transferler', 'digerHareket'],
    operasyon: ['paketler', 'firmalar', 'hizmetler', 'maliyetler', 'grupAyarlari', 'ekOteller', 'programlar', 'hazirPaketler', 'programSablonlari'], satis: ['tahsilatlar'] };
  const izinli = (r, k) => r === 'yonetici' || ['meta', 'kurlar', 'katilim'].includes(k) || (IZIN[r] || []).includes(k);
  const bos = v => v === undefined || v === null || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
  function hata(code, message) { return { data: null, error: { code, message } }; }
  function kaydet(a) {
    const r = M.rol; if (!r) return hata('42501', 'Finans modülüne erişim yetkiniz yok.');
    if (![3, 4].includes(a.p_belge)) return hata('P0001', 'Geçersiz belge.');
    const veri = kopya(a.p_veri); delete veri._onay; delete veri.denetim; delete veri.host;
    const b = T.finans_belge.find(x => x.id === a.p_belge);
    if (b) {
      if (b.surum !== a.p_surum) return hata('40001', `Veriler başka bir yerde değiştirildi (sürüm ${b.surum}, sizdeki ${a.p_surum}). Sayfayı yenileyin.`);
      const anahtar = new Set([...Object.keys(b.veri), ...Object.keys(veri)]);
      for (const k of anahtar) {
        const o = bos(b.veri[k]) ? null : b.veri[k], n = bos(veri[k]) ? null : veri[k];
        if (JSON.stringify(o) === JSON.stringify(n)) continue;
        if (!izinli(r, k)) return hata('42501', `Rolünüz (${r}) bu bölümü değiştiremez: ${k}`);
        if (Array.isArray(o)) {
          const ni = new Map((n || []).map(x => [x.id, x]));
          const eksik = o.filter(x => x.id && !ni.has(x.id)).map(x => x.id);
          if (eksik.length) return hata('P0010', `Kayıt silinemez (${k}: ${eksik.slice(0, 5).join(', ')}). Kayıtlar yalnız iptal edilebilir. Sayfayı yenileyin.`);
          const geri = o.filter(x => x.durum === 'iptal' && ni.get(x.id) && ni.get(x.id).durum !== 'iptal').map(x => x.id);
          if (geri.length) return hata('P0010', `İptal edilmiş kayıt yeniden etkinleştirilemez (${k}: ${geri.join(', ')}).`);
        }
      }
      b.veri = veri; b.surum += 1;
    } else {
      if (a.p_surum !== 0) return hata('40001', 'Veriler başka bir yerde değiştirildi.');
      T.finans_belge.push({ id: a.p_belge, veri, surum: 1 });
    }
    (a.p_gecmis || []).forEach(g => T.finans_islem_gecmisi.push({ id: T.finans_islem_gecmisi.length + 1, belge: a.p_belge, kayit: { ...g, user: 'test@ornek.test' } }));
    return { data: T.finans_belge.find(x => x.id === a.p_belge).surum, error: null };
  }
  // Canlı veritabanındaki gerçek sütunlar (information_schema, 02.01.2027). Olmayan sütun seçilir/yazılırsa canlıdaki gibi hata verir.
  const SUTUNLAR = {
    kafileler: 'id,kod,ad,baslangic,bitis,rehber_ad,rehber_tel,oteller,program,aktif,olusturma,tur_turu,acil_tel,inis_sehri,donus_sehri,yorum_link,yarisma_konusu',
    kafile_katilimcilar: 'id,kafile_id,musteri_id,odalar,olusturma,erisim,veli_id,kullanici_adi,sifre,ekleyebilir,son_giris',
    musteriler: 'id,ad,telefon,dogum_tarihi,ileti_izni,ileti_izni_tarih,olusturma',
    finans_belge: 'id,veri,surum,guncelleyen,guncellendi',
    finans_islem_gecmisi: 'id,zaman,kullanici,kullanici_eposta,kayit,belge',
    kafile_biletler: 'id,katilimci_id,tur,baslik,tarih,saat,qr,resim,olusturma,etkinlik'
  };
  const sutunYok = (t, l) => { const s = SUTUNLAR[t]; if (!s) return null; const v = s.split(','); return l.map(x => x.trim()).filter(x => x && x !== '*' && !v.includes(x))[0] || null; };
  class Sorgu {
    constructor(t) { this.t = t; this.f = []; this.tek = 0; this.ara = null; this.ekle = null; this.sec = false; }
    select(k) { this.sec = true; const y = typeof k === 'string' ? sutunYok(this.t, k.split(',')) : null; if (y) this.yok = y; return this; }
    eq(c, v) { this.f.push(r => r[c] === v); return this; }
    in(c, l) { const s = new Set(l); this.f.push(r => s.has(r[c])); return this; }
    ilike(c, p) { const d = p.replace(/\\(.)/g, '$1').toLocaleLowerCase('tr'); this.f.push(r => String(r[c] || '').toLocaleLowerCase('tr') === d); return this; }
    order() { return this; }
    range(a, b) { this.ara = [a, b]; return this; }
    maybeSingle() { this.tek = 1; return this; }
    single() { this.tek = 2; return this; }
    insert(rows) { this.ekle = Array.isArray(rows) ? rows : [rows]; const y = sutunYok(this.t, this.ekle.flatMap(Object.keys)); if (y) this.yok = y; return this; }
    update() { M.ihlal.push('UPDATE ' + this.t); this.f.push(() => false); return this; }
    delete() { M.ihlal.push('DELETE ' + this.t); this.f.push(() => false); return this; }
    upsert() { M.ihlal.push('UPSERT ' + this.t); return this; }
    then(ok, no) { return Promise.resolve(this.calis()).then(ok, no); }
    calis() {
      M.log.push((this.ekle ? 'INSERT ' : 'SELECT ') + this.t);
      if (!T[this.t]) return hata('42P01', 'tablo yok: ' + this.t);
      if (this.yok) { M.rpcHata = M.rpcHata || []; return hata('42703', `column ${this.t}.${this.yok} does not exist`); }
      if (this.ekle) {
        const eklenen = this.ekle.map(r => { const x = kopya(r); if (this.t === 'kafile_katilimcilar') x.id = ++M.sira; T[this.t].push(x); return x; });
        (M.ekleme[this.t] = M.ekleme[this.t] || []).push(...kopya(eklenen));
        if (!this.sec) return { data: null, error: null };
        return { data: this.tek ? kopya(eklenen[0]) : kopya(eklenen), error: null };
      }
      let l = T[this.t].filter(r => this.f.every(f => f(r)));
      if (this.ara) l = l.slice(this.ara[0], this.ara[1] + 1);
      if (this.tek) return { data: l.length ? kopya(l[0]) : null, error: (this.tek === 2 && !l.length) ? { message: 'yok' } : null };
      return { data: kopya(l), error: null };
    }
  }
  const istemci = {
    auth: { async getSession() { return { data: { session: M.oturumYok ? null : { user: { id: 'u-test', email: 'test@ornek.test' } } } }; }, async signOut() { M.cikis = true; return {}; }, async signInWithPassword(g) { M.giris = g; return g.password === 'dogru' ? { data: {}, error: null } : { data: null, error: { message: 'Geçersiz giriş' } }; } },
    from(t) { return new Sorgu(t); },
    storage: { from(kova) { return {
      async upload(yol, dosya) { M.depo = M.depo || []; if (M.depo.some(x => x.yol === yol)) return { error: { message: 'var' } }; M.depo.push({ kova, yol, boyut: dosya.size, tur: dosya.type }); return { data: { path: yol }, error: null }; },
      async createSignedUrl(yol, sure) { return (M.depo || []).some(x => x.yol === yol) ? { data: { signedUrl: 'data:text/plain,dekont-' + encodeURIComponent(yol) }, error: null } : { data: null, error: { message: 'yok' } }; } }; } },
    async rpc(ad, a) {
      M.log.push('RPC ' + ad);
      if (ad === 'finans_yetkili_mi') return { data: !!M.rol, error: null };
      if (ad === 'finans_rolum') return { data: M.rol || null, error: null };
      if (ad === 'finans_v2_kaydet') { const r = kaydet(a); if (r.error) M.rpcHata.push(r.error); return r; }
      if (ad === 'finans_v2_test_yenile') { M.testYenile = a; return { data: 1, error: null }; }
      return hata('42883', 'fonksiyon yok: ' + ad);
    }
  };
  window.supabase = { createClient: () => istemci };
})();
