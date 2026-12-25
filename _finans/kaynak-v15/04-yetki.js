'use strict';
/* =========================================================
   KATMAN 4 – YETKİLENDİRME BAĞLANTI NOKTALARI
   UYARI: Buradaki kontroller yalnızca tarayıcıdadır ve GÜVENLİK DEĞİLDİR. Gerçek yetkilendirme
   admin paneline entegrasyonda sunucu ve veritabanı seviyesinde uygulanmalıdır (YETKI-MATRISI.md).
   Bu katman, arayüzün hangi noktada hangi yetkiyi sorduğunu göstermek ve sunucu yanıtına bağlanmak içindir.
   ========================================================= */
const PERMS={finans_goruntule:'Finans görüntüleme',maliyet_giris:'Maliyet girişi',tahsilat_giris:'Tahsilat girişi',firma_odeme:'Firma ödemesi',teklif:'Teklif hazırlama',alis_fiyati:'Alış fiyatı görüntüleme',kar_zarar:'Kâr-zarar görüntüleme',excel_disa:'Excel dışa aktarma',org_kapat:'Organizasyon kapatma',kapali_duzeltme:'Kapalı organizasyonda düzeltme'};
const ROLES={
 yonetici:{ad:'Yönetici',p:Object.keys(PERMS)},
 muhasebe:{ad:'Muhasebe',p:['finans_goruntule','maliyet_giris','tahsilat_giris','firma_odeme','alis_fiyati','kar_zarar','excel_disa','org_kapat','kapali_duzeltme']},
 satis:{ad:'Satış temsilcisi',p:['teklif','tahsilat_giris']},
 operasyon:{ad:'Operasyon',p:['maliyet_giris','alis_fiyati']},
 rehber:{ad:'Rehber',p:[]},
 yolcu:{ad:'Yolcu',p:[]}
};
const Auth={user:{id:'yerel',name:'Yerel kullanıcı',role:'yonetici'},provider:null,
 /* Entegrasyonda: provider = { can(perm, ctx) } – sunucudan gelen yetki listesine bağlanır */
 can(p,ctx){if(this.provider)return!!this.provider.can(p,ctx);const r=ROLES[this.user.role];return!!(r&&r.p.includes(p))},
 require(p,ctx){if(this.can(p,ctx))return true;if(typeof toast==='function')toast(`Bu işlem için yetkiniz yok: ${PERMS[p]||p}`,true);return false},
 setRole(role){if(!ROLES[role])throw new Error('Rol yok: '+role);this.user={...this.user,role}},
 setProvider(pr){this.provider=pr}
};
/* Arayüz eylemi → gerekli yetki (bağlantı noktası listesi; sunucu uç noktalarında da aynı kontrol yapılmalı) */
const ACT_PERM={collNew:'tahsilat_giris',collEdit:'tahsilat_giris',collDel:'tahsilat_giris',collGroup:'tahsilat_giris',
 payNew:'firma_odeme',payEdit:'firma_odeme',payDel:'firma_odeme',venNew:'firma_odeme',venEdit:'firma_odeme',venDel:'firma_odeme',
 costAdd:'maliyet_giris',costDel:'maliyet_giris',costHide:'maliyet_giris',costSync:'maliyet_giris',costHotel:'maliyet_giris',costTpl:'maliyet_giris',stayNew:'maliyet_giris',stayEdit:'maliyet_giris',
 qSave:'teklif',qWa:'teklif',qPdf:'teklif',qConv:'teklif',qDel:'teklif',qCopy:'teklif',qOpen:'teklif',
 xlsList:'excel_disa',finXls:'excel_disa',xlExp:'excel_disa',repXls:'excel_disa',finSnapXls:'excel_disa',
 orgClose:'org_kapat',orgReopen:'org_kapat',corrStart:'kapali_duzeltme',
 hotNew:'alis_fiyati',hotEdit:'alis_fiyati',hotDel:'alis_fiyati',hotCopy:'alis_fiyati',svcNew:'alis_fiyati',svcEdit:'alis_fiyati',svcDel:'alis_fiyati',
 accNew:'finans_goruntule',accEdit:'finans_goruntule',trNew:'finans_goruntule',trDel:'finans_goruntule'};
/* Ekran → görüntüleme yetkisi */
const VIEW_PERM={dash:'finans_goruntule',org:'finans_goruntule',pax:'finans_goruntule',coll:'tahsilat_giris',costs:'alis_fiyati',vend:'firma_odeme',acc:'finans_goruntule',hotels:'alis_fiyati',svc:'alis_fiyati',quote:'teklif',qarch:'teklif',rep:'kar_zarar'};
