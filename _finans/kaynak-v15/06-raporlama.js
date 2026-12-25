'use strict';
/* KATMAN 6 – RAPORLAMA (organizasyon finans dosyası; arayüzden bağımsız) */
/* =========================================================
   V1.2 – Tek tuşla organizasyon finans dosyası (20 çalışma sayfası, gerçek Excel formülleri)
   Tek hesaplama kaynağı: "06 - Tüm Maliyetler". Kategori sayfaları 06'ya bağlantılıdır, toplama ikinci kez girmez.
   Her formül hücresine uygulamanın hesapladığı değer önbellek olarak yazılır; Excel açılışta yeniden hesaplar.
   ========================================================= */
const FIN_SHEETS=['01 - Genel Finansal Özet','02 - Yolcu Listesi','03 - Yolcu Satış Bedelleri','04 - Tahsilat Hareketleri','05 - Kalan Yolcu Borçları','06 - Tüm Maliyetler','07 - Mekke Otel Maliyetleri','08 - Medine Otel Maliyetleri','09 - Uçak Maliyetleri','10 - Vize ve Kart Maliyetleri','11 - Transfer ve Ziyaretler','12 - Personel ve Diğer Giderler','13 - Firma Ödemeleri','14 - Kalan Firma Borçları','15 - Kasa ve Banka Hareketleri','16 - Döviz ve Kur Farkları','17 - Tahmini ve Gerçekleşen','18 - Kâr-Zarar Tablosu','19 - Oda Bazlı Kârlılık','20 - Grafikler ve Analiz'];
function orgWorkbook(o){
 const {put,F,A}=XW;const bk=XW.book();const S=FIN_SHEETS.map(n=>bk.add(n,{}));
 const Q=i=>`'${FIN_SHEETS[i]}'!`;const D0=6;const end=(n)=>Math.max(D0,D0+n-1);const R=(i,c,n)=>`${Q(i)}$${colName(c)}$${D0}:$${colName(c)}$${end(n)}`;
 const pl=orgPL(o),an=orgAnalysis(o,pl),cnt=pl.cnt;
 const info=`Organizasyon: ${o.code} – ${o.name} · ${fdate(o.dep)} – ${fdate(o.ret)} · Rapor tarihi: ${fdate(today())} ${new Date().toLocaleTimeString('tr-TR').slice(0,5)}`;
 const prov=pl.provisional?`GEÇİCİ SONUÇ: ${pl.missing?pl.missing+' maliyet kaleminde gerçekleşen maliyet eksik':'gerçekleşen maliyet girilmemiş'}; kâr-zarar kesin değildir.`:'';
 const pax=DB.passengers.filter(p=>p.orgId===o.id).slice().sort((a,b)=>String(a.no).localeCompare(String(b.no)));
 const PR={};pax.forEach((p,i)=>PR[p.id]=D0+i);const np=pax.length;
 const lines=pl.costs.filter(x=>num(x.c.qty)||num(x.c.est)||num(x.c.unit)||x.k.paidCur).sort((a,b)=>a.c.cat.localeCompare(b.c.cat));
 const code={};lines.forEach((x,i)=>code[x.c.id]='M'+String(i+1).padStart(3,'0'));const CR={};lines.forEach((x,i)=>CR[x.c.id]=D0+i);const nk=lines.length;
 const colls=DB.collections.filter(c=>c.orgId===o.id&&byId('passengers',c.paxId)).sort((a,b)=>a.date.localeCompare(b.date));const nc=colls.length;
 const pays=DB.payments.filter(p=>p.orgId===o.id).sort((a,b)=>a.date.localeCompare(b.date));const ny=pays.length;
 const T=n=>D0+n;const SUMF=(c,n)=>n?`SUM(${A(D0,c)}:${A(D0+n-1,c)})`:'0';
 const typeL=t=>t==='paid'?'Ücretli':t==='free'?'Ücretsiz':'Personel',ageL=a=>a==='child'?'Çocuk':a==='infant'?'Bebek':'Yetişkin',statL=p=>isCancel(p)?'İptal':'Aktif';
 const collL=c=>c.type==='iade'?'İade':c.type==='ters'?'Ters kayıt':c.type==='avans'?'Avans':'Tahsilat';
 /* ---- 02 Yolcu listesi ---- */
 {const s=S[1];XW.header(s,'02 - Yolcu Listesi',info,['Yolcu No','Ad Soyad','TC Kimlik No','Pasaport No','Doğum Tarihi','Telefon','Cinsiyet','Yaş Grubu','Yolcu Türü','Durum','Oda Tipi','Oda No','Aile / Grup','Açıklama']);
  pax.forEach((p,i)=>{const r=D0+i;[[p.no||'','in'],[p.name,'in'],[p.tc||'','in'],[p.passport||'','in'],[p.birth?XW.serial(p.birth):'','inD'],[p.phone||'','in'],[p.gender==='E'?'Erkek':p.gender==='K'?'Kadın':'','in'],[ageL(p.age),'in'],[typeL(p.type),'in'],[statL(p),'in'],[p.room||'','in'],[p.roomNo||'','in'],[p.group||'','in'],[p.notes||'','in']].forEach(([v,st],c)=>put(s,r,c,v,st))});
  s.cols=[11,26,14,13,12,15,9,10,11,9,13,8,18,24];XW.filter(s,5,T(np)-1,14);}
 /* ---- 03 Satış bedelleri ---- */
 const T3=T(np);
 {const s=S[2];XW.header(s,'03 - Yolcu Satış Bedelleri',info,['Yolcu No','Ad Soyad','Oda Tipi','Yolcu Türü','Durum','Satış Fiyatı','İndirim','Ek Hizmet','İptal Kesintisi','Döviz','Satış Kuru','Net Satış','Net Satış (USD)']);
  pax.forEach((p,i)=>{const r=D0+i,k=paxCalc(p);
   put(s,r,0,F(`${Q(1)}A${r}`,p.no||''),'fT');put(s,r,1,F(`${Q(1)}B${r}`,p.name),'fT');put(s,r,2,F(`${Q(1)}K${r}`,p.room||''),'fT');put(s,r,3,F(`${Q(1)}I${r}`,typeL(p.type)),'fT');put(s,r,4,F(`${Q(1)}J${r}`,statL(p)),'fT');
   put(s,r,5,num(p.price),'inN');put(s,r,6,num(p.discount),'inN');put(s,r,7,num(p.extra),'inN');put(s,r,8,num(p.cancelFee),'inN');put(s,r,9,p.cur||'USD','in');put(s,r,10,num(p.rate)||rate(p.cur),'inR');
   put(s,r,11,F(`IF(D${r}="Ücretli",IF(E${r}="İptal",I${r},MAX(0,F${r}-G${r}+H${r})),0)`,k.net),'fN');put(s,r,12,F(`IF(K${r}>0,L${r}/K${r},0)`,k.netUSD),'fU')});
  put(s,T3,0,'TOPLAM','tL');for(let c=1;c<12;c++)put(s,T3,c,'','tL');put(s,T3,12,F(SUMF(12,np),pl.net),'tU');
  s.cols=[11,26,13,11,9,12,10,10,12,8,10,13,15];XW.filter(s,5,T3-1,13);}
 /* ---- 04 Tahsilatlar ---- */
 const T4=T(nc);
 {const s=S[3];XW.header(s,'04 - Tahsilat Hareketleri',info,['Tarih','Yolcu No','Ad Soyad','İşlem Türü','Tutar','Döviz','İşlem Kuru','İşaret','USD Karşılığı','Yolcu Dövizi','Yolcu Satış Kuru','Yolcu Dövizinde','Ödeme Şekli','Kasa / Banka','Dekont No','Açıklama']);
  const ra=c=>R(2,c,np);
  colls.forEach((c,i)=>{const r=D0+i,p=byId('passengers',c.paxId),k=paxCalc(p);const sg=sgn(c);const inPax=sg*(c.cur===p.cur?num(c.amount):num(c.usd)*k.r);
   put(s,r,0,XW.serial(c.date),'inD');put(s,r,1,p.no||'','in');put(s,r,2,F(`IFERROR(INDEX(${ra(1)},MATCH(B${r},${ra(0)},0)),"")`,p.name),'fT');put(s,r,3,collL(c),'in');put(s,r,4,num(c.amount),'inN');put(s,r,5,c.cur,'in');put(s,r,6,num(c.rate),'inR');
   put(s,r,7,F(`IF(OR(D${r}="İade",D${r}="Ters kayıt"),-1,1)`,sg),'fI');put(s,r,8,F(`IF(G${r}>0,E${r}/G${r},0)*H${r}`,sg*num(c.usd)),'fU');
   put(s,r,9,F(`IFERROR(INDEX(${ra(9)},MATCH(B${r},${ra(0)},0)),F${r})`,p.cur),'fT');put(s,r,10,F(`IFERROR(INDEX(${ra(10)},MATCH(B${r},${ra(0)},0)),G${r})`,k.r),'fR');
   put(s,r,11,F(`IF(F${r}=J${r},E${r},IF(G${r}>0,E${r}/G${r},0)*K${r})*H${r}`,inPax),'fN');[c.method||'',accName(c.accountId),c.receipt||'',c.note||''].forEach((v,j)=>put(s,r,12+j,v,'in'))});
  put(s,T4,0,'TOPLAM','tL');for(let c=1;c<8;c++)put(s,T4,c,'','tL');put(s,T4,8,F(SUMF(8,nc),pl.coll),'tU');
  s.cols=[11,11,24,11,12,7,10,7,13,8,10,13,11,16,11,22];XW.filter(s,5,T4-1,16);}
 /* ---- 05 Kalan yolcu borçları ---- */
 const T5=T(np);
 {const s=S[4];XW.header(s,'05 - Kalan Yolcu Borçları',info,['Yolcu No','Ad Soyad','Döviz','Net Satış','Tahsil Edilen','Kalan Borç','Satış Kuru','Kalan Borç (USD)']);
  pax.forEach((p,i)=>{const r=D0+i,k=paxCalc(p);put(s,r,0,F(`${Q(1)}A${r}`,p.no||''),'fT');put(s,r,1,F(`${Q(1)}B${r}`,p.name),'fT');put(s,r,2,F(`${Q(2)}J${r}`,k.cur),'fT');put(s,r,3,F(`${Q(2)}L${r}`,k.net),'fN');
   put(s,r,4,F(`SUMIFS(${R(3,11,nc)},${R(3,1,nc)},A${r})`,k.collCur),'fN');put(s,r,5,F(`D${r}-E${r}`,k.bal),'fN');put(s,r,6,F(`${Q(2)}K${r}`,k.r),'fR');put(s,r,7,F(`IF(G${r}>0,F${r}/G${r},0)`,k.balUSD),'fU')});
  put(s,T5,0,'TOPLAM','tL');for(let c=1;c<7;c++)put(s,T5,c,'','tL');put(s,T5,7,F(SUMF(7,np),pl.receivable),'tU');
  s.cols=[11,26,8,13,13,13,10,15];XW.filter(s,5,T5-1,8);}
 /* ---- 13 Firma ödemeleri (06'dan önce satır yerleri gerekir) ---- */
 const T13=T(ny);
 /* ---- 06 Tüm maliyetler – tek hesaplama kaynağı ---- */
 const T6=T(nk);
 {const s=S[5];XW.header(s,'06 - Tüm Maliyetler (tek hesaplama kaynağı)',info,['Maliyet No','Kat.','Kategori','Gider Kalemi','Firma','Hesaplama Tipi','Otel / Tarih','Adet','Gün / Gece','Tahmini Birim','Gerçek Birim','Döviz','Kur','Tahmini Toplam','Gerçek Toplam','Tahmini (USD)','Gerçekleşen (USD)','Ödenen (maliyet dövizi)','Kalan Borç','Kalan Borç (USD)','Kesin','Açıklama']);
  lines.forEach((x,i)=>{const r=D0+i,c=x.c,k=x.k,t=CALC[c.calc]||CALC.diger,pct=c.calc==='komisyon'&&c.pctMode;
   const fq=pct?(col)=>`${col}${r}/100*${Q(2)}$M$${T3}`:t.f===3?col=>`H${r}*I${r}*${col}${r}`:t.f===2?col=>`H${r}*${col}${r}`:col=>`${col}${r}`;
   put(s,r,0,code[c.id],'tx');put(s,r,1,c.cat,'in');put(s,r,2,CAT_NAME[c.cat]||'','tx');put(s,r,3,c.name,'in');put(s,r,4,c.vendorId?vendorName(c.vendorId):'','in');put(s,r,5,pct?'Komisyon (% net satış)':t.l,'in');
   put(s,r,6,c.checkIn?`${c.hotel||''} ${fdate(c.checkIn)}–${fdate(c.checkOut)}`:'','tx');put(s,r,7,num(c.qty),'inN');put(s,r,8,k.days||num(c.days)||0,'inN');put(s,r,9,num(c.est),'inN');put(s,r,10,num(c.unit),'inN');put(s,r,11,pct?'USD':c.cur||'USD','in');put(s,r,12,pct?1:k.r,'inR');
   put(s,r,13,F(fq('J'),k.est),'fN');put(s,r,14,F(fq('K'),k.act),'fN');put(s,r,15,F(`IF(M${r}>0,N${r}/M${r},0)`,k.estUSD),'fU');put(s,r,16,F(`IF(M${r}>0,O${r}/M${r},0)`,k.actUSD),'fU');
   put(s,r,17,F(`SUMIFS(${R(12,10,ny)},${R(12,2,ny)},A${r})`,k.paidCur),'fN');put(s,r,18,F(`O${r}-R${r}`,k.rem),'fN');put(s,r,19,F(`IF(M${r}>0,S${r}/M${r},0)`,k.remUSD),'fU');put(s,r,20,c.locked?'Evet':'Hayır','in');put(s,r,21,c.note||'','in')});
  put(s,T6,0,'TOPLAM','tL');for(let c=1;c<15;c++)put(s,T6,c,'','tL');put(s,T6,15,F(SUMF(15,nk),pl.est),'tU');put(s,T6,16,F(SUMF(16,nk),pl.act),'tU');put(s,T6,17,'','tL');put(s,T6,18,'','tL');put(s,T6,19,F(SUMF(19,nk),sum(lines,x=>x.k.remUSD)),'tU');
  put(s,T6+2,0,'Genel maliyet toplamı yalnız bu sayfadan alınır. 07–12 numaralı sayfalar bu satırlara bağlantılıdır ve toplama ikinci kez eklenmez.','info');
  s.cols=[10,6,20,26,18,22,24,8,8,12,12,7,9,13,13,13,14,14,13,13,7,22];XW.filter(s,5,T6-1,22);}
 /* ---- 07–12 kategori sayfaları (06'ya bağlantılı) ---- */
 [[6,['C'],'Mekke otel'],[7,['D'],'Medine otel'],[8,['A'],'Uçak'],[9,['B'],'Vize ve kart'],[10,['E','F'],'Transfer ve ziyaret'],[11,['G','H','I','J','K'],'Personel ve diğer']].forEach(([si,cats])=>{
  const s=S[si];const ls=lines.filter(x=>cats.includes(x.c.cat));XW.header(s,FIN_SHEETS[si],info+' · Kaynak: 06 - Tüm Maliyetler',['Maliyet No','Kat.','Gider Kalemi','Otel / Tarih','Firma','Adet','Gün / Gece','Tahmini Birim','Gerçek Birim','Döviz','Kur','Tahmini Toplam','Gerçek Toplam','Tahmini (USD)','Gerçekleşen (USD)','Kalan Borç (USD)']);
  const map=[[0,'fT'],[1,'fT'],[3,'fT'],[6,'fT'],[4,'fT'],[7,'fN'],[8,'fN'],[9,'fN'],[10,'fN'],[11,'fT'],[12,'fR'],[13,'fN'],[14,'fN'],[15,'fU'],[16,'fU'],[19,'fU']];
  ls.forEach((x,i)=>{const r=D0+i,src=CR[x.c.id],k=x.k,c=x.c,pct=c.calc==='komisyon'&&c.pctMode;const cv=[code[c.id],c.cat,c.name,c.checkIn?`${c.hotel||''} ${fdate(c.checkIn)}–${fdate(c.checkOut)}`:'',c.vendorId?vendorName(c.vendorId):'',num(c.qty),k.days||num(c.days)||0,num(c.est),num(c.unit),pct?'USD':c.cur,pct?1:k.r,k.est,k.act,k.estUSD,k.actUSD,k.remUSD];
   map.forEach(([sc,st],j)=>put(s,r,j,F(`${Q(5)}${colName(sc)}${src}`,cv[j]),st))});
  const t=T(ls.length);put(s,t,0,'ALT TOPLAM (bilgi amaçlı)','tL');for(let c=1;c<13;c++)put(s,t,c,'','tL');put(s,t,13,F(SUMF(13,ls.length),sum(ls,x=>x.k.estUSD)),'tU');put(s,t,14,F(SUMF(14,ls.length),sum(ls,x=>x.k.actUSD)),'tU');put(s,t,15,F(SUMF(15,ls.length),sum(ls,x=>x.k.remUSD)),'tU');
  put(s,t+2,0,'Bu sayfadaki tutarlar "06 - Tüm Maliyetler" sayfasından bağlantılıdır; genel maliyet toplamına ikinci kez eklenmez. Değişikliği 06 sayfasında yapın.','info');
  s.cols=[10,6,26,24,18,8,8,12,12,7,9,13,13,13,14,14];XW.filter(s,5,t-1,16)});
 /* ---- 13 Firma ödemeleri ---- */
 {const s=S[12];XW.header(s,'13 - Firma Ödemeleri',info,['Tarih','Firma','Maliyet No','Gider Kalemi','Tutar','Döviz','İşlem Kuru','USD Karşılığı','Maliyet Dövizi','Maliyet Kuru','Maliyet Dövizinde','Kasa / Banka','Açıklama']);
  const r6=c=>R(5,c,nk);
  pays.forEach((p,i)=>{const r=D0+i,c=p.costId&&byId('costs',p.costId);const cd=c&&code[c.id]?code[c.id]:'';const k=c?costCalc(c):null;const ccur=c?(c.calc==='komisyon'&&c.pctMode?'USD':c.cur):'';
   put(s,r,0,XW.serial(p.date),'inD');put(s,r,1,vendorName(p.vendorId),'in');put(s,r,2,cd,'in');put(s,r,3,F(`IFERROR(INDEX(${r6(3)},MATCH(C${r},${r6(0)},0)),"Avans / genel")`,c&&cd?c.name:'Avans / genel'),'fT');
   put(s,r,4,num(p.amount),'inN');put(s,r,5,p.cur,'in');put(s,r,6,num(p.rate),'inR');put(s,r,7,F(`IF(G${r}>0,E${r}/G${r},0)`,num(p.usd)),'fU');
   put(s,r,8,F(`IFERROR(INDEX(${r6(11)},MATCH(C${r},${r6(0)},0)),"")`,cd?ccur:''),'fT');put(s,r,9,F(`IFERROR(INDEX(${r6(12)},MATCH(C${r},${r6(0)},0)),0)`,cd?k.r:0),'fR');
   put(s,r,10,F(`IF(C${r}="",0,IF(F${r}=I${r},E${r},H${r}*J${r}))`,cd?(p.cur===ccur?num(p.amount):num(p.usd)*k.r):0),'fN');put(s,r,11,accName(p.accountId),'in');put(s,r,12,p.note||'','in')});
  put(s,T13,0,'TOPLAM','tL');for(let c=1;c<7;c++)put(s,T13,c,'','tL');put(s,T13,7,F(SUMF(7,ny),pl.paid),'tU');
  s.cols=[11,22,10,24,12,7,10,13,9,10,13,16,26];XW.filter(s,5,T13-1,13);}
 /* ---- 14 Kalan firma borçları ---- */
 const vnames=[...new Set([...lines.filter(x=>x.c.vendorId).map(x=>vendorName(x.c.vendorId)),...pays.map(p=>vendorName(p.vendorId))])];const noV=lines.some(x=>!x.c.vendorId&&(x.k.actUSD||x.k.remUSD));
 const vrows=[...vnames.map(n=>({n,crit:`A{r}`})),...(noV?[{n:'(Firma atanmamış)',crit:'""'}]:[])];const T14=T(vrows.length);
 {const s=S[13];XW.header(s,'14 - Kalan Firma Borçları',info,['Firma','Toplam Borç (USD)','Ödenen (USD)','Kalan – maliyet satırları (USD)','Bağlantısız Avans (USD)','Kalan Firma Borcu (USD)']);
  const tv=[0,0,0,0,0,0];
  vrows.forEach((v,i)=>{const r=D0+i,cr=v.crit.replace('{r}',r);const L=lines.filter(x=>v.crit==='""'?!x.c.vendorId:vendorName(x.c.vendorId)===v.n),P=pays.filter(p=>v.crit!=='""'&&vendorName(p.vendorId)===v.n);
   const debt=sum(L,x=>x.k.actUSD),paid=sum(P,p=>num(p.usd)),remL=sum(L,x=>x.k.remUSD),adv=sum(P.filter(p=>!p.costId),p=>num(p.usd));
   put(s,r,0,v.n,'txB');put(s,r,1,F(`SUMIFS(${R(5,16,nk)},${R(5,4,nk)},${cr})`,debt),'fU');put(s,r,2,F(v.crit==='""'?'0':`SUMIFS(${R(12,7,ny)},${R(12,1,ny)},${cr})`,paid),'fU');
   put(s,r,3,F(`SUMIFS(${R(5,19,nk)},${R(5,4,nk)},${cr})`,remL),'fU');put(s,r,4,F(v.crit==='""'?'0':`SUMIFS(${R(12,7,ny)},${R(12,1,ny)},${cr},${R(12,2,ny)},"")`,adv),'fU');put(s,r,5,F(`D${r}-E${r}`,remL-adv),'fU');[debt,paid,remL,adv,remL-adv].forEach((x,j)=>tv[j+1]+=x)});
  put(s,T14,0,'TOPLAM','tL');[1,2,3,4,5].forEach(c=>put(s,T14,c,F(SUMF(c,vrows.length),tv[c]),'tU'));
  put(s,T14+2,0,'Firma ödemeleri maliyeti artırmaz; yalnız kalan borcu düşürür. Bağlantısız ödemeler firma avansı olarak kalan borçtan düşülür.','info');
  s.cols=[28,17,15,22,19,20];XW.filter(s,5,T14-1,6);}
 /* ---- 15 Kasa ve banka hareketleri (bu organizasyona ait) ---- */
 {const s=S[14];const mv=[...colls.map(c=>{const p=byId('passengers',c.paxId);const neg=sgn(c)<0;return{d:c.date,acc:c.accountId,kind:collL(c),desc:`${p.name} (${p.no||''})`,in:neg?0:num(c.amount),out:neg?num(c.amount):0}}),...pays.map(p=>({d:p.date,acc:p.accountId,kind:num(p.amount)<0?'Ödeme ters kaydı':'Firma ödemesi',desc:vendorName(p.vendorId),in:0,out:num(p.amount)}))].sort((a,b)=>a.d.localeCompare(b.d));
  XW.header(s,'15 - Kasa ve Banka Hareketleri (bu organizasyon)',info,['Tarih','Kasa / Banka','Döviz','Tür','Açıklama','Giriş','Çıkış']);
  mv.forEach((m,i)=>{const r=D0+i,a=byId('accounts',m.acc)||{};put(s,r,0,XW.serial(m.d),'inD');put(s,r,1,a.name||'—','in');put(s,r,2,a.cur||'','in');put(s,r,3,m.kind,'in');put(s,r,4,m.desc,'in');put(s,r,5,m.in,'inN');put(s,r,6,m.out,'inN')});
  const last=T(mv.length)-1;XW.filter(s,5,last,7);const h=last+3;put(s,h-1,0,'HESAP ÖZETİ','sec');['Kasa / Banka','Döviz','Giriş','Çıkış','Net','Güncel Kur','Net (USD, güncel kurla)'].forEach((x,c)=>put(s,h,c,x,'hdr'));
  const accs=[...new Set(mv.map(m=>m.acc))];const rg=c=>`$${colName(c)}$${D0}:$${colName(c)}$${Math.max(D0,last)}`;
  accs.forEach((id,i)=>{const r=h+1+i,a=byId('accounts',id)||{};const inn=sum(mv.filter(m=>m.acc===id),m=>m.in),out=sum(mv.filter(m=>m.acc===id),m=>m.out);
   put(s,r,0,a.name||'—','txB');put(s,r,1,a.cur||'','tx');put(s,r,2,F(`SUMIFS(${rg(5)},${rg(1)},A${r})`,inn),'fN');put(s,r,3,F(`SUMIFS(${rg(6)},${rg(1)},A${r})`,out),'fN');put(s,r,4,F(`C${r}-D${r}`,inn-out),'fN');put(s,r,5,rate(a.cur||'USD'),'inR');put(s,r,6,F(`IF(F${r}>0,E${r}/F${r},0)`,toUSD(inn-out,rate(a.cur||'USD'))),'fU')});
  put(s,h+accs.length+2,0,'Yalnız bu organizasyonun tahsilat ve ödemeleri listelenir; hesapların genel bakiyesi değildir. Hesaplar arası transferler gelir/gider sayılmaz.','info');
  s.cols=[16,20,8,16,30,13,13];}
 /* ---- 16 Döviz ve kur farkları ---- */
 let T16;{const s=S[15];XW.header(s,'16 - Döviz ve Kur Farkları',info,['Tarih','Yolcu / Firma','İşlem','Tutar','Döviz','İşlem Kuru','Kayıt Kuru (satış / maliyet)','İşaret','İşlem kuruyla USD','Kayıt kuruyla USD','Kur Farkı (USD)']);
  let r=D0;put(s,r++,0,'A) TAHSİLATLAR – satış dövizindeki ödemeler','sec');const rows=[];
  colls.forEach(c=>{const p=byId('passengers',c.paxId);if(p.cur===c.cur&&c.cur!=='USD'){const pr=num(p.rate)||rate(p.cur);const sg=sgn(c);
   put(s,r,0,XW.serial(c.date),'inD');put(s,r,1,p.name,'in');put(s,r,2,collL(c),'in');put(s,r,3,num(c.amount),'inN');put(s,r,4,c.cur,'in');put(s,r,5,num(c.rate),'inR');put(s,r,6,pr,'inR');put(s,r,7,sg,'vI');
   put(s,r,8,F(`IF(F${r}>0,D${r}/F${r},0)`,num(c.usd)),'fU');put(s,r,9,F(`IF(G${r}>0,D${r}/G${r},0)`,toUSD(c.amount,pr)),'fU');put(s,r,10,F(`(I${r}-J${r})*H${r}`,sg*(num(c.usd)-toUSD(c.amount,pr))),'fP');rows.push(r);r++}});
  put(s,r++,0,'B) FİRMA ÖDEMELERİ – maliyet dövizindeki ödemeler','sec');
  pays.forEach(p=>{const c=p.costId&&byId('costs',p.costId);if(c&&c.cur===p.cur&&p.cur!=='USD'&&!(c.calc==='komisyon'&&c.pctMode)){const cr=num(c.rate)||rate(c.cur);
   put(s,r,0,XW.serial(p.date),'inD');put(s,r,1,vendorName(p.vendorId)+' – '+c.name,'in');put(s,r,2,'Firma ödemesi','in');put(s,r,3,num(p.amount),'inN');put(s,r,4,p.cur,'in');put(s,r,5,num(p.rate),'inR');put(s,r,6,cr,'inR');put(s,r,7,1,'vI');
   put(s,r,8,F(`IF(F${r}>0,D${r}/F${r},0)`,num(p.usd)),'fU');put(s,r,9,F(`IF(G${r}>0,D${r}/G${r},0)`,toUSD(p.amount,cr)),'fU');put(s,r,10,F(`J${r}-I${r}`,toUSD(p.amount,cr)-num(p.usd)),'fP');rows.push(r);r++}});
  T16=r;put(s,T16,0,'TOPLAM KUR FARKI','tL');for(let c=1;c<10;c++)put(s,T16,c,'','tL');put(s,T16,10,F(rows.length?`SUM(K${D0}:K${T16-1})`:'0',pl.fx),'tP');
  put(s,T16+2,0,'Pozitif = kur kazancı, negatif = kur kaybı. Satış dövizi USD olan yolcuların döviz tahsilatlarında kur farkı oluşmaz (borç USD karşılığından düşer).','info');
  const rr=T16+4;put(s,rr,0,'GÜNCEL KURLAR (1 USD =)','sec');CUR.filter(c=>c!=='USD').forEach((c,i)=>{put(s,rr+1+i,0,c,'kL');put(s,rr+1+i,1,rate(c),'inR')});
  s.cols=[14,30,14,12,7,10,14,7,15,15,15];}
 /* ---- 17 Tahmini ve gerçekleşen ---- */
 const cats=COST_TPL.map(c=>c[0]);const T17=T(cats.length);
 {const s=S[16];XW.header(s,'17 - Tahmini ve Gerçekleşen Maliyetler',info,['Kat.','Kategori','Tahmini (USD)','Gerçekleşen (USD)','Fark (USD)','Fark %']);
  cats.forEach((ct,i)=>{const r=D0+i,L=lines.filter(x=>x.c.cat===ct),e=sum(L,x=>x.k.estUSD),a=sum(L,x=>x.k.actUSD);put(s,r,0,ct,'txB');put(s,r,1,CAT_NAME[ct],'tx');
   put(s,r,2,F(`SUMIFS(${R(5,15,nk)},${R(5,1,nk)},A${r})`,e),'fU');put(s,r,3,F(`SUMIFS(${R(5,16,nk)},${R(5,1,nk)},A${r})`,a),'fU');put(s,r,4,F(`D${r}-C${r}`,a-e),'fU');put(s,r,5,F(`IF(C${r}=0,0,E${r}/C${r})`,e?(a-e)/e:0),'fPc')});
  put(s,T17,0,'TOPLAM','tL');put(s,T17,1,'','tL');put(s,T17,2,F(SUMF(2,cats.length),pl.est),'tU');put(s,T17,3,F(SUMF(3,cats.length),pl.act),'tU');put(s,T17,4,F(`D${T17}-C${T17}`,pl.act-pl.est),'tU');put(s,T17,5,F(`IF(C${T17}=0,0,E${T17}/C${T17})`,pl.est?(pl.act-pl.est)/pl.est:0),'tPc');
  put(s,T17+2,0,'Tahmini ve gerçekleşen maliyet ayrı sütunlarda tutulur; kâr-zarar gerçekleşen maliyetle hesaplanır.','info');s.cols=[7,30,16,18,15,10];XW.filter(s,5,T17-1,6);}
 /* ---- 18 Kâr-zarar ---- */
 const r2=c=>`${Q(1)}$${colName(c)}$${D0}:$${colName(c)}$${end(np)}`;
 const cntF=(f,v)=>cnt.has?F(f,v):v;
 const PLR=[['Net satış geliri',F(`${Q(2)}M${T3}`,pl.net),'fU','03 - Yolcu Satış Bedelleri toplamı'],['Gerçekleşen maliyet',F(`${Q(5)}Q${T6}`,pl.act),'fU','06 - Tüm Maliyetler (tek kaynak)'],[pl.provisional?'Kâr / zarar (GEÇİCİ)':'Kâr / zarar',F('B6-B7',pl.profit),'fP',prov||'Net satış − gerçekleşen maliyet'],['Kâr marjı',F('IF(B6=0,0,B8/B6)',div(pl.profit,pl.net)),'fPc','Kâr / net satış'],
  ['Tahmini maliyet',F(`${Q(5)}P${T6}`,pl.est),'fU','06 sayfası tahmini toplam'],['Tahmini ile gerçekleşen farkı (yalnız gerçekleşen kalemler)',F(`SUMIFS(${R(5,16,nk)},${R(5,16,nk)},">0")-SUMIFS(${R(5,15,nk)},${R(5,16,nk)},">0")`,pl.diffDone),'fU',pl.doneCount?'Pozitif = maliyet aşımı; gerçekleşmeyen kalemler tasarruf sayılmaz':'Henüz gerçekleşmedi'],['Toplam tahsilat',F(`${Q(3)}I${T4}`,pl.coll),'fU','04 sayfası (iade ve ters kayıt düşülmüş)'],['Kalan yolcu alacağı',F(`${Q(4)}H${T5}`,pl.receivable),'fU','05 sayfası'],
  ['Toplam firma ödemesi',F(`${Q(12)}H${T13}`,pl.paid),'fU','13 sayfası'],['Kalan firma borcu',F(`${Q(13)}F${T14}`,pl.vendorRem),'fU','14 sayfası'],['Nakit akışı (tahsilat − ödeme)',F('B12-B14',pl.cash),'fP','Tahsilat ile satış geliri, ödeme ile maliyet karıştırılmaz'],
  ['Toplam yolcu (hesapta kullanılan)',cntF(`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"<>Personel")`,cnt.use.total),cnt.has?'fI':'inI',cnt.has?'02 sayfasından (aktif, personel hariç)':'Planlanan sayı (yolcu kaydı yok)'],['Ücretli yolcu',cntF(`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"Ücretli")`,cnt.use.paid),cnt.has?'fI':'inI',''],
  ['Kişi başı maliyet',F('IF(B17=0,0,B7/B17)',pl.perPax),'fU','Gerçekleşen maliyet / toplam yolcu'],['Ücretli yolcu başı maliyet',F('IF(B18=0,0,B7/B18)',pl.perPaid),'fU',''],['Ücretli yolcu başı kâr',F('IF(B18=0,0,B8/B18)',pl.profitPerPaid),'fP',''],['Döviz kur farkı',F(`${Q(15)}K${T16}`,pl.fx),'fP','16 sayfası']];
 {const s=S[17];XW.header(s,'18 - Kâr-Zarar Tablosu',info,['Kalem','Tutar','Açıklama']);PLR.forEach(([l,v,st,n],i)=>{const r=D0+i;put(s,r,0,l,'kL');put(s,r,1,v,st);put(s,r,2,n,'info')});s.freeze=null;s.pt=null;s.fitH1=true;s.cols=[36,18,52];s.land=false;}
 /* ---- 19 Oda bazlı kârlılık ---- */
 const rooms=an.rooms;const T19=T(rooms.length);
 {const s=S[18];XW.header(s,'19 - Oda Bazlı Kârlılık',info,['Oda Tipi','Kişi','Ücretli','Satış (USD)','Otel Payı (USD)','Diğer Giderler Payı (USD)','Toplam Maliyet (USD)','Kâr (USD)','Marj']);
  const r3=c=>R(2,c,np);
  rooms.forEach((x,i)=>{const r=D0+i;put(s,r,0,x.rt,'txB');put(s,r,1,x.count,'vI');put(s,r,2,x.paid,'vI');put(s,r,3,F(`SUMIFS(${r3(12)},${r3(2)},A${r},${r3(3)},"Ücretli",${r3(4)},"Aktif")`,x.sales),'fU');put(s,r,4,x.hotel,'vU');put(s,r,5,x.cost-x.hotel,'vU');
   put(s,r,6,F(`E${r}+F${r}`,x.cost),'fU');put(s,r,7,F(`D${r}-G${r}`,x.profit),'fP');put(s,r,8,F(`IF(D${r}=0,0,H${r}/D${r})`,div(x.profit,x.sales)),'fPc')});
  put(s,T19,0,'TOPLAM','tL');[1,2].forEach(c=>put(s,T19,c,F(SUMF(c,rooms.length),sum(rooms,x=>c===1?x.count:x.paid)),'tI'));[3,4,5,6,7].forEach(c=>put(s,T19,c,F(SUMF(c,rooms.length),sum(rooms,x=>[0,0,0,x.sales,x.hotel,x.cost-x.hotel,x.cost,x.profit][c])),c===7?'tP':'tU'));put(s,T19,8,F(`IF(D${T19}=0,0,H${T19}/D${T19})`,div(sum(rooms,x=>x.profit),sum(rooms,x=>x.sales))),'tPc');
  put(s,T19+2,0,'Dağıtım yöntemi: otel maliyeti ilgili kapasitedeki otel satırlarından ücretli yatak payı kadar; diğer giderler kişi başı eşit (yolcu + personel). Ücretsiz yolcu ve personel payı ayrıca analiz sayfasındadır.','info');
  s.cols=[16,8,9,14,15,20,18,14,9];XW.filter(s,5,T19-1,9);}
 /* ---- 20 Grafikler ve analiz ---- */
 {const s=S[19];XW.header(s,'20 - Grafikler ve Finansal Analiz',info,['Gösterge','Tutar (USD)','Açıklama']);s.freeze=null;
  [['Net satış geliri',`${Q(17)}B6`,pl.net],['Gerçekleşen maliyet',`${Q(17)}B7`,pl.act],['Kâr / zarar',`${Q(17)}B8`,pl.profit]].forEach(([l,f,v],i)=>{put(s,6+i,0,l,'kL');put(s,6+i,1,F(f,v),i===2?'fP':'fU');put(s,6+i,2,'18 - Kâr-Zarar Tablosu','info')});
  put(s,10,0,'Maliyet dağılımı (gerçekleşen)','sec');put(s,10,1,'','sec');put(s,11,0,'Kategori','hdr');put(s,11,1,'Gerçekleşen (USD)','hdr');
  const cs=cats.map((c,i)=>({c,i,a:sum(lines.filter(x=>x.c.cat===c),x=>x.k.actUSD)})).filter(x=>x.a>0);
  cs.forEach((x,j)=>{put(s,12+j,0,x.c+' – '+CAT_NAME[x.c],'tx');put(s,12+j,1,F(`${Q(16)}D${D0+x.i}`,x.a),'fU')});
  let r=12+cs.length+1;put(s,r,0,'Maliyet ve kârlılık analizi','sec');put(s,r,1,'','sec');put(s,r,2,'','sec');r++;
  [['Ücretsiz yolcu maliyeti',an.freeCost,`${pl.cnt.use.free} kişi × kişi başı ortak gider`],['Personel maliyeti',an.staffCost,`${pl.cnt.use.staff} kişi × kişi başı ortak gider + personel giderleri`],['Boş yatak maliyeti',an.emptyCost,an.cities.map(c=>`${c.city}: ${c.empty} yatak-gece`).join(', ')],['Kullanılmayan oda maliyeti',an.unusedCost,''],
   ['İptal kaynaklı maliyet',an.cancelCost,`${an.cancelCount} iptal yolcu`],['İptal kesintileri (gelir)',an.cancelFee,''],['İadeler',an.refunds,''],['Kişi başı ortak gider',an.perHead,`Personel giderleri hariç maliyet / ${an.heads} kişi`]].forEach(([l,v,n])=>{put(s,r,0,l,'kL');put(s,r,1,v,'vU');put(s,r,2,n,'info');r++});
  put(s,r,0,'Döviz kur farkı','kL');put(s,r,1,F(`${Q(15)}K${T16}`,pl.fx),'fP');put(s,r,2,'16 sayfası','info');r+=2;
  put(s,r,0,'Analiz tutarları uygulamanın dağıtım yöntemiyle hesaplanmış değerlerdir; ana tablolar formüllüdür.','info');
  const sn=`'${FIN_SHEETS[19]}'`;
  s.charts.push({type:'bar',title:'Gelir, maliyet ve kâr (USD)',serName:'USD',catRef:`${sn}!$A$6:$A$8`,valRef:`${sn}!$B$6:$B$8`,cats:['Net satış geliri','Gerçekleşen maliyet','Kâr / zarar'],vals:[pl.net,pl.act,pl.profit],colors:['14285A','C8102E',pl.profit>=0?'16824A':'C8102E'],at:[4,4,12,20]});
  if(cs.length)s.charts.push({type:'pie',title:'Gerçekleşen maliyet dağılımı',serName:'Maliyet',catRef:`${sn}!$A$12:$A$${11+cs.length}`,valRef:`${sn}!$B$12:$B$${11+cs.length}`,cats:cs.map(x=>x.c+' – '+CAT_NAME[x.c]),vals:cs.map(x=>x.a),at:[4,21,12,40]});
  s.pt=null;s.fitH1=true;s.cols=[32,16,46];}
 /* ---- 01 Genel finansal özet ---- */
 {const s=S[0];XW.header(s,'01 - Genel Finansal Özet',info,['Bilgi','Değer','','Gösterge','Tutar']);s.freeze=null;s.pt=null;s.land=false;
  [['Organizasyon kodu',o.code],['Organizasyon adı',o.name],['Şirket',o.company||''],['Kategori',o.category],['Gidiş – dönüş',`${fdate(o.dep)} – ${fdate(o.ret)}`],['Durum',o.status],['Mekke / Medine',`${o.mkHotel||'—'} (${o.mkN||0} gece) / ${o.mdHotel||'—'} (${o.mdN||0} gece)`],['Havayolu',o.airline||'']].forEach(([l,v],i)=>{put(s,6+i,0,l,'kL');put(s,6+i,1,v,'tx')});
  [[0,'Net satış geliri'],[1,'Gerçekleşen maliyet'],[2,pl.provisional?'Kâr / zarar (GEÇİCİ)':'Kâr / zarar'],[3,'Kâr marjı'],[6,'Toplam tahsilat'],[7,'Kalan yolcu alacağı'],[9,'Kalan firma borcu'],[10,'Nakit akışı']].forEach(([pi,l],i)=>{const v=PLR[pi][1];put(s,6+i,3,l,'kL');put(s,6+i,4,F(`${Q(17)}B${D0+pi}`,v.v),PLR[pi][2])});
  if(prov){put(s,14,0,prov,'sec');for(let c=1;c<5;c++)put(s,14,c,'','sec');s.merges.push('A14:E14')}
  const h=16;['Yolcu sayıları','Planlanan','Gerçekleşen (02 sayfası)','Fark'].forEach((x,c)=>put(s,h,c,x,'hdr'));
  const cf=(a,b)=>`COUNTIFS(${r2(9)},"Aktif",${r2(a)},"${b}")`;const CS=[['Toplam yolcu',cnt.plan.total,`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"<>Personel")`,cnt.act.total],['Ücretli',cnt.plan.paid,cf(8,'Ücretli'),cnt.act.paid],['Ücretsiz',cnt.plan.free,cf(8,'Ücretsiz'),cnt.act.free],['Yetişkin',cnt.plan.ad,`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"<>Personel",${r2(7)},"Yetişkin")`,cnt.act.ad],['Çocuk',cnt.plan.ch,`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"<>Personel",${r2(7)},"Çocuk")`,cnt.act.ch],['Bebek',cnt.plan.inf,`COUNTIFS(${r2(9)},"Aktif",${r2(8)},"<>Personel",${r2(7)},"Bebek")`,cnt.act.inf],['Personel',cnt.plan.staff,cf(8,'Personel'),cnt.act.staff],['İptal edilen',0,`COUNTIFS(${r2(9)},"İptal")`,cnt.act.cancel]];
  CS.forEach(([l,p,f,v],i)=>{const r=h+1+i;put(s,r,0,l,'kL');put(s,r,1,p,'inI');put(s,r,2,F(f,v),'fI');put(s,r,3,F(`C${r}-B${r}`,v-p),'fI')});
  const ix=h+11;put(s,ix,0,'İÇİNDEKİLER','sec');put(s,ix,1,'','sec');FIN_SHEETS.slice(1).forEach((n,i)=>{const r=ix+1+i;put(s,r,0,n,'link');s.links.push({ref:'A'+r,loc:`'${n}'!A1`,text:n})});
  put(s,ix+21,0,'Açık mavi hücreler veri girişi, sarı hücreler formüldür. Excel\'de yapılan değişiklikler uygulamaya kendiliğinden aktarılmaz; uygulamadaki kayıtları ayrıca güncelleyin.','info');
  s.fitH1=true;s.cols=[30,34,22,24,18];}
 return bk;
}
