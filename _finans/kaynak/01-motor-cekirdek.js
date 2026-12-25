'use strict';
/* KATMAN 1 – FİNANSAL HESAPLAMA MOTORU (arayüzden bağımsız; DOM kullanmaz)
   Veriye global DB nesnesi üzerinden erişir. Veri erişim katmanı (02) DB'yi doldurur.
   Entegrasyonda bu blok sunucu tarafı servis veya paylaşılan modül olarak kullanılabilir. */
/* =========================================================
   UMRE FİNANS V1.0 – Çekirdek: yardımcılar, veri modeli, hesaplamalar
   Veri modeli ileride merkezi veritabanına taşınabilecek şekilde
   tablo (koleksiyon) + id + ilişki alanları (orgId, paxId, vendorId...) yapısındadır.
   ========================================================= */
const CUR=['USD','SAR','EUR','TRY'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=v=>{if(v===null||v===undefined||v==='')return 0;const n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>(isFinite(n)?n:0).toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d});
const money=(n,c='USD')=>fmt(n)+' '+c;
const usd=n=>fmt(n)+' $';
const pct=n=>'%'+fmt(n,1);
const fdate=s=>{if(!s)return'';const p=String(s).slice(0,10).split('-');return p.length===3?`${p[2]}.${p[1]}.${p[0]}`:s};
const today=()=>{const t=new Date();t.setMinutes(t.getMinutes()-t.getTimezoneOffset());return t.toISOString().slice(0,10)};
const addDays=(d,n)=>{if(!d)return'';const t=new Date(d+'T12:00:00');t.setDate(t.getDate()+n);return t.toISOString().slice(0,10)};
const daysBetween=(a,b)=>(!a||!b)?0:Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);
const div=(a,b)=>b?a/b:0;
const toUSD=(a,r)=>num(r)>0?num(a)/num(r):0;
const sum=(arr,f)=>arr.reduce((s,x)=>s+(f(x)||0),0);
const sgn=c=>c.type==='iade'||c.type==='ters'?-1:1;
const cls=n=>n>0.004?'pos':n<-0.004?'neg':'';

/* ---------- Sabitler ---------- */
const ORG_CATS=['Ekonomik','Yürüme mesafeli','5 yıldızlı','Deluxe / VIP'];
const ORG_STATUS=['Planlama','Satışta','Devam ediyor','Tamamlandı','Kapatıldı','İptal'];
const ROOM_TYPES=['Tek kişilik','İki kişilik','Üç kişilik','Dört kişilik','Beş kişilik'];
const PAX_TYPES=[['paid','Ücretli yolcu'],['free','Ücretsiz yolcu'],['staff','Personel']];
const PAY_METHODS=['Nakit','Banka','Kredi kartı'];
const COLL_TYPES=[['tahsilat','Tahsilat'],['avans','Avans'],['iade','İade (çıkış)']];
const SEASONS=['Normal','Ramazan','Sömestr','Özel dönem'];
const QUOTE_STATUS=['Hazırlanıyor','Gönderildi','Kabul edildi','Reddedildi','Süresi doldu'];
const SVC_TYPES=['Uçak','Vize','Diyanet kartı','Yemek','Otobüs transferi','Özel araç transferi','Hızlı tren ekonomi','Hızlı tren business','Bavul transferi','Mekke ziyaretleri','Medine ziyaretleri','Taif','Bedir','Rehberlik','Yolcu malzemeleri','Zemzem','Otobüs','Minibüs','VIP araç','Transferler','Ziyaretler','Diğer hizmetler'];
const SVC_BASIS=[['kisi','Kişi başı'],['kisigun','Kişi × gün'],['grup','Grup (adet × fiyat)'],['grupgun','Grup × gün']];
/* Hesaplama tipleri: f=3 → adet×gün×fiyat, f=2 → adet×fiyat, f=1 → doğrudan tutar, k → komisyon */
const CALC={
 otel:{l:'Otel (oda×gece×fiyat)',f:3,q:'Oda',d:'Gece'},
 yemek:{l:'Yemek (kişi×gün×fiyat)',f:3,q:'Kişi',d:'Gün'},
 harcirah:{l:'Harcırah (kişi×gün×ücret)',f:3,q:'Kişi',d:'Gün'},
 vize:{l:'Vize (adet×fiyat)',f:2,q:'Adet'},
 kart:{l:'Kart (adet×fiyat)',f:2,q:'Adet'},
 ucak:{l:'Uçak (kişi×bilet)',f:2,q:'Kişi'},
 transfer:{l:'Transfer (araç×fiyat)',f:2,q:'Araç'},
 tren:{l:'Hızlı tren (yolcu×bilet)',f:2,q:'Yolcu'},
 personel:{l:'Personel (kişi×ücret)',f:2,q:'Kişi'},
 adet:{l:'Adet×birim fiyat',f:2,q:'Adet'},
 komisyon:{l:'Komisyon (sabit / %)',f:'k'},
 diger:{l:'Diğer (doğrudan tutar)',f:1}
};
/* per: kişi sayısıyla otomatik doldurulabilecek kalemler (all=yolcu+personel, pax=yolcu) */
const COST_TPL=[
 ['A','Uçak giderleri',[['Yetişkin uçak bileti','ucak','adst'],['Çocuk uçak bileti','ucak','ch'],['Bebek uçak bileti','ucak','inf'],['İlave bagaj','adet'],['Bilet değişiklik ve iptal','diger']]],
 ['B','Vize ve kart giderleri',[['Umre vizesi','vize','all'],['Diyanet kartı','kart','all'],['Sigorta','adet','all']]],
 ['C','Mekke otel giderleri',[['Tek kişilik oda','otel','h1'],['İki kişilik oda','otel','h2'],['Üç kişilik oda','otel','h3'],['Dört kişilik oda','otel','h4'],['Beş kişilik oda','otel','h5'],['İlave yatak','otel','hx']]],
 ['D','Medine otel giderleri',[['Tek kişilik oda','otel','h1'],['İki kişilik oda','otel','h2'],['Üç kişilik oda','otel','h3'],['Dört kişilik oda','otel','h4'],['Beş kişilik oda','otel','h5'],['İlave yatak','otel','hx']]],
 ['E','Transfer ve ulaşım',[['Türkiye havalimanı transferi','transfer'],['Cidde–Mekke transferi','transfer'],['Mekke–Medine otobüs','transfer'],['Hızlı tren ekonomi','tren'],['Hızlı tren business','tren'],['Medine havalimanı transferi','transfer'],['Bavul nakliyesi','diger'],['İlave araç ve taksi','transfer']]],
 ['F','Ziyaret giderleri',[['Mekke ziyaretleri','adet'],['Medine ziyaretleri','adet'],['Taif','adet'],['Bedir','adet'],['Hudeybiye','adet'],['İlave ziyaretler','diger']]],
 ['G','Yemek giderleri',[['Mekke yemek','yemek','mk'],['Medine yemek','yemek','md'],['Yol kumanyası','adet'],['İlave yemek ve ikram','diger']]],
 ['H','Personel giderleri',[['Erkek irşad görevlisi','personel'],['Bayan irşad görevlisi','personel'],['Grup başkanı','personel'],['Yerel rehber','personel'],['Karşılama ve transfer personeli','personel'],['Harcırah','harcirah','staffdays']]],
 ['I','Yolcu malzemeleri',[['Umre çantası','adet','pax'],['Valiz','adet','pax'],['İhram','adet'],['Seccade','adet','pax'],['Umre kitabı','adet','pax'],['Yaka kartı','adet','all'],['Valiz etiketi','adet','pax'],['Zemzem','adet','pax'],['Diğer hediyeler','adet']]],
 ['J','Satış ve pazarlama',[['Reklam','diger'],['Acenta komisyonu','komisyon'],['Yolcu getirme komisyonu','komisyon'],['POS komisyonu','komisyon'],['Banka ve havale masrafları','diger']]],
 ['K','Genel giderler',[['Suudi Arabistan hizmet bedeli','adet','all'],['Haberleşme ve internet','diger'],['Sağlık ve ilaç','diger'],['Bahşiş','diger'],['Vergi ve harçlar','diger'],['Genel şirket gider payı','diger'],['Beklenmeyen giderler','diger'],['Diğer giderler','diger']]]
];
const CAT_NAME=Object.fromEntries(COST_TPL.map(c=>[c[0],c[1]]));

/* ---------- Veri modeli ---------- */
function emptyDB(){return{meta:{version:'1.4',schema:4,created:today()},
 settings:{companies:['İsmail Coşar Turizm'],rates:{USD:1,SAR:3.75,EUR:0.92,TRY:42.5},quoteValidity:7,rounding:5},
 orgs:[],passengers:[],collections:[],costs:[],vendors:[],payments:[],accounts:[],transfers:[],hotels:[],services:[],quotes:[],imports:[],audit:[],seq:{quote:0,pax:0}}}
function defaultAccounts(){return[['USD kasa','kasa','USD'],['TL kasa','kasa','TRY'],['SAR kasa','kasa','SAR'],['EUR kasa','kasa','EUR']].map(([name,type,cur])=>({id:uid(),name,type,cur,opening:0,openingDate:today(),bank:'',iban:''}))}
/* V1.0 → V1.1 veri geçişi: mevcut alanlar korunur, yalnızca yeni alanlar eklenir */
function migrate(){
 if(!DB.meta)DB.meta={};
 if((DB.meta.schema||1)<2){
  DB.passengers.forEach(p=>{if(!p.age)p.age='adult';if(!p.status)p.status='aktif'});
  DB.costs.forEach(c=>{if(c.cat==='A'){if(c.name==='Yetişkin uçak bileti'&&(c.per==='all'||!c.per))c.per='adst';if(c.name==='Çocuk uçak bileti'&&!c.per)c.per='ch';if(c.name==='Bebek uçak bileti'&&!c.per)c.per='inf'}if(c.locked===undefined)c.locked=false});
  if([1,5].includes(num(DB.settings.rounding)))DB.settings.rounding=10;
  DB.meta.schema=2;DB.meta.migratedFrom='1.0';DB.meta.migrated=today();
 }
 if(DB.meta.schema<3){
  if(!DB.imports)DB.imports=[];if(!DB.seq.pax)DB.seq.pax=0;
  DB.passengers.forEach(p=>{if(!p.no)p.no=nextPaxNo()});
  DB.meta.schema=3;if(!DB.meta.migratedFrom)DB.meta.migratedFrom='1.1';DB.meta.migrated12=today();
 }
 if(DB.meta.schema<4){
  if(!DB.audit)DB.audit=[];
  DB.orgs.forEach(o=>{if(o.status==='Kapatıldı'&&!o.closeSnap){o.closeSnap=makeCloseSnap(o);o.closeSnap.note='V1.4 geçişinde oluşturuldu: ilk kapanış anındaki değil, geçiş anındaki değerlerdir.'}});
  DB.meta.schema=4;DB.meta.migrated14=today();
 }
 DB.meta.version='1.4';
}
/* Benzersiz yolcu numarası (tahsilat eşleştirmesi için) */
function nextPaxNo(){DB.seq.pax=(num(DB.seq.pax)||0)+1;let no;do{no='Y'+String(DB.seq.pax).padStart(5,'0');if(DB.passengers.some(p=>p.no===no))DB.seq.pax++;else break}while(true);return no}

const rate=c=>{const r=num(DB.settings.rates[c]);return r>0?r:1};
const byId=(col,id)=>DB[col].find(x=>x.id===id);
const orgName=id=>{const o=byId('orgs',id);return o?o.code+' – '+o.name:'—'};
const vendorName=id=>{const v=byId('vendors',id);return v?v.name:'—'};
const accName=id=>{const a=byId('accounts',id);return a?a.name:'—'};

/* ---------- Hesaplamalar: Yolcu ---------- */
const isCancel=p=>p.status==='iptal';
const AGE=[['adult','Yetişkin'],['child','Çocuk'],['infant','Bebek']];
function paxCalc(p){
 const r=num(p.rate)||rate(p.cur);
 const paid=p.type==='paid';
 const gross=paid?Math.max(0,num(p.price)-num(p.discount)+num(p.extra)):0;
 // İptal edilen yolcuda satış geliri yalnızca iptal kesintisidir; fazla tahsilat iade borcu olarak görünür.
 const net=isCancel(p)?(paid?Math.max(0,num(p.cancelFee)):0):gross;
 const colls=DB.collections.filter(c=>c.paxId===p.id);
 const collCur=sum(colls,c=>sgn(c)*(c.cur===p.cur?num(c.amount):num(c.usd)*r));
 const collUSD=sum(colls,c=>sgn(c)*num(c.usd));
 const bal=net-collCur;
 return{net,gross,netUSD:toUSD(net,r),collCur,collUSD,bal,balUSD:toUSD(bal,r),r,cur:p.cur||'USD',count:colls.length,cancelled:isCancel(p)};
}
/* ---------- Organizasyon yolcu sayıları (planlanan / gerçekleşen) ---------- */
function orgCounts(o){
 const ps=DB.passengers.filter(p=>p.orgId===o.id),act=ps.filter(p=>!isCancel(p)),pax=act.filter(p=>p.type!=='staff');
 const a={paid:act.filter(p=>p.type==='paid').length,free:act.filter(p=>p.type==='free').length,staff:act.filter(p=>p.type==='staff').length,
  ad:pax.filter(p=>(p.age||'adult')==='adult').length,ch:pax.filter(p=>p.age==='child').length,inf:pax.filter(p=>p.age==='infant').length,cancel:ps.filter(isCancel).length};
 a.total=a.paid+a.free;
 const pt=num(o.paidPax)+num(o.freePax),pch=num(o.planCh),pin=num(o.planInf);
 const plan={paid:num(o.paidPax),free:num(o.freePax),staff:num(o.staff),total:pt,ch:pch,inf:pin,ad:Math.max(0,pt-pch-pin),cancel:0};
 const has=act.length>0;
 const use=has?a:plan;
 return{act:a,plan,has,use,heads:use.total+use.staff,src:has?'yolcu kayıtları':'planlanan sayılar'};
}
/* ---------- Hesaplamalar: Maliyet ---------- */
const orgSalesUSD=orgId=>sum(DB.passengers.filter(p=>p.orgId===orgId),p=>paxCalc(p).netUSD);
const capOf=c=>c.cap?(c.cap==='x'?1:num(c.cap)):(c.per&&/^h\d$/.test(c.per)?num(c.per.slice(1)):c.per==='hx'?1:0);
const isHotelLine=c=>(c.cat==='C'||c.cat==='D')&&c.calc==='otel';
function costCalc(c){
 const t=CALC[c.calc]||CALC.diger;
 if(c.calc==='komisyon'&&c.pctMode){
  const base=orgSalesUSD(c.orgId);const est=base*num(c.est)/100,act=base*num(c.unit)/100;
  return{est,act,estUSD:est,actUSD:act,r:1,cur:'USD',...costPaid(c,act,1,'USD')};
 }
 const days=c.checkIn&&c.checkOut?Math.max(0,daysBetween(c.checkIn,c.checkOut)):num(c.days);
 const m=t.f===3?num(c.qty)*days:t.f===2?num(c.qty):1;
 const r=num(c.rate)||rate(c.cur);
 const est=m*num(c.est),act=m*num(c.unit);
 return{est,act,estUSD:toUSD(est,r),actUSD:toUSD(act,r),r,cur:c.cur||'USD',days,...costPaid(c,act,r,c.cur||'USD')};
}
function costPaid(c,act,r,cur){
 const pays=DB.payments.filter(p=>p.costId===c.id);
 const paidCur=sum(pays,p=>p.cur===cur?num(p.amount):num(p.usd)*r);
 const paidUSD=sum(pays,p=>num(p.usd));
 const rem=act-paidCur;
 return{paidCur,paidUSD,rem,remUSD:toUSD(rem,r)};
}
/* ---------- Organizasyon kâr-zarar ---------- */
function orgPL(o){
 const pax=DB.passengers.filter(p=>p.orgId===o.id);
 const pcs=pax.map(paxCalc);
 const costs=DB.costs.filter(c=>c.orgId===o.id).map(c=>({c,k:costCalc(c)}));
 const colls=DB.collections.filter(c=>c.orgId===o.id);
 const pays=DB.payments.filter(p=>p.orgId===o.id);
 const cnt=orgCounts(o);
 const net=sum(pcs,x=>x.netUSD);
 const act=sum(costs,x=>x.k.actUSD), est=sum(costs,x=>x.k.estUSD);
 const coll=sum(colls,c=>sgn(c)*num(c.usd));
 const paid=sum(pays,p=>num(p.usd));
 const receivable=sum(pcs,x=>x.balUSD);
 const vendorRem=sum(costs,x=>x.k.remUSD)-sum(pays.filter(p=>!p.costId),p=>num(p.usd));
 const profit=net-act;
 let fx=0;
 colls.forEach(c=>{const p=byId('passengers',c.paxId);if(p&&p.cur===c.cur&&c.cur!=='USD'){fx+=sgn(c)*(num(c.usd)-toUSD(c.amount,num(p.rate)||rate(p.cur)))}});
 pays.forEach(p=>{const c=p.costId&&byId('costs',p.costId);if(c&&c.cur===p.cur&&p.cur!=='USD'&&!(c.calc==='komisyon'&&c.pctMode)){fx+=toUSD(p.amount,num(c.rate)||rate(c.cur))-num(p.usd)}});
 const missing=costs.filter(x=>x.k.est>0&&!(x.k.act>0)).length;
 const u=cnt.use;const provisional=missing>0||(act<=0&&(net>0||est>0));
 // V1.5: tahmini/gerçekleşen farkı yalnız gerçekleşen maliyeti girilmiş satırlarda hesaplanır (girilmeyen satır "tasarruf" sayılmaz)
 const done=costs.filter(x=>x.k.act>0),estDone=sum(done,x=>x.k.estUSD),actDone=sum(done,x=>x.k.actUSD);
 const estProfit=net-est;
 return{pax,net,act,est,profit,margin:div(profit,net)*100,coll,paid,receivable,vendorRem,cash:coll-paid,diff:act-est,fx,cnt,
  doneCount:done.length,diffDone:actDone-estDone,estDone,actDone,estProfit,estMargin:div(estProfit,net)*100,
  estPerPaid:div(est,u.paid),estPerPax:div(est,u.total),
  totalPax:u.total,perPax:div(act,u.total),perPaid:div(act,u.paid),profitPerPaid:div(profit,u.paid),missing,
  regPaid:cnt.act.paid,regFree:cnt.act.free,regStaff:cnt.act.staff,costs,provisional};
}
/* ---------- Maliyet ve kârlılık analizi ---------- */
function orgAnalysis(o,pl){
 pl=pl||orgPL(o);const u=pl.cnt.use;
 const val=x=>x.k.actUSD>0?x.k.actUSD:x.k.estUSD;            // gerçekleşen yoksa tahmini (etiketlenir)
 const anyEst=xs=>xs.some(x=>!(x.k.actUSD>0)&&x.k.estUSD>0);
 const heads=u.total+u.staff;
 const H=pl.costs.filter(x=>x.c.cat==='H'),hAct=sum(H,x=>x.k.actUSD);
 const perHead=div(pl.act-hAct,heads);
 const r={heads,perHead,freeCost:u.free*perHead,staffCost:u.staff*perHead+hAct,staffWage:hAct};
 const bedNeed=u.ad+u.ch+u.staff;
 r.cities=[['C','Mekke',num(o.mkN)],['D','Medine',num(o.mdN)]].map(([cat,city,n])=>{
  const ls=pl.costs.filter(x=>x.c.cat===cat&&isHotelLine(x.c)&&num(x.c.qty)>0&&capOf(x.c)>0);
  const bought=sum(ls,x=>num(x.c.qty)*capOf(x.c)*x.k.days);
  const nights=n||Math.max(0,...ls.map(x=>x.k.days));
  const need=bedNeed*nights;const v=sum(ls,val);
  const empty=Math.max(0,bought-need);
  return{city,bought,need,nights,empty,cost:div(v,bought)*empty,perBedNight:div(v,bought),est:anyEst(ls),short:Math.max(0,need-bought)};
 });
 r.emptyCost=sum(r.cities,c=>c.cost);
 const un=pl.costs.filter(x=>isHotelLine(x.c)&&x.c.used!==undefined&&x.c.used!==''&&num(x.c.used)<num(x.c.qty));
 r.unused=un.map(x=>({name:(x.c.cat==='C'?'Mekke':'Medine')+' · '+x.c.name,rooms:num(x.c.qty)-num(x.c.used),cost:val(x)*(num(x.c.qty)-num(x.c.used))/num(x.c.qty)}));
 r.unusedCost=sum(r.unused,x=>x.cost);
 const canc=pl.pax.filter(isCancel);
 r.cancelCount=canc.length;
 r.cancelCost=sum(canc,p=>toUSD(p.cancelCost,num(p.rate)||rate(p.cur)));
 r.cancelFee=sum(canc,p=>p.type==='paid'?toUSD(p.cancelFee,num(p.rate)||rate(p.cur)):0);
 r.refunds=sum(DB.collections.filter(c=>c.orgId===o.id&&c.type==='iade'),c=>num(c.usd));
 r.fx=pl.fx;
 // Oda tipi bazında kârlılık
 const hotelLs=pl.costs.filter(x=>isHotelLine(x.c));const hotelVal=sum(hotelLs,val);
 const nonHotel=div(pl.act-sum(hotelLs,x=>x.k.actUSD),heads);
 const actPax=pl.pax.filter(p=>!isCancel(p));
 r.rooms=ROOM_TYPES.map((rt,i)=>{const k=i+1;const inT=actPax.filter(p=>p.room===rt);const paidT=inT.filter(p=>p.type==='paid');const bedT=inT.filter(p=>p.age!=='infant');
  if(!inT.length)return null;
  const hv=sum(hotelLs.filter(x=>capOf(x.c)===k),val);
  const hotelShare=bedT.length?hv*paidT.filter(p=>p.age!=='infant').length/bedT.length:0;
  const cost=hotelShare+nonHotel*paidT.length;const sales=sum(paidT,p=>paxCalc(p).netUSD);
  return{rt,k,count:inT.length,paid:paidT.length,sales,hotel:hotelShare,cost,profit:sales-cost,margin:div(sales-cost,sales)*100};}).filter(Boolean);
 r.hotelEst=anyEst(hotelLs);
 return r;
}

/* ---------- Firma ---------- */
function vendorCalc(v){
 const costs=DB.costs.filter(c=>c.vendorId===v.id).map(c=>({c,k:costCalc(c)}));
 const pays=DB.payments.filter(p=>p.vendorId===v.id);
 const debt=sum(costs,x=>x.k.actUSD);
 const paid=sum(pays,p=>num(p.usd));
 // kalan: maliyet satırı bazında (kur farkını doğru izlemek için) − bağlantısız avanslar
 const rem=sum(costs,x=>x.k.remUSD)-sum(pays.filter(p=>!p.costId||!byId('costs',p.costId)),p=>num(p.usd));
 return{debt,paid,rem,pays,costs};
}
/* ---------- Kasa / banka ---------- */
function accMoves(accId){
 const m=[];
 DB.accounts.filter(a=>!accId||a.id===accId).forEach(a=>{if(num(a.opening))m.push({date:a.openingDate||'',acc:a.id,desc:'Açılış bakiyesi',in:num(a.opening),out:0,kind:'Açılış'})});
 DB.collections.filter(c=>c.accountId&&(!accId||c.accountId===accId)).forEach(c=>{const p=byId('passengers',c.paxId);const a=num(c.amount);
  m.push({date:c.date,acc:c.accountId,desc:`${c.type==='iade'?'İade':c.type==='ters'?'Ters kayıt (aktarım geri alma)':'Tahsilat'} – ${p?p.name:''} (${orgName(c.orgId)})`,in:sgn(c)<0?0:a,out:sgn(c)<0?a:0,kind:c.type==='iade'?'İade':c.type==='ters'?'Ters kayıt':'Tahsilat'})});
 DB.payments.filter(p=>p.accountId&&(!accId||p.accountId===accId)).forEach(p=>m.push({date:p.date,acc:p.accountId,desc:`${num(p.amount)<0?'Ödeme ters kaydı':'Firma ödemesi'} – ${vendorName(p.vendorId)}`,in:0,out:num(p.amount),kind:'Ödeme'}));
 DB.transfers.forEach(t=>{
  if(!accId||t.fromId===accId)m.push({date:t.date,acc:t.fromId,desc:`Transfer → ${accName(t.toId)}${t.note?' – '+t.note:''}`,in:0,out:num(t.amountFrom),kind:'Transfer'});
  if(!accId||t.toId===accId)m.push({date:t.date,acc:t.toId,desc:`Transfer ← ${accName(t.fromId)}${t.note?' – '+t.note:''}`,in:num(t.amountTo),out:0,kind:'Transfer'});
 });
 return m.sort((a,b)=>(a.date||'').localeCompare(b.date||''));
}
const accBalance=id=>sum(accMoves(id),m=>m.in-m.out);

/* ---------- Otel ---------- */
const hotelExpired=h=>h.end&&h.end<today();
const hotelLabel=h=>`${h.name} – ${h.season||'Normal'}${h.end?' (→'+fdate(h.end)+')':''}${hotelExpired(h)?' ⚠ süresi dolmuş':''}`;
const HKEYS=['p1','p2','p3','p4','p5','px'];

/* Tarih: Excel seri numarası, GG.AA.YYYY, YYYY-AA-GG */
function parseDate(v,anySerial){
 if(v===''||v===null||v===undefined)return'';
 if(typeof v==='number'&&(anySerial?v>0:v>20000)&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return d.toISOString().slice(0,10)}
 const s=String(v).trim();let iso=null;let m=s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);if(m)iso=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 else if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))iso=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
 if(!iso)return null;const d=new Date(iso+'T12:00:00Z');return!isNaN(d)&&d.toISOString().slice(0,10)===iso&&+iso.slice(0,4)>1900&&+iso.slice(0,4)<2200?iso:null;
}


/* ---------- Kapanış anlık görüntüsü (ilk kapanış finansal raporu) ---------- */
function makeCloseSnap(o){const pl=orgPL(o);const pick=k=>JSON.parse(JSON.stringify(DB[k].filter(r=>r.orgId===o.id)));const pays=pick('payments');const costs=pick('costs');
 const vids=new Set([...pays.map(p=>p.vendorId),...costs.map(c=>c.vendorId)].filter(Boolean));const {closeSnap,...org}=o;
 return{date:o.closed||today(),ts:new Date().toISOString(),version:DB.meta&&DB.meta.version,
  pl:{net:pl.net,act:pl.act,est:pl.est,profit:pl.profit,margin:pl.margin,coll:pl.coll,paid:pl.paid,receivable:pl.receivable,vendorRem:pl.vendorRem,cash:pl.cash,fx:pl.fx,perPax:pl.perPax,perPaid:pl.perPaid,profitPerPaid:pl.profitPerPaid,provisional:pl.provisional,missing:pl.missing},
  cnt:pl.cnt.act,data:{org:JSON.parse(JSON.stringify(org)),passengers:pick('passengers'),collections:pick('collections'),costs,payments:pays,vendors:JSON.parse(JSON.stringify(DB.vendors.filter(v=>vids.has(v.id))))}}}
/* Anlık görüntü verisiyle geçici bir DB bağlamı kurup fonksiyon çalıştırır (canlı veri değişmez) */
function withSnapshotDB(o,fn){const s=o.closeSnap;if(!s)throw new Error('Kapanış raporu yok');const live=DB;
 DB={...live,orgs:[{...s.data.org,closeSnap:null}],passengers:s.data.passengers,collections:s.data.collections,costs:s.data.costs,payments:s.data.payments,vendors:[...s.data.vendors,...live.vendors.filter(v=>!s.data.vendors.some(x=>x.id===v.id))]};
 try{return fn(DB.orgs[0])}finally{DB=live}}
