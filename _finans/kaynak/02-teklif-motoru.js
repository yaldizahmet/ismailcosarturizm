'use strict';
/* KATMAN 2 – HIZLI TEKLİF MOTORU (arayüzden bağımsız) */
/* Bir otelin belirli gecelerdeki geçerli fiyatlarını gece gece bulur.
   Özel dönem (Ramazan, sömestr vb.) fiyatı normal fiyattan önceliklidir.
   Geçerli fiyat bulunamayan geceler "missing" olarak döner (sıfır kullanılmaz). */
function resolveHotel(city,name,start,nights){
 if(!name)return null;
 const recs=DB.hotels.filter(h=>h.city===city&&h.name===name);if(!recs.length)return{name,missing:num(nights),segs:[],missingNames:true};
 const base=recs[0];const segs=[];let missing=0;const noDate=!start;const st=start||today();
 for(let n=0;n<num(nights);n++){
  const d=addDays(st,n);
  const ok=recs.filter(h=>(!h.start||h.start<=d)&&(!h.end||h.end>=d));
  ok.sort((a,b)=>((a.season||'Normal')==='Normal')-((b.season||'Normal')==='Normal')||daysBetween(a.start||'2000-01-01',a.end||'2100-01-01')-daysBetween(b.start||'2000-01-01',b.end||'2100-01-01'));
  const h=ok[0];
  if(!h){missing++;continue}
  const last=segs[segs.length-1];
  if(last&&last.id===h.id&&last.to===d)last.nights++,last.to=addDays(d,1);
  else segs.push({id:h.id,season:h.season||'Normal',from:d,to:addDays(d,1),nights:1,prices:Object.fromEntries(HKEYS.map(k=>[k,num(h[k])])),cur:h.cur,rate:rate(h.cur)});
 }
 return{name,city,category:base.category,distance:base.distance,meal:base.meal,stars:base.stars,segs,missing,noDate};
}
const segCost=(h,key)=>h?sum(h.segs,s=>num(s.prices[key])*s.nights/(num(s.rate)||1)):0;
const segHas=(h,key)=>h&&h.segs.length>0&&h.segs.every(s=>num(s.prices[key])>0);

/* Hızlı teklif hesaplaması – yalnızca teklifin içindeki anlık fiyatları kullanır (saf fonksiyon). */
function calcQuote(q,col){
 const A=num(q.ad),C=num(q.ch),I=num(q.inf),N=num(q.useMk?q.mkN:0)+num(q.useMd?q.mdN:0);
 const res={ok:true,errs:[],warns:[],A,C,I};
 if(A<=0)res.errs.push('En az bir yetişkin giriniz.');
 const rooms=q.rooms||{};const chM=q.chMode||'bed',inM=q.infMode||'free';
 const H=[];
 if(q.useMk&&num(q.mkN)>0)H.push(['Mekke',col.mk,num(q.mkN)]);
 if(q.useMd&&num(q.mdN)>0)H.push(['Medine',col.md,num(q.mdN)]);
 H.forEach(([city,h,n])=>{
  if(!h||!h.name){res.errs.push(`${city} oteli seçilmedi.`);return}
  if(h.missing>0)res.errs.push(`${city}: ${h.name} için ${h.missing} gecelik geçerli fiyat yok (fiyat bankasını güncelleyin).`);
  [1,2,3,4,5].forEach(k=>{if(num(rooms['r'+k])>0&&!segHas(h,'p'+k))res.errs.push(`${city}: ${h.name} – ${k} kişilik oda fiyatı yok.`)});
  if((num(rooms.eb)>0||(chM==='extra'&&C>0))&&!segHas(h,'px'))res.errs.push(`${city}: ${h.name} – ilave yatak fiyatı yok.`);
  if(h.noDate)res.warns.push(`Seyahat tarihi girilmedi; ${city} için bugünün geçerli fiyatı kullanıldı.`);
  if(h.segs&&h.segs.length>1)res.warns.push(`${city}: konaklama ${h.segs.length} fiyat dönemine bölündü (${h.segs.map(s=>s.nights+' gece '+s.season).join(' + ')}).`);
 });
 const roomCost=k=>sum(H,([,h])=>segCost(h,'p'+k));          // bir odanın tüm konaklama maliyeti (USD)
 const xbed=sum(H,([,h])=>segCost(h,'px'));
 // Yatak yerleşimi
 const beds=sum([1,2,3,4,5],k=>k*num(rooms['r'+k]))+num(rooms.eb);
 const bedKids=chM==='bed'?C:0, need=A+bedKids;
 if(H.length&&beds<need)res.errs.push(`Yatak sayısı yetersiz: ${beds} yatak / ${need} kişi.`);
 // Hizmetler
 let flight=0,other=0,G=0,adPP=0,chPP=0,inPP=0;const svcRows=[];
 (q.svcs||[]).forEach(s=>{if(!s.on)return;const r=num(s.rate)||1;const qty=num(s.qty)||1;const days=/gun$/.test(s.basis)?(num(s.days)||N):1;
  if(!(num(s.a)>0)){res.errs.push(`"${s.label}" dahil edildi ancak fiyatı yok.`);return}
  if(s.basis==='grup'||s.basis==='grupgun'){const g=num(s.a)*qty*days/r;G+=g;other+=g;svcRows.push([s.label,g]);return}
  const a=num(s.a)*qty*days/r,c=num(s.c)*qty*days/r,i=num(s.i)*qty*days/r;const tot=a*A+c*C+i*I;
  if(s.key==='ucak')flight+=tot;else other+=tot;adPP+=a;chPP+=c;inPP+=i;svcRows.push([s.label,tot]);});
 const ga=q.ga||'ac';const gDiv=ga==='a'?A:A+C;
 const gShare=div(G,gDiv),chG=ga==='a'?0:gShare;
 // Çocuk ve bebek konaklama
 const chHotelFee=chM==='fixed'?num(q.chFee):chM==='daily'?num(q.chFee)*N:0;
 const inHotel=inM==='fixed'?num(q.infFee):inM==='daily'?num(q.infFee)*N:0;
 const roomsCost=sum([1,2,3,4,5],k=>num(rooms['r'+k])*roomCost(k))+num(rooms.eb)*xbed;
 const hotel=roomsCost+(chM==='extra'?C*xbed:0)+C*chHotelFee+I*inHotel;
 const total=hotel+flight+other;
 // Yerleşim: yetişkinler sonra yataklı çocuklar odalara sırayla yerleşir
 const firm=q.emptyPolicy==='firma';
 const roomList=[];[1,2,3,4,5].forEach(k=>{for(let j=0;j<num(rooms['r'+k]);j++)roomList.push({k,occ:0,ad:0,ch:0})});for(let j=0;j<num(rooms.eb);j++)roomList.push({k:1,eb:true,occ:0,ad:0,ch:0});
 let ra=A,rc=bedKids;roomList.forEach(rm=>{while(rm.occ<rm.k&&(ra>0||rc>0)){if(ra>0){rm.ad++;ra--}else{rm.ch++;rc--}rm.occ++}});
 const empty=Math.max(0,beds-need);
 res.emptyBeds=empty;
 const emptyCost=sum(roomList.filter(r=>r.occ<r.k),r=>(r.eb?xbed:roomCost(r.k))*(r.k-r.occ)/r.k);
 res.emptyCost=emptyCost;
 if(empty>0)res.warns.push(`${empty} boş yatak var (maliyeti ${usd(emptyCost)}) – ${firm?'firma üstleniyor, kârdan düşer':'aynı odadaki yolculara yansıtıldı'}.`);
 // Kâr ekleme
 const v=num(q.pv),m=q.pm;const pCh=q.profitCh!==false,pIn=!!q.profitInf;
 if(m==='margin'&&v>=100)res.errs.push("Hedef kâr marjı %100'den küçük olmalıdır.");
 const avgAdCost=div(sum(roomList,rm=>rm.ad*((rm.eb?xbed:roomCost(rm.k))/(firm?rm.k:Math.max(1,rm.occ))))+A*(adPP+gShare),A);
 const profitHeads=A+(pCh?C:0)+(pIn?I:0);
 const add=(cost,on)=>{if(!on)return cost;switch(m){case'pp':return cost+v;case'grp':return cost+div(v,profitHeads);case'markup':return cost*(1+v/100);case'margin':return v<100?cost/(1-v/100):cost;case'manual':return cost+(v-avgAdCost);default:return cost}};
 const rnd=num(q.round)||0;const R=x=>rnd>0?Math.ceil(x/rnd-1e-9)*rnd:x;
 // Oda tipine göre (tam dolulukta) kişi başı maliyet/satış
 const roomPP={},roomSale={};
 [1,2,3,4,5].forEach(k=>{if(H.length&&!H.every(([,h])=>segHas(h,'p'+k)))return;roomPP[k]=roomCost(k)/k+adPP+gShare;roomSale[k]=R(add(roomPP[k],true))});
 // Satış toplamı: gerçek yerleşime göre
 let adSale=0,chSaleT=0,chCostT=0;
 roomList.forEach(rm=>{const div_=firm?rm.k:Math.max(1,rm.occ);const hp=(rm.eb?xbed:roomCost(rm.k))/div_;
  for(let j=0;j<rm.ad;j++)adSale+=R(add(hp+adPP+gShare,true));
  for(let j=0;j<rm.ch;j++){const c=hp+chPP+chG;chCostT+=c;chSaleT+=R(add(c,pCh))}});
 if(!H.length){adSale=A*R(add(adPP+gShare,true))}
 const nbKids=C-(H.length&&chM==='bed'?bedKids-rc:0);
 const chOther=(chM==='extra'?xbed:0)+chHotelFee+chPP+chG;
 if(nbKids>0){chCostT+=nbKids*chOther;chSaleT+=nbKids*R(add(chOther,pCh))}
 const chCost=div(chCostT,C),chSale=C?div(chSaleT,C):0;
 const infCost=inHotel+inPP,infSale=I?R(add(infCost,pIn)):0;
 const sale=adSale+chSaleT+infSale*I;const profit=sale-total;
 Object.assign(res,{hotel,flight,other,total,G,gShare,gDiv,ga,ppCost:div(total,A+C+I),sale,ppSale:div(sale,A+C),profit,margin:div(profit,sale)*100,roomPP,roomSale,chCost,chSale,infCost,infSale,beds,need,svcRows,
  alloc:`Grup giderleri (${usd(G)}) ${ga==='a'?A+' yetişkine':(A+C)+' yetişkin ve çocuğa'} eşit dağıtıldı: kişi başı ${usd(gShare)}. Bebeklere grup gideri yansıtılmaz.`});
 if(res.errs.length)res.ok=false;
 if(res.ok&&profit<0)res.warns.push('Satış fiyatı maliyetin altında (zarar).');
 return res;
}

/* ---------- Müşteri teklif çıktısı (yazdırılabilir / PDF) ---------- */
function customerQuote(d,ci,r,no){
 const c=d.cols[ci];const N=num(d.useMk?d.mkN:0)+num(d.useMd?d.mdN:0);
 const dep=d.travel,ret=d.travel?addDays(d.travel,N):'';
 const order=d.order==='md'?[['Medine',c.md,d.mdN,d.useMd],['Mekke',c.mk,d.mkN,d.useMk]]:[['Mekke',c.mk,d.mkN,d.useMk],['Medine',c.md,d.mdN,d.useMd]];
 const hotels=order.filter(x=>x[3]&&x[1]&&num(x[2])>0).map(([city,h,n])=>({city,name:h.name,n:num(n),distance:h.distance||'',meal:h.meal||'',stars:h.stars||''}));
 const inc=[...hotels.map(h=>`${h.city} otel konaklaması`),...d.svcs.filter(s=>s.on).map(s=>s.label)];
 const exc=[...(!d.useMk?['Mekke oteli']:[]),...(!d.useMd?['Medine oteli']:[]),...d.svcs.filter(s=>!s.on).map(s=>s.label),'Kişisel harcamalar'];
 const prices=Object.keys(r.roomSale).map(k=>[`${['','Tek','İki','Üç','Dört','Beş'][k]} kişilik odada (kişi başı)`,r.roomSale[k]]);
 if(r.C)prices.push(['Çocuk (kişi başı)',r.chSale]);if(r.I)prices.push(['Bebek (kişi başı)',r.infSale]);
 return{company:DB.settings.companies[0]||'İsmail Coşar Turizm',customer:d.customer,phone:d.phone,no,dep,ret,N,cat:c.name,hotels,inc,exc,prices,total:r.sale,A:r.A,C:r.C,I:r.I,validUntil:d._validUntil||addDays(today(),num(d.valid)||7)};
}
function waText(d,ci,r,no){
 const o=customerQuote(d,ci,r,no);const L=[];
 L.push(`*${o.company}*`,`*Umre Fiyat Teklifi*${no?' ('+no+')':''}`,'');
 if(o.customer)L.push(`Sayın ${o.customer},`,'');
 if(o.dep)L.push(`🗓 Seyahat: ${fdate(o.dep)} – ${fdate(o.ret)} (${o.N} gece)`);
 L.push(`🏨 Paket: ${o.cat}`);
 o.hotels.forEach(h=>L.push(`${h.city==='Mekke'?'🕋':'🕌'} ${h.city}: ${h.name}${h.distance?' ('+h.distance+')':''} – ${h.n} gece`));
 L.push('','*Kişi başı fiyatlar:*');o.prices.forEach(([l,v])=>L.push(`• ${l}: ${fmt(v,0)} USD`));
 L.push('',`*Toplam (${o.A} yetişkin${o.C?', '+o.C+' çocuk':''}${o.I?', '+o.I+' bebek':''}): ${fmt(o.total,0)} USD*`);
 L.push('','✅ Dahil: '+o.inc.join(', '));L.push('❌ Hariç: '+o.exc.join(', '));
 L.push('',`Bu teklif ${fdate(o.validUntil)} tarihine kadar geçerlidir. Fiyatlar müsaitlik durumuna göre değişebilir.`);
 return L.join('\n');
}
