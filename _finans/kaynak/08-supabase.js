'use strict';
/* =========================================================
   KATMAN 8 – SUPABASE BAĞDAŞTIRICISI (İsmail Coşar Turizm)
   - Giriş admin panelinin oturumuyla yapılır (aynı site, aynı Supabase oturumu).
   - Yalnızca finans_yetkililer tablosundaki hesaplar veriyi okuyabilir ve kaydedebilir (veritabanı kuralı).
   - Kayıt: finans_kaydet() → sürüm kontrolü, işlem geçmişi sunucuda (kullanıcı sunucu tarafından yazılır),
     kapalı organizasyonda gerekçesiz düzeltme reddi, 30 dakikada bir önceki hâlin değiştirilemez kopyası.
   ========================================================= */
(function () {
  const SB = supabase.createClient('https://wpkjxwbvewwgdclbsdya.supabase.co', 'sb_publishable_bEXKjIeKKN4JrMkOPy3LQg_ZuSlEQNK');
  window.__ufSB = SB;   // 09-baglanti.js (grup/müşteri bağlantısı) de aynı oturumu kullanır
  const BELGE = window.__ufBelge || 1;   // 1 = canlı, 2 = test ortamı
  let sonGiden = null, ilkVeri = null, surum = 0, bekleyen = null, calisiyor = false, durdu = false, tekrarT = null;
  const gonderilen = new Set();

  function rozet(metin, tur) {
    let e = document.getElementById('ufBulut');
    if (!e) {
      e = document.createElement('div'); e.id = 'ufBulut';
      e.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:90;padding:6px 10px;border-radius:8px;font-size:12px;background:#fff;border:1px solid var(--line);box-shadow:0 2px 8px rgba(0,0,0,.08)';
      document.body.appendChild(e);
    }
    e.textContent = metin;
    e.style.color = tur === 'hata' ? 'var(--err)' : tur === 'ok' ? 'var(--ok)' : 'var(--muted)';
  }

  function engel(baslik, mesaj, girisLinki) {
    document.body.innerHTML = '';
    const k = document.createElement('div');
    k.style.cssText = 'max-width:420px;margin:15vh auto;padding:28px;border:1px solid #e2e7f0;border-radius:12px;font-family:system-ui,sans-serif;text-align:center';
    const h = document.createElement('h2'); h.textContent = baslik; h.style.color = '#14285a';
    const p = document.createElement('p'); p.textContent = mesaj; p.style.color = '#6b7590';
    k.append(h, p);
    if (girisLinki) {
      const a = document.createElement('a'); a.href = 'admin.html'; a.textContent = 'Admin paneline git';
      a.style.cssText = 'display:inline-block;margin-top:8px;padding:10px 18px;background:#14285a;color:#fff;border-radius:8px;text-decoration:none';
      k.appendChild(a);
    }
    document.body.appendChild(k);
  }

  async function gonder() {
    if (calisiyor || durdu || !bekleyen) return;
    calisiyor = true;
    const db = bekleyen; bekleyen = null;
    const kopya = JSON.parse(JSON.stringify(db));
    const yeni = (kopya.audit || []).filter(a => a && a.id && !gonderilen.has(a.id));
    delete kopya.audit;
    const toplu = !!window.__ufToplu;
    if (toplu) kopya._onay = 'toplu';   // kullanıcının onayladığı toplu silme / geri yükleme (sunucu ayrıca yönetici rolünü kontrol eder)
    const metin = JSON.stringify(kopya);
    if (metin === sonGiden && !yeni.length) { calisiyor = false; if (bekleyen) gonder(); return; }
    rozet('Kaydediliyor…');
    try {
      const { data, error } = await SB.rpc('finans_kaydet', { p_veri: kopya, p_surum: surum, p_gecmis: yeni, p_belge: BELGE });
      if (error) throw error;
      surum = data;
      sonGiden = metin;
      if (toplu) window.__ufToplu = false;
      yeni.forEach(a => gonderilen.add(a.id));
      rozet('Kaydedildi ✓', 'ok');
    } catch (e) {
      const m = (e && e.message) || String(e);
      if (e && e.code === '40001') {
        durdu = true;
        rozet('Kaydedilmedi: başka yerde değişiklik var', 'hata');
        openModal('Kayıt durduruldu', '<p>' + esc(m) + '</p><p class="hint">Son değişikliğiniz kaydedilmedi. Sayfayı yenileyip tekrar yapın.</p>',
          [{ t: 'Sayfayı yenile', cls: 'red', fn: () => location.reload() }]);
      } else if (e && e.code === 'P0010') {
        durdu = true;
        rozet('Kaydedilmedi: toplu silme', 'hata');
        openModal('Kayıt durduruldu', '<p>' + esc(m) + '</p><p class="hint">Çok sayıda kaydı birden silen değişiklikler yalnız "Tüm verileri sil", "Yedekten geri yükle", "Organizasyonu sil" gibi onaylı işlemlerle yapılabilir. Verileriniz sunucuda değişmedi.</p>',
          [{ t: 'Sayfayı yenile', cls: 'red', fn: () => location.reload() }]);
      } else if (e && e.code === '42501') {
        durdu = true;
        rozet('Yetki yok', 'hata');
        toast(m, true);
      } else {
        if (!bekleyen) bekleyen = db;
        rozet('Kaydedilemedi, tekrar denenecek: ' + m, 'hata');
        clearTimeout(tekrarT); tekrarT = setTimeout(() => { tekrarT = null; gonder(); }, 5000);
      }
    } finally {
      calisiyor = false;
    }
    if (bekleyen && !tekrarT && !durdu) gonder();
  }

  const Adaptor = {
    name: 'İsmail Coşar Turizm veritabanı (Supabase)',
    read() { return ilkVeri; },
    write(db) { bekleyen = db; if (!calisiyor) gonder(); }
  };

  window.addEventListener('beforeunload', e => {
    if (bekleyen || calisiyor) { e.preventDefault(); e.returnValue = ''; }
  });

  async function basla() {
    const { data: { session } } = await SB.auth.getSession();
    if (!session) return engel('Giriş gerekli', 'Finans modülü için önce admin paneline giriş yapın.', true);
    const son = sonHareket();
    if (son && Date.now() - son > SURE) { await SB.auth.signOut(); return engel('Oturum kapatıldı', 'Güvenlik için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.', true); }
    const { data: yetki, error: yHata } = await SB.rpc('finans_yetkili_mi');
    if (yHata) return engel('Bağlantı hatası', yHata.message);
    if (!yetki) return engel('Yetki yok', 'Bu hesabın finans modülüne erişim yetkisi yok.', true);

    const { data: belge, error } = await SB.from('finans_belge').select('veri,surum').eq('id', BELGE).maybeSingle();
    if (error) return engel('Veriler alınamadı', error.message);
    const gecmis = [];
    for (let i = 0; ; i += 1000) {
      const { data, error: gHata } = await SB.from('finans_islem_gecmisi').select('kayit').eq('belge', BELGE).order('id').range(i, i + 999);
      if (gHata) return engel('İşlem geçmişi alınamadı', gHata.message);
      data.forEach(r => { gecmis.push(r.kayit); if (r.kayit && r.kayit.id) gonderilen.add(r.kayit.id); });
      if (data.length < 1000) break;
    }
    if (belge) { ilkVeri = belge.veri; surum = belge.surum; sonGiden = JSON.stringify(belge.veri); ilkVeri.audit = gecmis; }

    const { data: rol } = await SB.rpc('finans_rolum');
    Store.setAdapter(Adaptor);
    Auth.user = { id: session.user.id, name: session.user.email, role: (rol && ROLES[rol]) ? rol : 'yonetici' };
    Auth.sunucuRolu = true;   // rol sunucudan gelir; arayüzde değiştirilemez
    window.__ufInit();

    // İki şirketin ayrımı: Begül Turizm şirket listesinde olsun
    if (DB.settings && Array.isArray(DB.settings.companies) && !DB.settings.companies.includes('Begül Turizm')) {
      DB.settings.companies.push('Begül Turizm');
      if (belge) save();
    }
    const geri = document.createElement('a');
    geri.href = 'admin.html'; geri.textContent = '← Admin paneli';
    geri.style.cssText = 'display:block;padding:10px 18px;color:#fff;opacity:.8;font-size:13px;text-decoration:none';
    const yan = document.getElementById('side');
    if (yan) yan.prepend(geri);
    rozet(belge ? 'Veriler yüklendi' : 'Henüz kayıt yok', 'ok');
    if (BELGE === 2) testSeridi();
    hareketsizlikBaslat();
  }

  // Test ortamı: kırmızı şerit + canlı verilerden yeniden kopyalama
  function testSeridi() {
    const s = document.createElement('div');
    s.id = 'ufTest';
    s.style.cssText = 'position:sticky;top:0;z-index:80;background:#b3261e;color:#fff;padding:8px 14px;font-size:13px;display:flex;gap:12px;align-items:center;flex-wrap:wrap';
    const t = document.createElement('span');
    t.innerHTML = '<b>TEST ORTAMI (V1.6 FINAL)</b> – Burada yapılan değişiklikler canlı finans verisini etkilemez.';
    const b = document.createElement('button');
    b.className = 'btn sm'; b.id = 'ufTestKopya'; b.textContent = 'Canlı verilerden yeniden kopyala';
    b.onclick = () => openModal('Test verisini yenile', '<p>Test ortamındaki bütün değişiklikler silinir, canlı finans verisinin güncel hâli kopyalanır. Canlı veri değişmez.</p>',
      [{ t: 'Kopyala', cls: 'red', fn: async () => {
        if (bekleyen || calisiyor) { toast('Kayıt sürüyor, birkaç saniye sonra tekrar deneyin.', true); return; }
        const { error } = await SB.rpc('finans_test_kopyala');
        if (error) { toast('Kopyalanamadı: ' + error.message, true); return; }
        durdu = true; location.reload();
      } }]);
    s.append(t, b);
    const ana = document.querySelector('main') || document.body;
    ana.prepend(s);
  }

  // Admin paneliyle aynı kural: 30 dakika dokunulmazsa oturum kapanır (son hareket iki sayfada ortak tutulur).
  const SURE = 30 * 60 * 1000, ANAHTAR = 'admin-son-hareket';
  let yazildi = 0;
  function sonHareket() { try { return Number(localStorage.getItem(ANAHTAR)) || 0; } catch (e) { return 0; } }
  function hareket() { const t = Date.now(); if (t - yazildi < 15000) return; yazildi = t; try { localStorage.setItem(ANAHTAR, String(t)); } catch (e) {} }
  async function kontrol() {
    const son = sonHareket();
    if (!son || Date.now() - son <= SURE) return;
    if (bekleyen || calisiyor) return;   // kaydedilmemiş değişiklik varken kapatma
    await SB.auth.signOut();
    engel('Oturum kapatıldı', 'Güvenlik için oturumunuz kapatıldı. Lütfen yeniden giriş yapın.', true);
  }
  function hareketsizlikBaslat() {
    yazildi = 0; hareket();
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(o => addEventListener(o, hareket, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kontrol(); });
    setInterval(kontrol, 60000);
  }
  basla().catch(e => engel('Beklenmeyen hata', (e && e.message) || String(e)));
})();
