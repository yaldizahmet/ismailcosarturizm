'use strict';
/* =========================================================
   KATMAN 3 – VERİ ERİŞİM KATMANI
   Uygulama verisi bellekte tek bir DB nesnesidir. Okuma/yazma bir "bağdaştırıcı" üzerinden yapılır.
   Bugün: LocalAdapter (tarayıcı localStorage). Entegrasyonda: admin panelinin API'sine bağlanan
   bir bağdaştırıcı yazılır ve Store.setAdapter(...) ile değiştirilir (bkz. API-IHTIYACLARI.md).
   ========================================================= */
const KEY='umreFinans_v1';
let DB;
const LocalAdapter={name:'Tarayıcı (localStorage)',read(){const s=localStorage.getItem(KEY);return s?JSON.parse(s):null},write(db){localStorage.setItem(KEY,JSON.stringify(db))}};
/* Sunucu bağdaştırıcısı için yer tutucu – bilerek çalışmaz; gerçek uç noktalar entegrasyonda belirlenecek */
const RemoteAdapterTemplate={name:'Admin paneli API (henüz bağlı değil)',read(){throw new Error('Sunucu bağdaştırıcısı entegrasyonda yazılacak')},write(){throw new Error('Sunucu bağdaştırıcısı entegrasyonda yazılacak')}};
const Store={adapter:LocalAdapter,setAdapter(a){if(!a||typeof a.read!=='function'||typeof a.write!=='function')throw new Error('Geçersiz bağdaştırıcı');this.adapter=a}};
function load(){
 try{DB=Store.adapter.read()}catch(e){DB=null}
 let first=false;
 if(!DB||typeof DB!=='object'){DB=emptyDB();first=true}
 const e=emptyDB();
 for(const k in e)if(DB[k]===undefined)DB[k]=e[k];
 for(const k in e.settings)if(DB.settings[k]===undefined)DB.settings[k]=e.settings[k];
 migrate();
 Audit.init();
 return first;
}
let saveT;
function save(){clearTimeout(saveT);saveT=setTimeout(saveNow,120)}
function saveNow(){try{if(DB.passengers)DB.passengers.forEach(p=>{if(!p.no)p.no=nextPaxNo()});Audit.capture();Store.adapter.write(DB)}catch(e){toast('Kayıt hatası: '+e.message,true)}}
window.addEventListener('beforeunload',saveNow);

/* =========================================================
   KATMAN 3b – İŞLEM GEÇMİŞİ (denetim izi)
   Her kayıtta finansal koleksiyonlar önceki hâliyle karşılaştırılır; eklenen, değişen ve silinen
   kayıtlar eski/yeni değerleriyle DB.audit dizisine yazılır. Kapalı organizasyon düzeltmelerinde
   gerekçe (Corr) eklenir. Entegrasyonda bu kayıtlar sunucuda, değiştirilemez tabloda tutulmalıdır.
   ========================================================= */
const AUDIT_COLS=['orgs','passengers','collections','costs','payments','transfers','accounts','vendors'];
const AUDIT_LABEL={orgs:'Organizasyon',passengers:'Yolcu / satış',collections:'Tahsilat',costs:'Maliyet',payments:'Firma ödemesi',transfers:'Hesap transferi',accounts:'Kasa / banka',vendors:'Firma'};
const Corr={m:{},set(orgId,reason){this.m[orgId]={reason,ts:new Date().toISOString()}},get(orgId){return this.m[orgId]||null},clear(orgId){if(orgId)delete this.m[orgId];else this.m={}}};
const Audit={shadow:null,ref:null,
 orgOf(col,r){return col==='orgs'?r.id:r.orgId||''},
 init(){if(!DB.audit)DB.audit=[];this.ref=DB;this.shadow={};AUDIT_COLS.forEach(k=>{const m=new Map();(DB[k]||[]).forEach(r=>m.set(r.id,JSON.stringify(r)));this.shadow[k]=m})},
 capture(){if(!DB)return;if(this.ref!==DB||!this.shadow){this.init();return}
  const ts=new Date().toISOString(),u=(typeof Auth!=='undefined'?Auth.user:{id:'?',name:'?'});const out=[];
  const closed=id=>{const o=DB.orgs.find(x=>x.id===id);return!!(o&&o.status==='Kapatıldı')};
  AUDIT_COLS.forEach(k=>{const old=this.shadow[k],now=new Map();(DB[k]||[]).forEach(r=>{const js=JSON.stringify(r);now.set(r.id,js);const prev=old.get(r.id);
    if(prev===undefined)out.push({col:k,recId:r.id,orgId:this.orgOf(k,r),action:'ekle',before:null,after:r});
    else if(prev!==js){const a=JSON.parse(prev),b={},bf={};new Set([...Object.keys(a),...Object.keys(r)]).forEach(f=>{if(JSON.stringify(a[f])!==JSON.stringify(r[f])){bf[f]=a[f]===undefined?null:a[f];b[f]=r[f]===undefined?null:r[f]}});out.push({col:k,recId:r.id,orgId:this.orgOf(k,r),action:'değiştir',before:bf,after:b})}});
   old.forEach((js,id)=>{if(!now.has(id)){const r=JSON.parse(js);out.push({col:k,recId:id,orgId:this.orgOf(k,r),action:'sil',before:r,after:null})}});
   this.shadow[k]=now});
  out.forEach(x=>{const c=x.orgId&&Corr.get(x.orgId);const wasClosed=x.orgId&&(closed(x.orgId)||(x.col==='orgs'&&x.before&&x.before.status==='Kapatıldı'));
   DB.audit.push({id:uid(),ts,userId:u.id,user:u.name,...x,closed:!!wasClosed,reason:c?c.reason:''})});
  if(DB.audit.length>20000)DB.audit.splice(0,DB.audit.length-20000);
 },
 forOrg(orgId){return(DB.audit||[]).filter(a=>a.orgId===orgId)},
 log(entry){DB.audit.push({id:uid(),ts:new Date().toISOString(),userId:Auth.user.id,user:Auth.user.name,closed:false,reason:'',...entry})}
};
