'use strict';
/* KATMAN 7 – KULLANICI ARAYÜZÜ (ekranlar, formlar, olaylar) */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const demoTag=x=>x&&x.demo?'<span class="demo">DEMO</span>':'';
const orgOpts=(blank='— Seçiniz —')=>[['',blank],...DB.orgs.map(o=>[o.id,o.code+' – '+o.name])];
const vendorOpts=(blank='— Seçiniz —')=>[['',blank],...DB.vendors.map(v=>[v.id,v.name])];
const accOpts=cur=>[['','— Hesap seçiniz —'],...DB.accounts.filter(a=>!cur||a.cur===cur).map(a=>[a.id,`${a.name} (${a.cur})`])];
/* ---------- UI yardımcıları ---------- */
function toast(msg,err){const d=document.createElement('div');const T=$('#toast');while(T.children.length>2)T.firstChild.remove();d.textContent=msg;if(err)d.className='err';$('#toast').appendChild(d);setTimeout(()=>d.remove(),err?5000:2600)}
function openModal(title,body,buttons=[],wide){
 const root=$('#modalRoot');const ovl=document.createElement('div');ovl.className='ovl';
 ovl.innerHTML=`<div class="mdl ${wide?'wide':''}"><div class="mh"><h2>${title}</h2><button class="x" data-close>×</button></div><div class="mb">${body}</div><div class="mf"></div></div>`;
 const mf=$('.mf',ovl);
 buttons.forEach(b=>{const el=document.createElement('button');el.className='btn '+(b.cls||'');el.textContent=b.t;el.onclick=()=>b.fn(ovl);mf.appendChild(el)});
 const cb=document.createElement('button');cb.className='btn ghost';cb.textContent='Kapat';cb.onclick=()=>ovl.remove();mf.appendChild(cb);
 $('[data-close]',ovl).onclick=()=>ovl.remove();
 root.appendChild(ovl);
 const f=$('input:not([readonly]),select,textarea',$('.mb',ovl));if(f&&window.innerWidth>860)f.focus();
 return ovl;
}
const closeModal=el=>{const o=el.closest?el.closest('.ovl'):el;if(o)o.remove()};
function optsHtml(opts,v){return opts.map(o=>{const[val,lab]=Array.isArray(o)?o:[o,o];return`<option value="${esc(val)}" ${String(val)===String(v??'')?'selected':''}>${esc(lab)}</option>`}).join('')}
function fieldHtml(f,v){
 const id='f_'+f.k;let inp;
 if(f.type==='select')inp=`<select id="${id}" data-k="${f.k}">${optsHtml(typeof f.options==='function'?f.options():f.options,v)}</select>`;
 else if(f.type==='textarea')inp=`<textarea id="${id}" data-k="${f.k}" rows="2">${esc(v)}</textarea>`;
 else if(f.type==='checkbox')return`<label class="fld chk ${f.wide?'wide':''}"><input type="checkbox" id="${id}" data-k="${f.k}" ${v?'checked':''}> ${f.label}</label>`;
 else if(f.type==='html')return`<div class="fld wide" id="${id}">${v||''}</div>`;
 else inp=`<input id="${id}" data-k="${f.k}" type="${f.type||'text'}" value="${esc(v)}" ${f.type==='number'?`step="${f.step||'any'}" min="${f.min??0}" inputmode="decimal"`:''} ${f.ro?'readonly':''} ${f.ph?`placeholder="${esc(f.ph)}"`:''}>`;
 return`<label class="fld ${f.wide?'wide':''}"><span>${f.label}${f.req?' *':''}</span>${inp}${f.hint?`<small>${f.hint}</small>`:''}</label>`;
}
function readForm(root,fields){
 const o={},errs=[];
 fields.forEach(f=>{if(f.type==='html')return;const el=$(`[data-k="${f.k}"]`,root);if(!el)return;
  let v=f.type==='checkbox'?el.checked:el.value.trim();
  if(f.type==='number'){
   if(v===''){v=f.req?null:0}else{const n=num(v);if(!isFinite(parseFloat(String(v).replace(',','.')))){errs.push(`${f.label}: geçersiz sayı`)}
    if(n<(f.min??0))errs.push(`${f.label}: negatif değer girilemez`);if(f.rate&&!(n>0))errs.push(`${f.label}: kur sıfırdan büyük olmalıdır`);v=n}}
  if(f.req&&(v===''||v===null))errs.push(`${f.label} zorunludur`);
  o[f.k]=v;});
 return{o,errs};
}
/* Genel form modali. onInput(root,form,changedKey) ile anlık hesap/önizleme yapılır. */
function formModal(title,fields,data,onSave,opt={}){
 const body=`<div class="fg">${fields.map(f=>fieldHtml(f,data[f.k]??f.def)).join('')}</div><div class="prev" id="mPrev" style="${opt.onInput?'':'display:none'}"></div>`;
 const ovl=openModal(title,body,[{t:opt.saveText||'Kaydet',fn:o=>{
  const{o:form,errs}=readForm(o,fields);
  if(opt.validate)errs.push(...(opt.validate(form)||[]));
  if(errs.length){toast(errs[0],true);return}
  const r=onSave(form,o);if(r!==false){save();closeModal(o);render()}
 }}],opt.wide);
 if(opt.onInput){const h=e=>{const{o:form}=readForm(ovl,fields);opt.onInput(ovl,form,e&&e.target?e.target.dataset.k:null)};ovl.addEventListener('input',h);ovl.addEventListener('change',h);h()}
 return ovl;
}
function setSelect(root,k,opts,keep=true){const s=$(`[data-k="${k}"]`,root);if(!s)return;const v=s.value;s.innerHTML=optsHtml(opts,keep?v:'');if(keep&&![...s.options].some(o=>o.value===v))s.selectedIndex=0}
function setVal(root,k,v){const el=$(`[data-k="${k}"]`,root);if(el)el.value=v}
function tbl(cols,rows,foot){
 if(!rows.length)return`<div class="tw"><table class="t"><thead><tr>${cols.map(c=>`<th class="${c.n?'n':''}">${c.h}</th>`).join('')}</tr></thead><tbody><tr><td colspan="${cols.length}" class="mut" style="text-align:center;padding:18px">Kayıt bulunamadı.</td></tr></tbody></table></div>`;
 return`<div class="tw"><table class="t"><thead><tr>${cols.map(c=>`<th class="${c.n?'n':''}">${c.h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td class="${c.n?'n':''} ${c.cls?c.cls(r):''}">${c.f(r)}</td>`).join('')}</tr>`).join('')}</tbody>${foot?`<tfoot><tr>${foot.map((x,i)=>`<td class="${cols[i]&&cols[i].n?'n':''}">${x??''}</td>`).join('')}</tr></tfoot>`:''}</table></div>`;
}
const kpi=(l,v,s,c='',r)=>`<div class="kpi ${r?'r':''}"><div class="l">${l}</div><div class="v ${c}">${v}</div>${s?`<div class="s">${s}</div>`:''}</div>`;
const statusBadge=s=>{const m={'Planlama':'','Satışta':'g','Devam ediyor':'y','Tamamlandı':'g','Kapatıldı':'','İptal':'r','Hazırlanıyor':'','Gönderildi':'y','Kabul edildi':'g','Reddedildi':'r','Süresi doldu':'r'};return`<span class="badge ${m[s]||''}">${esc(s)}</span>`};
function confirmBox(msg,fn,yes='Evet, devam et'){openModal('Onay',`<p style="white-space:pre-line;margin:0">${msg}</p>`,[{t:yes,cls:'red',fn:o=>{closeModal(o);fn()}}])}

/* ---------- Excel dışa aktarma (gerçek XLSX) ---------- */
function exportExcel(name,headers,rows){exportXlsx(name,headers,rows)}
function download(name,content,type){const b=new Blob([content],{type});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function pickFile(accept,cb){const f=$('#fileIn');f.value='';f.accept=accept;f.onchange=()=>{if(f.files[0])cb(f.files[0])};f.click()}

function printQuote(d,ci,r,no){
 const o=customerQuote(d,ci,r,no);
 const html=`<div class="pq"><div class="pqh"><img class="pqlogo" src="logo-ust.png" alt="İsmail Coşar Turizm"><div><h1>${esc(o.company)}</h1><div>Umre Fiyat Teklifi${no?' · '+esc(no):''}</div></div><div class="pqd">Teklif tarihi: ${fdate(today())}<br>Geçerlilik: ${fdate(o.validUntil)}</div></div>
 <table class="pqt"><tr><th>Müşteri</th><td>${esc(o.customer||'')}${o.phone?' · '+esc(o.phone):''}</td></tr><tr><th>Seyahat tarihleri</th><td>${o.dep?fdate(o.dep)+' – '+fdate(o.ret):'Belirlenecek'} (${o.N} gece)</td></tr><tr><th>Paket</th><td>${esc(o.cat)}</td></tr><tr><th>Kişi sayısı</th><td>${o.A} yetişkin${o.C?', '+o.C+' çocuk':''}${o.I?', '+o.I+' bebek':''}</td></tr></table>
 <h2>Otel bilgileri</h2><table class="pqt"><tr><th>Şehir</th><th>Otel</th><th>Harem'e mesafe</th><th>Yemek</th><th>Gece</th></tr>${o.hotels.map(h=>`<tr><td>${h.city}</td><td>${esc(h.name)}</td><td>${esc(h.distance)}</td><td>${esc(h.meal)}</td><td>${h.n}</td></tr>`).join('')}</table>
 <h2>Fiyatlar</h2><table class="pqt">${o.prices.map(([l,v])=>`<tr><td>${l}</td><td class="r">${fmt(v,0)} USD</td></tr>`).join('')}<tr class="tot"><td>Toplam satış fiyatı</td><td class="r">${fmt(o.total,0)} USD</td></tr></table>
 <div class="pqc"><div><h2>Fiyata dahil hizmetler</h2><ul>${o.inc.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div><div><h2>Fiyata dahil olmayan hizmetler</h2><ul>${o.exc.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div></div>
 <p class="pqf">Bu teklif ${fdate(o.validUntil)} tarihine kadar geçerlidir. Fiyatlar otel ve uçak müsaitlik durumuna göre değişebilir.</p></div>`;
 $('#printArea').innerHTML=html;document.body.classList.add('printing');
 setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('printing'),500)},50);
}

/* =========================================================
   Görünümler – Bölüm 1
   ========================================================= */
const MENU=[['dash','Genel Yönetim'],['orgs','Organizasyonlar'],['pax','Yolcu Kayıtları'],['coll','Tahsilatlar'],['costs','Maliyetler'],['vend','Firma Ödemeleri'],['acc','Kasa ve Banka'],['hotels','Otel Fiyat Bankası'],['svc','Hizmet Fiyat Bankası'],['quote','Hızlı Teklif'],['qarch','Teklif Arşivi'],['rep','Raporlar'],['set','Ayarlar']];
const ST={view:'dash',orgId:'',org:'',q:'',tab:'',rep:'pl',hideZero:true,qDraft:null,city:''};
const V={};
function go(view,extra={}){if(view!==ST.view||(extra.orgId&&extra.orgId!==ST.orgId))Corr.clear();Object.assign(ST,{view},extra);render();window.scrollTo(0,0);if(window.innerWidth<=860){$('#side').classList.remove('open');$('#mobOvl').classList.remove('on')}}
function render(){
 $('#nav').innerHTML=MENU.map(([k,l],i)=>`<a class="${ST.view===k||(k==='orgs'&&ST.view==='org')?'active':''}" data-go="${k}" title="${l}"><span class="ic">${String(i+1).padStart(2,'0')}</span><span class="lbl">${l}</span></a>`).join('');
 const m=MENU.find(x=>x[0]===ST.view);$('#title').textContent=ST.view==='org'?'Organizasyon Detayı':m?m[1]:'';
 $('#rateBar').innerHTML=`1 USD = <b>${fmt(rate('SAR'),2)}</b> SAR · <b>${fmt(rate('EUR'),4)}</b> EUR · <b>${fmt(rate('TRY'),2)}</b> TL`;
 const vp=VIEW_PERM[ST.view];if(vp&&!Auth.can(vp)){$('#view').innerHTML=`<div class="alert e"><b>Bu ekran için yetkiniz yok</b> (${PERMS[vp]}). Not: Bu kontrol yalnız arayüzdedir; gerçek erişim kontrolü sunucuda yapılmalıdır.</div>`;return}
 try{$('#view').innerHTML=(V[ST.view]||V.dash)();V[ST.view+'_after']&&V[ST.view+'_after']()}catch(e){console.error(e);$('#view').innerHTML=`<div class="alert e">Ekran oluşturulurken hata: ${esc(e.message)}</div>`}
}
document.addEventListener('click',e=>{
 const g=e.target.closest('[data-go]');if(g){go(g.dataset.go);return}
 const a=e.target.closest('[data-act]');if(a&&ACT[a.dataset.act]){const pp=ACT_PERM[a.dataset.act];if(pp&&!Auth.require(pp))return;ACT[a.dataset.act](a.dataset.id,a)}
});
const ACT={};
const orgFilterSel=(all=true)=>`<select id="orgF">${optsHtml(orgOpts(all?'Tüm organizasyonlar':'— Organizasyon seçiniz —'),ST.orgId)}</select>`;
document.addEventListener('change',e=>{
 if(e.target.id==='orgF'){ST.orgId=e.target.value;render()}
});

/* ---------- 01 Genel yönetim ---------- */
V.dash=()=>{
 const pls=DB.orgs.map(o=>({o,pl:orgPL(o)}));
 const active=DB.orgs.filter(o=>!['Kapatıldı','İptal','Tamamlandı'].includes(o.status));
 const act=pls.filter(x=>x.o.status!=='İptal');
 const cashUSD=sum(DB.accounts,a=>toUSD(accBalance(a.id),rate(a.cur)));
 const vrem=sum(DB.vendors,v=>vendorCalc(v).rem);
 const qOpen=DB.quotes.filter(q=>['Hazırlanıyor','Gönderildi'].includes(quoteStatus(q))).length;
 const warns=[];
 const exp=DB.hotels.filter(hotelExpired);if(exp.length)warns.push(['w',`${exp.length} otel fiyatının geçerlilik tarihi dolmuş. <a class="btn lnk" data-go="hotels">Otel fiyat bankası</a>`]);
 act.forEach(({o,pl})=>{if(pl.missing)warns.push(['w',`<b>${esc(o.code)}</b>: ${pl.missing} maliyet kaleminde tahmini tutar var ancak gerçekleşen maliyet girilmemiş.`]);
  if(num(o.paidPax)&&pl.regPaid!==num(o.paidPax))warns.push(['i',`<b>${esc(o.code)}</b>: planlanan ücretli yolcu ${o.paidPax}, kayıtlı ${pl.regPaid}.`])});
 DB.accounts.forEach(a=>{const b=accBalance(a.id);if(b<-0.004)warns.push(['e',`${esc(a.name)} bakiyesi eksiye düştü: ${money(b,a.cur)}`])});
 const expQ=DB.quotes.filter(q=>quoteStatus(q)==='Süresi doldu'&&q.status!=='Süresi doldu').length;if(expQ)warns.push(['i',`${expQ} teklifin geçerlilik süresi doldu.`]);
 return`${DB.orgs.some(o=>o.demo)?'<div class="alert i">Sistemde <b>DEMO</b> veriler var. Gerçek kullanıma geçmeden önce Ayarlar → Demo verilerini temizle.</div>':''}
 <div class="kpis">
  ${kpi('Aktif organizasyon',active.length,`Toplam ${DB.orgs.length} organizasyon`)}
  ${kpi('Toplam net satış',usd(sum(act,x=>x.pl.net)))}
  ${kpi('Gerçekleşen maliyet',usd(sum(act,x=>x.pl.act)),'',' ',true)}
  ${kpi('Toplam kâr / zarar',usd(sum(act,x=>x.pl.profit)),pct(div(sum(act,x=>x.pl.profit),sum(act,x=>x.pl.net))*100)+' marj',cls(sum(act,x=>x.pl.profit)))}
  ${kpi('Toplam tahsilat',usd(sum(act,x=>x.pl.coll)))}
  ${kpi('Yolcu alacakları',usd(sum(act,x=>x.pl.receivable)),'Kalan tahsil edilecek','',true)}
  ${kpi('Firma borçları',usd(vrem),'Kalan ödenecek','',true)}
  ${kpi('Kasa + banka',usd(cashUSD),'Güncel kurla USD karşılığı')}
  ${kpi('Açık teklifler',qOpen,`${DB.quotes.length} teklif arşivde`)}
 </div>
 ${warns.length?`<div class="card"><h3>Uyarılar</h3>${warns.map(([t,m])=>`<div class="alert ${t}">${m}</div>`).join('')}</div>`:''}
 <div class="card"><div class="row sp"><h3>Organizasyonlar</h3><div class="row"><button class="btn" data-act="orgNew">+ Yeni organizasyon</button><button class="btn red" data-go="quote">Hızlı teklif</button></div></div>
 ${tbl([{h:'Kod',f:x=>`<a class="btn lnk" data-act="orgOpen" data-id="${x.o.id}">${esc(x.o.code)}</a>`},{h:'Organizasyon',f:x=>esc(x.o.name)+demoTag(x.o)},{h:'Gidiş',f:x=>fdate(x.o.dep)},{h:'Durum',f:x=>statusBadge(x.o.status)},{h:'Yolcu',n:1,f:x=>`${x.pl.regPaid}/${x.o.paidPax||0}`},{h:'Net satış',n:1,f:x=>usd(x.pl.net)},{h:'Maliyet',n:1,f:x=>usd(x.pl.act)},{h:'Kâr',n:1,f:x=>`<span class="${cls(x.pl.profit)}">${usd(x.pl.profit)}</span>${x.pl.provisional?' <span class="badge y">geçici</span>':''}`},{h:'Marj',n:1,f:x=>pct(x.pl.margin)},{h:'Alacak',n:1,f:x=>usd(x.pl.receivable)}],pls)}
 </div>`;
};

/* ---------- 02 Organizasyonlar ---------- */
const hotelNameOpts=city=>[['','— Seçiniz —'],...[...new Set(DB.hotels.filter(h=>h.city===city).map(h=>h.name))].map(n=>[n,n])];
function orgFields(isNew){return[
 {k:'name',label:'Organizasyon adı',req:1},{k:'code',label:'Organizasyon kodu',hint:'Boş bırakılırsa otomatik verilir'},
 {k:'company',label:'Şirket',type:'select',options:()=>DB.settings.companies},
 {k:'category',label:'Kategori',type:'select',options:ORG_CATS},
 {k:'dep',label:'Gidiş tarihi',type:'date',req:1},{k:'ret',label:'Dönüş tarihi',type:'date',req:1},
 {k:'paidPax',label:'Planlanan ücretli yolcu',type:'number',step:1},{k:'freePax',label:'Planlanan ücretsiz yolcu',type:'number',step:1},{k:'planCh',label:'Planlanan çocuk (içinden)',type:'number',step:1},{k:'planInf',label:'Planlanan bebek (içinden)',type:'number',step:1},
 {k:'staff',label:'Planlanan personel',type:'number',step:1,hint:'Yolcu sayısına dahil değildir, maliyete bir kez eklenir. Yolcu kaydı girildikçe gerçekleşen sayılar otomatik hesaplanır.'},
 {k:'totalPax',label:'Toplam yolcu (otomatik)',type:'number',ro:1},
 {k:'mkHotel',label:'Mekke oteli',ph:'Yazın veya listeden seçin'},{k:'mdHotel',label:'Medine oteli',ph:'Yazın veya listeden seçin'},
 {k:'mkN',label:'Mekke gece',type:'number',step:1},{k:'mdN',label:'Medine gece',type:'number',step:1},
 {k:'airline',label:'Havayolu'},{k:'status',label:'Durum',type:'select',options:ORG_STATUS},
 {k:'notes',label:'Açıklamalar',type:'textarea',wide:1},
 ...(isNew?[{k:'tpl',label:'Hazır maliyet kalemlerini oluştur (A–K)',type:'checkbox',wide:1,def:true}]:[])
]}
function addTemplateCosts(orgId,demo){
 COST_TPL.forEach(([cat,,items])=>items.forEach(([name,calc,per])=>{
  DB.costs.push({id:uid(),orgId,cat,name,calc,per:per||'',vendorId:'',qty:0,days:0,est:0,unit:0,cur:'USD',rate:0,pctMode:calc==='komisyon',note:'',hidden:false,demo:!!demo});
 }));
 DB.costs.filter(c=>c.orgId===orgId).forEach(c=>c.rate=rate(c.cur));
}
ACT.orgNew=()=>orgForm({});
ACT.orgEdit=id=>orgForm(byId('orgs',id));
function orgForm(o){
 const isNew=!o.id;
 formModal(isNew?'Yeni organizasyon':'Organizasyonu düzenle',orgFields(isNew),{company:DB.settings.companies[0],status:'Planlama',category:'Ekonomik',...o,totalPax:num(o.paidPax)+num(o.freePax)},f=>{
  if(!f.code){const b='ORG-'+(f.dep||today()).slice(2,7).replace('-','');let i=1;while(DB.orgs.some(x=>x.code===b+'-'+String(i).padStart(2,'0')))i++;f.code=b+'-'+String(i).padStart(2,'0')}
  if(DB.orgs.some(x=>x.code.toLowerCase()===f.code.toLowerCase()&&x.id!==o.id)){toast('Bu organizasyon kodu zaten kullanılıyor.',true);return false}
  if(f.status==='Kapatıldı'&&o.status!=='Kapatıldı'){toast('Kapatma kontrolleri için organizasyon detayındaki "Organizasyonu kapat" butonunu kullanın.',true);return false}
  if(o.status==='Kapatıldı'&&f.status!=='Kapatıldı'){f.reopened=today()}
  const tpl=f.tpl;delete f.tpl;f.totalPax=num(f.paidPax)+num(f.freePax);
  if(isNew){const n={id:uid(),created:today(),...f};DB.orgs.push(n);if(tpl)addTemplateCosts(n.id);ST.orgId=n.id;toast('Organizasyon oluşturuldu.')}
  else{Object.assign(o,f);toast('Organizasyon güncellendi.')}
 },{validate:f=>{const e=[];if(f.dep&&f.ret&&f.ret<f.dep)e.push('Dönüş tarihi gidişten önce olamaz.');[f.paidPax,f.freePax,f.staff,f.mkN,f.mdN].forEach(x=>{if(x%1)e.push('Kişi ve gece sayıları tam sayı olmalıdır.')});return e},
 onInput:(r,f,k)=>{setVal(r,'totalPax',num(f.paidPax)+num(f.freePax));
  if((k==='dep'||k==='ret')&&f.dep&&f.ret&&!num(f.mkN)&&!num(f.mdN)){}
  $('#mPrev',r).innerHTML=`Toplam yolcu: <b>${num(f.paidPax)+num(f.freePax)}</b> · Personel: <b>${num(f.staff)}</b> · Maliyete esas kişi: <b>${num(f.paidPax)+num(f.freePax)+num(f.staff)}</b> · Süre: <b>${daysBetween(f.dep,f.ret)}</b> gün${f.dep&&f.ret&&num(f.mkN)+num(f.mdN)>daysBetween(f.dep,f.ret)?' <span class="neg">— gece toplamı seyahat süresini aşıyor</span>':''}`}});
}
ACT.orgOpen=id=>go('org',{orgId:id,tab:'sum'});
ACT.orgDel=id=>{const o=byId('orgs',id);const n=DB.passengers.filter(p=>p.orgId===id).length+DB.collections.filter(c=>c.orgId===id).length+DB.payments.filter(p=>p.orgId===id).length;
 confirmBox(`"${o.name}" silinsin mi?${n?`\n\nBu organizasyona bağlı ${n} yolcu/tahsilat/ödeme kaydı ve tüm maliyet satırları da silinecek.`:''}`,()=>{
  ['passengers','collections','costs'].forEach(k=>DB[k]=DB[k].filter(x=>x.orgId!==id));DB.payments.forEach(p=>{if(p.orgId===id){p.orgId='';p.costId=''}});DB.orgs=DB.orgs.filter(x=>x.id!==id);if(ST.orgId===id)ST.orgId='';save();go('orgs')},'Sil')};
ACT.orgClose=id=>{const o=byId('orgs',id),pl=orgPL(o);const w=[];
 if(o.status==='Kapatıldı'){toast(`Bu organizasyon ${fdate(o.closed)} tarihinde zaten kapatıldı.`,true);return}
 if(pl.missing)w.push(`• ${pl.missing} maliyet kaleminde gerçekleşen maliyet eksik.`);
 if(pl.receivable>0.01)w.push(`• Yolcu alacağı var: ${usd(pl.receivable)}`);
 if(pl.receivable<-0.01)w.push(`• Fazla tahsilat (iade edilecek): ${usd(-pl.receivable)}`);
 if(pl.vendorRem>0.01)w.push(`• Kalan firma borcu: ${usd(pl.vendorRem)}`);
 if(pl.vendorRem<-0.01)w.push(`• Firmalara fazla/avans ödeme: ${usd(-pl.vendorRem)}`);
 if(pl.regPaid!==num(o.paidPax))w.push(`• Kayıtlı ücretli yolcu (${pl.regPaid}) planlanan sayıdan (${o.paidPax||0}) farklı.`);
 confirmBox(`${w.length?'Kapatmadan önce kontrol edin:\n\n'+w.join('\n')+'\n\nYine de kapatılsın mı?':'Açık borç, alacak veya eksik maliyet bulunmadı. Organizasyon kapatılsın mı?'}`,()=>{if(o.status==='Kapatıldı')return;o.status='Kapatıldı';if(!o.closed)o.closed=today();o.lastClosed=today();if(!o.closeSnap)o.closeSnap=makeCloseSnap(o);save();render();toast(o.lastClosed===o.closed?'Organizasyon kapatıldı; ilk kapanış raporu saklandı.':'Organizasyon yeniden kapatıldı; ilk kapanış tarihi ve raporu değişmedi.')},'Kapat');
};
V.orgs=()=>{
 const f=ST.q.toLowerCase();
 const list=DB.orgs.filter(o=>(!ST.org||o.status===ST.org)&&(!f||(o.name+o.code).toLowerCase().includes(f)));
 return`<div class="toolbar"><button class="btn" data-act="orgNew">+ Yeni organizasyon</button>
 <select id="stF">${optsHtml([['','Tüm durumlar'],...ORG_STATUS],ST.org)}</select><input id="qF" placeholder="Ara..." value="${esc(ST.q)}"></div>
 ${tbl([{h:'Kod',f:o=>`<a class="btn lnk" data-act="orgOpen" data-id="${o.id}">${esc(o.code)}</a>`},{h:'Adı',f:o=>esc(o.name)+demoTag(o)},{h:'Kategori',f:o=>esc(o.category)},{h:'Gidiş',f:o=>fdate(o.dep)},{h:'Dönüş',f:o=>fdate(o.ret)},
  {h:'Yolcu (ücretli/ücretsiz/personel)',f:o=>`${o.paidPax||0} / ${o.freePax||0} / ${o.staff||0}`},{h:'Mekke',f:o=>`${esc(o.mkHotel||'—')} (${o.mkN||0})`},{h:'Medine',f:o=>`${esc(o.mdHotel||'—')} (${o.mdN||0})`},{h:'Havayolu',f:o=>esc(o.airline||'')},{h:'Durum',f:o=>statusBadge(o.status)},
  {h:'',f:o=>`<button class="btn sm" data-act="orgOpen" data-id="${o.id}">Detay</button> <button class="btn lnk" data-act="orgEdit" data-id="${o.id}">Düzenle</button> <button class="btn lnk d" data-act="orgDel" data-id="${o.id}">Sil</button>`}],list)}`;
};
V.orgs_after=()=>{$('#stF').onchange=e=>{ST.org=e.target.value;render()};$('#qF').oninput=e=>{ST.q=e.target.value;clearTimeout(window._qt);window._qt=setTimeout(()=>{render();const q=$('#qF');q.focus();q.setSelectionRange(q.value.length,q.value.length)},300)}};

/* ---------- Organizasyon detay & kâr-zarar ---------- */
V.org=()=>{
 const o=byId('orgs',ST.orgId);if(!o)return'<div class="alert w">Organizasyon bulunamadı.</div>';
 const pl=orgPL(o);
 const cats={};pl.costs.forEach(({c,k})=>{const x=cats[c.cat]||(cats[c.cat]={est:0,act:0,paid:0,rem:0,dEst:0,dAct:0,n:0});x.est+=k.estUSD;x.act+=k.actUSD;x.paid+=k.paidUSD;x.rem+=k.remUSD;if(k.act>0){x.dEst+=k.estUSD;x.dAct+=k.actUSD;x.n++}});
 return`<div class="card"><div class="row sp"><div><h3 style="margin:0">${esc(o.code)} – ${esc(o.name)} ${demoTag(o)}</h3><div class="hint">${esc(o.company||'')} · ${esc(o.category)} · ${fdate(o.dep)} – ${fdate(o.ret)} · ${esc(o.airline||'')} · Mekke: ${esc(o.mkHotel||'—')} (${o.mkN||0} gece) · Medine: ${esc(o.mdHotel||'—')} (${o.mdN||0} gece)</div></div>
  <div class="row">${statusBadge(o.status)}<button class="btn ghost sm" data-act="orgEdit" data-id="${o.id}">Düzenle</button><button class="btn sm" data-act="paxNew">+ Yolcu</button><button class="btn sm red" data-act="paxImport">Excel'den Yolcu Aktar</button><button class="btn sm ghost" data-act="finXls" data-id="${o.id}">Finans dosyası (Excel, 20 sayfa)</button><button class="btn sm" data-act="collNew">+ Tahsilat</button><button class="btn sm" data-act="goCosts" data-id="${o.id}">Maliyetler</button><button class="btn sm" data-act="payNew">+ Firma ödemesi</button>${o.status==='Kapatıldı'?`<span class="badge">Kapatıldı ${fdate(o.closed)}</span><button class="btn ghost sm" data-act="orgReopen" data-id="${o.id}">Yeniden aç</button>`:`<button class="btn red sm" data-act="orgClose" data-id="${o.id}">Organizasyonu kapat</button>`}</div></div></div>
 ${closedSection(o,pl)}${pl.provisional?`<div class="alert w"><b>Geçici sonuç:</b> ${pl.missing?pl.missing+' maliyet kaleminde tahmini tutar var ancak gerçekleşen maliyet girilmemiş':'Gerçekleşen maliyet henüz girilmemiş'}. Kâr-zarar kesin değildir. <a class="btn lnk" data-act="goCosts" data-id="${o.id}">Maliyetlere git</a></div>`:''}
 ${countsCard(o,pl)}
 <div class="kpis">
  ${kpi('Toplam net satış',usd(pl.net),`${pl.regPaid} aktif ücretli yolcu`)}
  ${kpi('Tahmini toplam maliyet',usd(pl.est),`${pl.cnt.src}`)}
  ${kpi('Gerçekleşen toplam maliyet',pl.act>0?usd(pl.act):'Henüz gerçekleşmedi',pl.missing?`${pl.missing} kalem henüz gerçekleşmedi`:'','',true)}
  ${!Auth.can('kar_zarar')?'':kpi('Tahmini kâr / zarar',usd(pl.estProfit),'Net satış − tahmini maliyet',cls(pl.estProfit))}
  ${!Auth.can('kar_zarar')?'':kpi('Gerçekleşen kâr / zarar',pl.act>0?usd(pl.profit):'Henüz gerçekleşmedi',pl.provisional?'Kesinleşmedi – eksik gerçekleşen maliyet var':'Kesin',pl.act>0?cls(pl.profit):'')}
  ${kpi('Tahmini kâr marjı',pct(pl.estMargin),'Tahmini kâr / net satış',cls(pl.estProfit))}
  ${kpi('Gerçekleşen kâr marjı',pl.act>0?pct(pl.margin):'—',pl.provisional?'Kesinleşmedi':'Kâr / net satış',pl.act>0?cls(pl.profit):'')}
  ${kpi('Kişi başı maliyet',pl.act>0?usd(pl.perPax):usd(pl.estPerPax),`${pl.totalPax} ${pl.cnt.has?'kayıtlı':'planlanan'} yolcu (ücretsiz dahil)${pl.act>0?'':' · tahmini'}`)}
  ${kpi('Ücretli yolcu başı maliyet',pl.act>0?usd(pl.perPaid):usd(pl.estPerPaid),`${pl.cnt.use.paid} ${pl.cnt.has?'kayıtlı':'planlanan'} ücretli yolcu${pl.act>0?'':' · tahmini'}`)}
  ${kpi('Ücretli yolcu başı kâr',pl.act>0?usd(pl.profitPerPaid):usd(div(pl.estProfit,pl.cnt.use.paid)),pl.act>0?(pl.provisional?'Kesinleşmedi':''):'Tahmini',cls(pl.act>0?pl.profitPerPaid:pl.estProfit))}
  ${kpi('Toplam tahsilat',usd(pl.coll))}
  ${kpi('Kalan alacak',usd(pl.receivable),pl.receivable<0?'Fazla tahsilat var':'',pl.receivable>0.01?'neg':'',true)}
  ${kpi('Firma ödemeleri',usd(pl.paid),'Maliyeti artırmaz; borç ve nakdi etkiler')}
  ${kpi('Kalan firma borcu',usd(pl.vendorRem),'','',true)}
  ${kpi('Nakit akışı',usd(pl.cash),'Tahsilat − ödeme',cls(pl.cash))}
  ${kpi('Tahmini / gerçekleşen farkı',pl.doneCount?usd(pl.diffDone):'Henüz gerçekleşmedi',pl.doneCount?`${pl.doneCount} gerçekleşen kalemde ${pl.diffDone>0.004?'maliyet aşımı':'tasarruf'}${pl.missing?` · ${pl.missing} kalem bekliyor`:''}`:'Gerçekleşen maliyet girilmemiş',pl.doneCount?(pl.diffDone>0.004?'neg':'pos'):'')}
  ${kpi('Döviz kur farkı',usd(pl.fx),'İşlem kuru − kayıt kuru',cls(pl.fx))}
 </div>
 <div class="card"><h3>Maliyet kategorileri (USD)</h3>${tbl([{h:'Kategori',f:x=>x[0]+' – '+CAT_NAME[x[0]]},{h:'Tahmini',n:1,f:x=>usd(x[1].est)},{h:'Gerçekleşen',n:1,f:x=>usd(x[1].act)},{h:'Fark (gerçekleşenlerde)',n:1,f:x=>x[1].n?`<span class="${x[1].dAct-x[1].dEst>0.004?'neg':''}">${usd(x[1].dAct-x[1].dEst)}</span>`:'<span class="hint">Henüz gerçekleşmedi</span>'},{h:'Ödenen',n:1,f:x=>usd(x[1].paid)},{h:'Kalan borç',n:1,f:x=>usd(x[1].rem)}],
  Object.entries(cats).filter(x=>x[1].est||x[1].act).sort(),['Toplam',usd(pl.est),pl.act>0?usd(pl.act):'Henüz gerçekleşmedi',pl.doneCount?usd(pl.diffDone):'—',usd(sum(Object.values(cats),x=>x.paid)),usd(sum(Object.values(cats),x=>x.rem))])}</div>
 ${hotelStaysCard(o,pl)}${analysisCard(o,pl)}<div class="card"><h3>Yolcular</h3>${paxTable(pl.pax)}</div>${auditCard(o)}`;
};
ACT.goCosts=id=>go('costs',{orgId:id});

/* ---------- 03 Yolcu kayıtları ---------- */
function paxTable(list){
 const rows=list.map(p=>({p,k:paxCalc(p)}));
 return tbl([{h:'Ad soyad',f:x=>`<b>${esc(x.p.name)}</b>${demoTag(x.p)}<div class="hint">${esc(x.p.no||'')}${x.p.tc?' · TC '+esc(x.p.tc):''}${x.p.passport?' · Pas. '+esc(x.p.passport):''}${x.p.roomNo?' · Oda '+esc(x.p.roomNo):''}</div>`},{h:'Telefon',f:x=>esc(x.p.phone||'')},{h:'Organizasyon',f:x=>esc(byId('orgs',x.p.orgId)?.code||'')},{h:'Aile / grup',f:x=>esc(x.p.group||'')},{h:'Oda',f:x=>esc(x.p.room||'')},
  {h:'Tür',f:x=>(x.p.type==='paid'?'Ücretli':x.p.type==='free'?'<span class="badge y">Ücretsiz</span>':'<span class="badge">Personel</span>')+' <span class="hint">'+((AGE.find(a=>a[0]===(x.p.age||'adult'))||[])[1]||'')+'</span>'+(x.k.cancelled?' <span class="badge r">İptal</span>':'')},
  {h:'Net satış',n:1,f:x=>x.p.type==='paid'?money(x.k.net,x.k.cur):'—'},{h:'USD',n:1,f:x=>usd(x.k.netUSD)},{h:'Tahsil edilen',n:1,f:x=>money(x.k.collCur,x.k.cur)},
  {h:'Kalan borç',n:1,f:x=>x.k.bal<-0.004?`<span class="badge g">Fazla ödeme ${money(-x.k.bal,x.k.cur)}</span>`:`<span class="${x.k.bal>0.004?'neg':'pos'}">${money(x.k.bal,x.k.cur)}</span>`},
  {h:'',f:x=>`<button class="btn sm" data-act="collNew" data-id="${x.p.id}">Tahsilat</button> <button class="btn lnk" data-act="paxHist" data-id="${x.p.id}">Geçmiş (${x.k.count})</button> <button class="btn lnk" data-act="paxEdit" data-id="${x.p.id}">Düzenle</button> <button class="btn lnk d" data-act="paxDel" data-id="${x.p.id}">Sil</button>`}],
  rows,['Toplam','','','','','','',usd(sum(rows,x=>x.k.netUSD)),usd(sum(rows,x=>x.k.collUSD)),usd(sum(rows,x=>x.k.balUSD)),'']);
}
V.pax=()=>{
 const f=ST.q.toLowerCase();
 const list=DB.passengers.filter(p=>(!ST.orgId||p.orgId===ST.orgId)&&(!f||(p.name+' '+(p.phone||'')+' '+(p.group||'')+' '+(p.no||'')+' '+(p.tc||'')+' '+(p.passport||'')).toLocaleLowerCase('tr').includes(f.toLocaleLowerCase('tr'))));
 return`<div class="toolbar"><button class="btn" data-act="paxNew">+ Yeni yolcu</button><button class="btn red" data-act="paxImport">Excel'den Yolcu Aktar</button>
 ${orgFilterSel()}<button class="btn ghost" data-act="paxBulk">Toplu düzenle</button><input id="qF" placeholder="Ad, telefon, TC, pasaport, yolcu no ara..." value="${esc(ST.q)}"></div>
 <div class="hint" style="margin-bottom:8px">Ücretsiz yolcular ve personel satış gelirine dahil edilmez; maliyetlerde kişi sayısına dahildir. Excel dosyasını bu ekrana sürükleyip bırakarak da toplu yolcu aktarabilirsiniz.</div>${paxTable(list)}`;
};
V.pax_after=V.orgs_after.bind(null);V.pax_after=()=>{$('#qF').oninput=e=>{ST.q=e.target.value;clearTimeout(window._qt);window._qt=setTimeout(()=>{render();const q=$('#qF');q.focus();q.setSelectionRange(q.value.length,q.value.length)},300)}};
const groupList=orgId=>[...new Set(DB.passengers.filter(p=>p.orgId===orgId&&p.group).map(p=>p.group))];
function paxFields(){return[
 {k:'orgId',label:'Organizasyon',type:'select',options:()=>orgOpts(),req:1},{k:'name',label:'Ad soyad',req:1},{k:'no',label:'Yolcu no (otomatik)',ro:1},{k:'phone',label:'Telefon',type:'tel'},{k:'tc',label:'TC kimlik no',ph:'11 hane'},{k:'passport',label:'Pasaport no'},{k:'birth',label:'Doğum tarihi',type:'date'},{k:'gender',label:'Cinsiyet',type:'select',options:[['','—'],['E','Erkek'],['K','Kadın']]},{k:'roomNo',label:'Oda no'},
 {k:'group',label:'Aile / grup bağlantısı',ph:'Örn. Yılmaz ailesi',hint:'Aynı grup adı = toplu ödeme yapılabilir'},
 {k:'room',label:'Oda tipi',type:'select',options:ROOM_TYPES},{k:'type',label:'Yolcu türü',type:'select',options:PAX_TYPES},{k:'age',label:'Yaş grubu',type:'select',options:AGE},{k:'status',label:'Durum',type:'select',options:[['aktif','Aktif'],['iptal','İptal edildi']]},
 {k:'price',label:'Satış fiyatı',type:'number'},{k:'cur',label:'Para birimi',type:'select',options:CUR},{k:'rate',label:'Satış kuru (1 USD =)',type:'number',rate:1},
 {k:'discount',label:'İndirim',type:'number'},{k:'extra',label:'Ek hizmet bedeli',type:'number'},{k:'cancelFee',label:'İptal kesintisi (gelir olarak kalır)',type:'number',hint:'Yalnız iptalde. Fazla tahsilat iade borcu olarak görünür.'},{k:'cancelCost',label:'İptal nedeniyle oluşan maliyet',type:'number',hint:'Örn. iade edilmeyen bilet/vize (bilgi amaçlı analiz)'},{k:'notes',label:'Açıklamalar',type:'textarea',wide:1}]}
ACT.paxNew=()=>paxForm({orgId:ST.orgId,type:'paid',cur:'USD',rate:1,room:'İki kişilik',age:'adult',status:'aktif'});
ACT.paxEdit=id=>paxForm(byId('passengers',id));
function paxForm(p){
 const isNew=!p.id;
 formModal(isNew?'Yeni yolcu':'Yolcu düzenle',paxFields(),p,(f,mo)=>{
  if(isNew&&DB.passengers.some(x=>x.orgId===f.orgId&&x.name.toLocaleLowerCase('tr')===f.name.toLocaleLowerCase('tr')&&(x.phone||'')===(f.phone||''))&&!window._dupOk){
   confirmBox('Bu organizasyonda aynı ad ve telefonla bir yolcu zaten var. Yine de eklensin mi?',()=>{closeModal(mo);delete f.no;DB.passengers.push({id:uid(),no:nextPaxNo(),...f});save();render();toast('Yolcu eklendi.')});return false;}
  delete f.no;if(isNew){DB.passengers.push({id:uid(),no:nextPaxNo(),...f});toast('Yolcu eklendi.')}else{Object.assign(p,f);toast('Yolcu güncellendi.')}
 },{validate:f=>{const e=[];if(f.type==='paid'&&num(f.discount)>num(f.price)+num(f.extra))e.push('İndirim satış bedelini aşamaz.');if(f.tc&&!/^\d{11}$/.test(f.tc))e.push('TC kimlik no 11 haneli rakam olmalıdır.');return e},
  onInput:(r,f,k)=>{if(k==='cur')setVal(r,'rate',rate(f.cur));const net=f.type==='paid'?Math.max(0,num(f.price)-num(f.discount)+num(f.extra)):0;
   $('#mPrev',r).innerHTML=f.status==='iptal'?`İptal: satış geliri yalnızca kesinti <b>${money(num(f.cancelFee),f.cur)}</b>; fazla tahsilat iade borcu olur.`:f.type==='paid'?`Net satış bedeli: <b>${money(net,f.cur)}</b> · USD karşılığı: <b>${usd(toUSD(net,f.rate||rate(f.cur)))}</b>${!isNew?` · Tahsil edilen: ${money(paxCalc(p).collCur,p.cur)}`:''}`:'Bu yolcu satış gelirine dahil edilmez (ücretsiz / personel).'}});
}
ACT.paxDel=id=>{const p=byId('passengers',id);const n=DB.collections.filter(c=>c.paxId===id).length;
 confirmBox(`${p.name} silinsin mi?${n?`\n${n} tahsilat kaydı da silinecek.`:''}`,()=>{DB.passengers=DB.passengers.filter(x=>x.id!==id);DB.collections=DB.collections.filter(c=>c.paxId!==id);save();render()},'Sil')};
ACT.paxHist=id=>{const p=byId('passengers',id),k=paxCalc(p);const cs=DB.collections.filter(c=>c.paxId===id).sort((a,b)=>a.date.localeCompare(b.date));
 openModal('Ödeme geçmişi – '+esc(p.name),`<div class="kpis">${kpi('Net satış',money(k.net,k.cur))}${kpi('Tahsil edilen',money(k.collCur,k.cur))}${kpi('Kalan',money(k.bal,k.cur),'',k.bal>0.004?'neg':'pos')}</div>${collTable(cs,true)}`,[],true)};
ACT.paxExport=()=>XL.exp('pax');
ACT.paxTpl=()=>XL.tpl('pax');
ACT.paxImport=()=>XL.imp('pax');
function parseCSV(t){t=t.replace(/^﻿/,'');const first=t.split(/\r?\n/)[0]||'';const cnt=ch=>(first.split(ch).length-1);const d=[';',',','\t'].sort((a,b)=>cnt(b)-cnt(a))[0];
 const rows=[];let row=[],cell='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}else if(ch==='"')q=true;else if(ch===d){row.push(cell);cell=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}
 if(cell||row.length){row.push(cell);rows.push(row)}return rows.filter(r=>r.some(c=>String(c).trim()))}
/* ---------- 04 Tahsilatlar ---------- */
function collTable(list,mini){
 return tbl([{h:'Tarih',f:c=>fdate(c.date)},...(mini?[]:[{h:'Organizasyon',f:c=>esc(byId('orgs',c.orgId)?.code||'')},{h:'Yolcu',f:c=>esc(byId('passengers',c.paxId)?.name||'—')+demoTag(c)}]),
  {h:'Tür',f:c=>c.type==='iade'?'<span class="badge r">İade</span>':c.type==='ters'?'<span class="badge r">Ters kayıt</span>':c.type==='avans'?'<span class="badge y">Avans</span>':'Tahsilat'+(c.source==='paxList'?' <span class="badge">yolcu listesi</span>':'')},
  {h:'Tutar',n:1,f:c=>`<span class="${c.type==='iade'?'neg':''}">${money(sgn(c)*num(c.amount),c.cur)}</span>`},{h:'İşlem kuru',n:1,f:c=>fmt(c.rate,4)},{h:'USD',n:1,f:c=>usd(sgn(c)*num(c.usd))},
  {h:'Yöntem',f:c=>esc(c.method)},{h:'Hesap',f:c=>esc(accName(c.accountId))},{h:'Dekont',f:c=>esc(c.receipt||'')},{h:'Açıklama',f:c=>esc(c.note||'')+(c.groupPay?' <span class="badge">Toplu</span>':'')},
  {h:'',f:c=>`<button class="btn lnk" data-act="collEdit" data-id="${c.id}">Düzenle</button> <button class="btn lnk d" data-act="collDel" data-id="${c.id}">Sil</button>`}],list,
  mini?null:['Toplam','','','','','',usd(sum(list,c=>sgn(c)*num(c.usd))),'','','','','']);
}
V.coll=()=>{
 const list=DB.collections.filter(c=>!ST.orgId||c.orgId===ST.orgId).sort((a,b)=>b.date.localeCompare(a.date));
 return`<div class="toolbar"><button class="btn" data-act="collNew">+ Yeni tahsilat</button><button class="btn red" data-act="collGroup">Aile / grup toplu ödeme</button><button class="btn ghost" data-act="iwOpen" data-id="coll">Excel'den Tahsilat Aktar</button>${orgFilterSel()}</div>
 <div class="hint" style="margin-bottom:8px">Geçmiş tahsilatların işlem kuru kayıt anında sabitlenir; güncel kur değiştiğinde değişmez.</div>${collTable(list)}`;
};
function collFields(){return[
 {k:'date',label:'Tahsilat tarihi',type:'date',req:1},{k:'orgId',label:'Organizasyon',type:'select',options:()=>orgOpts(),req:1},
 {k:'paxId',label:'Yolcu',type:'select',options:()=>[['','— Yolcu seçiniz —']],req:1},{k:'type',label:'İşlem türü',type:'select',options:COLL_TYPES},
 {k:'amount',label:'Ödeme tutarı',type:'number',req:1},{k:'cur',label:'Para birimi',type:'select',options:CUR},
 {k:'rate',label:'İşlem kuru (1 USD =)',type:'number',rate:1,req:1},{k:'usdv',label:'USD karşılığı',type:'number',ro:1},
 {k:'method',label:'Ödeme yöntemi',type:'select',options:PAY_METHODS},{k:'accountId',label:'Kasa / banka hesabı',type:'select',options:()=>accOpts('USD'),req:1},
 {k:'receipt',label:'Dekont / makbuz no'},{k:'note',label:'Açıklama',wide:1}]}
const paxOpts=orgId=>[['','— Yolcu seçiniz —'],...DB.passengers.filter(p=>p.orgId===orgId).map(p=>{const k=paxCalc(p);return[p.id,`${p.name}${p.group?' ('+p.group+')':''} – kalan ${money(k.bal,k.cur)}`]})];
ACT.collNew=(paxId)=>{const p=paxId&&byId('passengers',paxId);const orgId=p?p.orgId:ST.orgId;collForm({date:today(),orgId,paxId:p?p.id:'',type:'tahsilat',cur:p?p.cur:'USD',rate:p?rate(p.cur):1,method:'Nakit'})};
ACT.collEdit=id=>collForm(byId('collections',id));
function collForm(c){
 const isNew=!c.id;
 const ovl=formModal(isNew?'Yeni tahsilat':'Tahsilatı düzenle',collFields(),{...c,usdv:c.usd},(f,mo)=>{
  if(needCorr(f.orgId)){closedGuard(f.orgId,'Tahsilat',()=>toast('Gerekçe kaydedildi; Kaydet\'e tekrar basın.'));return false}
  f.amount=num(f.amount);if(!(f.amount>0)){toast('Tutar sıfırdan büyük olmalıdır.',true);return false}
  f.usd=toUSD(f.amount,f.rate);delete f.usdv;
  const acc=byId('accounts',f.accountId);if(acc&&acc.cur!==f.cur){toast('Hesap para birimi işlem para birimiyle aynı olmalıdır.',true);return false}
  const dup=DB.collections.find(x=>x.id!==c.id&&x.paxId===f.paxId&&x.date===f.date&&Math.abs(num(x.amount)-f.amount)<0.005&&x.cur===f.cur);
  const dupR=f.receipt&&DB.collections.find(x=>x.id!==c.id&&x.receipt&&x.receipt===f.receipt);
  const doSave=()=>{if(isNew)DB.collections.push({id:uid(),...f});else Object.assign(c,f);closeModal(mo);save();render();toast('Tahsilat kaydedildi.')};
  if(dup||dupR){confirmBox(`${dup?'Aynı yolcu için aynı tarih ve tutarda bir tahsilat zaten var.':''}${dupR?`\n"${f.receipt}" dekont numarası daha önce kullanılmış.`:''}\n\nMükerrer kayıt olabilir. Yine de kaydedilsin mi?`,doSave,'Kaydet');return false}
  const p=byId('passengers',f.paxId);
  if(p&&f.type!=='iade'){const k=paxCalc(p);const add=f.cur===p.cur?f.amount:f.usd*k.r;const prevAdd=!isNew&&c.paxId===p.id?(c.cur===p.cur?num(c.amount):num(c.usd)*k.r)*sgn(c):0;
   if(k.bal+prevAdd-add<-0.01){confirmBox(`Bu tahsilat yolcunun kalan borcunu ${money(add-(k.bal+prevAdd),p.cur)} aşıyor (fazla ödeme). Kaydedilsin mi?`,doSave,'Kaydet');return false}}
  doSave();return false;
 },{onInput:(r,f,k)=>{
  if(k==='orgId'||k===null)setSelect(r,'paxId',paxOpts(f.orgId));
  if(k===null&&c.paxId)setVal(r,'paxId',c.paxId);
  if(k==='paxId'){const p=byId('passengers',f.paxId);if(p&&isNew){setVal(r,'cur',p.cur);setVal(r,'rate',rate(p.cur));f.cur=p.cur;f.rate=rate(p.cur)}}
  if(k==='cur'){setVal(r,'rate',rate(f.cur));f.rate=rate(f.cur)}
  if(k===null||k==='cur'||k==='paxId'){setSelect(r,'accountId',accOpts(f.cur));if(k===null&&c.accountId)setVal(r,'accountId',c.accountId);const s=$('[data-k="accountId"]',r);if(!s.value&&s.options.length===2)s.selectedIndex=1}
  if(k==='method'){const s=$('[data-k="accountId"]',r);const want=f.method==='Nakit'?'kasa':'banka';const a=DB.accounts.find(a=>a.cur===f.cur&&a.type===want);if(a)s.value=a.id}
  const u=toUSD(f.amount,f.rate);setVal(r,'usdv',u.toFixed(2));
  const p=byId('passengers',$('[data-k="paxId"]',r).value);
  $('#mPrev',r).innerHTML=p?(()=>{const kk=paxCalc(p);return`${esc(p.name)} · Net satış: <b>${money(kk.net,kk.cur)}</b> · Tahsil edilen: ${money(kk.collCur,kk.cur)} · Kalan: <b class="${kk.bal>0?'neg':''}">${money(kk.bal,kk.cur)}</b>${kk.bal>0.004?` <a class="btn lnk" data-fillbal="${(f.cur===kk.cur?kk.bal:kk.balUSD*num(f.rate||rate(f.cur))).toFixed(2)}">kalanı yaz (${f.cur})</a>`:''}`})():'Yolcu seçiniz.';
 }});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-fillbal]');if(!b)return;const o=b.closest('.ovl');const i=o&&o.querySelector('[data-k="amount"]');if(i){i.value=b.dataset.fillbal;i.dispatchEvent(new Event('input',{bubbles:true}))}});
ACT.collDel=id=>confirmBox('Tahsilat kaydı silinsin mi? Yolcu borcu ve kasa bakiyesi yeniden hesaplanacak.',()=>{DB.collections=DB.collections.filter(c=>c.id!==id);save();render()},'Sil');
ACT.collGroup=()=>{
 const fields=[{k:'orgId',label:'Organizasyon',type:'select',options:()=>orgOpts(),req:1},{k:'group',label:'Aile / grup',type:'select',options:[['','— Seçiniz —']],req:1},
  {k:'date',label:'Tarih',type:'date',req:1},{k:'amount',label:'Toplam ödeme',type:'number',req:1},{k:'cur',label:'Para birimi',type:'select',options:CUR},{k:'rate',label:'İşlem kuru (1 USD =)',type:'number',rate:1},
  {k:'method',label:'Yöntem',type:'select',options:PAY_METHODS},{k:'accountId',label:'Hesap',type:'select',options:()=>accOpts('USD'),req:1},{k:'receipt',label:'Dekont no'},{k:'note',label:'Açıklama'},
  {k:'dist',label:'',type:'html'}];
 let members=[];
 const ovl=formModal('Aile / grup toplu ödeme',fields,{orgId:ST.orgId,date:today(),cur:'USD',rate:1,method:'Nakit'},f=>{
  if(needCorr(f.orgId)){closedGuard(f.orgId,'Aile toplu ödemesi',()=>toast('Gerekçe kaydedildi; Kaydet\'e tekrar basın.'));return false}
  const ins=$$('[data-dist]',ovl);const amts=ins.map(i=>Math.max(0,num(i.value)));
  if(!members.length){toast('Grupta yolcu yok.',true);return false}
  if(Math.abs(sum(amts,x=>x)-num(f.amount))>0.01){toast('Dağıtılan tutarların toplamı ödeme tutarına eşit olmalıdır.',true);return false}
  const acc=byId('accounts',f.accountId);if(acc&&acc.cur!==f.cur){toast('Hesap para birimi uyuşmuyor.',true);return false}
  const gp=uid();members.forEach((p,i)=>{if(amts[i]>0)DB.collections.push({id:uid(),date:f.date,orgId:f.orgId,paxId:p.id,type:'tahsilat',amount:amts[i],cur:f.cur,rate:f.rate,usd:toUSD(amts[i],f.rate),method:f.method,accountId:f.accountId,receipt:f.receipt,note:(f.note?f.note+' – ':'')+'Toplu ödeme: '+f.group,groupPay:gp})});
  toast('Toplu ödeme yolculara dağıtıldı.');
 },{wide:1,onInput:(r,f,k)=>{
  if(k==='orgId'||k===null){setSelect(r,'group',[['','— Seçiniz —'],...groupList(f.orgId)]);f.group=$('[data-k="group"]',r).value}
  if(k==='cur'){setVal(r,'rate',rate(f.cur));f.rate=rate(f.cur)}
  if(k===null||k==='cur'){setSelect(r,'accountId',accOpts(f.cur));const s=$('[data-k="accountId"]',r);if(!s.value&&s.options.length>1)s.selectedIndex=1}
  if(k&&k.startsWith&&k==='dist')return;
  if(['orgId','group','amount','cur','rate',null].includes(k)){
   members=DB.passengers.filter(p=>p.orgId===f.orgId&&p.group&&p.group===f.group);
   const totUSD=toUSD(f.amount,f.rate);const debts=members.map(p=>Math.max(0,paxCalc(p).balUSD));const D=sum(debts,x=>x);
   let left=num(f.amount);const amts=members.map((p,i)=>{let a=D>0?Math.min(debts[i],totUSD*debts[i]/D)*num(f.rate):div(num(f.amount),members.length);a=Math.round(a*100)/100;return a});
   if(members.length){const diff=Math.round((left-sum(amts,x=>x))*100)/100;amts[0]=Math.round((amts[0]+diff)*100)/100}
   $('#f_dist',r).innerHTML=members.length?`<b>Dağıtım</b> (kalan borç oranında, düzenlenebilir)<div class="tw" style="margin-top:6px"><table class="t"><thead><tr><th>Yolcu</th><th class="n">Kalan borç</th><th class="n">Dağıtılan (${f.cur})</th></tr></thead><tbody>${members.map((p,i)=>{const kk=paxCalc(p);return`<tr><td>${esc(p.name)}</td><td class="n">${money(kk.bal,kk.cur)}</td><td><input data-dist value="${amts[i].toFixed(2)}" type="number" min="0" step="any"></td></tr>`}).join('')}</tbody></table></div>`:'<span class="mut">Grup seçiniz (yolcu kayıtlarında "Aile / grup" alanı aynı olan yolcular).</span>';
  }
  const ins=$$('[data-dist]',r);const s=sum(ins,i=>num(i.value));
  $('#mPrev',r).innerHTML=`USD karşılığı: <b>${usd(toUSD(f.amount,f.rate))}</b> · Dağıtılan: <b class="${Math.abs(s-num(f.amount))>0.01?'neg':'pos'}">${money(s,f.cur)}</b> / ${money(num(f.amount),f.cur)}`;
 }});
};

/* ---------- V1.1: Organizasyon yolcu sayıları, oteller ve analiz kartları ---------- */
function countsCard(o,pl){const c=pl.cnt;const rows=[['Toplam yolcu','total'],['Ücretli yolcu','paid'],['Ücretsiz yolcu','free'],['Yetişkin','ad'],['Çocuk','ch'],['Bebek','inf'],['Personel','staff'],['İptal edilen','cancel']];
 return`<div class="card"><div class="row sp"><h3>Yolcu sayıları – planlanan / gerçekleşen</h3><span class="hint">Hesaplarda kullanılan: <b>${c.src}</b></span></div><div class="tw"><table class="t"><thead><tr><th></th>${rows.map(r=>`<th class="n">${r[0]}</th>`).join('')}</tr></thead><tbody>
 <tr><td>Planlanan</td>${rows.map(r=>`<td class="n">${r[1]==='cancel'?'—':c.plan[r[1]]}</td>`).join('')}</tr>
 <tr><td><b>Gerçekleşen (kayıtlı)</b></td>${rows.map(r=>{const d=c.act[r[1]]-(r[1]==='cancel'?0:c.plan[r[1]]);return`<td class="n"><b>${c.act[r[1]]}</b>${r[1]!=='cancel'&&c.has&&d?` <span class="${d>0?'pos':'neg'}">(${d>0?'+':''}${d})</span>`:''}</td>`}).join('')}</tr></tbody></table></div>
 ${c.has&&costSyncList(o).length?`<div class="alert w" style="margin-top:10px">Yolcu sayısı değişti: ${costSyncList(o).length} kesinleşmemiş tahmini maliyet satırının adedi güncellenebilir. <button class="btn sm" data-act="costSync" data-id="${o.id}">İncele ve güncelle</button></div>`:''}</div>`}
function hotelStaysCard(o,pl){const ls=pl.costs.filter(x=>isHotelLine(x.c)&&num(x.c.qty)>0);if(!ls.length)return'';
 return`<div class="card"><h3>Otel konaklamaları</h3>${tbl([{h:'Şehir',f:x=>x.c.cat==='C'?'Mekke':'Medine'},{h:'Otel',f:x=>esc(x.c.hotel||(x.c.cat==='C'?o.mkHotel:o.mdHotel)||'—')},{h:'Giriş – çıkış',f:x=>x.c.checkIn?fdate(x.c.checkIn)+' – '+fdate(x.c.checkOut):'—'},{h:'Gece',n:1,f:x=>x.k.days},{h:'Oda tipi',f:x=>capOf(x.c)?(x.c.cap==='x'||x.c.per==='hx'?'İlave yatak':ROOM_TYPES[capOf(x.c)-1]):esc(x.c.name)},{h:'Oda',n:1,f:x=>num(x.c.qty)},
  {h:'Gecelik oda',n:1,f:x=>money(num(x.c.unit)||num(x.c.est),x.c.cur)+(num(x.c.unit)?'':' <span class="hint">tah.</span>')},{h:'Kur',n:1,f:x=>fmt(x.k.r,4)},{h:'Toplam',n:1,f:x=>money(x.k.act||x.k.est,x.k.cur)},{h:'USD',n:1,f:x=>usd(x.k.actUSD||x.k.estUSD)},{h:'Kesin',f:x=>x.c.locked?'<span class="badge g">Kesin</span>':''}],ls,['Toplam','','','','','','','','',usd(sum(ls,x=>x.k.actUSD||x.k.estUSD)),''])}<p class="hint">Oda fiyatları oda başı ve gecelik hesaplanır. Aynı otelin farklı tarihli fiyatları ayrı satır olarak tutulur. Ekleme/düzenleme: Maliyetler → "+ Otel konaklaması".</p></div>`}
function analysisCard(o,pl){const a=orgAnalysis(o,pl);
 return`<div class="card"><h3>Maliyet ve kârlılık analizi (USD)</h3><div class="kpis">
 ${kpi('Ücretsiz yolcu maliyeti',usd(a.freeCost),`${pl.cnt.use.free} kişi × ${usd(a.perHead)}`)}
 ${kpi('Personel maliyeti',usd(a.staffCost),`${pl.cnt.use.staff} kişi × ${usd(a.perHead)} + personel giderleri ${usd(a.staffWage)}`)}
 ${kpi('Boş yatak maliyeti',usd(a.emptyCost),a.cities.map(c=>`${c.city}: ${c.empty} yatak-gece`).join(' · ')+(a.hotelEst?' (tahmini fiyatla)':''),'',true)}
 ${kpi('Kullanılmayan oda maliyeti',usd(a.unusedCost),a.unused.length?a.unused.map(x=>`${esc(x.name)}: ${x.rooms} oda`).join(' · '):'Kullanılan oda sayısı girilmemiş','',true)}
 ${kpi('İptal kaynaklı maliyet',usd(a.cancelCost),`${a.cancelCount} iptal yolcu`,'',true)}
 ${kpi('İptal kesintileri (gelir)',usd(a.cancelFee),`İadeler: ${usd(a.refunds)}`)}
 ${kpi('Kur farkı',usd(a.fx),'Tahsilat ve ödemelerde',cls(a.fx))}</div>
 ${a.rooms.length?`<h3>Oda tipi bazında kârlılık</h3>${tbl([{h:'Oda tipi',f:x=>x.rt},{h:'Kişi',n:1,f:x=>x.count},{h:'Ücretli',n:1,f:x=>x.paid},{h:'Satış',n:1,f:x=>usd(x.sales)},{h:'Otel payı',n:1,f:x=>usd(x.hotel)},{h:'Toplam maliyet',n:1,f:x=>usd(x.cost)},{h:'Kâr',n:1,f:x=>`<span class="${cls(x.profit)}">${usd(x.profit)}</span>`},{h:'Marj',n:1,f:x=>pct(x.margin)}],a.rooms)}`:''}
 <div class="alert i" style="margin-top:10px"><b>Ortak giderlerin dağıtım yöntemi:</b> Personel giderleri (H) hariç gerçekleşen maliyet, ${a.heads} kişiye (yolcu + personel, ${pl.cnt.src}) eşit bölünür: kişi başı ${usd(a.perHead)}. Ücretsiz yolcu ve personel maliyeti bu tutarla hesaplanır.
 Boş yatak: satın alınan yatak-gece (oda × kapasite × gece) − ihtiyaç (yetişkin + çocuk + personel × şehir gecesi); yatak-gece maliyeti × boş yatak-gece. Oda tipi kârlılığında otel maliyeti ilgili kapasitedeki otel satırlarından (ücretli yatak payı kadar), diğer giderler kişi başı eşit dağıtılır. Gerçekleşen maliyet girilmemiş otel satırlarında tahmini maliyet kullanılır ve "tahmini" olarak belirtilir.</div></div>`}

/* ---------- V1.3: güvenli yeniden açma, organizasyon formunda otel önerileri, toplu yolcu düzenleme ---------- */
ACT.orgReopen=id=>{const o=byId('orgs',id);if(o.status!=='Kapatıldı')return;confirmBox('Organizasyon yeniden açılsın mı? (Durum "Tamamlandı" yapılır; kayıtlar değişmez.)',()=>{o.status='Tamamlandı';o.reopened=today();save();render();toast('Organizasyon yeniden açıldı.')},'Yeniden aç')};
{const _of=orgForm;orgForm=function(o){_of(o);const ovl=[...document.querySelectorAll('.ovl')].pop();if(!ovl)return;['Mekke','Medine'].forEach((c,i)=>{const dl=document.createElement('datalist');dl.id='dl'+c;dl.innerHTML=[...new Set(DB.hotels.filter(h=>h.city===c).map(h=>h.name))].map(n=>`<option value="${esc(n)}">`).join('');ovl.appendChild(dl);const inp=ovl.querySelector(`[data-k="${i?'mdHotel':'mkHotel'}"]`);if(inp)inp.setAttribute('list','dl'+c)})}}
ACT.paxBulk=()=>{const f=ST.q.toLocaleLowerCase('tr');const list=DB.passengers.filter(p=>(!ST.orgId||p.orgId===ST.orgId)&&(!f||(p.name+' '+(p.phone||'')+' '+(p.group||'')+' '+(p.no||'')+' '+(p.tc||'')).toLocaleLowerCase('tr').includes(f)));
 if(!list.length){toast('Listede yolcu yok. Önce organizasyon seçin veya aramayı temizleyin.',true);return}
 const K=v=>`<option value="">— değiştirme —</option>`+v;
 const m=openModal(`Toplu düzenle – ${list.length} yolcu`,`<p class="hint">Yalnız seçtiğiniz alanlar, işaretli yolculara uygulanır. Boş bırakılan alanlar değişmez. Tahsilat ve geçmiş kurlar etkilenmez.</p>
 <div class="fg"><label class="fld"><span>Oda tipi</span><select id="bRoom">${K(optsHtml(ROOM_TYPES,''))}</select></label><label class="fld"><span>Yolcu türü</span><select id="bType">${K(optsHtml(PAX_TYPES,''))}</select></label><label class="fld"><span>Yaş grubu</span><select id="bAge">${K(optsHtml(AGE,''))}</select></label>
 <label class="fld"><span>Satış fiyatı</span><input id="bPrice" type="number" min="0" step="any" placeholder="değiştirme"></label><label class="fld"><span>Para birimi</span><select id="bCur">${K(optsHtml(CUR,''))}</select></label><label class="fld"><span>Satış kuru (1 USD =)</span><input id="bRate" type="number" min="0" step="any" placeholder="döviz seçilirse güncel kur"></label><label class="fld"><span>Aile / grup</span><input id="bGroup" placeholder="değiştirme"></label></div>
 <div class="row" style="margin:10px 0 6px"><label class="fld chk"><input type="checkbox" id="bAll" checked> Tümünü seç</label></div>
 <div class="tw" style="max-height:40vh;overflow:auto"><table class="t"><thead><tr><th></th><th>Yolcu</th><th>Oda</th><th>Tür</th><th class="n">Fiyat</th><th>Aile / grup</th></tr></thead><tbody>${list.map(p=>`<tr><td><input type="checkbox" data-bp="${p.id}" checked></td><td>${esc(p.name)} <span class="hint">${esc(p.no||'')}</span></td><td>${esc(p.room||'')}</td><td>${lab(PAX_TYPES,p.type)}</td><td class="n">${money(num(p.price),p.cur)}</td><td>${esc(p.group||'')}</td></tr>`).join('')}</tbody></table></div>`,
 [{t:'Seçilenlere uygula',fn:mm=>{const ids=$$('[data-bp]',mm).filter(c=>c.checked).map(c=>c.dataset.bp);if(!ids.length){toast('Yolcu seçilmedi.',true);return}
  const co=[...new Set(ids.map(id=>byId('passengers',id).orgId))].find(o=>needCorr(o));if(co){closedGuard(co,'Toplu yolcu düzenleme',()=>toast('Gerekçe kaydedildi; tekrar uygulayın.'));return}
  const room=$('#bRoom',mm).value,type=$('#bType',mm).value,age=$('#bAge',mm).value,pr=$('#bPrice',mm).value,cur=$('#bCur',mm).value,rt=$('#bRate',mm).value,grp=$('#bGroup',mm).value.trim();
  if(pr!==''&&num(pr)<0){toast('Negatif fiyat girilemez.',true);return}if(rt!==''&&!(num(rt)>0)){toast('Kur sıfırdan büyük olmalıdır.',true);return}
  if(!room&&!type&&!age&&pr===''&&!cur&&!grp){toast('Değiştirilecek alan seçilmedi.',true);return}
  ids.forEach(id=>{const p=byId('passengers',id);if(room)p.room=room;if(type)p.type=type;if(age)p.age=age;if(pr!=='')p.price=num(pr);if(cur){p.cur=cur;p.rate=num(rt)||rate(cur)}else if(rt!=='')p.rate=num(rt);if(grp)p.group=grp});
  save();closeModal(mm);render();toast(`${ids.length} yolcu güncellendi.`)}}],true);
 $('#bAll',m).onchange=e=>$$('[data-bp]',m).forEach(c=>c.checked=e.target.checked)};

/* =========================================================
   Görünümler – Bölüm 2: Maliyetler, firmalar, kasa, fiyat bankaları
   ========================================================= */
/* ---------- 05 Maliyetler (satır içi düzenlenebilir tablo) ---------- */
V.costs=()=>{
 if(!DB.orgs.length)return'<div class="alert i">Önce bir organizasyon oluşturun.</div><button class="btn" data-act="orgNew">+ Yeni organizasyon</button>';
 if(!ST.orgId||!byId('orgs',ST.orgId))ST.orgId=DB.orgs[0].id;
 const o=byId('orgs',ST.orgId);
 const lines=DB.costs.filter(c=>c.orgId===o.id);
 const vopts=vendorOpts('—');
 let html=`<div class="toolbar">${orgFilterSel(false)}<label class="fld chk"><input type="checkbox" id="hz" ${ST.hideZero?'checked':''}> Kullanılmayan / gizli kalemleri sakla</label>
 <button class="btn ghost" data-act="costSync" data-id="${o.id}">Adetleri yolcu sayısına göre güncelle</button><button class="btn ghost" data-act="costHotel">Otel fiyatlarını bankadan getir</button><button class="btn red" data-act="stayNew">+ Otel konaklaması</button><button class="btn" data-act="costAdd">+ Yeni maliyet kalemi</button><button class="btn ghost" data-act="iwOpen" data-id="cost">Excel'den Maliyet Aktar</button>${lines.length?'':'<button class="btn red" data-act="costTpl">Hazır kalemleri oluştur</button>'}</div>
 <div class="kpis" id="costSum"></div>
 <div class="hint" style="margin-bottom:8px">${(()=>{const c=orgCounts(o),u=c.use;return`Kişi sayıları (${c.src}): ${u.ad} yetişkin, ${u.ch} çocuk, ${u.inf} bebek, ${u.staff} personel. Kişi bazlı kalemlerde maliyete esas kişi = yolcu (${u.total}) + personel (${u.staff}) = <b>${u.total+u.staff}</b>.`})()} <b>Kesin</b> işaretli satırlar (satın alması kesinleşmiş) yolcu sayısı değişse de otomatik güncellenmez. Tahmini ve gerçek birim fiyat ayrı tutulur. Personel ayrıca eklenmez; böylece mükerrer hesaplanmaz. Firma ödemeleri maliyeti artırmaz, yalnızca kalan borcu düşürür.</div>
 <div class="tw"><table class="t" id="costT"><thead><tr><th>Gider adı</th><th>Hesaplama</th><th>Firma</th><th class="n">Adet</th><th class="n">Gün/gece</th><th class="n">Tahmini birim</th><th class="n">Gerçek birim</th><th>Döviz</th><th class="n">İşlem kuru</th><th class="n">Tahmini toplam</th><th class="n">Gerçek toplam</th><th class="n">Gerçek USD karşılığı</th><th class="n">Ödenen</th><th class="n">Kalan borç</th><th>Açıklama</th><th>Kesin</th><th></th></tr></thead><tbody>`;
 COST_TPL.map(x=>x[0]).forEach(cat=>{
  const ls=lines.filter(c=>c.cat===cat);
  ST.openCats=ST.openCats||{};const open=ST.openCats[o.id+cat];
  const vis=ls.filter(c=>!ST.hideZero||(!c.hidden&&(open||num(c.qty)||num(c.est)||num(c.unit)||costCalc(c).paidUSD)));
  if(!ls.length)return;
  html+=`<tr class="cat"><td colspan="17">${cat} – ${CAT_NAME[cat]} <span class="hint" data-catsum="${cat}"></span>${vis.length<ls.length?` <a class="btn lnk" data-act="costCat" data-id="${cat}">+ ${ls.length-vis.length} boş kalemi göster ve gir</a>`:open&&ST.hideZero?` <a class="btn lnk" data-act="costCat" data-id="${cat}">boş kalemleri gizle</a>`:''}</td></tr>`;
  vis.forEach(c=>{const t=CALC[c.calc]||CALC.diger;const pm=c.calc==='komisyon'&&c.pctMode;
   const stay=!!c.checkIn;
   html+=`<tr data-row="${c.id}"><td>${stay?`<b>${esc(c.name)}</b><div class="hint">${fdate(c.checkIn)} – ${fdate(c.checkOut)}${c.used!==undefined&&c.used!==''?` · kullanılan ${c.used} oda`:''}</div>`:`<input class="w" data-c="name" value="${esc(c.name)}">`}${demoTag(c)}</td>
   <td><select data-c="calc">${optsHtml(Object.entries(CALC).map(([k,v])=>[k,v.l]),c.calc)}</select>${c.calc==='komisyon'?`<label class="hint"><input type="checkbox" data-c="pctMode" ${pm?'checked':''}> % net satış</label>`:''}</td>
   <td><select data-c="vendorId">${optsHtml(vopts,c.vendorId)}</select></td>
   <td><input type="number" min="0" step="any" data-c="qty" value="${c.qty||''}" ${t.f===1||t.f==='k'?'disabled':''} placeholder="${t.q||''}"></td>
   <td><input type="number" min="0" step="any" data-c="days" value="${stay?daysBetween(c.checkIn,c.checkOut):(c.days||'')}" ${t.f!==3||stay?'disabled':''} placeholder="${t.d||''}"></td>
   <td><div class="amt"><input type="number" min="0" step="any" data-c="est" value="${c.est||''}" placeholder="${pm?'%':''}"><span class="curtag ${pm||c.cur==='USD'?'':'x'}" data-ct>${pm?'%':c.cur||'USD'}</span></div></td>
   <td><div class="amt"><input type="number" min="0" step="any" data-c="unit" value="${c.unit||''}" placeholder="${pm?'%':''}"><span class="curtag ${pm||c.cur==='USD'?'':'x'}" data-ct>${pm?'%':c.cur||'USD'}</span></div></td>
   <td><select data-c="cur" class="cursel ${c.cur!=='USD'&&!pm?'x':''}" ${pm?'disabled':''}>${optsHtml(CUR,c.cur)}</select></td>
   <td><input type="number" min="0" step="any" data-c="rate" value="${c.rate||''}" ${pm?'disabled':''}></td>
   <td class="n" data-o="est"></td><td class="n" data-o="act"></td><td class="n" data-o="usd"></td><td class="n" data-o="paid"></td><td class="n" data-o="rem"></td>
   <td><input data-c="note" value="${esc(c.note||'')}"></td>
   <td style="text-align:center"><input type="checkbox" data-c="locked" ${c.locked?'checked':''} title="Satın alma kesinleşti"></td>
   <td style="white-space:nowrap">${stay?`<button class="btn lnk" data-act="stayEdit" data-id="${c.id}">Düzenle</button>`:''}<button class="btn lnk" data-act="costHide" data-id="${c.id}">${c.hidden?'Göster':'Gizle'}</button><button class="btn lnk d" data-act="costDel" data-id="${c.id}">Sil</button></td></tr>`});
 });
 return html+'</tbody></table></div>';
};
function costRowOut(c){
 const tr=$(`tr[data-row="${c.id}"]`);if(!tr)return;const k=costCalc(c);
 $('[data-o="est"]',tr).innerHTML=money(k.est,k.cur)+(k.cur!=='USD'?`<div class="hint">≈ ${usd(k.estUSD)}</div>`:'');$('[data-o="act"]',tr).innerHTML=money(k.act,k.cur)+(k.cur!=='USD'?`<div class="hint">≈ ${usd(k.actUSD)}</div>`:'');
 $$('[data-ct]',tr).forEach(t=>{const pm=c.calc==='komisyon'&&c.pctMode;t.textContent=pm?'%':k.cur;t.classList.toggle('x',!pm&&k.cur!=='USD')});const cs=$('[data-c="cur"]',tr);if(cs)cs.classList.toggle('x',k.cur!=='USD');
 $('[data-o="usd"]',tr).textContent=usd(k.actUSD);$('[data-o="paid"]',tr).textContent=money(k.paidCur,k.cur);
 const rm=$('[data-o="rem"]',tr);rm.textContent=money(k.rem,k.cur);rm.className='n '+(k.rem>0.004?'neg':k.rem<-0.004?'pos':'');
}
function costSummary(){
 const o=byId('orgs',ST.orgId);if(!o||!$('#costSum'))return;const pl=orgPL(o);
 $('#costSum').innerHTML=kpi('Tahmini maliyet',usd(pl.est))+kpi('Gerçekleşen maliyet',pl.act>0?usd(pl.act):'Henüz gerçekleşmedi','','',true)+kpi('Fark (gerçekleşenlerde)',pl.doneCount?usd(pl.diffDone):'Henüz gerçekleşmedi',pl.doneCount?(pl.diffDone>0.004?'Aşım':'Tasarruf')+(pl.missing?` · ${pl.missing} kalem bekliyor`:''):'',pl.doneCount?(pl.diffDone>0.004?'neg':'pos'):'')+kpi('Ödenen',usd(sum(pl.costs,x=>x.k.paidUSD)))+kpi('Kalan firma borcu',usd(sum(pl.costs,x=>x.k.remUSD)))+kpi('Ücretli yolcu başı maliyet',usd(pl.perPaid),`Tahmini: ${usd(div(pl.est,num(o.paidPax)))}`);
 COST_TPL.forEach(([cat])=>{const el=$(`[data-catsum="${cat}"]`);if(el){const xs=pl.costs.filter(x=>x.c.cat===cat);el.textContent=`· Tahmini ${usd(sum(xs,x=>x.k.estUSD))} · Gerçek ${usd(sum(xs,x=>x.k.actUSD))}`}});
}
V.costs_after=()=>{
 const t=$('#costT');if(!t)return;
 DB.costs.filter(c=>c.orgId===ST.orgId).forEach(costRowOut);costSummary();
 $('#hz').onchange=e=>{ST.hideZero=e.target.checked;render()};
 const h=e=>{const el=e.target;const k=el.dataset.c;if(!k)return;const tr=el.closest('tr[data-row]');const c=byId('costs',tr.dataset.row);if(!c)return;
  if(el.type==='checkbox')c[k]=el.checked;else if(el.type==='number'){const n=num(el.value);if(n<0){el.value='';toast('Negatif değer girilemez.',true);c[k]=0}else c[k]=n;if(k==='rate'&&el.value!==''&&!(n>0)){toast('Kur sıfırdan büyük olmalıdır.',true)}}else c[k]=el.value;
  if(k==='cur'){c.rate=rate(c.cur);$('[data-c="rate"]',tr).value=c.rate}
  if(k==='rate'&&!(num(c.rate)>0))c.rate=rate(c.cur);
  save();if((k==='calc'||k==='pctMode')&&e.type==='change'){render();return}
  costRowOut(c);costSummary();};
 t.addEventListener('input',h);t.addEventListener('change',h);
};
ACT.costTpl=()=>{addTemplateCosts(ST.orgId);save();render()};
ACT.costHide=id=>{const c=byId('costs',id);c.hidden=!c.hidden;save();render()};
ACT.costDel=id=>{const c=byId('costs',id);const n=DB.payments.filter(p=>p.costId===id).length;
 confirmBox(`"${c.name}" maliyet satırı silinsin mi?${n?`\nBu satıra bağlı ${n} ödeme kaydı firmanın genel (avans) ödemesi olarak kalacak.`:''}`,()=>{DB.payments.forEach(p=>{if(p.costId===id)p.costId=''});DB.costs=DB.costs.filter(x=>x.id!==id);save();render()},'Sil')};
ACT.costAdd=()=>{
 formModal('Yeni maliyet kalemi',[{k:'cat',label:'Gider kategorisi',type:'select',options:COST_TPL.map(c=>[c[0],c[0]+' – '+c[1]])},{k:'name',label:'Gider adı',req:1},{k:'calc',label:'Hesaplama tipi',type:'select',options:Object.entries(CALC).map(([k,v])=>[k,v.l])},{k:'vendorId',label:'Firma',type:'select',options:()=>vendorOpts('—')},{k:'cur',label:'Döviz',type:'select',options:CUR}],{cat:'K',calc:'diger',cur:'USD'},(f,mo)=>{
  const dup=DB.costs.find(c=>c.orgId===ST.orgId&&c.cat===f.cat&&c.name.toLocaleLowerCase('tr')===f.name.toLocaleLowerCase('tr'));
  const add=()=>{closeModal(mo);DB.costs.push({id:uid(),orgId:ST.orgId,...f,qty:0,days:0,est:0,unit:0,rate:rate(f.cur),pctMode:f.calc==='komisyon',note:'',hidden:false});ST.hideZero=false;save();render()};
  if(dup){confirmBox(`"${f.name}" bu kategoride zaten var. Mükerrer maliyet oluşabilir. Yine de eklensin mi?`,add,'Ekle');return false}
  add();return false;
 });
};
ACT.costFill=()=>{
 const o=byId('orgs',ST.orgId);const pax=num(o.paidPax)+num(o.freePax),all=pax+num(o.staff),days=Math.max(1,daysBetween(o.dep,o.ret));
 let n=0;
 DB.costs.filter(c=>c.orgId===o.id).forEach(c=>{
  const t=CALC[c.calc]||{};
  if(t.f===3&&c.cat==='C'&&!num(c.days)){c.days=num(o.mkN);n++}
  if(t.f===3&&c.cat==='D'&&!num(c.days)){c.days=num(o.mdN);n++}
  if(num(c.qty))return;
  if(c.per==='all'){c.qty=all;n++}else if(c.per==='pax'){c.qty=pax;n++}
  else if(c.per==='mk'){c.qty=all;if(!num(c.days))c.days=num(o.mkN);n++}else if(c.per==='md'){c.qty=all;if(!num(c.days))c.days=num(o.mdN);n++}
  else if(c.per==='staffdays'&&num(o.staff)){c.qty=num(o.staff);if(!num(c.days))c.days=days;n++}
 });
 save();render();toast(n?`${n} alan dolduruldu (yalnızca boş alanlar).`:'Doldurulacak boş alan bulunamadı.');
};
ACT.costHotel=()=>{
 const o=byId('orgs',ST.orgId);let n=0;const miss=[];
 [['C','Mekke',o.mkHotel,o.mkN],['D','Medine',o.mdHotel,o.mdN]].forEach(([cat,city,name,nights])=>{
  if(!name){miss.push(city+' oteli seçilmemiş');return}
  const cand=DB.hotels.filter(h=>h.city===city&&h.name===name);
  const h=cand.find(h=>(!h.start||!o.dep||h.start<=o.dep)&&(!h.end||!o.dep||h.end>=o.dep))||cand[0];
  if(!h){miss.push(name+' fiyat bankasında yok');return}
  if(hotelExpired(h))miss.push(`${name} fiyatının süresi dolmuş (${fdate(h.end)})`);
  DB.costs.filter(c=>c.orgId===o.id&&c.cat===cat&&c.per&&c.per.startsWith('h')&&!c.locked).forEach(c=>{const key=c.per==='hx'?'px':'p'+c.per.slice(1);const p=num(h[key]);if(p>0){c.est=p;c.cur=h.cur;c.rate=rate(h.cur);if(!num(c.days))c.days=num(nights);n++}});
 });
 save();render();toast(`${n} otel satırına gecelik fiyat (tahmini) getirildi.${miss.length?' Uyarı: '+miss.join('; '):''}`,miss.length>0);
};

/* ---------- 06 Firma ödemeleri ---------- */
V.vend=()=>{
 const tab=ST.tab==='pay'?'pay':'ven';
 let h=`<div class="tabs"><a class="${tab==='ven'?'on':''}" data-act="tab" data-id="ven">Firma kartları</a><a class="${tab==='pay'?'on':''}" data-act="tab" data-id="pay">Ödemeler</a></div>
 <div class="toolbar"><button class="btn" data-act="venNew">+ Yeni firma</button><button class="btn red" data-act="payNew">+ Firma ödemesi</button><button class="btn ghost" data-act="iwOpen" data-id="pay">Excel'den Ödeme Aktar</button>${tab==='pay'?orgFilterSel():''}</div>`;
 if(tab==='ven'){const rows=DB.vendors.map(v=>({v,k:vendorCalc(v)}));
  h+=tbl([{h:'Firma',f:x=>`<b>${esc(x.v.name)}</b>${demoTag(x.v)}`},{h:'Ülke',f:x=>esc(x.v.country||'')},{h:'Hizmet türü',f:x=>esc(x.v.service||'')},{h:'İletişim',f:x=>esc(x.v.contact||'')},
   {h:'Toplam borç',n:1,f:x=>usd(x.k.debt)},{h:'Yapılan ödeme',n:1,f:x=>usd(x.k.paid)},{h:'Kalan borç',n:1,f:x=>x.k.rem<-0.004?`<span class="badge g">Avans ${usd(-x.k.rem)}</span>`:`<span class="${x.k.rem>0.004?'neg':''}">${usd(x.k.rem)}</span>`},
   {h:'',f:x=>`<button class="btn sm" data-act="payNew" data-id="${x.v.id}">Ödeme</button> <button class="btn lnk" data-act="venHist" data-id="${x.v.id}">Geçmiş</button> <button class="btn lnk" data-act="venEdit" data-id="${x.v.id}">Düzenle</button> <button class="btn lnk d" data-act="venDel" data-id="${x.v.id}">Sil</button>`}],rows,
   ['Toplam','','','',usd(sum(rows,x=>x.k.debt)),usd(sum(rows,x=>x.k.paid)),usd(sum(rows,x=>x.k.rem)),'']);}
 else h+=payTable(DB.payments.filter(p=>!ST.orgId||p.orgId===ST.orgId).sort((a,b)=>b.date.localeCompare(a.date)));
 return h;
};
ACT.tab=id=>{ST.tab=id;render()};
function payTable(list){return tbl([{h:'Tarih',f:p=>fdate(p.date)},{h:'Firma',f:p=>esc(vendorName(p.vendorId))+demoTag(p)},{h:'Organizasyon',f:p=>esc(byId('orgs',p.orgId)?.code||'—')},{h:'Maliyet kaydı',f:p=>{const c=byId('costs',p.costId);return c?esc(c.cat+' · '+c.name):'<span class="badge y">Avans / genel</span>'}},
 {h:'Tutar',n:1,f:p=>money(p.amount,p.cur)},{h:'Kur',n:1,f:p=>fmt(p.rate,4)},{h:'USD',n:1,f:p=>usd(p.usd)},{h:'Hesap',f:p=>esc(accName(p.accountId))},{h:'Açıklama',f:p=>esc(p.note||'')},
 {h:'',f:p=>`<button class="btn lnk" data-act="payEdit" data-id="${p.id}">Düzenle</button> <button class="btn lnk d" data-act="payDel" data-id="${p.id}">Sil</button>`}],list,['Toplam','','','','','',usd(sum(list,p=>num(p.usd))),'','',''])}
const venFields=[{k:'name',label:'Firma adı',req:1},{k:'country',label:'Ülke',type:'select',options:['Türkiye','Suudi Arabistan','Diğer']},{k:'service',label:'Hizmet türü',type:'select',options:['Havayolu','Otel','Transfer','Vize','Yemek','Rehberlik','Malzeme','Diğer']},{k:'contact',label:'İletişim bilgileri'},{k:'notes',label:'Açıklama',type:'textarea',wide:1}];
ACT.venNew=()=>formModal('Yeni firma',venFields,{},f=>{if(DB.vendors.some(v=>v.name.toLocaleLowerCase('tr')===f.name.toLocaleLowerCase('tr'))){toast('Bu firma zaten kayıtlı.',true);return false}DB.vendors.push({id:uid(),...f})});
ACT.venEdit=id=>{const v=byId('vendors',id);formModal('Firma düzenle',venFields,v,f=>{Object.assign(v,f)})};
ACT.venDel=id=>{const n=DB.payments.filter(p=>p.vendorId===id).length+DB.costs.filter(c=>c.vendorId===id).length;if(n){toast('Bu firmaya bağlı maliyet veya ödeme kayıtları var; önce onları kaldırın.',true);return}confirmBox('Firma silinsin mi?',()=>{DB.vendors=DB.vendors.filter(v=>v.id!==id);save();render()},'Sil')};
ACT.venHist=id=>{const v=byId('vendors',id),k=vendorCalc(v);
 openModal('Firma hesap özeti – '+esc(v.name),`<div class="kpis">${kpi('Toplam borç',usd(k.debt))}${kpi('Yapılan ödeme',usd(k.paid))}${kpi('Kalan',usd(k.rem),'',k.rem>0.004?'neg':'pos')}</div><h3>Maliyet kayıtları</h3>${tbl([{h:'Organizasyon',f:x=>esc(byId('orgs',x.c.orgId)?.code||'')},{h:'Kalem',f:x=>esc(x.c.cat+' · '+x.c.name)},{h:'Tutar',n:1,f:x=>money(x.k.act,x.k.cur)},{h:'Ödenen',n:1,f:x=>money(x.k.paidCur,x.k.cur)},{h:'Kalan',n:1,f:x=>money(x.k.rem,x.k.cur)}],k.costs.filter(x=>x.k.act||x.k.paidCur))}<h3 style="margin-top:14px">Ödeme geçmişi</h3>${payTable(k.pays)}`,[],true)};
function payFields(){return[{k:'date',label:'Ödeme tarihi',type:'date',req:1},{k:'vendorId',label:'Firma',type:'select',options:()=>vendorOpts(),req:1},{k:'orgId',label:'Organizasyon',type:'select',options:()=>orgOpts('— Genel / avans —')},
 {k:'costId',label:'Maliyet kaydı',type:'select',options:[['','— Bağlantısız (avans) —']]},{k:'amount',label:'Tutar',type:'number',req:1},{k:'cur',label:'Para birimi',type:'select',options:CUR},
 {k:'rate',label:'İşlem kuru (1 USD =)',type:'number',rate:1,req:1},{k:'accountId',label:'Çıkış hesabı',type:'select',options:()=>accOpts('USD'),req:1},{k:'note',label:'Açıklama',wide:1}]}
const costOpts=(orgId,vendorId)=>[['','— Bağlantısız (avans) —'],...DB.costs.filter(c=>c.orgId===orgId&&(!vendorId||!c.vendorId||c.vendorId===vendorId)).map(c=>({c,k:costCalc(c)})).filter(x=>x.k.act>0||x.c.vendorId===vendorId).map(x=>[x.c.id,`${x.c.cat} · ${x.c.name} – kalan ${money(x.k.rem,x.k.cur)}`])];
ACT.payNew=vid=>payForm({date:today(),vendorId:vid&&byId('vendors',vid)?vid:'',orgId:ST.orgId,cur:'USD',rate:1});
ACT.payEdit=id=>payForm(byId('payments',id));
function payForm(p){
 const isNew=!p.id;
 formModal(isNew?'Firma ödemesi':'Ödemeyi düzenle',payFields(),p,(f,mo)=>{
  if(f.orgId&&needCorr(f.orgId)){closedGuard(f.orgId,'Firma ödemesi',()=>toast('Gerekçe kaydedildi; Kaydet\'e tekrar basın.'));return false}
  f.amount=num(f.amount);if(!(f.amount>0)){toast('Tutar sıfırdan büyük olmalıdır.',true);return false}
  const acc=byId('accounts',f.accountId);if(acc&&acc.cur!==f.cur){toast('Hesap para birimi uyuşmuyor.',true);return false}
  f.usd=toUSD(f.amount,f.rate);
  const c=f.costId&&byId('costs',f.costId);
  if(c&&!c.vendorId)c.vendorId=f.vendorId;
  const doSave=()=>{if(isNew)DB.payments.push({id:uid(),...f});else Object.assign(p,f);closeModal(mo);save();render();toast('Ödeme kaydedildi. (Maliyet tutarı değişmedi; yalnızca kalan borç azaldı.)')};
  const dup=DB.payments.find(x=>x.id!==p.id&&x.vendorId===f.vendorId&&x.date===f.date&&Math.abs(num(x.amount)-f.amount)<0.005&&(x.costId||'')===(f.costId||''));
  const msgs=[];if(dup)msgs.push('Aynı firmaya aynı tarih ve tutarda bir ödeme zaten var (mükerrer olabilir).');
  if(c){const k=costCalc(c);const prev=!isNew&&p.costId===c.id?(p.cur===k.cur?num(p.amount):num(p.usd)*k.r):0;const add=f.cur===k.cur?f.amount:f.usd*k.r;if(add>k.rem+prev+0.01)msgs.push(`Ödeme, maliyet kaydının kalan borcunu ${money(add-k.rem-prev,k.cur)} aşıyor. Fark firmaya avans/fazla ödeme olarak görünecek.`)}
  if(msgs.length){confirmBox(msgs.join('\n\n')+'\n\nKaydedilsin mi?',doSave,'Kaydet');return false}
  doSave();return false;
 },{onInput:(r,f,k)=>{
  if(k===null||k==='orgId'||k==='vendorId'){setSelect(r,'costId',costOpts(f.orgId,f.vendorId));if(k===null&&p.costId)setVal(r,'costId',p.costId)}
  if(k==='costId'){const c=byId('costs',f.costId);if(c){const cur=c.calc==='komisyon'&&c.pctMode?'USD':c.cur;setVal(r,'cur',cur);setVal(r,'rate',rate(cur));f.cur=cur;f.rate=rate(cur);const kk=costCalc(c);if(!num(f.amount)&&kk.rem>0)setVal(r,'amount',kk.rem.toFixed(2));f.amount=num($('[data-k="amount"]',r).value)}}
  if(k==='cur'){setVal(r,'rate',rate(f.cur));f.rate=rate(f.cur)}
  if(k===null||k==='cur'||k==='costId'){setSelect(r,'accountId',accOpts(f.cur));if(k===null&&p.accountId)setVal(r,'accountId',p.accountId);const s=$('[data-k="accountId"]',r);if(!s.value&&s.options.length>1)s.selectedIndex=1}
  const c=byId('costs',$('[data-k="costId"]',r).value);
  $('#mPrev',r).innerHTML=`USD karşılığı: <b>${usd(toUSD(f.amount,f.rate))}</b>${c?(()=>{const kk=costCalc(c);return` · Maliyet: ${money(kk.act,kk.cur)} · Ödenen: ${money(kk.paidCur,kk.cur)} · Kalan: <b>${money(kk.rem,kk.cur)}</b>`})():' · Bağlantısız ödeme firmaya avans olarak işlenir.'}`;
 }});
}
ACT.payDel=id=>confirmBox('Ödeme kaydı silinsin mi?',()=>{DB.payments=DB.payments.filter(p=>p.id!==id);save();render()},'Sil');

/* ---------- 07 Kasa ve banka ---------- */
V.acc=()=>{
 const sel=ST.accId||'';
 const mv=accMoves(sel);let bal=0;const rows=mv.map(m=>{bal+=m.in-m.out;return{...m,bal}});
 return`<div class="toolbar"><button class="btn" data-act="accNew">+ Yeni kasa / banka hesabı</button><button class="btn red" data-act="trNew">Transfer / döviz alım-satım</button></div>
 <div class="acc">${DB.accounts.map(a=>{const b=accBalance(a.id);return`<div class="kpi ${a.type==='banka'?'r':''}" style="cursor:pointer" data-act="accSel" data-id="${a.id}"><div class="l">${a.type==='banka'?'Banka':'Kasa'} · ${esc(a.name)}${demoTag(a)}</div><div class="v ${b<-0.004?'neg':''}">${money(b,a.cur)}</div><div class="s">≈ ${usd(toUSD(b,rate(a.cur)))} · <a class="btn lnk" data-act="accEdit" data-id="${a.id}">Düzenle</a></div></div>`}).join('')}</div>
 <div class="card"><div class="row sp"><h3>Hesap hareketleri ${sel?'– '+esc(accName(sel)):''}</h3><select id="accF" style="width:auto">${optsHtml([['','Tüm hesaplar'],...DB.accounts.map(a=>[a.id,a.name])],sel)}</select></div>
 <div class="hint" style="margin-bottom:8px">Hesaplar arası transferler ve döviz alım-satımı gelir veya gider sayılmaz.${!sel?' Tüm hesaplar görünümünde bakiye sütunu farklı dövizleri karıştırdığı için gösterilmez.':''}</div>
 ${tbl([{h:'Tarih',f:m=>fdate(m.date)},{h:'Hesap',f:m=>esc(accName(m.acc))},{h:'Tür',f:m=>`<span class="badge ${m.kind==='Transfer'?'y':m.out?'r':'g'}">${m.kind}</span>`},{h:'Açıklama',f:m=>esc(m.desc)},{h:'Giriş',n:1,f:m=>m.in?fmt(m.in):''},{h:'Çıkış',n:1,f:m=>m.out?fmt(m.out):''},...(sel?[{h:'Bakiye',n:1,f:m=>fmt(m.bal)}]:[])],rows.reverse())}
 ${DB.transfers.length?`<h3 style="margin-top:14px">Transfer kayıtları</h3>${tbl([{h:'Tarih',f:t=>fdate(t.date)},{h:'Çıkış',f:t=>`${esc(accName(t.fromId))} ${money(t.amountFrom,byId('accounts',t.fromId)?.cur||'')}`},{h:'Giriş',f:t=>`${esc(accName(t.toId))} ${money(t.amountTo,byId('accounts',t.toId)?.cur||'')}`},{h:'Açıklama',f:t=>esc(t.note||'')},{h:'',f:t=>`<button class="btn lnk d" data-act="trDel" data-id="${t.id}">Sil</button>`}],DB.transfers)}`:''}</div>`;
};
V.acc_after=()=>{$('#accF').onchange=e=>{ST.accId=e.target.value;render()}};
ACT.accSel=(id,el)=>{if(event&&event.target.closest('[data-act="accEdit"]'))return;ST.accId=id;render()};
const accFields=[{k:'name',label:'Hesap adı',req:1},{k:'type',label:'Tür',type:'select',options:[['kasa','Kasa'],['banka','Banka']]},{k:'cur',label:'Para birimi',type:'select',options:CUR},{k:'bank',label:'Banka adı'},{k:'iban',label:'IBAN'},{k:'opening',label:'Açılış bakiyesi',type:'number'},{k:'openingDate',label:'Açılış tarihi',type:'date'}];
ACT.accNew=()=>formModal('Yeni hesap',accFields,{type:'banka',cur:'TRY',openingDate:today()},f=>{DB.accounts.push({id:uid(),...f})});
ACT.accEdit=id=>{const a=byId('accounts',id);const used=DB.collections.some(c=>c.accountId===id)||DB.payments.some(p=>p.accountId===id)||DB.transfers.some(t=>t.fromId===id||t.toId===id);
 const ovl=openModal('Hesap düzenle',`<div class="fg">${accFields.map(f=>fieldHtml(f,a[f.k])).join('')}</div>${used?'<p class="hint">Bu hesapta hareket olduğu için para birimi değiştirilemez.</p>':''}`,[{t:'Kaydet',fn:o=>{const{o:f,errs}=readForm(o,accFields);if(errs.length){toast(errs[0],true);return}if(used&&f.cur!==a.cur){toast('Hareket gören hesabın para birimi değiştirilemez.',true);return}Object.assign(a,f);save();closeModal(o);render()}},{t:'Sil',cls:'red',fn:o=>{if(used){toast('Hareket gören hesap silinemez.',true);return}closeModal(o);DB.accounts=DB.accounts.filter(x=>x.id!==id);save();render()}}])};
ACT.trNew=()=>{
 if(DB.accounts.length<2){toast('Transfer için en az iki hesap gerekir.',true);return}
 const ao=[['','— Seçiniz —'],...DB.accounts.map(a=>[a.id,`${a.name} (${a.cur})`])];
 formModal('Hesaplar arası transfer / döviz alım-satım',[{k:'date',label:'Tarih',type:'date',req:1},{k:'fromId',label:'Çıkış hesabı',type:'select',options:ao,req:1},{k:'amountFrom',label:'Çıkan tutar',type:'number',req:1},{k:'toId',label:'Giriş hesabı',type:'select',options:ao,req:1},{k:'xr',label:'Çevrim kuru (1 çıkış dövizi =)',type:'number',hint:'Aynı dövizde 1'},{k:'amountTo',label:'Giren tutar',type:'number',req:1},{k:'note',label:'Açıklama',wide:1}],{date:today(),xr:1},(f,mo)=>{
  if(f.fromId===f.toId){toast('Çıkış ve giriş hesabı aynı olamaz.',true);return false}
  if(!(num(f.amountFrom)>0)||!(num(f.amountTo)>0)){toast('Tutarlar sıfırdan büyük olmalıdır.',true);return false}
  const a=byId('accounts',f.fromId),b=byId('accounts',f.toId);if(a.cur===b.cur&&Math.abs(num(f.amountFrom)-num(f.amountTo))>0.005){toast('Aynı dövizli hesaplar arasında çıkan ve giren tutar eşit olmalıdır.',true);return false}
  const bal=accBalance(f.fromId);const doIt=()=>{closeModal(mo);delete f.xr;DB.transfers.push({id:uid(),...f});save();render();toast('Transfer kaydedildi.')};
  if(num(f.amountFrom)>bal+0.005){confirmBox(`Çıkış hesabının bakiyesi (${money(bal,a.cur)}) yetersiz. Hesap eksiye düşecek. Devam edilsin mi?`,doIt);return false}
  doIt();return false;
 },{onInput:(r,f,k)=>{const a=byId('accounts',f.fromId),b=byId('accounts',f.toId);
  if((k==='fromId'||k==='toId')&&a&&b){const x=a.cur===b.cur?1:rate(b.cur)/rate(a.cur);setVal(r,'xr',+x.toFixed(6));f.xr=x}
  if(['amountFrom','xr','fromId','toId'].includes(k)){setVal(r,'amountTo',(num(f.amountFrom)*num(f.xr)).toFixed(2))}
  $('#mPrev',r).innerHTML=a&&b?`${money(num(f.amountFrom),a.cur)} → ${money(num($('[data-k="amountTo"]',r).value),b.cur)}${a.cur!==b.cur?' (döviz alım-satım)':''}`:'Hesapları seçiniz.'}});
};
ACT.trDel=id=>confirmBox('Transfer kaydı silinsin mi?',()=>{DB.transfers=DB.transfers.filter(t=>t.id!==id);save();render()},'Sil');

/* ---------- 08 Otel fiyat bankası ---------- */
V.hotels=()=>{
 const city=ST.city||'';
 const list=DB.hotels.filter(h=>!city||h.city===city).sort((a,b)=>(a.city+a.name+(a.start||'')).localeCompare(b.city+b.name+(b.start||'')));
 const exp=DB.hotels.filter(hotelExpired).length;
 return`<div class="tabs">${[['','Tümü'],['Mekke','Mekke otelleri'],['Medine','Medine otelleri']].map(([k,l])=>`<a class="${city===k?'on':''}" data-act="city" data-id="${k}">${l}</a>`).join('')}</div>
 <div class="toolbar"><button class="btn" data-act="hotNew">+ Yeni otel fiyatı</button><button class="btn ghost" data-act="iwOpen" data-id="hotel">Excel'den Otel Fiyatı Aktar</button><span class="hint">Fiyatlar gecelik <b>oda</b> bedelidir. Aynı otel için Normal, Ramazan, Sömestr ve özel dönem fiyatları ayrı satır olarak girilir.</span></div>
 ${exp?`<div class="alert w">${exp} otel fiyatının geçerlilik tarihi dolmuş. Teklif ve maliyetlerde kullanmadan önce güncelleyin.</div>`:''}
 ${tbl([{h:'Otel',f:h=>`<b>${esc(h.name)}</b>${demoTag(h)}`},{h:'Şehir',f:h=>esc(h.city)},{h:'Kategori',f:h=>esc(h.category)},{h:'Yıldız',f:h=>'★'.repeat(num(h.stars))},{h:'Harem mesafe',f:h=>esc(h.distance||'')},{h:'Servis',f:h=>esc(h.shuttle||'')},{h:'Yemek',f:h=>esc(h.meal||'')},
  ...['1 kişilik','2 kişilik','3 kişilik','4 kişilik','5 kişilik','İlave yatak'].map((l,i)=>({h:l,n:1,f:h=>num(h[HKEYS[i]])?fmt(h[HKEYS[i]],0):'—'})),{h:'Döviz',f:h=>h.cur},{h:'Sezon',f:h=>esc(h.season)},
  {h:'Geçerlilik',f:h=>`${fdate(h.start)} – ${fdate(h.end)} ${hotelExpired(h)?'<span class="badge r">Süresi doldu</span>':''}`},{h:'Tedarikçi',f:h=>esc(h.supplier||'')},
  {h:'',f:h=>`<button class="btn lnk" data-act="hotEdit" data-id="${h.id}">Düzenle</button> <button class="btn lnk" data-act="hotCopy" data-id="${h.id}">Kopyala</button> <button class="btn lnk d" data-act="hotDel" data-id="${h.id}">Sil</button>`}],list)}`;
};
ACT.city=id=>{ST.city=id;render()};
const hotFields=[{k:'name',label:'Otel adı',req:1},{k:'city',label:'Şehir',type:'select',options:['Mekke','Medine']},{k:'category',label:'Kategori',type:'select',options:ORG_CATS},{k:'stars',label:'Yıldız',type:'number',step:1},
 {k:'distance',label:"Harem'e mesafe",ph:'Örn. 350 m'},{k:'shuttle',label:'Servis durumu',type:'select',options:['Yürüme mesafesi','Servis var','Servis yok']},{k:'meal',label:'Yemek durumu',type:'select',options:['Yemeksiz','Kahvaltı','Yarım pansiyon','Tam pansiyon']},
 {k:'p1',label:'Tek kişilik oda (gecelik)',type:'number'},{k:'p2',label:'İki kişilik oda',type:'number'},{k:'p3',label:'Üç kişilik oda',type:'number'},{k:'p4',label:'Dört kişilik oda',type:'number'},{k:'p5',label:'Beş kişilik oda',type:'number'},{k:'px',label:'İlave yatak',type:'number'},
 {k:'cur',label:'Para birimi',type:'select',options:CUR},{k:'season',label:'Sezon',type:'select',options:SEASONS},{k:'start',label:'Fiyat başlangıç',type:'date'},{k:'end',label:'Fiyat bitiş',type:'date'},{k:'supplier',label:'Tedarikçi'},{k:'notes',label:'Açıklamalar',type:'textarea',wide:1}];
const hotVal=f=>{const e=[];if(f.start&&f.end&&f.end<f.start)e.push('Bitiş tarihi başlangıçtan önce olamaz.');if(!HKEYS.some(k=>num(f[k])>0))e.push('En az bir oda fiyatı giriniz.');if(num(f.stars)>5)e.push('Yıldız 0–5 arası olmalıdır.');return e};
ACT.hotNew=()=>formModal('Yeni otel fiyatı',hotFields,{city:ST.city||'Mekke',category:'Ekonomik',cur:'SAR',season:'Normal',stars:3},f=>{DB.hotels.push({id:uid(),...f})},{validate:hotVal,wide:1});
ACT.hotEdit=id=>{const h=byId('hotels',id);formModal('Otel fiyatı düzenle',hotFields,h,f=>{Object.assign(h,f);toast('Kayıtlı teklifler bu değişiklikten etkilenmez.')},{validate:hotVal,wide:1})};
ACT.hotCopy=id=>{const h=byId('hotels',id);formModal('Otel fiyatını kopyala (yeni dönem)',hotFields,{...h,id:undefined,demo:false,start:'',end:''},f=>{DB.hotels.push({id:uid(),...f})},{validate:hotVal,wide:1})};
ACT.hotDel=id=>confirmBox('Otel fiyatı silinsin mi? (Kayıtlı teklifler etkilenmez.)',()=>{DB.hotels=DB.hotels.filter(h=>h.id!==id);save();render()},'Sil');

/* ---------- 09 Hizmet fiyat bankası ---------- */
V.svc=()=>`<div class="toolbar"><button class="btn" data-act="svcNew">+ Yeni hizmet fiyatı</button><button class="btn ghost" data-act="iwOpen" data-id="svc">Excel'den Hizmet Fiyatı Aktar</button><span class="hint">Bu fiyatlar Hızlı Teklif ekranına otomatik gelir ve orada elle değiştirilebilir.</span></div>
 ${tbl([{h:'Hizmet türü',f:s=>esc(s.type)},{h:'Adı',f:s=>`<b>${esc(s.name)}</b>${demoTag(s)}`},{h:'Hesaplama',f:s=>(SVC_BASIS.find(b=>b[0]===s.basis)||[])[1]||''},{h:'Yetişkin',n:1,f:s=>fmt(s.a)},{h:'Çocuk',n:1,f:s=>fmt(s.c)},{h:'Bebek',n:1,f:s=>fmt(s.i)},{h:'Döviz',f:s=>s.cur},{h:'Varsayılan',f:s=>s.def?'<span class="badge g">Teklifte</span>':''},{h:'Açıklama',f:s=>esc(s.notes||'')},
 {h:'',f:s=>`<button class="btn lnk" data-act="svcEdit" data-id="${s.id}">Düzenle</button> <button class="btn lnk d" data-act="svcDel" data-id="${s.id}">Sil</button>`}],DB.services)}`;
const svcFields=[{k:'type',label:'Hizmet türü',type:'select',options:SVC_TYPES},{k:'name',label:'Hizmet adı',req:1},{k:'basis',label:'Hesaplama',type:'select',options:SVC_BASIS},{k:'a',label:'Yetişkin / grup fiyatı',type:'number'},{k:'c',label:'Çocuk fiyatı',type:'number'},{k:'i',label:'Bebek fiyatı',type:'number'},{k:'cur',label:'Döviz',type:'select',options:CUR},{k:'def',label:'Teklif ekranına varsayılan olarak getir',type:'checkbox'},{k:'notes',label:'Açıklama',type:'textarea',wide:1}];
ACT.svcNew=()=>formModal('Yeni hizmet fiyatı',svcFields,{type:'Diğer hizmetler',basis:'kisi',cur:'USD',def:true},f=>{DB.services.push({id:uid(),...f})});
ACT.svcEdit=id=>{const s=byId('services',id);formModal('Hizmet fiyatı düzenle',svcFields,s,f=>{Object.assign(s,f)})};
ACT.svcDel=id=>confirmBox('Hizmet fiyatı silinsin mi?',()=>{DB.services=DB.services.filter(s=>s.id!==id);save();render()},'Sil');

/* ---------- V1.1: Yolcu sayısına bağlı tahmini maliyet güncelleme ---------- */
function costSyncList(o){
 const c=orgCounts(o),u=c.use;const T={all:u.total+u.staff,pax:u.total,adst:u.ad+u.staff,ch:u.ch,inf:u.inf,mk:u.total+u.staff,md:u.total+u.staff,staffdays:u.staff};
 const tripDays=Math.max(1,daysBetween(o.dep,o.ret));
 return DB.costs.filter(x=>x.orgId===o.id&&!x.locked&&T[x.per]!==undefined).map(x=>{
  const used=num(x.qty)>0||num(x.est)>0||num(x.unit)>0;if(!used)return null;
  const to=T[x.per];let dTo=num(x.days);
  if(!dTo&&(CALC[x.calc]||{}).f===3)dTo=x.per==='mk'?num(o.mkN):x.per==='md'?num(o.mdN):x.per==='staffdays'?tripDays:0;
  if(num(x.qty)===to&&num(x.days)===dTo)return null;
  return{c:x,from:num(x.qty),to,dFrom:num(x.days),dTo};}).filter(Boolean);
}
ACT.costSync=id=>{const o=byId('orgs',id||ST.orgId);const L=costSyncList(o);const c=orgCounts(o);
 if(!L.length){toast('Güncellenecek tahmini maliyet satırı yok (kesin satırlar hariç).');return}
 openModal('Tahmini maliyet adetlerini güncelle',`<p class="hint">Kaynak: <b>${c.src}</b> (${c.use.ad} yetişkin, ${c.use.ch} çocuk, ${c.use.inf} bebek, ${c.use.staff} personel). Kesin işaretli satırlar listelenmez ve değişmez.</p>
 <div class="tw"><table class="t"><thead><tr><th></th><th>Kalem</th><th class="n">Mevcut adet</th><th class="n">Yeni adet</th><th class="n">Gün</th><th class="n">Tahmini toplam (önce → sonra)</th></tr></thead><tbody>${L.map((x,i)=>{const k=costCalc(x.c);const after=costCalc({...x.c,qty:x.to,days:x.dTo});return`<tr><td><input type="checkbox" data-sync="${i}" checked></td><td>${x.c.cat} · ${esc(x.c.name)}</td><td class="n">${x.from}</td><td class="n"><b>${x.to}</b></td><td class="n">${x.dFrom}→${x.dTo}</td><td class="n">${usd(k.estUSD)} → <b>${usd(after.estUSD)}</b></td></tr>`}).join('')}</tbody></table></div>`,
 [{t:'Seçilenleri güncelle',fn:m=>{let n=0;$$('[data-sync]',m).forEach(cb=>{if(cb.checked){const x=L[+cb.dataset.sync];x.c.qty=x.to;x.c.days=x.dTo;n++}});save();closeModal(m);render();toast(`${n} satır güncellendi.`)}}],true)};
/* ---------- V1.1: Gelişmiş otel konaklaması (tarihli, oda başı, birden fazla otel) ---------- */
const STAY_ROOMS=[['1','Tek kişilik oda'],['2','İki kişilik oda'],['3','Üç kişilik oda'],['4','Dört kişilik oda'],['5','Beş kişilik oda'],['x','İlave yatak']];
ACT.stayNew=()=>{const o=byId('orgs',ST.orgId);stayForm({city:'Mekke',hotel:o.mkHotel||'',checkIn:o.dep||'',checkOut:o.dep?addDays(o.dep,num(o.mkN)):'',cap:'2',qty:1,cur:'USD',rate:1,bank:true})};
ACT.stayEdit=id=>stayForm(byId('costs',id));
function stayForm(c){
 const isNew=!c.id;const names=[...new Set(DB.hotels.map(h=>h.name))];
 const fields=[{k:'city',label:'Şehir',type:'select',options:['Mekke','Medine']},{k:'hotel',label:'Otel adı',req:1,hint:'Fiyat bankasındaki adla aynı yazılırsa fiyat otomatik bulunur'},
  {k:'checkIn',label:'Giriş tarihi',type:'date',req:1},{k:'checkOut',label:'Çıkış tarihi',type:'date',req:1},{k:'nights',label:'Gece (otomatik)',type:'number',ro:1},
  {k:'cap',label:'Oda tipi',type:'select',options:STAY_ROOMS},{k:'qty',label:'Oda adedi',type:'number',step:1,req:1},{k:'used',label:'Kullanılan oda (ops.)',type:'number',step:1,hint:'Boş bırakılırsa tamamı kullanıldı sayılır'},
  {k:'cur',label:'Para birimi',type:'select',options:CUR},{k:'rate',label:'Kur (1 USD =)',type:'number',rate:1},{k:'est',label:'Tahmini gecelik oda fiyatı',type:'number'},{k:'unit',label:'Gerçek (alış) gecelik oda fiyatı',type:'number'},
  {k:'vendorId',label:'Firma',type:'select',options:()=>vendorOpts('—')},{k:'locked',label:'Satın alma kesinleşti',type:'checkbox'},
  ...(isNew?[{k:'bank',label:'Tahmini fiyatı fiyat bankasından al; dönem değişiyorsa satırları otomatik böl',type:'checkbox',wide:1}]:[])];
 const ovl=formModal(isNew?'Otel konaklaması ekle':'Otel konaklamasını düzenle',fields,{...c,nights:c.checkIn&&c.checkOut?daysBetween(c.checkIn,c.checkOut):0},(f,mo)=>{
  const n=daysBetween(f.checkIn,f.checkOut);if(n<=0){toast('Çıkış tarihi girişten sonra olmalıdır.',true);return false}
  if(f.used!==''&&num(f.used)>num(f.qty)){toast('Kullanılan oda, oda adedini aşamaz.',true);return false}
  const cat=f.city==='Mekke'?'C':'D';const lab=STAY_ROOMS.find(x=>x[0]===f.cap)[1];const key=f.cap==='x'?'px':'p'+f.cap;
  const base={orgId:ST.orgId,cat,calc:'otel',per:'',cap:f.cap,hotel:f.hotel,name:`${f.hotel} · ${lab}`,qty:num(f.qty),used:f.used===''||f.used===0&&!String($('[data-k="used"]',mo).value).length?'':num(f.used),vendorId:f.vendorId,locked:!!f.locked,unit:num(f.unit),cur:f.cur,rate:num(f.rate)||rate(f.cur),note:'',hidden:false,pctMode:false};
  if(isNew&&f.bank){const r=resolveHotel(f.city,f.hotel,f.checkIn,n);
   if(!r||r.missingNames){toast(`"${f.hotel}" ${f.city} otel fiyat bankasında yok. Kutuyu kaldırıp fiyatı elle girin.`,true);return false}
   if(r.missing){toast(`${r.missing} gece için geçerli fiyat yok. Sıfır fiyat kullanılmadı; fiyat bankasını güncelleyin veya fiyatı elle girin.`,true);return false}
   if(!r.segs.every(s=>num(s.prices[key])>0)){toast(`Fiyat bankasında ${lab} fiyatı yok.`,true);return false}
   r.segs.forEach(sg=>DB.costs.push({id:uid(),...base,checkIn:sg.from,checkOut:sg.to,days:sg.nights,est:sg.prices[key],cur:sg.cur,rate:sg.rate,unit:sg.cur===f.cur?num(f.unit):0}));
   toast(r.segs.length>1?`Konaklama ${r.segs.length} fiyat dönemine bölündü.`:'Otel konaklaması eklendi.');
  }else{const rec={...base,checkIn:f.checkIn,checkOut:f.checkOut,days:n,est:num(f.est)};if(isNew)DB.costs.push({id:uid(),...rec});else Object.assign(c,rec);toast('Otel konaklaması kaydedildi.')}
  ST.hideZero=true;
 },{wide:1,onInput:(r,f,k)=>{const n=daysBetween(f.checkIn,f.checkOut);setVal(r,'nights',n>0?n:0);if(k==='cur')setVal(r,'rate',rate(f.cur));
  if(k==='city'&&isNew){const o=byId('orgs',ST.orgId);setVal(r,'hotel',(f.city==='Mekke'?o.mkHotel:o.mdHotel)||'')}
  const key=f.cap==='x'?'px':'p'+f.cap;let pv='';
  if(f.bank&&n>0){const rs=resolveHotel(f.city,$('[data-k="hotel"]',r).value,f.checkIn,n);pv=!rs||rs.missingNames?'<span class="neg">Bu otel fiyat bankasında yok.</span>':rs.missing?`<span class="neg">${rs.missing} gece için geçerli fiyat yok.</span>`:rs.segs.map(s=>`${fdate(s.from)}–${fdate(s.to)}: ${s.nights} gece × ${fmt(s.prices[key])} ${s.cur} (${s.season})`).join('<br>')}
  const tot=num(f.qty)*n*num(f.unit||f.est);
  $('#mPrev',r).innerHTML=`${n>0?n:0} gece · ${num(f.qty)} oda · Toplam: <b>${money(tot,f.cur)}</b> = <b>${usd(toUSD(tot,f.rate||rate(f.cur)))}</b> (oda başı, gecelik)${pv?'<div style="margin-top:6px">Fiyat bankası:<br>'+pv+'</div>':''}`}});
 const dl=document.createElement('datalist');dl.id='hotelNames';dl.innerHTML=names.map(n=>`<option value="${esc(n)}">`).join('');ovl.appendChild(dl);$('[data-k="hotel"]',ovl).setAttribute('list','hotelNames');
}

ACT.costCat=cat=>{ST.openCats=ST.openCats||{};const k=ST.orgId+cat;ST.openCats[k]=!ST.openCats[k];render()};

/* =========================================================
   Görünümler – Bölüm 3: Hızlı teklif (V1.1), arşiv, raporlar, ayarlar
   ========================================================= */
const Q_COLS=['Ekonomik','Yürüme mesafeli','5 yıldızlı','Deluxe / VIP'];
/* key, etiket, banka hizmet türleri (öncelik sırasıyla), hesaplama, varsayılan dahil */
const Q_SVC=[['ucak','Uçak',['Uçak'],'kisi',1],['vize','Vize',['Vize'],'kisi',1],['kart','Diyanet kartı',['Diyanet kartı'],'kisi',1],['yemek','Yemek',['Yemek'],'kisigun',1],
 ['otobus','Otobüs transferi',['Otobüs transferi','Otobüs','Transferler'],'grup',1],['ozel','Özel araç transferi',['Özel araç transferi','VIP araç','Minibüs'],'grup',0],
 ['treneko','Hızlı tren ekonomi',['Hızlı tren ekonomi'],'kisi',1],['trenbus','Hızlı tren business',['Hızlı tren business'],'kisi',0],['bavul','Bavul transferi',['Bavul transferi'],'grup',0],
 ['mkz','Mekke ziyaretleri',['Mekke ziyaretleri','Ziyaretler'],'kisi',1],['mdz','Medine ziyaretleri',['Medine ziyaretleri'],'kisi',1],['taif','Taif',['Taif'],'kisi',0],['bedir','Bedir',['Bedir'],'kisi',0],
 ['rehber','Rehberlik',['Rehberlik'],'grup',1],['malzeme','Umre malzemeleri',['Yolcu malzemeleri'],'kisi',1],['zemzem','Zemzem',['Zemzem'],'kisi',1],['diger','Diğer hizmetler',['Diğer hizmetler'],'grup',0]];
const CH_MODES=[['bed','Yataklı çocuk (oda yatağı kullanır)'],['nobed','Yataksız çocuk'],['extra','İlave yataklı çocuk'],['free','Ücretsiz konaklama'],['fixed','Sabit konaklama ücreti (USD)'],['daily','Günlük konaklama ücreti (USD/gece)']];
const INF_MODES=[['free','Bebek – ücretsiz konaklama'],['fixed','Bebek – sabit konaklama ücreti (USD)'],['daily','Bebek – günlük konaklama ücreti (USD/gece)']];
const ROUNDS=[['0','Yuvarlama yok'],['10','10 USD katı'],['25','25 USD katı'],['50','50 USD katı'],['100','100 USD katı']];
function svcFromBank(s,key,label,on,prev){return{key,label:label||s.name,on:on!==undefined?on:true,svcId:s.id,basis:s.basis,a:num(s.a),c:num(s.c),i:num(s.i),qty:prev?num(prev.qty)||1:1,days:prev?num(prev.days):0,cur:s.cur,rate:rate(s.cur)}}
const bankSvc=types=>{for(const t of types){const s=DB.services.find(s=>s.type===t&&s.def)||DB.services.find(s=>s.type===t);if(s)return s}return null};
const hotelNames=(city,cat)=>[...new Set(DB.hotels.filter(h=>h.city===city&&(!cat||h.category===cat)).map(h=>h.name))];
function stayStarts(d){const N1=num(d.useMk?d.mkN:0),N2=num(d.useMd?d.mdN:0);if(!d.travel)return{mk:'',md:''};return d.order==='md'?{md:d.travel,mk:addDays(d.travel,N2)}:{mk:d.travel,md:addDays(d.travel,N1)}}
function resolveCols(d){const st=stayStarts(d);d.cols.forEach(c=>{c.mk=c.mkName?resolveHotel('Mekke',c.mkName,st.mk,d.mkN):null;c.md=c.mdName?resolveHotel('Medine',c.mdName,st.md,d.mdN):null})}
function newDraft(){
 const svcs=Q_SVC.map(([key,label,types,basis,on])=>{const s=bankSvc(types);return s?svcFromBank(s,key,label,!!on):{key,label,on:!!on,basis,a:0,c:0,i:0,qty:1,days:0,cur:'USD',rate:1,svcId:''}});
 const d={v:2,customer:'',phone:'',travel:'',valid:num(DB.settings.quoteValidity)||7,ad:2,ch:0,inf:0,chMode:'bed',chFee:0,infMode:'free',infFee:0,profitCh:true,profitInf:false,
  rooms:{r1:0,r2:1,r3:0,r4:0,r5:0,eb:0},mkN:5,mdN:4,order:'mk',useMk:true,useMd:true,emptyPolicy:'dagit',ga:'ac',svcs,pm:'pp',pv:150,round:String(num(DB.settings.rounding)||0),
  cols:Q_COLS.map(name=>({name,on:true,mkName:hotelNames('Mekke',name)[0]||'',mdName:hotelNames('Medine',name)[0]||''}))};
 resolveCols(d);return d;
}
/* V1.0 tekliflerini yeni yapıya çevirir (kayıtlı fiyatlar korunur) */
function migrateDraft(d){
 if(d.v===2)return d;
 d.v=2;d.chMode=d.chBed?'bed':'nobed';d.chFee=0;d.infMode='free';d.infFee=0;d.profitCh=true;d.profitInf=false;d.order='mk';d.useMk=true;d.useMd=true;d.emptyPolicy='dagit';d.ga='ac';
 d.round=String([10,25,50,100].includes(num(d.round))?num(d.round):(num(d.round)>0?10:0));
 d.svcs=(d.svcs||[]).map(s=>({...s,on:num(s.a)>0,qty:1,days:0}));
 d.cols.forEach(c=>{['mk','md'].forEach((k,i)=>{const h=c[k];if(h&&h.prices){c[k+'Name']=h.name;c[k]={name:h.name,category:h.category,distance:h.distance,meal:h.meal,segs:[{id:h.id,season:h.season||'Normal',nights:num(i?d.mdN:d.mkN),prices:h.prices,cur:h.cur,rate:h.rate}],missing:0}}else{c[k+'Name']=h?h.name:''}})});
 return d;
}
const PM=[['pp','Kişi başı sabit kâr (USD)'],['grp','Grup başı sabit kâr (USD)'],['markup','Maliyet üzerine yüzde (%)'],['margin','Satış üzerinden hedef kâr marjı (%)'],['manual','Elle yetişkin kişi başı satış (USD)']];
V.quote=()=>{
 const d=ST.qDraft||(ST.qDraft=newDraft());
 const inp=(k,v,t='number',extra='')=>`<input data-q="${k}" type="${t}" value="${esc(v)}" ${t==='number'?'min="0" step="any" inputmode="decimal"':''} ${extra}>`;
 const F=(l,h)=>`<label class="fld"><span>${l}</span>${h}</label>`;
 const S=(k,opts,v)=>`<select data-q="${k}">${optsHtml(opts,v)}</select>`;
 const hopts=(city,cat)=>{const all=[...new Set(DB.hotels.filter(h=>h.city===city).map(h=>h.name))];return[['','— Otel seçiniz —'],...all.map(n=>{const h=DB.hotels.find(x=>x.city===city&&x.name===n);return[n,`[${h.category}] ${n}`]})]};
 const N=num(d.useMk?d.mkN:0)+num(d.useMd?d.mdN:0);
 return`${d.id?`<div class="alert i">Arşivdeki <b>${esc(d.no)}</b> numaralı teklif düzenleniyor. Kayıtlı fiyatlar sabittir; tarih, gece veya otel değiştirirseniz o otelin fiyatı güncel bankadan yeniden bulunur.</div>`:''}
 <div class="card"><div class="row sp"><h3>Müşteri, kişi ve konaklama</h3><div class="row"><button class="btn ghost sm" data-act="qRefresh">Fiyatları bankadan yenile</button><button class="btn ghost sm" data-act="qReset">Yeni / temizle</button></div></div>
 <div class="fg">${F('Müşteri adı',inp('customer',d.customer,'text'))}${F('Telefon',inp('phone',d.phone,'tel'))}${F('Seyahat (gidiş) tarihi',inp('travel',d.travel,'date'))}${F('Geçerlilik (gün)',inp('valid',d.valid))}
 ${F('Yetişkin',inp('ad',d.ad))}${F('Çocuk',inp('ch',d.ch))}${F('Bebek',inp('inf',d.inf))}${F('Konaklama sırası',S('order',[['mk','Önce Mekke'],['md','Önce Medine']],d.order))}
 ${F('Mekke gece',inp('mkN',d.mkN))}${F('Medine gece',inp('mdN',d.mdN))}
 <label class="fld chk"><input type="checkbox" data-q="useMk" ${d.useMk?'checked':''}> Mekke oteli dahil</label><label class="fld chk"><input type="checkbox" data-q="useMd" ${d.useMd?'checked':''}> Medine oteli dahil</label></div>
 <div class="fg" style="margin-top:10px">${[1,2,3,4,5].map(k=>F(`${k} kişilik oda adedi`,inp('rooms.r'+k,d.rooms['r'+k]))).join('')}${F('İlave yatak (yetişkin)',inp('rooms.eb',d.rooms.eb))}${F('Boş yatak maliyeti',S('emptyPolicy',[['dagit','Odadaki yolculara yansıt'],['firma','Firma üstlenir']],d.emptyPolicy))}</div>
 <div class="hint" id="qBeds" style="margin-top:6px"></div>
 <div class="fg" style="margin-top:10px">${F('Çocuk konaklama',S('chMode',CH_MODES,d.chMode))}${['fixed','daily'].includes(d.chMode)?F(d.chMode==='fixed'?'Çocuk sabit ücret (USD)':'Çocuk günlük ücret (USD)',inp('chFee',d.chFee)):''}
 ${F('Bebek konaklama',S('infMode',INF_MODES,d.infMode))}${['fixed','daily'].includes(d.infMode)?F(d.infMode==='fixed'?'Bebek sabit ücret (USD)':'Bebek günlük ücret (USD)',inp('infFee',d.infFee)):''}
 <label class="fld chk"><input type="checkbox" data-q="profitCh" ${d.profitCh!==false?'checked':''}> Çocuk fiyatına kâr ekle</label><label class="fld chk"><input type="checkbox" data-q="profitInf" ${d.profitInf?'checked':''}> Bebek fiyatına kâr ekle</label></div></div>
 <div class="card"><div class="row sp"><h3>Kâr ve yuvarlama</h3></div><div class="fg">${F('Kâr ekleme yöntemi',S('pm',PM,d.pm))}${F('Değer',inp('pv',d.pv))}${F('Satış fiyatı yuvarlama (yukarı)',S('round',ROUNDS,String(d.round)))}${F('Grup giderlerinin dağıtımı',S('ga',[['ac','Yetişkin + çocuk eşit'],['a','Yalnız yetişkinler']],d.ga))}</div></div>
 <div class="qgrid">${d.cols.map((c,i)=>`<div class="qcol ${c.on?'':'off'}" id="qc${i}"><h4>${esc(c.name)} <label class="hint"><input type="checkbox" data-q="cols.${i}.on" ${c.on?'checked':''}> hesapla</label></h4>
  ${d.useMk?`<label class="hint">Mekke oteli</label><select data-q="cols.${i}.mkName">${optsHtml(hopts('Mekke'),c.mkName)}</select>`:''}
  ${d.useMd?`<label class="hint">Medine oteli</label><select data-q="cols.${i}.mdName">${optsHtml(hopts('Medine'),c.mdName)}</select>`:''}<div data-qres="${i}"></div></div>`).join('')}</div>
 <details class="card" ${ST.svcOpen===false?'':'open'} id="svcBox"><summary style="cursor:pointer;font-weight:700;color:var(--navy)">Hizmetler – dahil olanları işaretleyin (fiyat bankasından gelir, teklif özelinde değiştirilebilir) · ${N} gece</summary>
 <div class="row sp" style="margin:10px 0"><span class="hint">Kişi başı: fiyat × adet (× gün). Grup: araç/rehber gibi ortak giderler, adet × fiyat (× gün); kişi başı giderlerle karışmaz ve sonuçta ayrı dağıtılır.</span><button class="btn ghost sm" data-act="qSvcAdd">+ Hizmet satırı</button></div>
 <div class="tw"><table class="t svc"><thead><tr><th>Dahil</th><th>Hizmet</th><th>Bankadan seç</th><th>Hesaplama</th><th class="n">Yetişkin / grup fiyatı</th><th class="n">Çocuk</th><th class="n">Bebek</th><th class="n">Adet</th><th class="n">Gün</th><th>Döviz</th><th class="n">Kur</th><th class="n">Toplam USD</th><th></th></tr></thead><tbody>
 ${d.svcs.map((s,i)=>{const g=/^grup/.test(s.basis);return`<tr class="${s.on?'':'mut'}"><td style="text-align:center"><input type="checkbox" data-q="svcs.${i}.on" ${s.on?'checked':''}></td><td><input data-q="svcs.${i}.label" value="${esc(s.label)}" class="w"></td><td><select data-q="svcs.${i}.svcId">${optsHtml([['','—'],...DB.services.map(x=>[x.id,x.type+' · '+x.name])],s.svcId)}</select></td>
  <td><select data-q="svcs.${i}.basis">${optsHtml(SVC_BASIS,s.basis)}</select></td><td>${inp(`svcs.${i}.a`,s.a)}</td><td>${inp(`svcs.${i}.c`,s.c,'number',g?'disabled':'')}</td><td>${inp(`svcs.${i}.i`,s.i,'number',g?'disabled':'')}</td>
  <td>${inp(`svcs.${i}.qty`,s.qty||1)}</td><td>${inp(`svcs.${i}.days`,/gun$/.test(s.basis)?(s.days||''):'','number',/gun$/.test(s.basis)?`placeholder="${N}"`:'disabled')}</td>
  <td><select data-q="svcs.${i}.cur">${optsHtml(CUR,s.cur)}</select></td><td>${inp(`svcs.${i}.rate`,s.rate)}</td><td class="n" data-svct="${i}"></td><td><button class="btn lnk d" data-act="qSvcDel" data-id="${i}">×</button></td></tr>`}).join('')}
 </tbody></table></div></details>`;
};
function qSet(path,val){const d=ST.qDraft;const ps=path.split('.');let o=d;for(let i=0;i<ps.length-1;i++)o=o[ps[i]];o[ps[ps.length-1]]=val}
function qResults(){
 const d=ST.qDraft;if(!d||!$('.qgrid'))return;
 const A=num(d.ad),C=num(d.ch),I=num(d.inf),N=num(d.useMk?d.mkN:0)+num(d.useMd?d.mdN:0);
 d.svcs.forEach((s,i)=>{const el=$(`[data-svct="${i}"]`);if(!el)return;if(!s.on){el.textContent='hariç';return}const r=num(s.rate)||1;const q=num(s.qty)||1;const f=/gun$/.test(s.basis)?(num(s.days)||N):1;
  el.textContent=usd(/^grup/.test(s.basis)?num(s.a)*q*f/r:(num(s.a)*A+num(s.c)*C+num(s.i)*I)*q*f/r)});
 const beds=sum([1,2,3,4,5],k=>k*num(d.rooms['r'+k]))+num(d.rooms.eb),need=A+(d.chMode==='bed'?C:0);
 $('#qBeds').innerHTML=`Toplam yatak: <b>${beds}</b> · Yatak gereken kişi: <b>${need}</b> (yetişkin${d.chMode==='bed'?' + yataklı çocuk':''}) ${beds<need?'<span class="neg">— yatak yetersiz</span>':beds>need?`<span class="neg">— ${beds-need} boş yatak</span>`:'<span class="pos">— tam doluluk</span>'}`;
 d.cols.forEach((c,i)=>{const box=$(`[data-qres="${i}"]`);$('#qc'+i).classList.toggle('off',!c.on);if(!c.on){box.innerHTML='<p class="hint">Hesaplama dışı.</p>';return}
  const r=calcQuote(d,c);const SC=Auth.can('alis_fiyati'),SP=Auth.can('kar_zarar');const L=(l,v,x='')=>`<div class="ql ${x}"><span>${l}</span><span>${v}</span></div>`;const D=x=>r.ok?usd(x):'—';
  const rows=[1,2,3,4,5].filter(k=>k<5||num(d.rooms.r5)>0).map(k=>r.roomPP[k]!==undefined?`<tr><td>${k} kişilik</td><td class="n">${SC?fmt(r.roomPP[k]):'•••'}</td><td class="n"><b>${fmt(r.roomSale[k])}</b></td></tr>`:`<tr><td>${k} kişilik</td><td colspan="2" class="n mut">fiyat yok</td></tr>`).join('');
  box.innerHTML=`${r.errs.map(e=>`<div class="alert e">${esc(e)}</div>`).join('')}${r.warns.map(e=>`<div class="alert w">${esc(e)}</div>`).join('')}
  <table class="t" style="margin:6px 0"><thead><tr><th>Kişi başı</th><th class="n">Maliyet</th><th class="n">Satış</th></tr></thead><tbody>${r.ok?rows:''}
  ${C?`<tr><td>Çocuk</td><td class="n">${!SC?'•••':r.ok?fmt(r.chCost):'—'}</td><td class="n"><b>${r.ok?fmt(r.chSale):'—'}</b></td></tr>`:''}${I?`<tr><td>Bebek</td><td class="n">${!SC?'•••':r.ok?fmt(r.infCost):'—'}</td><td class="n"><b>${r.ok?fmt(r.infSale):'—'}</b></td></tr>`:''}</tbody></table>
  ${SC?L('Otel / uçak / diğer',r.ok?`${fmt(r.hotel)} / ${fmt(r.flight)} / ${fmt(r.other)}`:'—')+L('Toplam aile/grup maliyeti',D(r.total),'red'):'<p class="hint">Maliyet bilgisi yetkiniz dışında.</p>'}${L('Toplam satış fiyatı',D(r.sale),'big')}
  ${SP?L('Beklenen kâr',r.ok?`<span class="${cls(r.profit)}">${usd(r.profit)}</span>`:'—')+L('Kâr marjı',r.ok?pct(r.margin):'—'):''}
  ${r.ok&&r.G?`<div class="hint" style="margin-top:6px">${esc(r.alloc)}</div>`:''}
  <div class="row" style="margin-top:10px"><button class="btn sm" data-act="qSave" data-id="${i}" ${r.ok?'':'disabled'}>Kaydet</button><button class="btn sm red" data-act="qWa" data-id="${i}" ${r.ok?'':'disabled'}>WhatsApp</button><button class="btn sm ghost" data-act="qPdf" data-id="${i}" ${r.ok?'':'disabled'}>PDF / yazdır</button></div>`;
 });
}
V.quote_after=()=>{qResults();const sb=$('#svcBox');if(sb)sb.ontoggle=()=>ST.svcOpen=sb.open};
function qHandler(e){
 const el=e.target;const p=el.dataset.q;if(!p)return;
 if(e.type==='change'&&el.tagName==='INPUT'&&el.type!=='checkbox')return;
 if(e.type==='input'&&(el.tagName==='SELECT'||el.type==='checkbox'))return;
 const d=ST.qDraft;
 let v=el.type==='checkbox'?el.checked:el.value;
 if(el.type==='number'){const n=num(v);if(n<0){toast('Negatif değer girilemez.',true);el.value=0;v=0}else v=n;if(/^(ad|ch|inf|mkN|mdN|valid)$|^rooms\.|\.qty$/.test(p)&&v%1){v=Math.floor(v);el.value=v}}
 const svcSel=p.match(/^svcs\.(\d+)\.svcId$/);
 if(svcSel){const i=+svcSel[1];const s=byId('services',v);if(s){d.svcs[i]=svcFromBank(s,d.svcs[i].key,d.svcs[i].label,d.svcs[i].on,d.svcs[i]);render();return}d.svcs[i].svcId='';return}
 qSet(p,v);
 if(/^svcs\.\d+\.cur$/.test(p)){const i=+p.split('.')[1];d.svcs[i].rate=rate(v);render();return}
 if(/^svcs\.\d+\.(basis|on)$/.test(p)||['chMode','infMode','useMk','useMd'].includes(p)){if(['useMk','useMd'].includes(p))resolveCols(d);render();return}
 if(/\.rate$/.test(p)&&!(num(v)>0))toast('Kur sıfırdan büyük olmalıdır.',true);
 if(['travel','mkN','mdN','order'].includes(p))resolveCols(d);
 const m=p.match(/^cols\.(\d)\.(mk|md)Name$/);if(m){const c=d.cols[+m[1]];const st=stayStarts(d);c[m[2]]=v?resolveHotel(m[2]==='mk'?'Mekke':'Medine',v,st[m[2]],m[2]==='mk'?d.mkN:d.mdN):null}
 qResults();
}
ACT.qReset=()=>confirmBox('Yeni boş teklif başlatılsın mı? Kaydedilmemiş değişiklikler kaybolur.',()=>{ST.qDraft=newDraft();render()});
ACT.qRefresh=()=>{const d=ST.qDraft;resolveCols(d);d.svcs=d.svcs.map(s=>{const b=s.svcId&&byId('services',s.svcId);return b?svcFromBank(b,s.key,s.label,s.on,s):{...s,rate:rate(s.cur)}});render();toast('Otel ve hizmet fiyatları güncel fiyat bankası ve kurlardan yenilendi.')};
ACT.qSvcAdd=()=>{ST.qDraft.svcs.push({key:'x'+uid(),label:'İlave hizmet',on:true,basis:'kisi',a:0,c:0,i:0,qty:1,days:0,cur:'USD',rate:1,svcId:''});render()};
ACT.qSvcDel=i=>{ST.qDraft.svcs.splice(+i,1);render()};
function quoteStatus(q){if(['Hazırlanıyor','Gönderildi'].includes(q.status)&&q.validUntil&&q.validUntil<today())return'Süresi doldu';return q.status}
function showWa(text,pdfFn){openModal('WhatsApp teklif metni',`<p class="hint">Bu metinde maliyet, kâr, tedarikçi ve alış fiyatı bilgisi bulunmaz.</p><pre class="wa" id="waT">${esc(text)}</pre>`,[{t:'Metni kopyala',fn:()=>{navigator.clipboard?navigator.clipboard.writeText(text).then(()=>toast('Kopyalandı.'),()=>fallbackCopy(text)):fallbackCopy(text)}},{t:"WhatsApp'ta aç",cls:'red',fn:()=>window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank')},...(pdfFn?[{t:'PDF / yazdır',fn:pdfFn}]:[])])}
function fallbackCopy(t){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');toast('Kopyalandı.')}catch(e){toast('Kopyalanamadı; metni elle seçin.',true)}ta.remove()}
ACT.qWa=i=>{const d=ST.qDraft;const r=calcQuote(d,d.cols[+i]);if(!r.ok){toast(r.errs[0],true);return}showWa(waText(d,+i,r,d.no),()=>printQuote(d,+i,r,d.no))};
ACT.qPdf=i=>{const d=ST.qDraft;const r=calcQuote(d,d.cols[+i]);if(!r.ok){toast(r.errs[0],true);return}printQuote(d,+i,r,d.no)};
ACT.qSave=i=>{
 const d=ST.qDraft;i=+i;const r=calcQuote(d,d.cols[i]);if(!r.ok){toast(r.errs[0],true);return}
 if(!d.customer){toast('Müşteri adını giriniz.',true);$('[data-q="customer"]').focus();return}
 const snap=JSON.parse(JSON.stringify(d));delete snap.id;delete snap.no;
 const results=d.cols.map(c=>c.on?calcQuote(d,c):null);
 const base={customer:d.customer,phone:d.phone,travel:d.travel,validDays:num(d.valid)||7,cat:i,catName:d.cols[i].name,cost:r.total,sale:r.sale,profit:r.profit,margin:r.margin,input:snap,results};
 let q=d.id&&byId('quotes',d.id);
 if(q){Object.assign(q,base,{updated:today()});toast(`${q.no} güncellendi.`)}
 else{DB.seq.quote=(DB.seq.quote||0)+1;q={id:uid(),no:`TK-${today().slice(0,4)}-${String(DB.seq.quote).padStart(4,'0')}`,date:today(),status:'Hazırlanıyor',...base};DB.quotes.push(q);d.id=q.id;d.no=q.no;toast(`Teklif ${q.no} kaydedildi.`)}
 q.validUntil=addDays(q.date,q.validDays);save();render();
};

/* ---------- 11 Teklif arşivi ---------- */
V.qarch=()=>{
 const list=DB.quotes.slice().sort((a,b)=>b.no.localeCompare(a.no));
 return`<div class="toolbar"><button class="btn red" data-act="qNew">+ Yeni hızlı teklif</button><span class="hint">Kaydedilen tekliflerin fiyatları sabittir; fiyat bankasındaki değişiklikler eski teklifleri etkilemez.</span></div>
 ${tbl([{h:'Teklif no',f:q=>`<b>${esc(q.no)}</b>${demoTag(q)}`},{h:'Müşteri',f:q=>`${esc(q.customer)}<div class="hint">${esc(q.phone||'')}</div>`},{h:'Teklif tarihi',f:q=>fdate(q.date)},{h:'Seyahat',f:q=>fdate(q.travel)},{h:'Geçerlilik',f:q=>fdate(q.validUntil)},{h:'Kategori',f:q=>esc(q.catName)},
  {h:'Maliyet',n:1,f:q=>usd(q.cost)},{h:'Satış',n:1,f:q=>usd(q.sale)},{h:'Beklenen kâr',n:1,f:q=>`<span class="${cls(q.profit)}">${usd(q.profit)}</span>`},
  {h:'Durum',f:q=>{const s=quoteStatus(q);return`<select data-qst="${q.id}" style="width:auto">${optsHtml(QUOTE_STATUS,s)}</select>${q.orgId?`<div><a class="btn lnk" data-act="orgOpen" data-id="${q.orgId}">→ Organizasyon</a></div>`:''}`}},
  {h:'',f:q=>`<button class="btn sm" data-act="qOpen" data-id="${q.id}">Aç / düzenle</button> <button class="btn lnk" data-act="qCopy" data-id="${q.id}">Kopyala</button> <button class="btn lnk" data-act="qArWa" data-id="${q.id}">WhatsApp</button> <button class="btn lnk" data-act="qArPdf" data-id="${q.id}">PDF</button> ${quoteStatus(q)==='Kabul edildi'&&!q.orgId?`<button class="btn sm red" data-act="qConv" data-id="${q.id}">Organizasyona dönüştür</button>`:''} <button class="btn lnk d" data-act="qDel" data-id="${q.id}">Sil</button>`}],list)}`;
};
V.qarch_after=()=>{$$('[data-qst]').forEach(s=>s.onchange=()=>{const q=byId('quotes',s.dataset.qst);q.status=s.value;if(s.value!=='Süresi doldu'&&quoteStatus(q)==='Süresi doldu'){q.validUntil=addDays(today(),q.validDays||7);toast('Geçerlilik süresi bugünden itibaren uzatıldı.')}save();render()})};
ACT.qNew=()=>{ST.qDraft=newDraft();go('quote')};
ACT.qOpen=id=>{const q=byId('quotes',id);ST.qDraft={...migrateDraft(JSON.parse(JSON.stringify(q.input))),id:q.id,no:q.no};go('quote')};
ACT.qCopy=id=>{const q=byId('quotes',id);ST.qDraft=migrateDraft(JSON.parse(JSON.stringify(q.input)));toast('Teklif kopyalandı; kaydettiğinizde yeni numara alır.');go('quote')};
ACT.qArWa=id=>{const q=byId('quotes',id);const d=migrateDraft(JSON.parse(JSON.stringify(q.input)));d._validUntil=q.validUntil;const r=q.results[q.cat]||calcQuote(d,d.cols[q.cat]);showWa(waText(d,q.cat,r,q.no),()=>printQuote(d,q.cat,r,q.no))};
ACT.qArPdf=id=>{const q=byId('quotes',id);const d=migrateDraft(JSON.parse(JSON.stringify(q.input)));d._validUntil=q.validUntil;const r=q.results[q.cat]||calcQuote(d,d.cols[q.cat]);printQuote(d,q.cat,r,q.no)};
ACT.qDel=id=>confirmBox('Teklif silinsin mi?',()=>{DB.quotes=DB.quotes.filter(q=>q.id!==id);save();render()},'Sil');
ACT.qConv=id=>{
 const q=byId('quotes',id);const d=migrateDraft(JSON.parse(JSON.stringify(q.input))),c=d.cols[q.cat],r=q.results[q.cat];
 confirmBox(`${q.no} numaralı teklif yeni bir organizasyona dönüştürülsün mü?\n\nOtel konaklamaları (tarih ve fiyat dönemleriyle), uçak ve seçili hizmetler teklifteki fiyatlarla TAHMİNİ maliyet olarak aktarılır. Gerçekleşen maliyetleri sonradan girersiniz.`,()=>{
  const A=num(d.ad),Cc=num(d.ch),In=num(d.inf),T=A+Cc+In,N=num(d.useMk?d.mkN:0)+num(d.useMd?d.mdN:0);
  const o={id:uid(),created:today(),code:q.no.replace('TK','ORG'),name:`${q.customer} – ${c.name}`,company:DB.settings.companies[0],category:ORG_CATS.includes(c.name)?c.name:'Deluxe / VIP',dep:d.travel||today(),ret:addDays(d.travel||today(),N),
   paidPax:T,freePax:0,planCh:Cc,planInf:In,staff:0,mkHotel:c.mk?c.mk.name:'',mdHotel:c.md?c.md.name:'',mkN:num(d.useMk?d.mkN:0),mdN:num(d.useMd?d.mdN:0),airline:'',status:'Planlama',notes:`${q.no} teklifinden oluşturuldu. Satış: ${usd(r.sale)}`,quoteId:q.id};
  DB.orgs.push(o);addTemplateCosts(o.id);
  const L=DB.costs.filter(x=>x.orgId===o.id);
  const st=stayStarts(d);
  [['C','Mekke',c.mk,st.mk,d.useMk],['D','Medine',c.md,st.md,d.useMd]].forEach(([cat,city,h,start,use])=>{if(!h||!use)return;let cur=start||o.dep;
   h.segs.forEach(sg=>{const from=sg.from||cur,to=sg.to||addDays(from,sg.nights);cur=to;
    [1,2,3,4,5,'x'].forEach(k=>{const n=k==='x'?num(d.rooms.eb)+(d.chMode==='extra'?Cc:0):num(d.rooms['r'+k]);const p=num(sg.prices[k==='x'?'px':'p'+k]);if(n>0&&p>0)DB.costs.push({id:uid(),orgId:o.id,cat,calc:'otel',per:'',cap:String(k),hotel:h.name,name:`${h.name} · ${STAY_ROOMS.find(x=>x[0]===String(k))[1]}`,checkIn:from,checkOut:to,days:sg.nights,qty:n,used:'',est:p,unit:0,cur:sg.cur,rate:sg.rate,vendorId:'',locked:false,note:'Tekliften',hidden:false,pctMode:false})})})});
  const setL=(cat,name,qty,days,price,cur,rt)=>{const l=L.find(x=>x.cat===cat&&x.name===name);if(l&&qty>0&&price>0){Object.assign(l,{qty,days,est:price,cur,rate:rt});return true}return false};
  const MAP={vize:['B','Umre vizesi'],kart:['B','Diyanet kartı'],yemek:['G','Mekke yemek'],otobus:['E','Cidde–Mekke transferi'],ozel:['E','İlave araç ve taksi'],treneko:['E','Hızlı tren ekonomi'],trenbus:['E','Hızlı tren business'],bavul:['E','Bavul nakliyesi'],mkz:['F','Mekke ziyaretleri'],mdz:['F','Medine ziyaretleri'],taif:['F','Taif'],bedir:['F','Bedir'],rehber:['H','Yerel rehber'],malzeme:['I','Umre çantası'],zemzem:['I','Zemzem'],diger:['K','Diğer giderler']};
  d.svcs.filter(s=>s.on).forEach(s=>{const rt=num(s.rate)||rate(s.cur);const qy=num(s.qty)||1;const days=/gun$/.test(s.basis)?(num(s.days)||N):0;
   if(s.key==='ucak'){setL('A','Yetişkin uçak bileti',A,0,num(s.a)*qy,s.cur,rt);setL('A','Çocuk uçak bileti',Cc,0,num(s.c)*qy,s.cur,rt);setL('A','Bebek uçak bileti',In,0,num(s.i)*qy,s.cur,rt);return}
   const grp=/^grup/.test(s.basis);const avg=grp?num(s.a):div(num(s.a)*A+num(s.c)*Cc+num(s.i)*In,T)*qy;
   const vals=grp?{calc:days?'yemek':'adet',qty:qy,days,est:num(s.a)}:{calc:days?'yemek':'adet',qty:T,days,est:avg};
   const m=MAP[s.key];let l=m&&L.find(x=>x.cat===m[0]&&x.name===m[1]&&!num(x.est));
   if(!l){l={id:uid(),orgId:o.id,cat:'K',name:s.label,per:'',vendorId:'',unit:0,pctMode:false,hidden:false,locked:false};DB.costs.push(l)}
   Object.assign(l,vals,{cur:s.cur,rate:rt,note:'Tekliften: '+s.label});});
  // çocuk / bebek sabit-günlük konaklama ücretleri
  const fee=(n,mode,f,label)=>{if(n>0&&['fixed','daily'].includes(mode)&&num(f)>0)DB.costs.push({id:uid(),orgId:o.id,cat:'C',calc:'adet',per:'',name:label,qty:n,days:0,est:mode==='daily'?num(f)*N:num(f),unit:0,cur:'USD',rate:1,vendorId:'',locked:false,note:'Tekliften',hidden:false,pctMode:false})};
  fee(Cc,d.chMode,d.chFee,'Çocuk konaklama ücreti');fee(In,d.infMode,d.infFee,'Bebek konaklama ücreti');
  q.orgId=o.id;save();toast('Organizasyon oluşturuldu.');go('org',{orgId:o.id});
 },'Dönüştür');
};

/* ---------- 12 Raporlar ---------- */
const REPORTS=[['pl','Organizasyon kâr-zarar raporu'],['paxdebt','Yolcu borç listesi'],['coll','Tahsilat raporu'],['vdebt','Firma borç listesi'],['vpay','Firma ödeme raporu'],['acc','Kasa ve banka hareketleri'],['cat','Maliyet kategori raporu'],['cmp','Organizasyon karşılaştırması'],['month','Aylık gelir-gider raporu'],['year','Yıllık kârlılık raporu'],['quote','Teklif kârlılık raporu'],['estact','Tahmini ve gerçekleşen maliyet karşılaştırması'],['analiz','Maliyet ve kârlılık analizi (organizasyon)']];
function reportData(id){
 const orgs=DB.orgs.filter(o=>!ST.orgId||o.id===ST.orgId);const inOrg=x=>!ST.orgId||x.orgId===ST.orgId;
 switch(id){
  case 'pl':return{h:['Kod','Organizasyon','Durum','Net satış','Gerçekleşen maliyet','Kâr/zarar','Marj %','Tahsilat','Kalan alacak','Ödeme','Kalan firma borcu','Nakit akışı','Kur farkı','Sonuç'],rows:orgs.map(o=>{const p=orgPL(o);return[o.code,o.name,o.status,p.net,p.act,p.profit,p.margin,p.coll,p.receivable,p.paid,p.vendorRem,p.cash,p.fx,p.provisional?'GEÇİCİ (eksik maliyet: '+p.missing+')':'Kesin']}),tot:[3,4,5,7,8,9,10,11,12]};
  case 'paxdebt':return{h:['Organizasyon','Yolcu','Telefon','Grup','Net satış','Döviz','Tahsil edilen','Kalan borç','Kalan USD'],rows:DB.passengers.filter(inOrg).filter(p=>p.type==='paid').map(p=>{const k=paxCalc(p);return[byId('orgs',p.orgId)?.code||'',p.name,p.phone||'',p.group||'',k.net,k.cur,k.collCur,k.bal,k.balUSD]}).filter(r=>Math.abs(r[8])>0.004).sort((a,b)=>b[8]-a[8]),tot:[8]};
  case 'coll':return{h:['Tarih','Organizasyon','Yolcu','Tür','Tutar','Döviz','İşlem kuru','USD','Yöntem','Hesap','Dekont'],rows:DB.collections.filter(inOrg).sort((a,b)=>a.date.localeCompare(b.date)).map(c=>[fdate(c.date),byId('orgs',c.orgId)?.code||'',byId('passengers',c.paxId)?.name||'',(COLL_TYPES.find(t=>t[0]===c.type)||[])[1],sgn(c)*num(c.amount),c.cur,num(c.rate),sgn(c)*num(c.usd),c.method,accName(c.accountId),c.receipt||'']),tot:[7]};
  case 'vdebt':return{h:['Firma','Ülke','Hizmet','Toplam borç (USD)','Ödenen','Kalan'],rows:DB.vendors.map(v=>{const k=vendorCalc(v);return[v.name,v.country||'',v.service||'',k.debt,k.paid,k.rem]}),tot:[3,4,5]};
  case 'vpay':return{h:['Tarih','Firma','Organizasyon','Maliyet kaydı','Tutar','Döviz','Kur','USD','Hesap'],rows:DB.payments.filter(inOrg).sort((a,b)=>a.date.localeCompare(b.date)).map(p=>{const c=byId('costs',p.costId);return[fdate(p.date),vendorName(p.vendorId),byId('orgs',p.orgId)?.code||'',c?c.name:'Avans/genel',num(p.amount),p.cur,num(p.rate),num(p.usd),accName(p.accountId)]}),tot:[7]};
  case 'acc':return{h:['Tarih','Hesap','Döviz','Tür','Açıklama','Giriş','Çıkış'],rows:accMoves(ST.accId||'').map(m=>[fdate(m.date),accName(m.acc),byId('accounts',m.acc)?.cur||'',m.kind,m.desc,m.in,m.out])};
  case 'cat':{const m={};DB.costs.filter(inOrg).forEach(c=>{const k=costCalc(c);const x=m[c.cat]||(m[c.cat]={e:0,a:0,p:0,r:0});x.e+=k.estUSD;x.a+=k.actUSD;x.p+=k.paidUSD;x.r+=k.remUSD});const T=sum(Object.values(m),x=>x.a);
   return{h:['Kategori','Tahmini (USD)','Gerçekleşen (USD)','Pay %','Ödenen','Kalan borç'],rows:Object.keys(m).sort().filter(k=>m[k].e||m[k].a).map(k=>[k+' – '+CAT_NAME[k],m[k].e,m[k].a,div(m[k].a,T)*100,m[k].p,m[k].r]),tot:[1,2,4,5]}}
  case 'cmp':return{h:['Kod','Organizasyon','Kategori','Gidiş','Ücretli yolcu','Net satış','Maliyet','Ücretli yolcu başı satış','Ücretli yolcu başı maliyet','Ücretli yolcu başı kâr','Marj %'],rows:orgs.map(o=>{const p=orgPL(o);return[o.code,o.name,o.category,fdate(o.dep),num(o.paidPax),p.net,p.act,div(p.net,num(o.paidPax)),p.perPaid,p.profitPerPaid,p.margin]})};
  case 'month':{const m={};const g=k=>m[k]||(m[k]={ci:0,co:0,s:0,c:0});
   DB.collections.filter(inOrg).forEach(c=>{g(c.date.slice(0,7)).ci+=sgn(c)*num(c.usd)});DB.payments.filter(inOrg).forEach(p=>{g(p.date.slice(0,7)).co+=num(p.usd)});
   orgs.filter(o=>o.status!=='İptal'&&o.dep).forEach(o=>{const p=orgPL(o);const x=g(o.dep.slice(0,7));x.s+=p.net;x.c+=p.act});
   return{h:['Ay','Tahsilat (nakit giriş)','Ödeme (nakit çıkış)','Nakit akışı','Satış geliri (gidiş ayına göre)','Maliyet','Kâr'],rows:Object.keys(m).sort().map(k=>[k.slice(5)+'.'+k.slice(0,4),m[k].ci,m[k].co,m[k].ci-m[k].co,m[k].s,m[k].c,m[k].s-m[k].c]),tot:[1,2,3,4,5,6]}}
  case 'year':{const m={};orgs.filter(o=>o.status!=='İptal'&&o.dep).forEach(o=>{const p=orgPL(o);const y=o.dep.slice(0,4);const x=m[y]||(m[y]={n:0,px:0,s:0,c:0});x.n++;x.px+=num(o.paidPax);x.s+=p.net;x.c+=p.act});
   return{h:['Yıl','Organizasyon','Ücretli yolcu','Net satış','Maliyet','Kâr','Marj %'],rows:Object.keys(m).sort().map(y=>[y,m[y].n,m[y].px,m[y].s,m[y].c,m[y].s-m[y].c,div(m[y].s-m[y].c,m[y].s)*100])}}
  case 'quote':return{h:['Teklif no','Tarih','Müşteri','Kategori','Durum','Maliyet','Satış','Beklenen kâr','Marj %'],rows:DB.quotes.map(q=>[q.no,fdate(q.date),q.customer,q.catName,quoteStatus(q),q.cost,q.sale,q.profit,q.margin]),tot:[5,6,7]};
  case 'analiz':return{h:['Kod','Organizasyon','Ücretsiz yolcu maliyeti','Personel maliyeti','Boş yatak maliyeti','Kullanılmayan oda maliyeti','İptal kaynaklı maliyet','İptal kesintileri','İadeler','Kur farkı','Kişi başı ortak gider'],rows:orgs.map(o=>{const a=orgAnalysis(o);return[o.code,o.name,a.freeCost,a.staffCost,a.emptyCost,a.unusedCost,a.cancelCost,a.cancelFee,a.refunds,a.fx,a.perHead]}),tot:[2,3,4,5,6,7,8,9]};
  case 'estact':{const rows=[];orgs.forEach(o=>{const m={};DB.costs.filter(c=>c.orgId===o.id).forEach(c=>{const k=costCalc(c);const x=m[c.cat]||(m[c.cat]={e:0,a:0});x.e+=k.estUSD;x.a+=k.actUSD});Object.keys(m).sort().forEach(k=>{if(m[k].e||m[k].a)rows.push([o.code,k+' – '+CAT_NAME[k],m[k].e,m[k].a,m[k].a-m[k].e,div(m[k].a-m[k].e,m[k].e)*100])})});
   return{h:['Organizasyon','Kategori','Tahmini','Gerçekleşen','Fark','Fark %'],rows,tot:[2,3,4]}}
 }
 return{h:[],rows:[]};
}
V.rep=()=>{
 const d=reportData(ST.rep);const isNum=d.rows.length?d.rows[0].map(x=>typeof x==='number'):[];
 const pctCol=i=>/%/.test(d.h[i]);const intCol=i=>/yolcu$|^Organizasyon$/i.test(d.h[i])&&isNum[i];
 const fc=(x,i)=>typeof x==='number'?(pctCol(i)?fmt(x,1):intCol(i)?fmt(x,0):fmt(x)):esc(x);
 const tot=d.tot?d.h.map((_,i)=>d.tot.includes(i)?fmt(sum(d.rows,r=>r[i])):i===0?'Toplam':''):null;
 return`<div class="toolbar"><select id="repSel">${optsHtml(REPORTS,ST.rep)}</select>${['acc','vdebt','quote'].includes(ST.rep)?'':orgFilterSel()}${ST.orgId?`<button class="btn red" data-act="finXls" data-id="${ST.orgId}">Organizasyon finans dosyası (20 sayfa)</button>`:''}<button class="btn ghost" onclick="window.print()">Yazdır</button></div>
 <div class="card"><h3>${esc(REPORTS.find(r=>r[0]===ST.rep)[1])}</h3><div class="hint" style="margin-bottom:8px">Tutarlar aksi belirtilmedikçe USD'dir. Satış geliri ile tahsilat, maliyet ile ödeme ayrı gösterilir.</div>
 <div class="tw"><table class="t"><thead><tr>${d.h.map((x,i)=>`<th class="${isNum[i]?'n':''}">${esc(x)}</th>`).join('')}</tr></thead><tbody>${d.rows.length?d.rows.map(r=>`<tr>${r.map((x,i)=>`<td class="${typeof x==='number'?'n':''} ${typeof x==='number'&&/kâr|Fark|Nakit|Kalan/i.test(d.h[i])?cls(x):''}">${fc(x,i)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${d.h.length}" class="mut" style="text-align:center;padding:18px">Kayıt bulunamadı.</td></tr>`}</tbody>${tot&&d.rows.length?`<tfoot><tr>${tot.map((x,i)=>`<td class="${isNum[i]?'n':''}">${x}</td>`).join('')}</tr></tfoot>`:''}</table></div></div>`;
};
V.rep_after=()=>{$('#repSel').onchange=e=>{ST.rep=e.target.value;render()}};
ACT.repXls=()=>{const d=reportData(ST.rep);exportExcel(ST.rep+'-raporu-'+today(),d.h,d.rows)};

/* ---------- 13 Ayarlar ---------- */
V.set=()=>{const s=DB.settings;const nDemo=['orgs','passengers','collections','vendors','payments','hotels','services','quotes'].reduce((n,k)=>n+DB[k].filter(x=>x.demo).length,0);
 return`<div class="card"><h3>Güncel döviz kurları (1 USD =)</h3><div class="fg">${CUR.filter(c=>c!=='USD').map(c=>`<label class="fld"><span>${c}</span><input type="number" min="0" step="any" data-rate="${c}" value="${s.rates[c]}"></label>`).join('')}</div>
 <p class="hint">Güncel kur yalnızca yeni kayıtlara varsayılan olarak gelir. Kayıtlı tahsilat, ödeme ve tekliflerin işlem kurları değişmez.</p><button class="btn" data-act="setRates">Kurları kaydet</button></div>
 <div class="card"><h3>Genel</h3><div class="fg"><label class="fld wide"><span>Şirketler (her satıra bir şirket)</span><textarea id="setComp" rows="3">${esc(s.companies.join('\n'))}</textarea></label>
 <label class="fld"><span>Varsayılan teklif geçerlilik (gün)</span><input type="number" min="1" id="setVal" value="${s.quoteValidity}"></label><label class="fld"><span>Varsayılan satış yuvarlama</span><select id="setRnd">${optsHtml(ROUNDS,String(s.rounding))}</select></label></div><button class="btn" data-act="setGen" style="margin-top:10px">Kaydet</button></div>
 ${excelCard()}
 ${authCard()}
 <div class="card"><h3>Veri yönetimi</h3><p class="hint">Veriler bu tarayıcıda yerel olarak saklanır (localStorage). Düzenli olarak JSON yedeği alın. Farklı bilgisayar/tarayıcıda veriler görünmez.</p>
 <div class="row"><button class="btn" data-act="backup">JSON yedek indir</button><button class="btn ghost" data-act="restore">JSON yedekten geri yükle</button><button class="btn ghost" data-act="demoLoad">Demo verilerini yükle</button><button class="btn red" data-act="demoClear">Demo verilerini temizle (${nDemo})</button><button class="btn red" data-act="wipe">Tüm verileri sil – boş başla</button></div>
 <p class="hint" style="margin-top:10px">Kayıt sayıları: ${['orgs','passengers','collections','costs','vendors','payments','accounts','hotels','services','quotes'].map(k=>`${k}: ${DB[k].length}`).join(' · ')}</p></div>
 <div class="card"><h3>Hakkında</h3><p class="hint">İsmail Coşar Turizm – Umre Finans, Maliyet ve Teklif Yönetim Sistemi · V1.6 FINAL · Veri şeması ${DB.meta.schema}${DB.meta.migratedFrom?' (V'+DB.meta.migratedFrom+' verisinden aktarıldı)':''}. Ana hesap para birimi USD. Tarih formatı GG.AA.YYYY.</p></div>`};
ACT.setRates=()=>{const e=[];$$('[data-rate]').forEach(i=>{const n=num(i.value);if(!(n>0))e.push(i.dataset.rate)});if(e.length){toast('Geçersiz kur: '+e.join(', ')+' (sıfırdan büyük olmalı)',true);return}$$('[data-rate]').forEach(i=>DB.settings.rates[i.dataset.rate]=num(i.value));save();render();toast('Kurlar kaydedildi. Eski işlemler etkilenmedi.')};
ACT.setGen=()=>{const c=$('#setComp').value.split('\n').map(x=>x.trim()).filter(Boolean);if(!c.length){toast('En az bir şirket giriniz.',true);return}DB.settings.companies=c;DB.settings.quoteValidity=Math.max(1,num($('#setVal').value));DB.settings.rounding=num($('#setRnd').value);save();toast('Ayarlar kaydedildi.')};
ACT.backup=()=>{saveNow();download(`umre-finans-yedek-${today()}.json`,JSON.stringify(DB,null,1),'application/json');toast('Yedek indirildi.')};
ACT.restore=()=>pickFile('.json',f=>{const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d||!Array.isArray(d.orgs)||!d.settings)throw new Error('Geçerli bir Umre Finans yedeği değil');confirmBox('Mevcut tüm veriler yedekteki verilerle değiştirilecek. Devam edilsin mi?',()=>{DB=d;load2();saveNow();ST.orgId='';ST.qDraft=null;render();toast('Yedek geri yüklendi.')})}catch(e){toast('Yedek okunamadı: '+e.message,true)}};r.readAsText(f)});
function load2(){const e=emptyDB();for(const k in e)if(DB[k]===undefined)DB[k]=e[k];for(const k in e.settings)if(DB.settings[k]===undefined)DB.settings[k]=e.settings[k]}
ACT.demoLoad=()=>{if(DB.orgs.some(o=>o.demo)){toast('Demo veriler zaten yüklü.',true);return}seedDemo();saveNow();ST.qDraft=null;render();toast('Demo veriler yüklendi.')};
ACT.demoClear=()=>confirmBox('DEMO olarak işaretli tüm kayıtlar (organizasyonlar, yolcular, tahsilatlar, maliyetler, firmalar, ödemeler, oteller, hizmetler, teklifler, demo hesap hareketleri) silinsin mi?',()=>{
 const demoOrg=new Set(DB.orgs.filter(o=>o.demo).map(o=>o.id));
 ['passengers','collections','costs','payments'].forEach(k=>DB[k]=DB[k].filter(x=>!x.demo&&!demoOrg.has(x.orgId)));
 ['orgs','vendors','hotels','services','quotes','transfers'].forEach(k=>DB[k]=DB[k].filter(x=>!x.demo));
 DB.accounts.forEach(a=>{if(a.demo){a.opening=0;delete a.demo}});
 ST.orgId='';ST.qDraft=null;saveNow();render();toast('Demo veriler temizlendi.')},'Temizle');
ACT.wipe=()=>confirmBox('TÜM veriler kalıcı olarak silinecek. Önce JSON yedek almanız önerilir. Devam edilsin mi?',()=>{DB=emptyDB();DB.accounts=defaultAccounts();ST.orgId='';ST.qDraft=null;saveNow();render();toast('Tüm veriler silindi.')},'Hepsini sil');

/* ---------- Demo verileri (tamamen kurgusal, DEMO işaretli) ---------- */
function seedDemo(){
 const D={demo:true};const R=DB.settings.rates;
 if(!DB.accounts.length)DB.accounts=defaultAccounts();
 const acc=c=>DB.accounts.find(a=>a.cur===c&&a.type==='kasa');
 acc('USD').opening=5000;acc('USD').demo=true;acc('TRY').opening=50000;acc('TRY').demo=true;
 const bank={id:uid(),name:'DEMO Banka TL hesabı',type:'banka',cur:'TRY',bank:'Demo Bank',iban:'TR00 0000 0000 0000 0000 0000 00',opening:250000,openingDate:addDays(today(),-60),...D};DB.accounts.push(bank);
 const bankU={id:uid(),name:'DEMO Banka USD hesabı',type:'banka',cur:'USD',bank:'Demo Bank',iban:'',opening:20000,openingDate:addDays(today(),-60),...D};DB.accounts.push(bankU);
 const H=(name,city,category,stars,distance,shuttle,meal,p,cur,season,start,end)=>({id:uid(),name,city,category,stars,distance,shuttle,meal,p1:p[0],p2:p[1],p3:p[2],p4:p[3],p5:p[4],px:p[5],cur,season,start,end,supplier:'DEMO Otel Tedarik',notes:'',...D});
 const y=today().slice(0,4),y1=String(+y+1);
 DB.hotels.push(
  H('DEMO Mekke Ekonomi Otel','Mekke','Ekonomik',3,'1.200 m','Servis var','Kahvaltı',[300,320,360,400,440,90],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Mekke Yürüyüş Otel','Mekke','Yürüme mesafeli',4,'450 m','Yürüme mesafesi','Kahvaltı',[520,560,620,680,0,140],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Mekke Harem 5*','Mekke','5 yıldızlı',5,'150 m','Yürüme mesafesi','Yarım pansiyon',[900,950,1050,1150,0,250],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Mekke Royal Deluxe','Mekke','Deluxe / VIP',5,'50 m','Yürüme mesafesi','Tam pansiyon',[1700,1800,2000,0,0,450],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Mekke Harem 5*','Mekke','5 yıldızlı',5,'150 m','Yürüme mesafesi','Yarım pansiyon',[1800,1900,2100,2300,0,500],'SAR','Ramazan',`${y1}-02-15`,`${y1}-03-20`),
  H('DEMO Medine Ekonomi Otel','Medine','Ekonomik',3,'900 m','Servis var','Kahvaltı',[250,270,300,330,360,80],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Medine Yürüyüş Otel','Medine','Yürüme mesafeli',4,'300 m','Yürüme mesafesi','Kahvaltı',[420,450,500,550,0,120],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Medine Mescid 5*','Medine','5 yıldızlı',5,'100 m','Yürüme mesafesi','Yarım pansiyon',[750,800,880,960,0,200],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Medine Royal Deluxe','Medine','Deluxe / VIP',5,'30 m','Yürüme mesafesi','Tam pansiyon',[1400,1500,1650,0,0,380],'SAR','Normal',`${y}-01-01`,`${y1}-06-30`),
  H('DEMO Medine Eski Fiyat Otel','Medine','Ekonomik',3,'1.500 m','Servis var','Yemeksiz',[200,220,250,280,0,60],'SAR','Özel dönem',`${+y-1}-01-01`,`${+y-1}-12-31`));
 const S=(type,name,basis,a,c,i,cur,def)=>({id:uid(),type,name,basis,a,c,i,cur,def,notes:'',...D});
 DB.services.push(S('Uçak','İstanbul–Cidde/Medine gidiş-dönüş','kisi',650,520,120,'USD',true),S('Vize','Umre vizesi','kisi',120,120,120,'USD',true),S('Diyanet kartı','Diyanet umre kartı','kisi',35,35,0,'USD',true),
  S('Hızlı tren ekonomi','Mekke–Medine hızlı tren ekonomi','kisi',150,75,0,'SAR',true),S('Hızlı tren business','Mekke–Medine hızlı tren business','kisi',260,130,0,'SAR',false),S('Otobüs transferi','Havalimanı ve şehirlerarası otobüs (araç)','grup',1800,0,0,'SAR',true),
  S('Özel araç transferi','VIP GMC transfer (araç)','grup',900,0,0,'SAR',true),S('Bavul transferi','Bavul nakliyesi (grup)','grup',300,0,0,'SAR',true),S('Mekke ziyaretleri','Mekke ziyaretleri','kisi',15,10,0,'USD',true),S('Medine ziyaretleri','Medine ziyaretleri','kisi',10,5,0,'USD',true),S('Taif','Taif turu','kisi',45,30,0,'USD',true),S('Bedir','Bedir turu','kisi',35,25,0,'USD',true),S('Zemzem','Zemzem (5 lt)','kisi',5,5,0,'USD',true),S('Yemek','Akşam yemeği','kisigun',8,5,0,'USD',true),S('Rehberlik','İrşad / rehberlik (grup)','grup',300,0,0,'USD',true),S('Yolcu malzemeleri','Umre seti (çanta, ihram, kitap)','kisi',40,25,0,'USD',true),
  S('Otobüs','Mekke–Medine otobüs (araç)','grup',2200,0,0,'SAR',false),S('Diğer hizmetler','İlave hizmetler (grup)','grup',0,0,0,'USD',true));
 const V1={id:uid(),name:'DEMO Havayolu A.Ş.',country:'Türkiye',service:'Havayolu',contact:'0212 000 00 00',...D},V2={id:uid(),name:'DEMO Mekke Otel Tedarik',country:'Suudi Arabistan',service:'Otel',contact:'+966 00 000 0000',...D},
  V3={id:uid(),name:'DEMO Transfer Co.',country:'Suudi Arabistan',service:'Transfer',contact:'+966 00 000 0001',...D},V4={id:uid(),name:'DEMO Vize Hizmetleri',country:'Suudi Arabistan',service:'Vize',contact:'+966 00 000 0002',...D};
 DB.vendors.push(V1,V2,V3,V4);
 const mkOrg=(code,name,category,dep,days,paid,free,staff,mk,md,mkN,mdN,status)=>{const o={id:uid(),code,name,company:DB.settings.companies[0],category,dep,ret:addDays(dep,days),paidPax:paid,freePax:free,staff,totalPax:paid+free,mkHotel:mk,mdHotel:md,mkN,mdN,airline:'DEMO Havayolu',status,notes:'Örnek organizasyon – DEMO',created:today(),...D};DB.orgs.push(o);addTemplateCosts(o.id,true);return o};
 const o1=mkOrg('DEMO-01','DEMO Ekonomik Umre (10 gün)','Ekonomik',addDays(today(),-20),10,8,1,1,'DEMO Mekke Ekonomi Otel','DEMO Medine Ekonomi Otel',5,4,'Tamamlandı');
 const o2=mkOrg('DEMO-02','DEMO 5 Yıldızlı Umre (12 gün)','5 yıldızlı',addDays(today(),25),12,6,0,1,'DEMO Mekke Harem 5*','DEMO Medine Mescid 5*',6,5,'Satışta');
 const set=(o,cat,name,v)=>{const c=DB.costs.find(x=>x.orgId===o.id&&x.cat===cat&&x.name===name);Object.assign(c,v);if(v.cur)c.rate=v.rate||R[v.cur]};
 // Organizasyon 1 maliyetleri (yolcu 9 + personel 1 = 10 kişi)
 set(o1,'A','Yetişkin uçak bileti',{qty:10,est:640,unit:650,cur:'USD',vendorId:V1.id});
 set(o1,'B','Umre vizesi',{qty:10,est:120,unit:120,cur:'USD',vendorId:V4.id});set(o1,'B','Diyanet kartı',{qty:10,est:35,unit:35,cur:'USD'});
 set(o1,'C','Dört kişilik oda',{qty:2,days:5,est:400,unit:390,cur:'SAR',rate:3.75,vendorId:V2.id});set(o1,'C','İki kişilik oda',{qty:1,days:5,est:320,unit:320,cur:'SAR',rate:3.75,vendorId:V2.id});
 set(o1,'D','Dört kişilik oda',{qty:2,days:4,est:330,unit:330,cur:'SAR',rate:3.75,vendorId:V2.id});set(o1,'D','İki kişilik oda',{qty:1,days:4,est:270,unit:280,cur:'SAR',rate:3.75,vendorId:V2.id});
 set(o1,'E','Cidde–Mekke transferi',{qty:1,est:900,unit:900,cur:'SAR',rate:3.75,vendorId:V3.id});set(o1,'E','Hızlı tren ekonomi',{qty:10,est:150,unit:150,cur:'SAR',rate:3.75});
 set(o1,'G','Mekke yemek',{qty:10,days:5,est:8,unit:8,cur:'USD'});set(o1,'G','Medine yemek',{qty:10,days:4,est:8,unit:0,cur:'USD'});
 set(o1,'H','Erkek irşad görevlisi',{qty:1,est:300,unit:300,cur:'USD'});set(o1,'I','Umre çantası',{qty:9,est:12,unit:12,cur:'USD'});
 set(o1,'J','POS komisyonu',{est:1.5,unit:1.5,pctMode:true});
 // Organizasyon 2 (tahmini maliyetler)
 set(o2,'A','Yetişkin uçak bileti',{qty:7,est:700,unit:0,cur:'USD',vendorId:V1.id});set(o2,'B','Umre vizesi',{qty:7,est:120,unit:120,cur:'USD',vendorId:V4.id});
 DB.costs.push({id:uid(),orgId:o2.id,cat:'C',calc:'otel',per:'',cap:'2',hotel:'DEMO Mekke Harem 5*',name:'DEMO Mekke Harem 5* · İki kişilik oda',checkIn:o2.dep,checkOut:addDays(o2.dep,3),days:3,qty:3,used:'',est:950,unit:0,cur:'SAR',rate:3.75,vendorId:V2.id,locked:true,note:'',hidden:false,pctMode:false,demo:true},{id:uid(),orgId:o2.id,cat:'C',calc:'otel',per:'',cap:'2',hotel:'DEMO Mekke Royal Deluxe',name:'DEMO Mekke Royal Deluxe · İki kişilik oda',checkIn:addDays(o2.dep,3),checkOut:addDays(o2.dep,6),days:3,qty:3,used:2,est:1800,unit:0,cur:'SAR',rate:3.75,vendorId:V2.id,locked:false,note:'',hidden:false,pctMode:false,demo:true});set(o2,'D','İki kişilik oda',{qty:3,days:5,est:800,unit:0,cur:'SAR',rate:3.75,vendorId:V2.id});
 set(o2,'C','Tek kişilik oda',{qty:1,days:6,est:900,unit:0,cur:'SAR',rate:3.75,vendorId:V2.id});set(o2,'D','Tek kişilik oda',{qty:1,days:5,est:750,unit:0,cur:'SAR',rate:3.75,vendorId:V2.id});
 // Yolcular
 const P=(o,name,phone,group,room,type,price,cur,disc,extra)=>{const p={id:uid(),no:nextPaxNo(),orgId:o.id,name,phone,group,room,type,price,cur,rate:R[cur],discount:disc||0,extra:extra||0,notes:'',...D};DB.passengers.push(p);return p};
 const p1=P(o1,'DEMO Ahmet Yılmaz','0500 000 00 01','DEMO Yılmaz ailesi','Dört kişilik','paid',1550,'USD',0,0),p2=P(o1,'DEMO Ayşe Yılmaz','0500 000 00 02','DEMO Yılmaz ailesi','Dört kişilik','paid',1550,'USD',0,0),
  p3=P(o1,'DEMO Mehmet Kaya','0500 000 00 03','','Dört kişilik','paid',1550,'USD',50,0),p4=P(o1,'DEMO Fatma Demir','0500 000 00 04','DEMO Demir ailesi','Dört kişilik','paid',66000,'TRY',0,0),
  p5=P(o1,'DEMO Ali Demir','0500 000 00 05','DEMO Demir ailesi','Dört kişilik','paid',66000,'TRY',0,2000),p6=P(o1,'DEMO Zeynep Çelik','0500 000 00 06','','İki kişilik','paid',1750,'USD',0,0),
  p7=P(o1,'DEMO Hasan Öz','0500 000 00 07','','İki kişilik','paid',1750,'USD',0,0),p8=P(o1,'DEMO Emine Şahin','0500 000 00 08','','Dört kişilik','paid',1550,'USD',0,0);
 P(o1,'DEMO Ücretsiz Yolcu','0500 000 00 09','','Dört kişilik','free',0,'USD');
 const px=P(o1,'DEMO İptal Yolcu','0500 000 00 15','','Dört kişilik','paid',1550,'USD');px.status='iptal';px.cancelFee=200;px.cancelCost=120;P(o1,'DEMO Personel İrşad','0500 000 00 10','','İki kişilik','staff',0,'USD');
 const q1=P(o2,'DEMO Mustafa Arslan','0500 000 00 11','DEMO Arslan ailesi','İki kişilik','paid',2600,'USD'),q2=P(o2,'DEMO Hatice Arslan','0500 000 00 12','DEMO Arslan ailesi','İki kişilik','paid',2600,'USD');
 P(o2,'DEMO İbrahim Koç','0500 000 00 13','','Tek kişilik','paid',3300,'USD');const k1=P(o2,'DEMO Yusuf Arslan (çocuk)','','DEMO Arslan ailesi','İki kişilik','paid',1400,'USD');k1.age='child';const k2=P(o2,'DEMO Bebek Arslan','','DEMO Arslan ailesi','İki kişilik','paid',300,'USD');k2.age='infant';P(o2,'DEMO Elif Aydın','0500 000 00 14','','İki kişilik','paid',9750,'SAR');
 // Tahsilatlar
 const C=(o,p,days,amount,cur,rt,method,accId,receipt,type='tahsilat')=>DB.collections.push({id:uid(),date:addDays(today(),days),orgId:o.id,paxId:p.id,type,amount,cur,rate:rt,usd:toUSD(amount,rt),method,accountId:accId,receipt,note:'',...D});
 [p1,p2,p3,p6,p7].forEach((p,i)=>C(o1,p,-50+i,num(p.price)-num(p.discount),'USD',1,'Nakit',acc('USD').id,'DM-'+(100+i)));
 C(o1,p4,-45,40000,'TRY',40.8,'Banka',bank.id,'DM-201');C(o1,p4,-25,26000,'TRY',41.6,'Banka',bank.id,'DM-202');C(o1,p5,-45,68000,'TRY',40.8,'Kredi kartı',bank.id,'DM-203');
 C(o1,p8,-40,1000,'USD',1,'Nakit',acc('USD').id,'DM-301');C(o1,px,-48,1000,'USD',1,'Nakit',acc('USD').id,'DM-302');C(o1,px,-30,800,'USD',1,'Nakit',acc('USD').id,'DM-303','iade');
 C(o2,q1,-5,1000,'USD',1,'Banka',bankU.id,'DM-401');C(o2,q2,-5,1000,'USD',1,'Banka',bankU.id,'DM-402');
 // Firma ödemeleri
 const cost=(o,cat,name)=>DB.costs.find(x=>x.orgId===o.id&&x.cat===cat&&x.name===name);
 const Pay=(days,v,o,c,amount,cur,rt,accId,note)=>DB.payments.push({id:uid(),date:addDays(today(),days),vendorId:v.id,orgId:o?o.id:'',costId:c?c.id:'',amount,cur,rate:rt,usd:toUSD(amount,rt),accountId:accId,note,...D});
 Pay(-40,V1,o1,cost(o1,'A','Yetişkin uçak bileti'),6500,'USD',1,bankU.id,'Bilet ödemesi');
 Pay(-35,V4,o1,cost(o1,'B','Umre vizesi'),1200,'USD',1,acc('USD').id,'Vize ödemesi');
 Pay(-30,V2,o1,cost(o1,'C','Dört kişilik oda'),3900,'SAR',3.75,acc('SAR').id,'Mekke otel ödemesi');
 Pay(-10,V2,o2,null,2000,'USD',1,bankU.id,'Otel avansı (DEMO-02)');
 DB.transfers.push({id:uid(),date:addDays(today(),-32),fromId:acc('USD').id,toId:acc('SAR').id,amountFrom:2000,amountTo:7500,note:'Döviz alımı (DEMO)',...D});
 // Örnek teklif
 const d=newDraft();Object.assign(d,{customer:'DEMO Müşteri',phone:'0500 000 00 99',travel:addDays(today(),45),ad:4,ch:1,inf:0,rooms:{r1:0,r2:0,r3:0,r4:1,r5:0,eb:0},chMode:'nobed'});resolveCols(d);
 const r=calcQuote(d,d.cols[2]);DB.seq.quote=(DB.seq.quote||0)+1;
 DB.quotes.push({id:uid(),no:`TK-${today().slice(0,4)}-${String(DB.seq.quote).padStart(4,'0')}`,date:today(),status:'Gönderildi',customer:d.customer,phone:d.phone,travel:d.travel,validDays:7,validUntil:addDays(today(),7),cat:2,catName:d.cols[2].name,cost:r.total,sale:r.sale,profit:r.profit,margin:r.margin,input:JSON.parse(JSON.stringify(d)),results:d.cols.map(c=>calcQuote(d,c)),...D});
}


/* =========================================================
   V1.1 – Excel şablonları, dışa aktarma ve ön izlemeli içe aktarma (internetsiz XLSX)
   ========================================================= */
const nrm=s=>String(s??'').toLocaleLowerCase('tr').replace(/[\s\/\-–_.]+/g,'');
const orgByCode=c=>DB.orgs.find(o=>nrm(o.code)===nrm(c));
const accByName=n=>DB.accounts.find(a=>nrm(a.name)===nrm(n));
const vendorByName=n=>DB.vendors.find(v=>nrm(v.name)===nrm(n));
const curOf=v=>{const u=String(v||'').trim().toUpperCase();return u==='TL'?'TRY':CUR.includes(u)?u:(u?null:'USD')};
const yes=v=>/^(evet|e|yes|1|true|x)$/i.test(String(v).trim());
const lab=(list,key)=>((list.find(x=>x[0]===key)||[])[1])||'';
const pick=(list,v,def)=>{const n=nrm(v);if(!n)return def;const f=list.find(x=>nrm(x[1])===n||nrm(x[0])===n||nrm(x[1]).startsWith(n));return f?f[0]:null};
const XL={defs:{
 pax:{title:'Yolcu listesi',file:'yolcu-listesi',needOrg:true,
  headers:['Organizasyon Kodu','Ad Soyad','Telefon','Aile / Grup','Oda Tipi','Yaş Grubu','Yolcu Türü','Durum','Satış Fiyatı','Para Birimi','Satış Kuru','İndirim','Ek Hizmet','İptal Kesintisi','Açıklama'],
  example:['ORG-01','Örnek Yolcu','05xx xxx xx xx','Örnek ailesi','İki kişilik','Yetişkin','Ücretli yolcu','Aktif',1500,'USD',1,0,0,0,''],
  help:[['Oda Tipi',ROOM_TYPES.join(', ')],['Yaş Grubu','Yetişkin, Çocuk, Bebek'],['Yolcu Türü','Ücretli yolcu, Ücretsiz yolcu, Personel'],['Durum','Aktif, İptal edildi'],['Para Birimi','USD, SAR, EUR, TRY (TL)']],
  rows:()=>DB.passengers.filter(p=>!ST.orgId||p.orgId===ST.orgId).map(p=>[byId('orgs',p.orgId)?.code||'',p.name,p.phone||'',p.group||'',p.room||'',lab(AGE,p.age||'adult'),lab(PAX_TYPES,p.type),p.status==='iptal'?'İptal edildi':'Aktif',num(p.price),p.cur,num(p.rate),num(p.discount),num(p.extra),num(p.cancelFee),p.notes||'']),
  parse(g,ctx){const org=g('Organizasyon Kodu')?orgByCode(g('Organizasyon Kodu')):byId('orgs',ctx.orgId);const name=g('Ad Soyad');const e=[];
   if(!org)e.push('Organizasyon bulunamadı');if(!name)e.push('Ad soyad boş');const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');
   const room=ROOM_TYPES.find(x=>nrm(x)===nrm(g('Oda Tipi')))||(g('Oda Tipi')?null:'İki kişilik');if(!room)e.push('Geçersiz oda tipi');
   const age=pick(AGE,g('Yaş Grubu'),'adult'),type=pick(PAX_TYPES,g('Yolcu Türü'),'paid');if(!age)e.push('Geçersiz yaş grubu');if(!type)e.push('Geçersiz yolcu türü');
   ['Satış Fiyatı','İndirim','Ek Hizmet','İptal Kesintisi'].forEach(k=>{if(num(g(k))<0)e.push(k+' negatif')});
   const rec={orgId:org&&org.id,name,phone:g('Telefon'),group:g('Aile / Grup'),room,age,type,status:/iptal/i.test(g('Durum'))?'iptal':'aktif',price:num(g('Satış Fiyatı')),cur,rate:num(g('Satış Kuru'))||rate(cur||'USD'),discount:num(g('İndirim')),extra:num(g('Ek Hizmet')),cancelFee:num(g('İptal Kesintisi')),notes:g('Açıklama')};
   const key=[rec.orgId,nrm(name),nrm(rec.phone)].join('|');
   const dup=DB.passengers.some(p=>[p.orgId,nrm(p.name),nrm(p.phone)].join('|')===key);
   return{e,key,dup,label:`${name} – ${org?org.code:'?'} – ${money(rec.price,cur||'')}`,apply:()=>DB.passengers.push({id:uid(),...rec})}}},
 coll:{title:'Tahsilat listesi',file:'tahsilat-listesi',
  headers:['Tarih','Organizasyon Kodu','Yolcu Ad Soyad','İşlem Türü','Tutar','Para Birimi','İşlem Kuru','Ödeme Yöntemi','Hesap Adı','Dekont No','Açıklama'],
  example:['15.01.2027','ORG-01','Örnek Yolcu','Tahsilat',500,'USD',1,'Nakit','USD kasa','MK-001',''],
  help:[['İşlem Türü','Tahsilat, Avans, İade'],['Ödeme Yöntemi',PAY_METHODS.join(', ')],['Hesap Adı','Kasa ve Banka ekranındaki hesap adı; hesabın para birimi işlemle aynı olmalı'],['Tarih','GG.AA.YYYY']],
  rows:()=>DB.collections.filter(c=>!ST.orgId||c.orgId===ST.orgId).map(c=>[fdate(c.date),byId('orgs',c.orgId)?.code||'',byId('passengers',c.paxId)?.name||'',lab(COLL_TYPES,c.type).replace(' (çıkış)',''),num(c.amount),c.cur,num(c.rate),c.method,accName(c.accountId),c.receipt||'',c.note||'']),
  parse(g){const e=[];const date=parseDate(g('Tarih'));if(!date)e.push('Geçersiz tarih');const org=orgByCode(g('Organizasyon Kodu'));if(!org)e.push('Organizasyon bulunamadı');
   const ps=org?DB.passengers.filter(p=>p.orgId===org.id&&nrm(p.name)===nrm(g('Yolcu Ad Soyad'))):[];if(org&&ps.length!==1)e.push(ps.length?'Aynı adlı birden fazla yolcu':'Yolcu bulunamadı');
   const amount=num(g('Tutar'));if(!(amount>0))e.push('Tutar sıfırdan büyük olmalı');const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');
   const rt=num(g('İşlem Kuru'))||rate(cur||'USD');if(!(rt>0))e.push('Geçersiz kur');const type=pick(COLL_TYPES,g('İşlem Türü'),'tahsilat')||'tahsilat';
   const method=PAY_METHODS.find(m=>nrm(m)===nrm(g('Ödeme Yöntemi')))||'Nakit';
   const acc=g('Hesap Adı')?accByName(g('Hesap Adı')):DB.accounts.find(a=>a.cur===cur&&a.type===(method==='Nakit'?'kasa':'banka'))||DB.accounts.find(a=>a.cur===cur);
   if(!acc)e.push('Hesap bulunamadı');else if(acc.cur!==cur)e.push('Hesap para birimi uyuşmuyor');
   const p=ps[0];const rec={date,orgId:org&&org.id,paxId:p&&p.id,type,amount,cur,rate:rt,usd:toUSD(amount,rt),method,accountId:acc&&acc.id,receipt:g('Dekont No'),note:g('Açıklama')};
   const key=[rec.paxId,date,amount.toFixed(2),cur].join('|');
   const dup=DB.collections.some(c=>[c.paxId,c.date,num(c.amount).toFixed(2),c.cur].join('|')===key)||(rec.receipt&&DB.collections.some(c=>c.receipt===rec.receipt));
   return{e,key,dup,label:`${fdate(date)} – ${g('Yolcu Ad Soyad')} – ${money(amount,cur||'')}`,apply:()=>DB.collections.push({id:uid(),...rec})}}},
 hotel:{title:'Otel fiyat bankası',file:'otel-fiyat-bankasi',
  headers:['Otel Adı','Şehir','Kategori','Yıldız','Harem Mesafe','Servis','Yemek','Tek Kişilik','İki Kişilik','Üç Kişilik','Dört Kişilik','Beş Kişilik','İlave Yatak','Para Birimi','Sezon','Başlangıç','Bitiş','Tedarikçi','Açıklama'],
  example:['Örnek Otel','Mekke','Ekonomik',3,'800 m','Servis var','Kahvaltı',300,320,360,400,0,90,'SAR','Normal','01.01.2027','30.06.2027','',''],
  help:[['Şehir','Mekke, Medine'],['Kategori',ORG_CATS.join(', ')],['Sezon',SEASONS.join(', ')],['Fiyatlar','Gecelik ODA fiyatı (kişi başı değil)']],
  rows:()=>DB.hotels.map(h=>[h.name,h.city,h.category,num(h.stars),h.distance||'',h.shuttle||'',h.meal||'',...HKEYS.map(k=>num(h[k])),h.cur,h.season,fdate(h.start),fdate(h.end),h.supplier||'',h.notes||'']),
  parse(g){const e=[];const name=g('Otel Adı');if(!name)e.push('Otel adı boş');const city=['Mekke','Medine'].find(c=>nrm(c)===nrm(g('Şehir')));if(!city)e.push('Şehir Mekke veya Medine olmalı');
   const cat=ORG_CATS.find(c=>nrm(c)===nrm(g('Kategori'))||nrm(c).startsWith(nrm(g('Kategori'))))||'Ekonomik';const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');
   const pr=['Tek Kişilik','İki Kişilik','Üç Kişilik','Dört Kişilik','Beş Kişilik','İlave Yatak'].map(k=>num(g(k)));if(pr.some(x=>x<0))e.push('Negatif fiyat');if(!pr.some(x=>x>0))e.push('Oda fiyatı yok');
   const start=parseDate(g('Başlangıç')),end=parseDate(g('Bitiş'));if(start===null||end===null)e.push('Geçersiz tarih');if(start&&end&&end<start)e.push('Bitiş başlangıçtan önce');
   const season=SEASONS.find(s=>nrm(s)===nrm(g('Sezon')))||'Normal';
   const rec={name,city,category:cat,stars:num(g('Yıldız')),distance:g('Harem Mesafe'),shuttle:g('Servis'),meal:g('Yemek'),...Object.fromEntries(HKEYS.map((k,i)=>[k,pr[i]])),cur,season,start:start||'',end:end||'',supplier:g('Tedarikçi'),notes:g('Açıklama')};
   const key=[nrm(name),city,season,rec.start,rec.end].join('|');const dup=DB.hotels.some(h=>[nrm(h.name),h.city,h.season||'Normal',h.start||'',h.end||''].join('|')===key);
   return{e,key,dup,label:`${name} – ${city} – ${season} ${fdate(rec.start)}–${fdate(rec.end)}`,apply:()=>DB.hotels.push({id:uid(),...rec})}}},
 svc:{title:'Hizmet fiyat bankası',file:'hizmet-fiyat-bankasi',
  headers:['Hizmet Türü','Hizmet Adı','Hesaplama','Yetişkin / Grup Fiyatı','Çocuk Fiyatı','Bebek Fiyatı','Para Birimi','Teklife Varsayılan','Açıklama'],
  example:['Uçak','İstanbul–Cidde gidiş-dönüş','Kişi başı',650,520,120,'USD','Evet',''],
  help:[['Hizmet Türü',SVC_TYPES.join(', ')],['Hesaplama',SVC_BASIS.map(x=>x[1]).join(', ')],['Teklife Varsayılan','Evet / Hayır']],
  rows:()=>DB.services.map(s=>[s.type,s.name,lab(SVC_BASIS,s.basis),num(s.a),num(s.c),num(s.i),s.cur,s.def?'Evet':'Hayır',s.notes||'']),
  parse(g){const e=[];const type=SVC_TYPES.find(t=>nrm(t)===nrm(g('Hizmet Türü')))||null;if(!type)e.push('Geçersiz hizmet türü');const name=g('Hizmet Adı');if(!name)e.push('Hizmet adı boş');
   const basis=pick(SVC_BASIS,g('Hesaplama'),'kisi');if(!basis)e.push('Geçersiz hesaplama');const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');
   const a=num(g('Yetişkin / Grup Fiyatı')),c=num(g('Çocuk Fiyatı')),i=num(g('Bebek Fiyatı'));if(a<0||c<0||i<0)e.push('Negatif fiyat');
   const rec={type,name,basis,a,c,i,cur,def:yes(g('Teklife Varsayılan')),notes:g('Açıklama')};const key=[type,nrm(name)].join('|');const dup=DB.services.some(s=>[s.type,nrm(s.name)].join('|')===key);
   return{e,key,dup,label:`${type} – ${name} – ${money(a,cur||'')}`,apply:()=>DB.services.push({id:uid(),...rec})}}},
 cost:{title:'Maliyet listesi',file:'maliyet-listesi',
  headers:['Organizasyon Kodu','Kategori','Gider Adı','Hesaplama Tipi','Firma','Adet','Gün / Gece','Tahmini Birim Fiyat','Gerçek Birim Fiyat','Para Birimi','İşlem Kuru','Kesin','Açıklama'],
  example:['ORG-01','B','Umre vizesi','Vize (adet×fiyat)','',30,0,120,0,'USD',1,'Hayır',''],
  help:[['Kategori',COST_TPL.map(c=>c[0]+' = '+c[1]).join(', ')],['Hesaplama Tipi',Object.values(CALC).map(c=>c.l).join(', ')],['Kesin','Evet = satın alma kesinleşti (otomatik güncellenmez)'],['Not','Hazır kalemlerle aynı ada sahip boş satırlar güncellenir']],
  rows:()=>DB.costs.filter(c=>(!ST.orgId||c.orgId===ST.orgId)&&(num(c.qty)||num(c.est)||num(c.unit))).map(c=>{const k=costCalc(c);return[byId('orgs',c.orgId)?.code||'',c.cat,c.name,(CALC[c.calc]||CALC.diger).l,vendorName(c.vendorId).replace('—',''),num(c.qty),k.days||0,num(c.est),num(c.unit),c.cur||'USD',num(c.rate)||1,c.locked?'Evet':'Hayır',c.note||'']}),
  parse(g){const e=[];const org=orgByCode(g('Organizasyon Kodu'));if(!org)e.push('Organizasyon bulunamadı');const cat=String(g('Kategori')).trim().charAt(0).toUpperCase();if(!CAT_NAME[cat])e.push('Geçersiz kategori');
   const name=g('Gider Adı');if(!name)e.push('Gider adı boş');const calc=Object.keys(CALC).find(k=>nrm(k)===nrm(g('Hesaplama Tipi'))||nrm(CALC[k].l)===nrm(g('Hesaplama Tipi'))||nrm(CALC[k].l).startsWith(nrm(g('Hesaplama Tipi'))))||(g('Hesaplama Tipi')?null:'diger');if(!calc)e.push('Geçersiz hesaplama tipi');
   const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');const nums=['Adet','Gün / Gece','Tahmini Birim Fiyat','Gerçek Birim Fiyat'].map(k=>num(g(k)));if(nums.some(x=>x<0))e.push('Negatif değer');
   const v=g('Firma')?vendorByName(g('Firma')):null;const warn=g('Firma')&&!v?'Firma bulunamadı, boş bırakılacak':'';
   const vals={calc,vendorId:v?v.id:'',qty:nums[0],days:nums[1],est:nums[2],unit:nums[3],cur,rate:num(g('İşlem Kuru'))||rate(cur||'USD'),locked:yes(g('Kesin')),note:g('Açıklama')};
   const ex=org&&DB.costs.find(c=>c.orgId===org.id&&c.cat===cat&&nrm(c.name)===nrm(name));const empty=ex&&!num(ex.qty)&&!num(ex.est)&&!num(ex.unit);
   return{e,warn,key:[org&&org.id,cat,nrm(name)].join('|'),dup:ex&&!empty,upd:empty,label:`${org?org.code:'?'} – ${cat} · ${name} – ${fmt(nums[0])} × ${fmt(nums[2]||nums[3])} ${cur||''}`,
    apply:()=>{if(empty)Object.assign(ex,vals);else DB.costs.push({id:uid(),orgId:org.id,cat,name,per:'',pctMode:calc==='komisyon',hidden:false,...vals})}}}},
 pay:{title:'Firma ödeme listesi',file:'firma-odeme-listesi',
  headers:['Tarih','Firma Adı','Organizasyon Kodu','Gider Adı','Tutar','Para Birimi','İşlem Kuru','Hesap Adı','Açıklama'],
  example:['10.01.2027','Örnek Havayolu','ORG-01','Yetişkin uçak bileti',5000,'USD',1,'USD kasa','Bilet avansı'],
  help:[['Firma Adı','Kayıtlı değilse yeni firma kartı oluşturulur'],['Gider Adı','Boş bırakılırsa ödeme avans (bağlantısız) sayılır'],['Not','Ödemeler maliyeti artırmaz, yalnız kalan borcu düşürür']],
  rows:()=>DB.payments.filter(p=>!ST.orgId||p.orgId===ST.orgId).map(p=>[fdate(p.date),vendorName(p.vendorId),byId('orgs',p.orgId)?.code||'',byId('costs',p.costId)?.name||'',num(p.amount),p.cur,num(p.rate),accName(p.accountId),p.note||'']),
  parse(g){const e=[];const date=parseDate(g('Tarih'));if(!date)e.push('Geçersiz tarih');const vn=g('Firma Adı');if(!vn)e.push('Firma adı boş');const v=vendorByName(vn);
   const org=g('Organizasyon Kodu')?orgByCode(g('Organizasyon Kodu')):null;if(g('Organizasyon Kodu')&&!org)e.push('Organizasyon bulunamadı');
   const cost=org&&g('Gider Adı')?DB.costs.find(c=>c.orgId===org.id&&nrm(c.name)===nrm(g('Gider Adı'))):null;const warn=[!v&&vn?'Yeni firma oluşturulacak':'',g('Gider Adı')&&!cost?'Maliyet kaydı bulunamadı, avans olarak işlenecek':''].filter(Boolean).join('; ');
   const amount=num(g('Tutar'));if(!(amount>0))e.push('Tutar sıfırdan büyük olmalı');const cur=curOf(g('Para Birimi'));if(!cur)e.push('Geçersiz para birimi');const rt=num(g('İşlem Kuru'))||rate(cur||'USD');
   const acc=g('Hesap Adı')?accByName(g('Hesap Adı')):DB.accounts.find(a=>a.cur===cur);if(!acc)e.push('Hesap bulunamadı');else if(acc.cur!==cur)e.push('Hesap para birimi uyuşmuyor');
   const key=[nrm(vn),date,amount.toFixed(2),cost?cost.id:''].join('|');const dup=v&&DB.payments.some(p=>p.vendorId===v.id&&p.date===date&&num(p.amount).toFixed(2)===amount.toFixed(2)&&(p.costId||'')===(cost?cost.id:''));
   return{e,warn,key,dup,label:`${fdate(date)} – ${vn} – ${money(amount,cur||'')}`,apply:()=>{let vv=vendorByName(vn);if(!vv){vv={id:uid(),name:vn,country:'',service:'',contact:''};DB.vendors.push(vv)}if(cost&&!cost.vendorId)cost.vendorId=vv.id;DB.payments.push({id:uid(),date,vendorId:vv.id,orgId:org?org.id:'',costId:cost?cost.id:'',amount,cur,rate:rt,usd:toUSD(amount,rt),accountId:acc.id,note:g('Açıklama')})}}}},
 pl:{title:'Organizasyon kâr-zarar raporu',file:'organizasyon-kar-zarar',exportOnly:true,get headers(){return reportData('pl').h},rows:()=>{const o=ST.orgId;ST.orgId='';const r=reportData('pl').rows;ST.orgId=o;return r}}
},
 exp(t){const d=this.defs[t];exportXlsx(`${d.file}-${today()}`,d.headers,d.rows())},
 tpl(t){const d=this.defs[t];if(d.exportOnly){this.exp(t);return}
  const b=buildXlsx([{name:d.title,headers:d.headers,rows:[d.example]},{name:'Açıklama',headers:['Alan','Kabul edilen değerler'],rows:[...(d.help||[]),['Örnek satır','İlk satırdaki örneği silip kendi verinizi girin. Başlık satırını değiştirmeyin.']]}]);
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`sablon-${d.file}.xlsx`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},800)},
 imp(t,orgId){const d=this.defs[t];if(d.exportOnly)return;
  openModal(`${d.title} – içe aktar`,`${d.needOrg?`<div class="fg">${fieldHtml({k:'org',label:'Organizasyon kodu boşsa kullanılacak organizasyon',type:'select',options:orgOpts()},orgId||ST.orgId)}</div>`:''}
  <p class="hint">XLSX (önerilen, internet gerekmez) veya CSV dosyası seçin. Sütun başlıkları şablondakiyle aynı olmalıdır. Aktarmadan önce ön izleme ve mükerrer kayıt kontrolü yapılır.</p>`,
  [{t:'Şablon indir',cls:'ghost',fn:()=>this.tpl(t)},{t:'Dosya seç',fn:m=>{const ctx={orgId:d.needOrg?$('[data-k="org"]',m).value:''};
   pickFile('.xlsx,.csv,.txt',async file=>{try{let rows;if(/\.xlsx$/i.test(file.name))rows=await readXlsx(await file.arrayBuffer());else if(/\.xls$/i.test(file.name))throw new Error('Eski .xls biçimi desteklenmiyor; dosyayı .xlsx olarak kaydedin');else rows=parseCSV(await file.text());closeModal(m);this.preview(t,rows,ctx)}catch(e){toast('Dosya okunamadı: '+e.message,true)}})}}]);},
 analyze(t,rows,ctx){const d=this.defs[t];if(rows&&rows.length){const hd=detectHeader(rows,d.headers);rows=rows.slice(hd.row).filter(r=>r.some(c=>String(c).trim()!=='')&&!isTotalRow(r))}if(!rows||rows.length<2)throw new Error('Dosyada veri satırı yok');
  const H=rows[0].map(nrm);const miss=d.headers.filter(h=>!H.includes(nrm(h)));const must={pax:['Ad Soyad'],coll:['Tarih','Organizasyon Kodu','Yolcu Ad Soyad','Tutar'],hotel:['Otel Adı','Şehir'],svc:['Hizmet Türü','Hizmet Adı'],cost:['Organizasyon Kodu','Kategori','Gider Adı'],pay:['Tarih','Firma Adı','Tutar']}[t]||[];
  const lack=must.filter(h=>!H.includes(nrm(h)));if(lack.length)throw new Error('Eksik sütun: '+lack.join(', '));
  const seen=new Set();
  return rows.slice(1).map((r,ix)=>{const g=h=>{const i=H.indexOf(nrm(h));const v=i>=0?r[i]:'';return typeof v==='number'?v:String(v??'').trim()};
   const x=d.parse(g,ctx);x.row=ix+2;x.status=x.e.length?'err':(x.dup||seen.has(x.key))?'dup':x.upd?'upd':'new';if(x.status!=='err')seen.add(x.key);if(seen.has(x.key)&&x.status==='new'&&!x.dup){}return x}).concat(miss.length?[]:[]);},
 preview(t,rows,ctx){const d=this.defs[t];let L;try{L=this.analyze(t,rows,ctx)}catch(e){toast(e.message,true);return}
  const cnt=k=>L.filter(x=>x.status===k).length;const B={new:'<span class="badge g">Yeni</span>',upd:'<span class="badge">Güncellenecek</span>',dup:'<span class="badge y">Mükerrer</span>',err:'<span class="badge r">Hata</span>'};
  openModal(`${d.title} – ön izleme`,`<div class="kpis">${kpi('Yeni',cnt('new'))}${kpi('Güncellenecek',cnt('upd'))}${kpi('Mükerrer',cnt('dup'),'Varsayılan olarak aktarılmaz','',true)}${kpi('Hatalı',cnt('err'),'Aktarılmaz','',true)}</div>
  <label class="fld chk"><input type="checkbox" id="impDup"> Mükerrer görünen satırları da aktar</label>
  <div class="tw" style="max-height:50vh;overflow:auto;margin-top:8px"><table class="t"><thead><tr><th>Satır</th><th>Durum</th><th>Kayıt</th><th>Mesaj</th></tr></thead><tbody>${L.map(x=>`<tr><td>${x.row}</td><td>${B[x.status]}</td><td>${esc(x.label)}</td><td class="${x.e.length?'neg':''}">${esc([...x.e,x.warn||''].filter(Boolean).join('; '))}</td></tr>`).join('')}</tbody></table></div>`,
  [{t:'Aktar',fn:m=>{const dupOk=$('#impDup',m).checked;let n=0;L.forEach(x=>{if(x.status==='new'||x.status==='upd'||(dupOk&&x.status==='dup')){x.apply();n++}});save();closeModal(m);render();toast(`${n} kayıt aktarıldı.`)}}],true);
  return L;},
 menu(t){const d=this.defs[t];openModal(`Excel – ${d.title}`,`<p class="hint">Gerçek XLSX dosyası oluşturulur; internet bağlantısı gerekmez.${['pax','coll','cost','pay'].includes(t)?' Dışa aktarma seçili organizasyon filtresine göre yapılır.':''}</p>`,[{t:'Dışa aktar',fn:m=>{closeModal(m);this.exp(t)}},...(d.exportOnly?[]:[{t:'Şablon indir',cls:'ghost',fn:()=>this.tpl(t)},{t:'İçe aktar',cls:'red',fn:m=>{closeModal(m);this.imp(t)}}])])}
};
ACT.xl=t=>XL.menu(t);
function excelCard(){return`<div class="card"><h3>Excel şablonları, aktarım ve geçmiş (XLSX, internetsiz)</h3>${tbl([{h:'Liste',f:x=>x[1].title},{h:'',f:x=>`<button class="btn sm" data-act="xlExp" data-id="${x[0]}">Dışa aktar</button> ${x[1].exportOnly?'<span class="hint">(rapor – yalnız dışa aktarma)</span>':`<button class="btn sm ghost" data-act="xlTpl" data-id="${x[0]}">Şablon indir</button> <button class="btn sm red" data-act="xlImp" data-id="${x[0]}">İçe aktar</button>`}`}],Object.entries(XL.defs))}<p class="hint">İçe aktarmada önce sütun eşleştirme ve ön izleme gösterilir; hatalı ve mükerrer satırlar işaretlenir, mükerrer satırlar siz onaylamadıkça aktarılmaz. Dosyayı ilgili ekrana sürükleyip bırakabilirsiniz. Eski .xls (Excel 97-2003) dosyalarını önce .xlsx veya CSV olarak kaydedin.</p>${importsCard()}</div>`}
ACT.xlExp=t=>XL.exp(t);ACT.xlTpl=t=>XL.tpl(t);ACT.xlImp=t=>XL.imp(t);


function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
/* Liste/rapor dışa aktarma – kurumsal başlıklı, filtreli, toplamlı XLSX (V1.1 exportXlsx yerine) */
function exportXlsx(name,headers,rows,extraSheets,opt={}){
 const bk=XW.book();const s=bk.add(opt.sheet||'Liste',{});const hr=5;
 XW.header(s,opt.title||name,`Oluşturma: ${fdate(today())}${opt.info?' · '+opt.info:''} · ${rows.length} kayıt`,headers,hr,false);
 const isNum=headers.map((_,c)=>rows.some(r=>typeof r[c]==='number')&&rows.every(r=>r[c]===''||r[c]===null||r[c]===undefined||typeof r[c]==='number'));
 const isUsd=headers.map(h=>/usd|\$/i.test(h));const isRate=headers.map(h=>/kur/i.test(h)&&!/fark/i.test(h));const isPct=headers.map(h=>/%/.test(h));const isInt=headers.map(h=>/yolcu$|kişi$|adet$|sayı|yıldız|gece$|^organizasyon$/i.test(h));
 rows.forEach((r,ri)=>r.forEach((v,c)=>{const st=typeof v==='number'?(isPct[c]?'vN':isRate[c]?'vR':isInt[c]&&Number.isInteger(v)?'vI':isUsd[c]?'vU':'vN'):'tx';XW.put(s,hr+1+ri,c,typeof v==='number'?v:(v??''),st)}));
 const last=hr+rows.length;
 if(rows.length&&opt.totals!==false){const tr=last+1;XW.put(s,tr,0,'TOPLAM','tL');headers.forEach((h,c)=>{if(c===0)return;const sumOk=isNum[c]&&!isRate[c]&&!isPct[c]&&!/fiyat|birim|tarih/i.test(h)&&(opt.sumCols?opt.sumCols.includes(c):true);
  XW.put(s,tr,c,sumOk?XW.F(`SUBTOTAL(9,${XW.A(hr+1,c)}:${XW.A(last,c)})`,sum(rows,r=>num(r[c]))):'',sumOk?(isUsd[c]?'tU':'tN'):'tL')})}
 s.cols=headers.map((h,i)=>Math.min(45,Math.max(10,String(h).length+2,...rows.slice(0,300).map(r=>String(r[i]??'').length+2))));
 XW.filter(s,hr,last,headers.length);
 (extraSheets||[]).forEach(x=>{const t=bk.add(x.name,{});x.headers.forEach((h,c)=>XW.put(t,1,c,h,'hdr'));x.rows.forEach((r,ri)=>r.forEach((v,c)=>XW.put(t,ri+2,c,v,typeof v==='number'?'vN':'tx')));t.cols=x.headers.map(()=>24)});
 saveBlob(XW.build(bk,opt.title||name),name.replace(/\.xlsx$/,'')+'.xlsx');
}
function exportExcel(name,headers,rows){exportXlsx(name,headers,rows)}

/* =========================================================
   V1.2 – Excel içe aktarma sihirbazı: sürükle-bırak, sayfa seçimi, otomatik/manuel sütun eşleştirme,
   satır bazında işlem (yeni / güncelle / atla / düzelt), atomik aktarım, özet ve geri alma
   ========================================================= */
const fold=s=>String(s??'').toLocaleLowerCase('tr').replace(/[çÇ]/g,'c').replace(/[ğĞ]/g,'g').replace(/[ıİ]/g,'i').replace(/[öÖ]/g,'o').replace(/[şŞ]/g,'s').replace(/[üÜ]/g,'u').replace(/[âÂ]/g,'a').replace(/[^a-z0-9]/g,'');
const SYN={
 'Yolcu No':['yolcuno','yolcunumarasi','kayitno','yolcukodu','paxno'],'Organizasyon Kodu':['organizasyonkodu','organizasyon','orgkodu','grupkodu','turkodu'],
 'Ad Soyad':['adsoyad','adisoyadi','adsoyadi','isimsoyisim','isim','yolcu','yolcuadi','yolcuadsoyad','yolcuadisoyadi','misafir','fullname','name','adivesoyadi'],
 'Ad':['ad','adi','firstname','ilkad','isimad'],'Soyad':['soyad','soyadi','soyisim','soyismi','lastname','surname'],
 'TC Kimlik No':['tc','tckn','tckimlik','tckimlikno','kimlikno','tcno','tckimliknumarasi','kimliknumarasi','tcnumarasi'],
 'Pasaport No':['pasaport','pasaportno','pasaportnumarasi','passport','passportno','pasaportnu'],
 'Doğum Tarihi':['dogumtarihi','dtarihi','dogum','birthdate','dateofbirth','dogumtar'],'Telefon':['telefon','tel','gsm','cep','ceptelefonu','telefonno','telefonnumarasi','phone','mobile','iletisim'],
 'Cinsiyet':['cinsiyet','cins','gender','sex'],'Yaş Grubu':['yasgrubu','yas','yolcutipi','yetiskincocukbebek','agegroup'],'Oda Tipi':['odatipi','oda','odaturu','roomtype','odacesidi'],
 'Oda No':['odano','odanumarasi','roomno','odanum'],'Aile / Grup':['ailegrup','aile','grup','grupadi','aileadi','family','group','aileveyagrup'],
 'Yolcu Türü':['yolcuturu','tur','ucretdurumu','ucretliucretsiz','ucretlilik'],'Durum':['durum','status'],'Satış Fiyatı':['satisfiyati','fiyat','satis','satisbedeli','paketfiyati','ucret'],
 'Para Birimi':['parabirimi','doviz','dovizcinsi','currency','pb','dovizturu'],'Satış Kuru':['satiskuru'],'İndirim':['indirim','discount'],'Ek Hizmet':['ekhizmet','ekhizmetbedeli','ekstra','extra'],
 'İptal Kesintisi':['iptalkesintisi','kesinti'],'Ödenen Tutar':['odenen','odenentutar','yatirilan','pesinat','kapora','tahsiledilen','odenmis','paid'],'Açıklama':['aciklama','not','notlar','note','notes'],
 'Tarih':['tarih','odemetarihi','islemtarihi','date'],'Yolcu Ad Soyad':['yolcuadsoyad','adsoyad','yolcu','isim','yolcuadi','adisoyadi'],'İşlem Türü':['islemturu','tur','tip'],
 'Tutar':['tutar','odemetutari','miktar','amount','odenentutar'],'İşlem Kuru':['islemkuru','kur','rate','dovizkuru'],'Ödeme Yöntemi':['odemeyontemi','odemesekli','yontem','odemetipi','odemeturu'],
 'Hesap Adı':['hesapadi','hesap','kasa','banka','kasabanka','kasaveyabanka'],'Dekont No':['dekontno','dekont','makbuz','makbuzno','fisno','dekontnumarasi'],
 'Kategori':['kategori','giderkategorisi','kat'],'Gider Adı':['gideradi','giderkalemi','gider','kalem','maliyetkalemi'],'Hesaplama Tipi':['hesaplamatipi','hesaplama'],'Firma':['firma','tedarikci','supplier','firmaadi'],
 'Adet':['adet','miktar','odaadedi','kisi','kisisayisi'],'Gün / Gece':['gungece','gun','gece','gunsayisi','gecesayisi'],'Birim Fiyat':['birimfiyat','birim','fiyat'],
 'Tahmini Birim Fiyat':['tahminibirimfiyat','tahminibirim'],'Gerçek Birim Fiyat':['gercekbirimfiyat','gercekbirim','alisfiyati'],'Maliyet Türü':['maliyetturu','tahminigerceklesen','tahminiveyagerceklesen','maliyettipi'],
 'Toplam Tutar':['toplamtutar','toplam','total'],'Kesin':['kesin','kesinlesti'],'Firma Adı':['firmaadi','firma','tedarikci'],
 'Otel Adı':['oteladi','otel','hotel'],'Şehir':['sehir','city'],'Yıldız':['yildiz','stars'],'Harem Mesafe':['harememesafe','haremmesafe','mesafe'],'Servis':['servis'],'Yemek':['yemek','pansiyon'],
 'Tek Kişilik':['tekkisilik','tek','1kisilik','single'],'İki Kişilik':['ikikisilik','iki','2kisilik','double'],'Üç Kişilik':['uckisilik','uc','3kisilik','triple'],'Dört Kişilik':['dortkisilik','dort','4kisilik','quad'],'Beş Kişilik':['beskisilik','bes','5kisilik'],'İlave Yatak':['ilaveyatak','ekyatak','extrabed'],
 'Sezon':['sezon','donem'],'Başlangıç':['baslangic','baslangictarihi','gecerlilikbaslangic','start'],'Bitiş':['bitis','bitistarihi','gecerlilikbitis','end'],'Tedarikçi':['tedarikci'],
 'Hizmet Türü':['hizmetturu','tur'],'Hizmet Adı':['hizmetadi','hizmet'],'Yetişkin / Grup Fiyatı':['yetiskingrupfiyati','yetiskinfiyati','yetiskin','grupfiyati'],'Çocuk Fiyatı':['cocukfiyati','cocuk'],'Bebek Fiyatı':['bebekfiyati','bebek'],'Teklife Varsayılan':['teklifevarsayilan','varsayilan']
};
const synOf=h=>[fold(h),...(SYN[h]||[])];
function autoMap(heads,fields){
 const map=heads.map(()=>'');const taken=new Set();
 heads.forEach((h,i)=>{const f=fold(h);if(!f)return;const hit=fields.find(fd=>!taken.has(fd)&&synOf(fd).includes(f));if(hit){map[i]=hit;taken.add(hit)}});
 heads.forEach((h,i)=>{if(map[i])return;const f=fold(h);if(f.length<3)return;const hit=fields.find(fd=>!taken.has(fd)&&synOf(fd).some(s=>s.length>=4&&(f.includes(s)||s.includes(f)&&f.length>=5)));if(hit){map[i]=hit;taken.add(hit)}});
 return map;
}
function detectHeader(rows,fields){let best=0,score=-1;for(let r=0;r<Math.min(15,rows.length);r++){const row=rows[r]||[];const m=autoMap(row.map(x=>String(x??'')),fields).filter(Boolean).length;if(m>score){score=m;best=r}}return{row:best,score}}
const isTotalRow=r=>{const f=fold(r.find(c=>String(c??'').trim()!=='')||'');return f==='toplam'||f==='geneltoplam'||f.startsWith('alttoplam')||f==='total'};
const cellStr=v=>typeof v==='number'?(Number.isInteger(v)?(Math.abs(v)<1e21?BigInt(Math.round(v)).toString():String(v)):String(v)):String(v??'').trim();

/* ---------- Yolcu tanımı (V1.2 – yeni alanlar, eşleştirme ve güncelleme) ---------- */
const GENDER=v=>{const f=fold(v);return!f?'':/^(e|erkek|bay|m|male)$/.test(f)?'E':/^(k|kadin|bayan|f|female)$/.test(f)?'K':null};
const ageFromBirth=(b,ref)=>{if(!b)return'';const y=daysBetween(b,ref||today())/365.25;return y<2?'infant':y<12?'child':'adult'};
XL.defs.pax={title:'Yolcu listesi',file:'yolcu-listesi',needOrg:true,update:true,
 headers:['Organizasyon Kodu','Yolcu No','Ad Soyad','Ad','Soyad','TC Kimlik No','Pasaport No','Doğum Tarihi','Telefon','Cinsiyet','Yaş Grubu','Oda Tipi','Oda No','Aile / Grup','Yolcu Türü','Durum','Satış Fiyatı','Para Birimi','Satış Kuru','İndirim','Ek Hizmet','İptal Kesintisi','Ödenen Tutar','Açıklama'],
 example:['ORG-01','','Ahmet Yılmaz','','','12345678901','U12345678','15.03.1965','0532 000 00 00','Erkek','Yetişkin','İki kişilik','101','Yılmaz ailesi','Ücretli yolcu','Aktif',1500,'USD',1,0,0,0,500,''],
 example2:['ORG-01','','','Ayşe','Yılmaz','','','01.07.2018','','Kadın','Çocuk','İki kişilik','101','Yılmaz ailesi','Ücretli yolcu','Aktif',900,'USD',1,0,0,0,0,'Sadece ad soyad zorunludur'],
 help:[['Zorunlu alan','Yalnızca "Ad Soyad" (veya ayrı "Ad" ve "Soyad"). Diğer alanlar boş bırakılabilir, sonradan tamamlanır.'],['TC / Pasaport','Hücreleri METİN biçiminde girin; baştaki sıfırlar korunur.'],['Doğum Tarihi','GG.AA.YYYY veya Excel tarih hücresi. Yaş grubu boşsa doğum tarihinden hesaplanır.'],['Oda Tipi',ROOM_TYPES.join(', ')],['Yaş Grubu','Yetişkin, Çocuk, Bebek'],['Yolcu Türü','Ücretli yolcu, Ücretsiz yolcu, Personel'],['Cinsiyet','Erkek / Kadın'],['Para Birimi','USD, SAR, EUR, TRY (TL)'],['Ödenen Tutar','Aktarımda "tahsilat olarak kaydet" veya "yalnız not al" seçilir; tahsilat listesiyle aynı ödeme iki kez kaydedilmez.']],
 rows:()=>DB.passengers.filter(p=>!ST.orgId||p.orgId===ST.orgId).map(p=>[byId('orgs',p.orgId)?.code||'',p.no||'',p.name,'','',p.tc||'',p.passport||'',fdate(p.birth),p.phone||'',p.gender==='E'?'Erkek':p.gender==='K'?'Kadın':'',lab(AGE,p.age||'adult'),p.room||'',p.roomNo||'',p.group||'',lab(PAX_TYPES,p.type),p.status==='iptal'?'İptal edildi':'Aktif',num(p.price),p.cur,num(p.rate),num(p.discount),num(p.extra),num(p.cancelFee),paxCalc(p).collCur,p.notes||'']),
 parse(g,ctx){
  const e=[],w=[],need=[];ctx=ctx||{};
  const org=ctx.orgId?byId('orgs',ctx.orgId):(g('Organizasyon Kodu')?orgByCode(g('Organizasyon Kodu')):null);
  if(!org)e.push('Organizasyon bulunamadı');else if(ctx.orgId&&g('Organizasyon Kodu')&&nrm(g('Organizasyon Kodu'))!==nrm(org.code))w.push(`Dosyadaki kod (${g('Organizasyon Kodu')}) yok sayıldı; seçili organizasyona kaydedilecek`);
  const name=(cellStr(g('Ad Soyad'))||[cellStr(g('Ad')),cellStr(g('Soyad'))].filter(Boolean).join(' ')).replace(/\s+/g,' ').trim();
  if(!name)e.push('Ad soyad boş');
  const tc=cellStr(g('TC Kimlik No')).replace(/\s/g,''),pas=cellStr(g('Pasaport No')).replace(/\s/g,'').toUpperCase();
  if(tc&&!/^\d{11}$/.test(tc))w.push(typeof g('TC Kimlik No')==='number'&&tc.length<11?'TC sayı olarak kaydedilmiş, baştaki sıfırlar kaybolmuş olabilir':'TC kimlik no 11 haneli değil');
  if(pas&&typeof g('Pasaport No')==='number')w.push('Pasaport no sayı hücresinde; baştaki sıfırları kontrol edin');
  const braw=g('Doğum Tarihi');const birth=braw===''?'':parseDate(braw,true);if(birth===null)e.push(`Hatalı doğum tarihi: "${braw}"`);
  const gender=GENDER(g('Cinsiyet'));if(gender===null)e.push(`Geçersiz cinsiyet: "${g('Cinsiyet')}"`);
  let age=pick(AGE,g('Yaş Grubu'),'');if(age===null)e.push(`Geçersiz yaş grubu: "${g('Yaş Grubu')}"`);
  const ab=birth?ageFromBirth(birth,org&&org.dep):'';if(!age)age=ab||'adult';else if(ab&&ab!==age)w.push(`Yaş grubu (${lab(AGE,age)}) doğum tarihiyle uyuşmuyor (${lab(AGE,ab)})`);
  const type=pick(PAX_TYPES,g('Yolcu Türü'),'paid');if(!type)e.push(`Geçersiz yolcu türü: "${g('Yolcu Türü')}"`);
  const room=g('Oda Tipi')?ROOM_TYPES.find(x=>fold(x)===fold(g('Oda Tipi'))||fold(x).startsWith(fold(g('Oda Tipi'))))||({'1':'Tek kişilik','2':'İki kişilik','3':'Üç kişilik','4':'Dört kişilik','5':'Beş kişilik',single:'Tek kişilik',double:'İki kişilik',triple:'Üç kişilik',quad:'Dört kişilik'})[fold(g('Oda Tipi'))]:'';
  if(room===undefined){e.push(`Geçersiz oda tipi: "${g('Oda Tipi')}"`)}
  const cur=curOf(g('Para Birimi'));if(!cur)e.push(`Geçersiz para birimi: "${g('Para Birimi')}"`);
  const N=k=>{const v=g(k);if(v===''||v===null)return 0;const n=typeof v==='number'?v:parseFloat(String(v).replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));if(!isFinite(n)){e.push(`${k} sayı değil: "${v}"`);return 0}if(n<0)e.push(`${k} negatif`);return n};
  const price=N('Satış Fiyatı'),disc=N('İndirim'),extra=N('Ek Hizmet'),fee=N('İptal Kesintisi'),paid=N('Ödenen Tutar');const rt=N('Satış Kuru')||rate(cur||'USD');
  const rec={orgId:org&&org.id,name,phone:cellStr(g('Telefon')),tc,passport:pas,birth:birth||'',gender:gender||'',age,room:room||'İki kişilik',roomNo:cellStr(g('Oda No')),group:cellStr(g('Aile / Grup')),type:type||'paid',status:/iptal/i.test(g('Durum'))?'iptal':'aktif',price,cur:cur||'USD',rate:rt,discount:disc,extra,cancelFee:fee,notes:cellStr(g('Açıklama'))};
  if(type==='paid'&&disc>price+extra&&price>0)e.push('İndirim satış bedelini aşıyor');
  // eşleştirme: aynı organizasyonda TC / pasaport / yolcu no = güçlü; ad + telefon veya ad + doğum = güçlü; yalnız ad = aynı isim (birleştirilmez)
  const pool=org?DB.passengers.filter(p=>p.orgId===org.id):[];const no=cellStr(g('Yolcu No'));
  let match=pool.find(p=>(tc&&p.tc===tc)||(pas&&p.passport===pas)||(no&&p.no===no))||pool.find(p=>nrm(p.name)===nrm(name)&&((rec.phone&&nrm(p.phone)===nrm(rec.phone))||(birth&&p.birth===birth)));
  const same=!match&&name?pool.find(p=>nrm(p.name)===nrm(name)):null;
  const weak=!tc&&!pas&&!rec.phone&&!birth;const key=tc?'tc:'+tc:pas?'pas:'+pas:weak?'w:'+uid():[nrm(name),nrm(rec.phone),birth].join('|');
  if(same)w.push('Aynı isimde kayıtlı yolcu var; farklı kişi olabileceği için otomatik birleştirilmedi');
  ctx._names=ctx._names||{};const nk=org?org.id+'|'+nrm(name):'';if(name&&ctx._names[nk]&&!match)w.push('Dosyada aynı isimde başka satır var; otomatik birleştirilmez, ayrı kişi olarak eklenir');if(name&&!ctx._names[nk])ctx._names[nk]=(Object.keys(ctx._names).length+1);
  // ödenen tutar
  if(paid>0&&ctx.paidMode==='coll'){if(!ctx.paidAcc||!ctx.paidAcc[rec.cur])need.push(`${rec.cur} ödemeleri için kasa/banka hesabı`);if(rec.cur!=='USD'&&!(ctx.paidRate&&num(ctx.paidRate[rec.cur])>0))need.push(`${rec.cur} işlem kuru`)}
  const mkColl=(p,amount)=>{if(!(amount>0)||ctx.paidMode!=='coll')return;const r=rec.cur==='USD'?1:num(ctx.paidRate[rec.cur]);DB.collections.push({id:uid(),date:ctx.paidDate||today(),orgId:p.orgId,paxId:p.id,type:'tahsilat',amount,cur:rec.cur,rate:r,usd:toUSD(amount,r),method:(byId('accounts',ctx.paidAcc[rec.cur])||{}).type==='banka'?'Banka':'Nakit',accountId:ctx.paidAcc[rec.cur],receipt:'',note:'Yolcu listesindeki ödenen tutar',source:'paxList'})};
  return{e,warn:w.join('; '),need,key,dup:!!match,match:match||same,same:!!same,label:`${name||'?'}${tc?' · TC '+tc:''}${pas?' · '+pas:''} – ${money(price,rec.cur)}${paid?` (ödenen ${fmt(paid)})`:''}`,rec,
   apply:()=>{const p={id:uid(),no:nextPaxNo(),...rec};if(paid>0&&ctx.paidMode!=='coll')p.paidNote=paid;DB.passengers.push(p);mkColl(p,paid)},
   update:()=>{const m=match;const ch={};Object.entries(rec).forEach(([k,v])=>{if(k==='orgId')return;const fileHas=k==='name'||(v!==''&&v!==0&&v!==null&&!(k==='age'&&!g('Yaş Grubu')&&!birth)&&!(k==='room'&&!g('Oda Tipi'))&&!(k==='type'&&!g('Yolcu Türü'))&&!(k==='status'&&!g('Durum'))&&!(k==='cur'&&!g('Para Birimi'))&&!(k==='rate'&&!g('Satış Kuru')&&!g('Para Birimi')));if(fileHas&&m[k]!==v)ch[k]=v});Object.assign(m,ch);
    if(paid>0){if(ctx.paidMode==='coll'){const have=paxCalc(m).collCur;if(paid>have+0.005)mkColl(m,paid-have)}else m.paidNote=paid}}}
 }};
/* ---------- Tahsilat: yolcu no / TC / pasaport eşleştirmesi, eksik kur ve hesap için onay ---------- */
{const d=XL.defs.coll;d.headers=['Tarih','Organizasyon Kodu','Yolcu No','TC Kimlik No','Pasaport No','Yolcu Ad Soyad','İşlem Türü','Tutar','Para Birimi','İşlem Kuru','Ödeme Yöntemi','Hesap Adı','Dekont No','Açıklama'];
 d.example=['15.01.2027','ORG-01','Y00001','','','Ahmet Yılmaz','Tahsilat',500,'USD',1,'Nakit','USD kasa','MK-001',''];d.example2=['16.01.2027','ORG-01','','12345678901','','','Tahsilat',21000,'TRY',42,'Banka','','DK-77','Kur ve hesap boşsa aktarımda sorulur'];
 d.help=[['Yolcu eşleştirme','Öncelik: Yolcu No → TC → Pasaport → Organizasyon + Ad Soyad (aynı adda birden fazla yolcu varsa hata verir)'],['İşlem Kuru','Boş bırakılırsa aktarım ekranında onaylamanız istenir'],['Hesap Adı','Boş bırakılırsa aktarım ekranında seçmeniz istenir'],['Mükerrer','Aynı yolcu, tutar ve dövizdeki mevcut tahsilat (yolcu listesinden aktarılan ödeme dahil) mükerrer sayılır'],['Tarih','GG.AA.YYYY']];
 d.rows=()=>DB.collections.filter(c=>!ST.orgId||c.orgId===ST.orgId).map(c=>{const p=byId('passengers',c.paxId)||{};return[fdate(c.date),byId('orgs',c.orgId)?.code||'',p.no||'',p.tc||'',p.passport||'',p.name||'',c.type==='ters'?'Ters kayıt':lab(COLL_TYPES,c.type).replace(' (çıkış)',''),num(c.amount),c.cur,num(c.rate),c.method,accName(c.accountId),c.receipt||'',c.note||'']});
 d.parse=function(g,ctx){ctx=ctx||{};const e=[],w=[],need=[];const date=parseDate(g('Tarih'));if(!date)e.push(g('Tarih')===''?'Tarih boş':`Hatalı tarih: "${g('Tarih')}"`);
  const no=cellStr(g('Yolcu No')),tc=cellStr(g('TC Kimlik No')),pas=cellStr(g('Pasaport No')).toUpperCase(),nm=cellStr(g('Yolcu Ad Soyad'));
  const org=g('Organizasyon Kodu')?orgByCode(g('Organizasyon Kodu')):(ctx.orgId?byId('orgs',ctx.orgId):null);if(g('Organizasyon Kodu')&&!org)e.push('Organizasyon bulunamadı');
  let p=no?DB.passengers.find(x=>x.no===no):null;if(no&&!p)e.push(`Yolcu no bulunamadı: ${no}`);
  if(!p&&tc)p=DB.passengers.find(x=>x.tc===tc&&(!org||x.orgId===org.id));if(!p&&pas)p=DB.passengers.find(x=>x.passport===pas&&(!org||x.orgId===org.id));
  if(!p&&!no&&nm){if(!org)e.push('Ad soyadla eşleştirme için organizasyon gerekli');else{const ps=DB.passengers.filter(x=>x.orgId===org.id&&nrm(x.name)===nrm(nm));if(ps.length===1)p=ps[0];else e.push(ps.length?'Aynı adda birden fazla yolcu; Yolcu No veya TC ekleyin':`Yolcu bulunamadı: ${nm}`)}}
  if(!p&&!no&&!nm&&!tc&&!pas)e.push('Yolcu bilgisi yok');
  if(p&&org&&p.orgId!==org.id)e.push('Yolcu bu organizasyonda değil');
  const amount=num(g('Tutar'));if(!(amount>0))e.push('Tutar sıfırdan büyük olmalı');const cur=String(g('Para Birimi')??'').trim()?curOf(g('Para Birimi')):(p?p.cur:'USD');if(!cur)e.push(`Geçersiz para birimi: "${g('Para Birimi')}"`);
  let rt=num(g('İşlem Kuru'));if(cur==='USD'&&!rt)rt=1;if(!(rt>0)){if(ctx.fill&&num(ctx.fill.rate[cur])>0)rt=num(ctx.fill.rate[cur]);else need.push(`${cur} işlem kuru`)}
  const type=pick(COLL_TYPES,g('İşlem Türü'),'tahsilat')||'tahsilat';const method=PAY_METHODS.find(m=>fold(m)===fold(g('Ödeme Yöntemi')))||(g('Ödeme Yöntemi')?null:'');if(method===null)w.push('Ödeme yöntemi tanınmadı, hesaptan belirlenecek');
  let acc=g('Hesap Adı')?accByName(g('Hesap Adı')):null;if(g('Hesap Adı')&&!acc)e.push(`Hesap bulunamadı: ${g('Hesap Adı')}`);
  if(!acc&&!g('Hesap Adı')){if(ctx.fill&&ctx.fill.acc[cur])acc=byId('accounts',ctx.fill.acc[cur]);else need.push(`${cur} kasa/banka hesabı`)}
  if(acc&&acc.cur!==cur)e.push('Hesap para birimi uyuşmuyor');
  const rec={date,orgId:p?p.orgId:org&&org.id,paxId:p&&p.id,type,amount,cur,rate:rt,usd:toUSD(amount,rt),method:method||(acc&&acc.type==='banka'?'Banka':'Nakit'),accountId:acc&&acc.id,receipt:cellStr(g('Dekont No')),note:cellStr(g('Açıklama'))};
  const key=[rec.paxId,amount.toFixed(2),cur,rec.receipt||date].join('|');
  const ex=p?DB.collections.find(c=>c.paxId===p.id&&c.cur===cur&&Math.abs(num(c.amount)-amount)<0.005&&(c.source==='paxList'||c.date===date)):null;
  const exR=rec.receipt?DB.collections.find(c=>c.receipt===rec.receipt):null;
  if(ex&&ex.source==='paxList')w.push('Yolcu listesinden aktarılan ödenen tutarla aynı – iki kez kaydedilmez');else if(ex)w.push('Aynı tarih ve tutarda tahsilat zaten var');if(exR)w.push(`Dekont no ${rec.receipt} daha önce kullanılmış`);
  if(p&&!ex&&type!=='iade'){const k=paxCalc(p);const add=cur===p.cur?amount:toUSD(amount,rt)*k.r;if(k.bal-add<-0.01)w.push('Yolcunun kalan borcunu aşıyor (fazla ödeme)')}
  if(p&&p.paidNote&&Math.abs(num(p.paidNote)-amount)<0.005)w.push('Yolcu listesinde not olarak girilen ödenen tutarla aynı');
  return{e,warn:w.join('; '),need,key,dup:!!(ex||exR),label:`${fdate(date)} – ${p?p.name+' ('+p.no+')':nm||no||tc} – ${money(amount,cur||'')}`,apply:()=>DB.collections.push({id:uid(),...rec})}};}
/* ---------- Maliyet: tek birim fiyat + tahmini/gerçekleşen, Excel toplamı kontrolü, firma otomatik ---------- */
{const d=XL.defs.cost;d.needOrg=true;d.headers=['Organizasyon Kodu','Kategori','Gider Adı','Hesaplama Tipi','Firma','Adet','Gün / Gece','Birim Fiyat','Maliyet Türü','Tahmini Birim Fiyat','Gerçek Birim Fiyat','Para Birimi','İşlem Kuru','Toplam Tutar','Kesin','Açıklama'];
 d.example=['ORG-01','C','İki kişilik oda','Otel (oda×gece×fiyat)','Örnek Otel Ltd.',10,5,320,'Gerçekleşen','','','SAR',3.75,16000,'Hayır',''];d.example2=['ORG-01','B','Umre vizesi','Vize (adet×fiyat)','',30,'',120,'Tahmini','','','USD',1,3600,'Hayır','Toplam boşsa hesaplanır'];
 d.help=[['Kategori',COST_TPL.map(c=>c[0]+' = '+c[1]).join(', ')],['Hesaplama Tipi',Object.values(CALC).map(c=>c.l).join(', ')+' (boşsa adede/güne göre tahmin edilir)'],['Birim Fiyat + Maliyet Türü','"Tahmini" veya "Gerçekleşen"; ya da ayrı Tahmini/Gerçek birim fiyat sütunları'],['Toplam Tutar','İsteğe bağlı; hesaplanan toplamla farklıysa uyarı verilir. Adet/fiyat yoksa doğrudan tutar olarak alınır.'],['Firma','Kayıtlı değilse yeni firma kartı açılır; firma borcu otomatik oluşur, ödeme yapılmış sayılmaz'],['Kesin','Evet = satın alma kesinleşti']];
 const base=d.parse;
 d.parse=function(g,ctx){ctx=ctx||{};
  const org=g('Organizasyon Kodu')?orgByCode(g('Organizasyon Kodu')):(ctx.orgId?byId('orgs',ctx.orgId):null);
  const kind=fold(g('Maliyet Türü'));const unitP=num(g('Birim Fiyat'));const gerc=/^g|gerc|fiili|kesin/.test(kind);
  let est=g('Tahmini Birim Fiyat'),act=g('Gerçek Birim Fiyat');if(unitP&&!num(est)&&!num(act)){if(gerc)act=unitP;else est=unitP}
  let calcIn=g('Hesaplama Tipi');const qty=num(g('Adet')),days=num(g('Gün / Gece')),tot=num(g('Toplam Tutar'));
  if(!calcIn){calcIn=qty&&days?'Yemek (kişi×gün×fiyat)':qty?'Adet×birim fiyat':'Diğer (doğrudan tutar)'}
  let w2=[];if(!num(est)&&!num(act)&&tot>0){calcIn='Diğer (doğrudan tutar)';if(gerc)act=tot;else est=tot;w2.push('Birim fiyat yok; toplam tutar doğrudan tutar olarak alındı')}
  const G=h=>({'Organizasyon Kodu':org?org.code:g('Organizasyon Kodu'),'Hesaplama Tipi':calcIn,'Tahmini Birim Fiyat':est,'Gerçek Birim Fiyat':act})[h]??g(h);
  const x=base(G,ctx);
  if(org&&g('Organizasyon Kodu')===''&&ctx.orgId)x.e=x.e.filter(m=>m!=='Organizasyon bulunamadı');
  const vn=cellStr(g('Firma'));if(vn&&!vendorByName(vn)){x.warn=(x.warn?'':'')+'Yeni firma kartı açılacak';const ap=x.apply;x.apply=()=>{DB.vendors.push({id:uid(),name:vn,country:'',service:'',contact:''});ap();const c=DB.costs.filter(c=>org&&c.orgId===org.id&&nrm(c.name)===nrm(g('Gider Adı'))).pop();if(c&&!c.vendorId)c.vendorId=vendorByName(vn).id}}
  if(tot>0&&!w2.length){const t=CALC[Object.keys(CALC).find(k=>nrm(CALC[k].l)===nrm(calcIn)||nrm(k)===nrm(calcIn)||nrm(CALC[k].l).startsWith(nrm(calcIn)))]||CALC.diger;const pr=num(act)||num(est);const calc=t.f===3?qty*days*pr:t.f===2?qty*pr:pr;if(Math.abs(calc-tot)>0.01)w2.push(`Excel toplamı ${fmt(tot)}, uygulamanın hesapladığı ${fmt(calc)} – kontrol edin (uygulama hesabı kullanılır)`)}
  x.warn=[x.warn,...w2].filter(Boolean).join('; ');x.need=[];return x};}
/* ---------- Firma ödemesi ve fiyat bankaları: eksik kur/hesap onayı ve güncelleme seçeneği ---------- */
XL.defs.coll.needOrg=true;XL.defs.pay.needOrg=true;
{const d=XL.defs.pay;const base=d.parse;d.parse=function(g,ctx){ctx=ctx||{};const cur=curOf(g('Para Birimi'))||'USD';const need=[];
  const G=h=>{if(h==='İşlem Kuru'){const r=num(g(h));if(r>0||cur==='USD')return g(h);if(ctx.fill&&num(ctx.fill.rate[cur])>0)return ctx.fill.rate[cur];need.push(`${cur} işlem kuru`);return 1}
   if(h==='Hesap Adı'){if(g(h))return g(h);if(ctx.fill&&ctx.fill.acc[cur])return accName(ctx.fill.acc[cur]);need.push(`${cur} kasa/banka hesabı`);return(DB.accounts.find(a=>a.cur===cur)||{}).name||''}return g(h)};
  const x=base(G,ctx);x.need=need;return x};}
['hotel','svc'].forEach(t=>{const d=XL.defs[t];d.update=true;const base=d.parse;d.parse=function(g,ctx){const x=base(g,ctx);if(x.dup){const col=t==='hotel'?'hotels':'services';const m=DB[col].find(r=>(t==='hotel'?[nrm(r.name),r.city,r.season||'Normal',r.start||'',r.end||'']:[r.type,nrm(r.name)]).join('|')===x.key);
  if(m){x.match=m;let rec;const ap=x.apply;const FM=t==='hotel'?{p1:'Tek Kişilik',p2:'İki Kişilik',p3:'Üç Kişilik',p4:'Dört Kişilik',p5:'Beş Kişilik',px:'İlave Yatak',stars:'Yıldız',distance:'Harem Mesafe',shuttle:'Servis',meal:'Yemek',supplier:'Tedarikçi',notes:'Açıklama',category:'Kategori',cur:'Para Birimi'}:{a:'Yetişkin / Grup Fiyatı',c:'Çocuk Fiyatı',i:'Bebek Fiyatı',basis:'Hesaplama',cur:'Para Birimi',def:'Teklife Varsayılan',notes:'Açıklama'};
   x.update=()=>{ap();rec=DB[col].pop();Object.entries(FM).forEach(([k,h])=>{if(String(g(h)??'').trim()!=='')m[k]=rec[k]})};x.warn=[x.warn,'Aynı kayıt var; "Güncelle" seçilirse fiyatlar güncellenir (kayıtlı teklifler etkilenmez)'].filter(Boolean).join('; ')}}return x}});
XL.defs.hotel.example2=['Örnek Otel','Mekke','Ekonomik',3,'800 m','Servis var','Kahvaltı',450,480,520,560,0,120,'SAR','Ramazan','15.02.2027','20.03.2027','','Aynı otelin dönem fiyatı ayrı satır'];
XL.defs.svc.example2=['Hızlı tren ekonomi','Mekke–Medine tren','Kişi başı',150,75,0,'SAR','Evet',''];
XL.defs.pay.example2=['12.01.2027','Örnek Otel Ltd.','ORG-01','',2000,'SAR','','','Avans – kur ve hesap boşsa aktarımda sorulur'];

/* ---------- Şablonlar: iki örnek satır + kullanım açıklaması (biçimli) ---------- */
XL.tpl=function(t){const d=this.defs[t];if(d.exportOnly){this.exp(t);return}
 const bk=XW.book();const s=bk.add(d.title,{});
 XW.put(s,1,0,`İSMAİL COŞAR TURİZM – ${d.title.toLocaleUpperCase('tr')} ŞABLONU`,'title');for(let c=1;c<d.headers.length;c++)XW.put(s,1,c,'','title');s.merges.push(`A1:${XW.A(1,Math.max(1,d.headers.length-1))}`);s.heights[1]=24;
 XW.put(s,2,0,'Mavi satırlar örnektir: silip kendi verinizi girin. Başlık satırını (3. satır) değiştirmeyin; sütun sırası serbesttir. Ayrıntılar "Kullanım" sayfasında.','info');
 d.headers.forEach((h,c)=>XW.put(s,3,c,h,'hdr'));s.heights[3]=30;s.freeze=4;
 [d.example,d.example2].filter(Boolean).forEach((r,ri)=>r.forEach((v,c)=>XW.put(s,4+ri,c,v,typeof v==='number'?'inN':'in')));
 s.cols=d.headers.map(h=>Math.max(12,h.length+3));s.af=`A3:${XW.A(5,d.headers.length-1)}`;
 const u=bk.add('Kullanım',{land:false});XW.put(u,1,0,'Kullanım açıklamaları','title');XW.put(u,1,1,'','title');u.merges.push('A1:B1');
 XW.put(u,2,0,'Alan','hdr');XW.put(u,2,1,'Açıklama / kabul edilen değerler','hdr');
 [...(d.help||[]),['Aktarım','Umre Finans\'ta ilgili ekranda "Excel\'den … Aktar" butonuna basın veya dosyayı ekrana sürükleyip bırakın. Sütunlar otomatik tanınır, tanınmayanları elle eşleştirebilirsiniz.'],['Desteklenen dosyalar','XLSX (önerilen), CSV. Eski .xls dosyalarını önce .xlsx olarak kaydedin.']].forEach((r,i)=>{XW.put(u,3+i,0,r[0],'kL');XW.put(u,3+i,1,r[1],'tx')});u.cols=[24,110];
 saveBlob(XW.build(bk,d.title+' şablonu'),`sablon-${d.file}.xlsx`)};
XL.exp=function(t){const d=this.defs[t];exportXlsx(`${d.file}-${today()}`,d.headers,d.rows(),null,{title:d.title,info:ST.orgId&&['pax','coll','cost','pay'].includes(t)?'Organizasyon: '+orgName(ST.orgId):'Tüm kayıtlar'})};

/* ---------- Sihirbaz ---------- */
const IW={
 open(t,file,orgId){const d=XL.defs[t];if(!d||d.exportOnly)return;
  const st={t,d,orgId:orgId||ST.orgId||'',ctx:{fill:{rate:{},acc:{}}},sheets:null,si:0,hr:0,map:[],rows:[],L:null,fileName:''};this.st=st;
  const ovl=openModal(`Excel'den aktar – ${d.title}`,'<div id="iwBody"></div>',[],true);st.ovl=ovl;$('.mf',ovl).style.display='none';
  this.step1();if(file)this.load(file);},
 body(h){$('#iwBody',this.st.ovl).innerHTML=h},
 step1(){const st=this.st,d=st.d;
  this.body(`${d.needOrg?`<div class="fg">${fieldHtml({k:'iwOrg',label:st.t==='pax'?'Yolcuların kaydedileceği organizasyon *':'Organizasyon kodu boşsa kullanılacak organizasyon',type:'select',options:orgOpts()},st.orgId)}</div>`:''}
  <div id="iwDrop" class="drop" tabindex="0"><div style="font-size:30px">⬆</div><b>Excel dosyasını buraya sürükleyip bırakın</b><div class="hint">veya dokunarak / tıklayarak dosya seçin · XLSX, CSV (eski XLS için dönüştürme uyarısı verilir)</div></div>
  <div class="row sp" style="margin-top:10px"><span class="hint">Sütun sırası serbest; başlıklar otomatik tanınır. Yalnız ad soyad içeren liste de yeterlidir.</span><div class="row"><button class="btn ghost sm" data-iw="tpl">Boş şablon indir</button><button class="btn ghost sm" data-iw="cancel">İptal</button></div></div>`);
  const z=$('#iwDrop',st.ovl);const pickIt=()=>pickFile('.xlsx,.xls,.csv,.txt',f=>this.load(f));
  z.onclick=pickIt;z.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')pickIt()};
  z.ondragover=e=>{e.preventDefault();z.classList.add('on')};z.ondragleave=()=>z.classList.remove('on');z.ondrop=e=>{e.preventDefault();z.classList.remove('on');const f=e.dataTransfer.files[0];if(f)this.load(f)};
  const os=$('[data-k="iwOrg"]',st.ovl);if(os)os.onchange=()=>{st.orgId=os.value;if(st.pending&&st.orgId)this.load(st.pending)};
  st.ovl.onclick=e=>{const b=e.target.closest('[data-iw]');if(!b)return;const a=b.dataset.iw;if(this['a_'+a])this['a_'+a](b)};},
 a_tpl(){XL.tpl(this.st.t)},a_cancel(){closeModal(this.st.ovl);toast('Aktarım iptal edildi; hiçbir kayıt değişmedi.')},
 async load(file){const st=this.st;if(st.d.needOrg){const o=$('[data-k="iwOrg"]',st.ovl);if(o)st.orgId=o.value;if(st.t==='pax'&&!st.orgId){st.pending=file;toast('Önce yolcuların kaydedileceği organizasyonu seçiniz; dosya seçilince aktarım devam eder.',true);return}}st.pending=null;
  st.fileName=file.name;
  try{st.sheets=(await readAnyFile(file)).map(s=>({name:s.name,rows:s.rows.map(r=>Array.from(r||[],x=>x??''))}))}catch(e){if(e.message==='XLSDEGIL'){openModal('Eski XLS biçimi',`<div class="alert w">${esc(XLS_MSG)}</div>`);return}toast('Dosya okunamadı: '+e.message,true);return}
  const fields=st.d.headers;let best=0,bs=-1;st.sheets.forEach((s,i)=>{const h=detectHeader(s.rows,fields);s.hr=h.row;s.score=h.score;if(h.score>bs){bs=h.score;best=i}});
  st.si=best;this.mapStep();},
 mapStep(){const st=this.st,sh=st.sheets[st.si];st.hr=sh.hr||0;const heads=(sh.rows[st.hr]||[]).map(x=>String(x??'').trim());st.map=autoMap(heads,st.d.headers);
  const dataRows=sh.rows.slice(st.hr+1);st.blank=dataRows.filter(r=>!r.some(c=>String(c).trim()!=='')).length;this.renderMap()},
 renderMap(){const st=this.st,sh=st.sheets[st.si],d=st.d;const heads=(sh.rows[st.hr]||[]).map(x=>String(x??'').trim());const data=sh.rows.slice(st.hr+1).filter(r=>r.some(c=>String(c).trim()!==''));
  const opts=[['','— Kullanma —'],...d.headers.map(h=>[h,h])];
  const req={pax:'Ad Soyad (veya Ad / Soyad)',coll:'Tarih, Tutar ve yolcu bilgisi',cost:'Kategori, Gider Adı',pay:'Tarih, Firma Adı, Tutar',hotel:'Otel Adı, Şehir',svc:'Hizmet Türü, Hizmet Adı'}[st.t];
  const curs=st.t==='pax'?[...new Set(data.map(r=>{const i=st.map.indexOf('Para Birimi');return i>=0?curOf(r[i])||'USD':'USD'}))]:[];
  this.body(`<div class="row sp"><div><b>${esc(st.fileName)}</b> · ${data.length} veri satırı${st.blank?` · ${st.blank} boş satır atlandı`:''}</div>${st.sheets.length>1?`<label class="fld" style="min-width:220px"><span>Çalışma sayfası</span><select id="iwSheet">${optsHtml(st.sheets.map((s,i)=>[i,`${s.name} (${s.rows.length} satır)`]),st.si)}</select></label>`:''}</div>
  <div class="row" style="margin:8px 0"><label class="fld" style="width:160px"><span>Başlık satırı</span><input type="number" id="iwHr" min="1" value="${st.hr+1}"></label><span class="hint">Zorunlu: ${req}. Otomatik tanınan sütunlar seçili gelir; tanınmayanları elle eşleştirin.</span></div>
  <div class="tw" style="max-height:42vh;overflow:auto"><table class="t"><thead><tr><th>Excel sütunu</th><th>Örnek değerler</th><th>Uygulama alanı</th></tr></thead><tbody>${heads.map((h,i)=>`<tr><td><b>${esc(h||'(başlıksız '+colName(i)+')')}</b></td><td class="hint">${data.slice(0,3).map(r=>esc(cellStr(r[i]))).filter(Boolean).join(' · ')}</td><td><select data-map="${i}" class="${st.map[i]?'':'unm'}">${optsHtml(opts,st.map[i])}</select></td></tr>`).join('')}</tbody></table></div>
  ${st.t==='pax'&&st.map.includes('Ödenen Tutar')?`<div class="card" style="margin-top:10px"><h3>"Ödenen Tutar" sütunu</h3><div class="fg"><label class="fld"><span>İşlem</span><select id="iwPaid">${optsHtml([['note','Yalnız not olarak sakla (tahsilatı ayrıca aktaracağım)'],['coll','Tahsilat kaydı oluştur (yolcu borcundan düşer)']],st.ctx.paidMode||'note')}</select></label>
   <label class="fld"><span>Tahsilat tarihi</span><input type="date" id="iwPDate" value="${st.ctx.paidDate||today()}"></label>${curs.map(c=>`<label class="fld"><span>${c} hesabı</span><select data-pacc="${c}">${optsHtml(accOpts(c),(st.ctx.paidAcc||{})[c]||'')}</select></label>${c!=='USD'?`<label class="fld"><span>${c} işlem kuru (1 USD =)</span><input type="number" step="any" min="0" data-prate="${c}" value="${(st.ctx.paidRate||{})[c]||''}" placeholder="${rate(c)}"></label>`:''}`).join('')}</div>
   <p class="hint">Aynı ödeme hem burada hem tahsilat listesinde varsa ikinci aktarımda mükerrer olarak işaretlenir ve kaydedilmez.</p></div>`:''}
  <div class="row sp" style="margin-top:12px"><button class="btn ghost" data-iw="back1">← Dosya değiştir</button><div class="row"><button class="btn ghost" data-iw="cancel">Aktarımı iptal et</button><button class="btn" data-iw="preview">Ön izleme →</button></div></div>`);
  $$('[data-map]',st.ovl).forEach(s=>s.onchange=()=>{this.readPaid();const v=s.value;if(v)$$('[data-map]',st.ovl).forEach(o=>{if(o!==s&&o.value===v){o.value='';st.map[+o.dataset.map]=''}});st.map[+s.dataset.map]=v;s.classList.toggle('unm',!v);if(v==='Ödenen Tutar'||st.t==='pax')this.renderMap()});
  const ss=$('#iwSheet',st.ovl);if(ss)ss.onchange=()=>{st.si=+ss.value;this.mapStep()};
  $('#iwHr',st.ovl).onchange=e=>{st.hr=Math.max(0,num(e.target.value)-1);const heads=(sh.rows[st.hr]||[]).map(x=>String(x??''));st.map=autoMap(heads,d.headers);this.renderMap()};},
 a_back1(){this.step1()},
 readPaid(){const st=this.st,o=st.ovl;const pm=$('#iwPaid',o);if(!pm)return;st.ctx.paidMode=pm.value;st.ctx.paidDate=$('#iwPDate',o).value||today();st.ctx.paidAcc={};st.ctx.paidRate={};
  $$('[data-pacc]',o).forEach(s=>{if(s.value)st.ctx.paidAcc[s.dataset.pacc]=s.value});$$('[data-prate]',o).forEach(i=>{if(num(i.value)>0)st.ctx.paidRate[i.dataset.prate]=num(i.value)})},
 a_preview(){const st=this.st;this.readPaid();const m=st.map;
  const has=h=>m.includes(h);const ok={pax:has('Ad Soyad')||has('Ad')||has('Soyad'),coll:has('Tarih')&&has('Tutar')&&(has('Yolcu No')||has('Yolcu Ad Soyad')||has('TC Kimlik No')||has('Pasaport No')),cost:has('Kategori')&&has('Gider Adı'),pay:has('Tarih')&&has('Firma Adı')&&has('Tutar'),hotel:has('Otel Adı')&&has('Şehir'),svc:has('Hizmet Türü')&&has('Hizmet Adı')}[st.t];
  if(!ok){toast('Zorunlu sütunlar eşleştirilmedi.',true);return}
  const sh=st.sheets[st.si];st.rows=sh.rows.slice(st.hr+1).map((r,i)=>({n:st.hr+2+i,raw:r})).filter(x=>x.raw.some(c=>String(c).trim()!=='')&&!isTotalRow(x.raw)).map(x=>{const o={};m.forEach((h,i)=>{if(h&&(o[h]===undefined||o[h]===''))o[h]=x.raw[i]??''});return{n:x.n,obj:o}});
  this.analyze();this.renderPreview()},
 analyze(){const st=this.st;const ctx={...st.ctx,orgId:st.d.needOrg?st.orgId:(ST.orgId||'')};const seen=new Map();
  const MONEY={pax:['Satış Fiyatı','Ödenen Tutar','İndirim','Ek Hizmet','İptal Kesintisi'],coll:['Tutar'],cost:['Birim Fiyat','Tahmini Birim Fiyat','Gerçek Birim Fiyat','Toplam Tutar'],pay:['Tutar'],hotel:['Tek Kişilik','İki Kişilik','Üç Kişilik','Dört Kişilik','Beş Kişilik','İlave Yatak'],svc:['Yetişkin / Grup Fiyatı','Çocuk Fiyatı','Bebek Fiyatı']}[st.t]||[];
  st.L=st.rows.map(r=>{let x;const needCur=MONEY.some(h=>num(r.obj[h])>0)&&String(r.obj['Para Birimi']??'').trim()==='';const fc=st.ctx.fill.cur;
   const obj=needCur&&fc?{...r.obj,'Para Birimi':fc==='PAX'?'':fc}:r.obj;try{x=st.d.parse(h=>obj[h]??'',ctx)}catch(e){x={e:['Satır okunamadı: '+e.message],key:'err'+r.n,label:'?'}}
   x.row=r.n;x.ref=r;x.need=x.need||[];if(needCur&&!fc)x.need.unshift('para birimi');x.curApproved=needCur&&!!fc;const inFile=seen.has(x.key)&&!x.e.length;
   x.status=x.e.length?'err':x.need.length?'need':(x.dup||inFile)?'dup':x.upd?'upd':x.same?'same':'new';
   if(inFile&&!x.dup)x.warn=[String(x.warn||'').split('; ').filter(m=>!m.startsWith('Dosyada aynı isimde')).join('; '),`Dosyada ${seen.get(x.key)}. satırla aynı kayıt (mükerrer)`].filter(Boolean).join('; ');
   if(!x.e.length&&!seen.has(x.key))seen.set(x.key,r.n);
   const prev=r.action;x.action=prev&&this.allowed(x).includes(prev)?prev:x.status==='new'||x.status==='same'?'new':x.status==='upd'?'update':'skip';return x})},
 allowed(x){if(x.status==='err'||x.status==='need')return['skip'];const a=['new','skip'];if((x.match&&x.update)||x.status==='upd')a.splice(1,0,'update');if(x.status==='upd')return['update','skip'];return a},
 renderPreview(){const st=this.st,L=st.L;const c=k=>L.filter(x=>x.status===k).length;
  const B={new:'<span class="badge g">Yeni</span>',same:'<span class="badge y">Aynı isim</span>',upd:'<span class="badge">Güncellenecek</span>',dup:'<span class="badge y">Mükerrer</span>',err:'<span class="badge r">Hatalı</span>',need:'<span class="badge r">Eksik bilgi</span>'};
  const AL={new:'Yeni kayıt oluştur',update:'Mevcut kaydı güncelle',skip:'Atla'};
  const needs=[...new Set(L.flatMap(x=>x.need))];const curs=[...new Set(needs.filter(n=>n!=='para birimi').map(n=>n.split(' ')[0]))];const needCurN=L.filter(x=>x.need.includes('para birimi')).length;
  const willNew=L.filter(x=>x.action==='new').length,willUpd=L.filter(x=>x.action==='update').length;
  this.body(`<div class="kpis">${kpi('Yeni',c('new'),c('same')?`+ ${c('same')} aynı isimli (ayrı kişi)`:'')}${kpi('Güncellenebilir / mükerrer',c('dup')+c('upd'),'Varsayılan: atla')}${kpi('Hatalı',c('err'),'Düzeltilmeden aktarılmaz','',true)}${kpi('Eksik bilgi',c('need'),'Aşağıdan tamamlayın','',true)}</div>
  ${needs.length?`<div class="card" style="border-left:4px solid var(--red)"><h3>Kesinleştirmeden önce eksik bilgileri tamamlayın</h3><p class="hint">${needs.map(esc).join(', ')} eksik. Seçtiğiniz değerler yalnız bu bilgisi boş olan satırlara uygulanır.</p><div class="fg">${needCurN?`<label class="fld"><span><b>Para birimi boş ${needCurN} satır için para birimi</b> (onayınız olmadan kaydedilmez)</span><select data-fcur>${optsHtml([['','— Seçiniz —'],...CUR.map(c=>[c,c]),...(st.t==='coll'?[['PAX','Yolcunun satış dövizi']]:[])],st.ctx.fill.cur||'')}</select></label>`:''}${curs.map(cu=>`${needs.some(n=>n.startsWith(cu+' işlem kuru'))?`<label class="fld"><span>${cu} işlem kuru (1 USD =)</span><input type="number" step="any" min="0" data-frate="${cu}" value="${st.ctx.fill.rate[cu]||''}" placeholder="güncel ${rate(cu)}"></label>`:''}${needs.some(n=>n.startsWith(cu+' kasa'))?`<label class="fld"><span>${cu} kasa / banka hesabı</span><select data-facc="${cu}">${optsHtml(accOpts(cu),st.ctx.fill.acc[cu]||'')}</select></label>`:''}`).join('')}</div><button class="btn red sm" data-iw="fill" style="margin-top:8px">Eksikleri bu değerlerle tamamla</button></div>`:''}
  <div class="row" style="margin:6px 0;gap:6px"><span class="hint">Toplu seçim:</span><button class="btn ghost sm" data-iw="allskipdup">Mükerrerleri atla</button>${L.some(x=>x.match&&x.update)?'<button class="btn ghost sm" data-iw="allupd">Mükerrerleri güncelle</button>':''}</div>
  <div class="tw" style="max-height:46vh;overflow:auto"><table class="t"><thead><tr><th>Satır</th><th>Durum</th><th>Kayıt</th><th>Mesaj</th><th>İşlem</th></tr></thead><tbody>${L.map((x,i)=>`<tr><td>${x.row}</td><td>${B[x.status]}</td><td>${esc(x.label)}</td><td class="${x.e.length||x.need.length?'neg':''}" style="max-width:340px">${esc([...x.e,...x.need.map(n=>'Eksik: '+n),x.warn||''].filter(Boolean).join('; '))}</td>
   <td style="white-space:nowrap"><select data-act-row="${i}" style="width:auto">${optsHtml(this.allowed(x).map(a=>[a,AL[a]]),x.action)}</select>${x.status==='err'||x.status==='need'||x.warn?` <button class="btn lnk" data-iw="fix" data-i="${i}">Düzelt</button>`:''}</td></tr>`).join('')}</tbody></table></div>
  <div class="row sp" style="margin-top:12px"><button class="btn ghost" data-iw="backmap">← Sütun eşleştirme</button><div class="row"><button class="btn ghost" data-iw="cancel">Aktarımı iptal et</button><button class="btn" data-iw="commit" ${willNew+willUpd?'':'disabled'}>Aktar (${willNew} yeni${willUpd?', '+willUpd+' güncelleme':''})</button></div></div>`);
  $$('[data-act-row]',st.ovl).forEach(s=>s.onchange=()=>{const x=L[+s.dataset.actRow];x.action=s.value;x.ref.action=s.value;this.renderPreview()});},
 a_backmap(){this.renderMap()},
 a_allskipdup(){this.st.L.forEach(x=>{if(x.status==='dup'){x.action='skip';x.ref.action='skip'}});this.renderPreview()},
 a_allupd(){this.st.L.forEach(x=>{if(x.status==='dup'&&x.match&&x.update){x.action='update';x.ref.action='update'}});this.renderPreview()},
 a_fill(){const st=this.st,o=st.ovl;const fcs=$('[data-fcur]',o);if(fcs&&fcs.value)st.ctx.fill.cur=fcs.value;$$('[data-frate]',o).forEach(i=>{if(num(i.value)>0)st.ctx.fill.rate[i.dataset.frate]=num(i.value)});$$('[data-facc]',o).forEach(s=>{if(s.value)st.ctx.fill.acc[s.dataset.facc]=s.value});this.analyze();this.renderPreview();
  const left=st.L.filter(x=>x.status==='need').length;toast(left?`${left} satırda hâlâ eksik bilgi var.`:'Eksik bilgiler tamamlandı.',!!left)},
 a_fix(b){const st=this.st,x=st.L[+b.dataset.i],r=x.ref;const fields=st.d.headers.filter(h=>st.map.includes(h)||['Ad Soyad','Tarih','Tutar','Para Birimi','İşlem Kuru','Hesap Adı','Doğum Tarihi'].includes(h)&&st.d.headers.includes(h));
  const m=openModal(`Satır ${x.row} – düzelt`,`<p class="neg">${esc([...x.e,...x.need.map(n=>'Eksik: '+n),x.warn||''].filter(Boolean).join('; '))}</p><div class="fg">${fields.map(h=>`<label class="fld"><span>${esc(h)}</span><input data-fx="${esc(h)}" value="${esc(cellStr(r.obj[h]))}"></label>`).join('')}</div><p class="hint">Değişiklikler yalnız bu aktarımdaki satıra uygulanır; Excel dosyanız değişmez. Bir alanı boşaltmak o bilgiyi kayda almaz.</p>`,
   [{t:'Kaydet ve yeniden kontrol et',fn:mm=>{$$('[data-fx]',mm).forEach(i=>{r.obj[i.dataset.fx]=i.value.trim()});r.action=undefined;closeModal(mm);this.analyze();this.renderPreview()}}])},
 /* Atomik aktarım: hata olursa veri tabanı aktarım öncesine döner */
 a_commit(){const st=this.st;const L=st.L.filter(x=>x.action==='new'||x.action==='update');if(!L.length)return;
  const COLS=['passengers','collections','costs','payments','vendors','hotels','services'];
  const snap=JSON.stringify(DB);const before=Object.fromEntries(COLS.map(k=>[k,new Set(DB[k].map(x=>x.id))]));
  const upd=[];let ok=0,fail=0;const failMsgs=[];
  try{
   L.forEach(x=>{if(x.action==='update'){const m=x.match||null;if(m){const col=COLS.find(k=>DB[k].includes(m));upd.push({col,id:m.id,before:JSON.parse(JSON.stringify(m))})}else if(x.status==='upd'){const k='costs';const ex=DB.costs.filter(c=>!before.costs.has(c.id)||true);}
     (x.update||x.apply)();}else x.apply();ok++});
   // tutarlılık kontrolü: sayısal alanlar ve bağlantılar
   const bad=DB.collections.filter(c=>!before.collections.has(c.id)).find(c=>!isFinite(c.usd)||!(num(c.amount)>0)||!byId('passengers',c.paxId)||!byId('accounts',c.accountId));
   const badP=DB.payments.filter(p=>!before.payments.has(p.id)).find(p=>!isFinite(p.usd)||!byId('accounts',p.accountId)||!byId('vendors',p.vendorId));
   const badX=DB.passengers.filter(p=>!before.passengers.has(p.id)).find(p=>!p.name||!byId('orgs',p.orgId)||!isFinite(num(p.price)));
   if(bad||badP||badX)throw new Error('Tutarsız kayıt oluştu ('+(bad?'tahsilat':badP?'ödeme':'yolcu')+')');
   if(st.L.some(x=>x._testFail))throw new Error('Test: aktarım ortasında hata');
   const touched=new Set([...['passengers','collections','costs','payments'].flatMap(k=>DB[k].filter(r=>!before[k].has(r.id)).map(r=>r.orgId)),...upd.map(u=>(byId(u.col,u.id)||{}).orgId)].filter(Boolean));
   const blocked=[...touched].find(id=>needCorr(id));if(blocked)throw new Error('KAPALI:'+blocked);
  }catch(e){DB=JSON.parse(snap);saveNow();render();if(String(e.message).startsWith('KAPALI:')){const oid=e.message.slice(7);closedGuard(oid,'Excel aktarımı',()=>toast('Gerekçe kaydedildi. Aktarımı tamamlamak için "Aktar" butonuna tekrar basın.'));return}toast('Aktarım iptal edildi, hiçbir kayıt değişmedi: '+e.message,true);this.done({ok:0,err:st.L.filter(x=>x.status==='err').length,skip:st.L.length,rolled:e.message});return}
  const created=Object.fromEntries(COLS.map(k=>[k,DB[k].filter(x=>!before[k].has(x.id)).map(x=>x.id)]));
  // V1.1 maliyet "güncellenecek" satırları (boş hazır kalem) için önceki hâl
  st.L.filter(x=>x.action==='update'&&x.status==='upd'&&!x.match).forEach(()=>{});
  const res={ok:L.filter(x=>x.action==='new').length,upd:L.filter(x=>x.action==='update').length,err:st.L.filter(x=>x.status==='err').length,need:st.L.filter(x=>x.status==='need').length,skip:st.L.filter(x=>x.action==='skip').length};
  const b={id:uid(),type:st.t,title:st.d.title,file:st.fileName,date:today(),time:new Date().toLocaleTimeString('tr-TR'),orgId:st.orgId||'',created,updated:upd.concat(this.costUpdSnaps(snap,before)),counts:res,undone:false};
  DB.imports.push(b);saveNow();render();this.done(res,b)},
 costUpdSnaps(snap,before){// boş hazır maliyet satırları güncellendiyse eski hâllerini sakla
  const old=JSON.parse(snap).costs;const out=[];DB.costs.forEach(c=>{if(!before.costs.has(c.id))return;const o=old.find(x=>x.id===c.id);if(o&&JSON.stringify(o)!==JSON.stringify(c)&&!this.st.L.some(x=>x.match&&x.match.id===c.id))out.push({col:'costs',id:c.id,before:o})});return out},
 done(r,b){const st=this.st;
  this.body(`${r.rolled?`<div class="alert e">Aktarım sırasında hata oluştu ve <b>geri döndürüldü</b>: ${esc(r.rolled)}. Yarım veya tutarsız kayıt bırakılmadı.</div>`:'<div class="alert i">Aktarım tamamlandı.</div>'}
  <div class="kpis">${kpi('Başarılı (yeni)',r.ok)}${kpi('Güncellenen',r.upd||0)}${kpi('Atlanan',r.skip,'Mükerrer veya sizin seçiminiz')}${kpi('Hatalı / eksik',r.err+(r.need||0),'Aktarılmadı','',true)}</div>
  <div class="row sp"><span class="hint">${b?'Bu aktarım Ayarlar → Excel → Aktarım geçmişi bölümünden de geri alınabilir.':''}</span><div class="row">${b?`<button class="btn ghost" data-iw="undo" data-id="${b.id}">Bu aktarımı geri al</button>`:''}<button class="btn" data-iw="close">Kapat</button></div></div>`)},
 a_close(){closeModal(this.st.ovl)},a_undo(btn){closeModal(this.st.ovl);IW.undo(btn.dataset.id)},
 /* Geri alma: bağlantısız kayıtlar silinir; bağlantılı finansal kayıtlarda ters kayıt / onaylı düzeltme */
 undo(id){const b=DB.imports.find(x=>x.id===id);if(!b||b.undone){toast('Bu aktarım zaten geri alınmış.',true);return}
  const C=b.created,set=k=>new Set(C[k]||[]);const cP=set('passengers'),cC=set('collections'),cK=set('costs'),cY=set('payments'),cV=set('vendors');
  const keep=[],plan=[];
  // yolcular
  (C.passengers||[]).forEach(pid=>{const p=byId('passengers',pid);if(!p)return;const outside=DB.collections.filter(c=>c.paxId===pid&&!cC.has(c.id));if(outside.length)keep.push({k:'p',p,msg:`${p.name}: aktarımdan sonra ${outside.length} tahsilat girilmiş`});else plan.push(`Yolcu silinecek: ${p.name}`)});
  const delColl=(C.collections||[]).filter(cid=>{const c=byId('collections',cid);return c&&cP.has(c.paxId)&&!keep.some(k=>k.p&&k.p.id===c.paxId)});
  const revColl=(C.collections||[]).filter(cid=>byId('collections',cid)&&!delColl.includes(cid));
  if(delColl.length)plan.push(`${delColl.length} tahsilat (silinen yolculara ait) silinecek`);if(revColl.length)plan.push(`${revColl.length} tahsilat için ters kayıt oluşturulacak (kasa/banka ve yolcu borcu düzeltilir, iz kalır)`);
  (C.costs||[]).forEach(cid=>{const c=byId('costs',cid);if(!c)return;const pays=DB.payments.filter(p=>p.costId===cid&&!cY.has(p.id));if(pays.length)keep.push({k:'c',c,msg:`${c.name}: bağlantılı ${pays.length} firma ödemesi var`});else plan.push(`Maliyet satırı silinecek: ${c.name}`)});
  const revPay=(C.payments||[]).filter(pid=>byId('payments',pid));if(revPay.length)plan.push(`${revPay.length} firma ödemesi için ters kayıt oluşturulacak`);
  ['hotels','services'].forEach(k=>(C[k]||[]).forEach(i=>{const r=byId(k,i);if(r)plan.push(`${k==='hotels'?'Otel fiyatı':'Hizmet fiyatı'} silinecek: ${r.name}`)}));
  (b.updated||[]).forEach(u=>{const r=byId(u.col,u.id);if(r)plan.push(`Güncellenen kayıt eski hâline dönecek: ${r.name||r.id}`)});
  openModal('Aktarımı geri al',`<p><b>${esc(b.title)}</b> · ${esc(b.file)} · ${fdate(b.date)} ${esc(b.time||'')}</p><ul>${plan.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>İşlem yok</li>'}</ul>
   ${keep.length?`<div class="alert w"><b>Bağlantılı finansal kayıt bulunan ${keep.length} kayıt silinmeyecek:</b><ul>${keep.map(k=>`<li>${esc(k.msg)}</li>`).join('')}</ul>${keep.some(k=>k.k==='p')?'<label class="fld chk"><input type="checkbox" id="unKeepCancel"> Bu yolcuları "İptal edildi" olarak işaretle (onaylı düzeltme)</label>':''}</div>`:''}`,
   [{t:'Geri al',cls:'red',fn:m=>{const cancelKeep=$('#unKeepCancel',m)&&$('#unKeepCancel',m).checked;const snap=JSON.stringify(DB);
    try{const T=today();
     revColl.forEach(cid=>{const c=byId('collections',cid);if(c.reversed)return;DB.collections.push({id:uid(),date:T,orgId:c.orgId,paxId:c.paxId,type:c.type==='iade'?'tahsilat':'ters',amount:num(c.amount),cur:c.cur,rate:num(c.rate),usd:num(c.usd),method:c.method,accountId:c.accountId,receipt:'',note:`Ters kayıt – aktarım geri alma (${b.file})`,reversalOf:c.id});c.reversed=true});
     revPay.forEach(pid=>{const p=byId('payments',pid);if(p.reversed)return;DB.payments.push({id:uid(),date:T,vendorId:p.vendorId,orgId:p.orgId,costId:p.costId,amount:-num(p.amount),cur:p.cur,rate:num(p.rate),usd:-num(p.usd),accountId:p.accountId,note:`Ters kayıt – aktarım geri alma (${b.file})`,reversalOf:p.id});p.reversed=true});
     DB.collections=DB.collections.filter(c=>!delColl.includes(c.id));
     const keepIds=new Set(keep.map(k=>(k.p||k.c).id));
     DB.passengers=DB.passengers.filter(p=>!cP.has(p.id)||keepIds.has(p.id));if(cancelKeep)keep.filter(k=>k.p).forEach(k=>{k.p.status='iptal'});
     DB.costs=DB.costs.filter(c=>!cK.has(c.id)||keepIds.has(c.id));
     ['hotels','services'].forEach(k=>{const s=set(k);DB[k]=DB[k].filter(r=>!s.has(r.id))});
     (b.updated||[]).forEach(u=>{const r=byId(u.col,u.id);if(r){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,u.before)}});
     DB.vendors=DB.vendors.filter(v=>!cV.has(v.id)||DB.costs.some(c=>c.vendorId===v.id)||DB.payments.some(p=>p.vendorId===v.id));
     b.undone=true;b.undoneAt=T;saveNow();closeModal(m);render();toast('Aktarım geri alındı.')}catch(e){DB=JSON.parse(snap);saveNow();render();toast('Geri alma başarısız, veriler değişmedi: '+e.message,true)}}}])}
};
/* V1.1 içe aktarma girişlerini sihirbaza yönlendir */
XL.imp=function(t,orgId){IW.open(t,null,orgId)};
ACT.paxImport=()=>IW.open('pax');ACT.iwOpen=t=>IW.open(t);
/* Ekrana doğrudan sürükle-bırak */
document.addEventListener('dragover',e=>{if(e.dataTransfer&&[...(e.dataTransfer.types||[])].includes('Files')&&dropType())e.preventDefault()});
document.addEventListener('drop',e=>{const t=dropType();if(!t||e.target.closest('#iwDrop'))return;const f=e.dataTransfer&&e.dataTransfer.files[0];if(!f)return;e.preventDefault();if($('.ovl'))return;IW.open(t,f)});
function dropType(){return({pax:'pax',org:'pax',coll:'coll',costs:'cost',hotels:'hotel',svc:'svc',vend:'pay'})[ST.view]}
function importsCard(){const L=DB.imports.slice().reverse();if(!L.length)return'';
 return`<h3 style="margin-top:14px">Aktarım geçmişi</h3>${tbl([{h:'Tarih',f:b=>fdate(b.date)+' '+esc(b.time||'')},{h:'Liste',f:b=>esc(b.title)},{h:'Dosya',f:b=>esc(b.file)},{h:'Yeni',n:1,f:b=>b.counts.ok},{h:'Güncellenen',n:1,f:b=>b.counts.upd||0},{h:'Atlanan',n:1,f:b=>b.counts.skip},{h:'Hatalı',n:1,f:b=>b.counts.err+(b.counts.need||0)},{h:'',f:b=>b.undone?`<span class="badge">Geri alındı ${fdate(b.undoneAt)}</span>`:`<button class="btn sm ghost" data-act="iwUndo" data-id="${b.id}">Geri al</button>`}],L)}`}
ACT.iwUndo=id=>IW.undo(id);

XL.defs.cost.rows=()=>DB.costs.filter(c=>(!ST.orgId||c.orgId===ST.orgId)&&(num(c.qty)||num(c.est)||num(c.unit))).map(c=>costRow(c).slice(0,16));

function downloadOrgWorkbook(id){const o=byId('orgs',id);if(!o){toast('Organizasyon bulunamadı.',true);return}
 try{const bk=orgWorkbook(o);saveBlob(XW.build(bk,`${o.code} finans dosyası`),`${o.code}-finans-dosyasi-${today()}.xlsx`.replace(/[^\w.\-ÇĞİÖŞÜçğıöşü]/g,'-'));toast('Organizasyon finans dosyası (20 sayfa) indirildi.')}catch(e){console.error(e);toast('Finans dosyası oluşturulamadı: '+e.message,true)}}
ACT.finXls=id=>downloadOrgWorkbook(id||ST.orgId);

/* =========================================================
   V1.2 – Bütün liste ve rapor ekranlarında "Excel'e Aktar" (filtrelenmiş / tüm kayıtlar)
   ========================================================= */
const paxRow=p=>[byId('orgs',p.orgId)?.code||'',p.no||'',p.name,'','',p.tc||'',p.passport||'',fdate(p.birth),p.phone||'',p.gender==='E'?'Erkek':p.gender==='K'?'Kadın':'',lab(AGE,p.age||'adult'),p.room||'',p.roomNo||'',p.group||'',lab(PAX_TYPES,p.type),p.status==='iptal'?'İptal edildi':'Aktif',num(p.price),p.cur,num(p.rate),num(p.discount),num(p.extra),num(p.cancelFee),paxCalc(p).collCur,p.notes||''];
const collRow=c=>{const p=byId('passengers',c.paxId)||{};return[fdate(c.date),byId('orgs',c.orgId)?.code||'',p.no||'',p.tc||'',p.passport||'',p.name||'',c.type==='ters'?'Ters kayıt':lab(COLL_TYPES,c.type).replace(' (çıkış)',''),sgn(c)*num(c.amount),c.cur,num(c.rate),c.method,accName(c.accountId),c.receipt||'',c.note||'']};
const costRow=c=>{const k=costCalc(c);return[byId('orgs',c.orgId)?.code||'',c.cat,c.name,(CALC[c.calc]||CALC.diger).l,vendorName(c.vendorId).replace('—',''),num(c.qty),k.days||0,'','',num(c.est),num(c.unit),c.cur||'USD',num(c.rate)||1,k.act||k.est,c.locked?'Evet':'Hayır',c.note||'',k.estUSD,k.actUSD,k.paidUSD,k.remUSD]};
const payRow=p=>[fdate(p.date),vendorName(p.vendorId),byId('orgs',p.orgId)?.code||'',byId('costs',p.costId)?.name||'',num(p.amount),p.cur,num(p.rate),accName(p.accountId),p.note||'',num(p.usd)];
const hotelRow=h=>[h.name,h.city,h.category,num(h.stars),h.distance||'',h.shuttle||'',h.meal||'',...HKEYS.map(k=>num(h[k])),h.cur,h.season,fdate(h.start),fdate(h.end),h.supplier||'',h.notes||''];
const svcRow=s=>[s.type,s.name,lab(SVC_BASIS,s.basis),num(s.a),num(s.c),num(s.i),s.cur,s.def?'Evet':'Hayır',s.notes||''];
const searchHit=(p,q)=>!q||(p.name+' '+(p.phone||'')+' '+(p.group||'')+' '+(p.no||'')+' '+(p.tc||'')).toLowerCase().includes(q.toLowerCase());
const EXP={
 dash:()=>({title:'Organizasyon özeti',file:'organizasyon-ozeti',headers:['Kod','Organizasyon','Gidiş','Durum','Kayıtlı ücretli yolcu','Planlanan ücretli yolcu','Net satış (USD)','Gerçekleşen maliyet (USD)','Kâr (USD)','Marj %','Kalan alacak (USD)'],
  all:DB.orgs.map(o=>{const p=orgPL(o);return[o.code,o.name,fdate(o.dep),o.status,p.regPaid,num(o.paidPax),p.net,p.act,p.profit,p.margin,p.receivable]})}),
 orgs:()=>{const f=ST.q.toLowerCase();const row=o=>[o.code,o.name,o.category,fdate(o.dep),fdate(o.ret),num(o.paidPax),num(o.freePax),num(o.staff),o.mkHotel||'',num(o.mkN),o.mdHotel||'',num(o.mdN),o.airline||'',o.status];
  return{title:'Organizasyonlar',file:'organizasyonlar',headers:['Kod','Adı','Kategori','Gidiş','Dönüş','Planlanan ücretli yolcu','Planlanan ücretsiz yolcu','Personel','Mekke oteli','Mekke gece','Medine oteli','Medine gece','Havayolu','Durum'],
   flt:DB.orgs.filter(o=>(!ST.org||o.status===ST.org)&&(!f||(o.name+o.code).toLowerCase().includes(f))).map(row),all:DB.orgs.map(row),fdesc:[ST.org,ST.q].filter(Boolean).join(', ')}},
 pax:()=>({title:'Yolcu listesi',file:'yolcu-listesi',headers:XL.defs.pax.headers,flt:DB.passengers.filter(p=>(!ST.orgId||p.orgId===ST.orgId)&&searchHit(p,ST.q)).map(paxRow),all:DB.passengers.map(paxRow),fdesc:[ST.orgId&&orgName(ST.orgId),ST.q].filter(Boolean).join(', ')}),
 org:()=>{const o=byId('orgs',ST.orgId);return{title:'Yolcu listesi – '+(o?o.code:''),file:'yolcu-listesi-'+(o?o.code:''),headers:XL.defs.pax.headers,all:DB.passengers.filter(p=>p.orgId===ST.orgId).map(paxRow)}},
 coll:()=>({title:'Tahsilatlar',file:'tahsilatlar',headers:XL.defs.coll.headers,flt:DB.collections.filter(c=>!ST.orgId||c.orgId===ST.orgId).map(collRow),all:DB.collections.map(collRow),fdesc:ST.orgId&&orgName(ST.orgId)}),
 costs:()=>{const h=[...XL.defs.cost.headers,'Tahmini (USD)','Gerçekleşen (USD)','Ödenen (USD)','Kalan borç (USD)'];const used=c=>num(c.qty)||num(c.est)||num(c.unit)||costCalc(c).paidUSD;
  return{title:'Maliyet listesi',file:'maliyet-listesi',headers:h,flt:DB.costs.filter(c=>c.orgId===ST.orgId&&(!ST.hideZero||(!c.hidden&&used(c)))).map(costRow),all:DB.costs.filter(used).map(costRow),fdesc:orgName(ST.orgId)+(ST.hideZero?', kullanılan kalemler':'')}},
 vend:()=>ST.tab==='pay'?{title:'Firma ödemeleri',file:'firma-odemeleri',headers:[...XL.defs.pay.headers,'USD'],flt:DB.payments.filter(p=>!ST.orgId||p.orgId===ST.orgId).map(payRow),all:DB.payments.map(payRow),fdesc:ST.orgId&&orgName(ST.orgId)}:
  {title:'Firma borçları',file:'firma-borclari',headers:['Firma','Ülke','Hizmet türü','İletişim','Toplam borç (USD)','Yapılan ödeme (USD)','Kalan borç (USD)'],all:DB.vendors.map(v=>{const k=vendorCalc(v);return[v.name,v.country||'',v.service||'',v.contact||'',k.debt,k.paid,k.rem]})},
 acc:()=>{const row=m=>[fdate(m.date),accName(m.acc),byId('accounts',m.acc)?.cur||'',m.kind,m.desc,m.in,m.out];return{title:'Kasa ve banka hareketleri',file:'kasa-banka-hareketleri',headers:['Tarih','Hesap','Döviz','Tür','Açıklama','Giriş','Çıkış'],flt:ST.accId?accMoves(ST.accId).map(row):null,all:accMoves('').map(row),fdesc:ST.accId&&accName(ST.accId),totals:!!ST.accId}},
 hotels:()=>({title:'Otel fiyat bankası',file:'otel-fiyat-bankasi',headers:XL.defs.hotel.headers,flt:ST.city?DB.hotels.filter(h=>h.city===ST.city).map(hotelRow):null,all:DB.hotels.map(hotelRow),fdesc:ST.city}),
 svc:()=>({title:'Hizmet fiyat bankası',file:'hizmet-fiyat-bankasi',headers:XL.defs.svc.headers,all:DB.services.map(svcRow)}),
 qarch:()=>({title:'Teklif arşivi',file:'teklif-arsivi',headers:['Teklif no','Müşteri','Telefon','Teklif tarihi','Seyahat','Geçerlilik','Kategori','Maliyet (USD)','Satış (USD)','Beklenen kâr (USD)','Marj %','Durum'],all:DB.quotes.map(q=>[q.no,q.customer,q.phone||'',fdate(q.date),fdate(q.travel),fdate(q.validUntil),q.catName,q.cost,q.sale,q.profit,q.margin,quoteStatus(q)])}),
 rep:()=>{const t=REPORTS.find(r=>r[0]===ST.rep)[1];const d=reportData(ST.rep);const o=ST.orgId;let all=null;if(o&&!['acc','vdebt','quote'].includes(ST.rep)){ST.orgId='';all=reportData(ST.rep).rows;ST.orgId=o}else all=d.rows;
  return{title:t,file:ST.rep+'-raporu',headers:d.h,flt:o&&all!==d.rows?d.rows:null,all,fdesc:o&&orgName(o)}}
};
ACT.xlsList=()=>{const f=EXP[ST.view];if(!f)return;const d=f();const go=(rows,lbl)=>exportXlsx(`${d.file}-${today()}`,d.headers,rows,null,{title:d.title,info:lbl,totals:d.totals});
 if(!d.flt||d.flt.length===d.all.length&&!d.fdesc){go(d.all,'Tüm kayıtlar');return}
 openModal("Excel'e Aktar",`<p>Hangi kayıtlar aktarılsın?</p><p class="hint">Gerçek XLSX dosyası oluşturulur (internet gerekmez). Filtre: ${esc(d.fdesc||'—')}</p>`,[{t:`Filtrelenmiş kayıtlar (${d.flt.length})`,fn:m=>{closeModal(m);go(d.flt,'Filtre: '+(d.fdesc||''))}},{t:`Tüm kayıtlar (${d.all.length})`,cls:'ghost',fn:m=>{closeModal(m);go(d.all,'Tüm kayıtlar')}}])};
function addXlsBtn(){const v=$('#view');if(!v||!EXP[ST.view]||$('[data-act="xlsList"]',v))return;
 const b=`<button class="btn ghost" data-act="xlsList">Excel'e Aktar</button>`;
 const tb=$('.toolbar',v);if(tb)tb.insertAdjacentHTML('beforeend',b);else{const row=$('.card .row .row',v);if(ST.view==='org'&&row)row.insertAdjacentHTML('beforeend',`<button class="btn ghost sm" data-act="xlsList">Yolcuları Excel'e Aktar</button>`);else v.insertAdjacentHTML('afterbegin',`<div class="toolbar">${b}</div>`)}}
{const _render=render;render=function(){_render();try{addXlsBtn()}catch(e){console.error(e)}}}

/* =========================================================
   V1.4 – Kapalı organizasyonda kontrollü düzeltme
   ========================================================= */
function isClosed(orgId){const o=orgId&&byId('orgs',orgId);return!!(o&&o.status==='Kapatıldı')}
function needCorr(orgId){return isClosed(orgId)&&!Corr.get(orgId)}
function closedBanner(orgId){const o=byId('orgs',orgId);if(!isClosed(orgId))return'';const c=Corr.get(orgId);
 return`<div class="closedbar"><b>KAPALI ORGANİZASYON</b> · ${esc(o.code)} · ilk kapanış ${fdate(o.closed)}${o.lastClosed&&o.lastClosed!==o.closed?' (son kapanış '+fdate(o.lastClosed)+')':''} · ${c?`<span class="badge y">Düzeltme modu açık – gerekçe: ${esc(c.reason)}</span> <button class="btn sm ghost" data-act="corrEnd" data-id="${o.id}">Düzeltmeyi bitir</button>`:`Değişiklik için onay ve gerekçe gerekir. <button class="btn sm" data-act="corrStart" data-id="${o.id}">Düzeltme yap</button>`}</div>`}
function closedGuard(orgId,label,fn){const o=byId('orgs',orgId);if(!isClosed(orgId)){fn();return}
 if(!Auth.require('kapali_duzeltme'))return;if(Corr.get(orgId)){fn();return}
 const m=openModal('Kapalı organizasyonda düzeltme',`<div class="closedbar"><b>KAPALI ORGANİZASYON</b> · ${esc(o.code)} – ${esc(o.name)} · ilk kapanış ${fdate(o.closed)}</div>
 <p>İşlem: <b>${esc(label)}</b></p><p class="hint">Bu, kapanıştan sonra yapılan bir düzeltmedir. İlk kapanış tarihi ve ilk kapanış finansal raporu <b>değişmez</b>. Yapılan her değişiklik eski ve yeni değerleriyle, gerekçeyle birlikte işlem geçmişine yazılır. Entegrasyon sonrasında bu yetki sunucu tarafında kontrol edilmelidir.</p>
 <label class="fld wide"><span>Düzeltme gerekçesi *</span><textarea id="corrReason" rows="3" placeholder="Örn. Otel faturası kapanıştan sonra geldi; gerçek tutar girildi."></textarea></label>`,
 [{t:'Onayla ve devam et',cls:'red',fn:mm=>{const r=$('#corrReason',mm).value.trim();if(r.length<5){toast('Düzeltme gerekçesi zorunludur (en az 5 karakter).',true);return}
  Corr.set(orgId,r);Audit.log({col:'orgs',recId:orgId,orgId,action:'düzeltme başlatıldı',before:null,after:{islem:label},closed:true,reason:r});save();closeModal(mm);render();fn()}}])}
ACT.corrStart=id=>closedGuard(id,'Genel düzeltme',()=>toast('Düzeltme modu açıldı. Değişiklikler gerekçeyle işlem geçmişine yazılır.'));
ACT.corrEnd=id=>{Corr.clear(id);render();toast('Düzeltme modu kapatıldı.')};
/* Kapalı organizasyonu etkileyen eylemler: önce onay + gerekçe */
{const org=id=>id,pax=id=>(byId('passengers',id)||{}).orgId,col=id=>(byId('collections',id)||{}).orgId,pay=id=>(byId('payments',id)||{}).orgId,cost=id=>(byId('costs',id)||{}).orgId,cur=()=>ST.orgId;
 const W={collNew:[id=>id?pax(id):cur(),'Tahsilat girişi'],collEdit:[col,'Tahsilat düzeltme'],collDel:[col,'Tahsilat silme'],collGroup:[cur,'Aile toplu ödemesi'],
  payNew:[cur,'Firma ödemesi'],payEdit:[pay,'Firma ödemesi düzeltme'],payDel:[pay,'Firma ödemesi silme'],
  costAdd:[cur,'Maliyet kalemi ekleme'],costTpl:[cur,'Hazır maliyet kalemleri'],costSync:[id=>id||cur(),'Maliyet adetlerini güncelleme'],costHotel:[cur,'Otel fiyatlarını getirme'],stayNew:[cur,'Otel konaklaması ekleme'],stayEdit:[cost,'Otel konaklaması düzeltme'],costDel:[cost,'Maliyet satırı silme'],costHide:[cost,'Maliyet satırı gizleme'],
  paxNew:[cur,'Yolcu ekleme'],paxEdit:[pax,'Yolcu / satış düzeltme'],paxDel:[pax,'Yolcu silme'],orgEdit:[org,'Organizasyon bilgisi düzeltme']};
 Object.entries(W).forEach(([k,[res,label]])=>{const orig=ACT[k];if(!orig)return;ACT[k]=(id,el)=>{const oid=res(id);if(oid&&needCorr(oid)){closedGuard(oid,label,()=>orig(id,el));return}orig(id,el)}})}
{const _ca=V.costs_after;V.costs_after=()=>{_ca();if(needCorr(ST.orgId)){$$('#costT input,#costT select').forEach(x=>x.disabled=true)}}}
function closedSection(o,pl){if(o.status!=='Kapatıldı'&&!o.closeSnap)return'';const s=o.closeSnap;
 const rows=s?[['Net satış','net'],['Gerçekleşen maliyet','act'],['Kâr / zarar','profit'],['Kâr marjı (%)','margin'],['Toplam tahsilat','coll'],['Kalan yolcu alacağı','receivable'],['Toplam firma ödemesi','paid'],['Kalan firma borcu','vendorRem'],['Nakit akışı','cash'],['Kur farkı','fx']]:[];
 const nCorr=Audit.forOrg(o.id).filter(a=>a.closed&&a.action!=='düzeltme başlatıldı').length;
 return`${closedBanner(o.id)}${s?`<div class="card"><div class="row sp"><h3>İlk kapanış sonucu ve güncel sonuç</h3><div class="row"><button class="btn sm ghost" data-act="finSnapXls" data-id="${o.id}">İlk kapanış finans dosyası (Excel)</button><button class="btn sm ghost" data-act="finXls" data-id="${o.id}">Güncel finans dosyası (Excel)</button></div></div>
 <p class="hint">İlk kapanış: ${fdate(s.date)} · Rapor kaydı ${s.ts?new Date(s.ts).toLocaleString('tr-TR'):''}${s.note?' · '+esc(s.note):''} · Kapanış sonrası düzeltme kaydı: <b>${nCorr}</b>${s.pl.provisional?' · <span class="badge y">İlk kapanış geçici sonuçtu</span>':''}</p>
 ${tbl([{h:'Kalem',f:x=>x[0]},{h:'İlk kapanış',n:1,f:x=>x[1]==='margin'?pct(s.pl.margin):usd(s.pl[x[1]])},{h:'Güncel',n:1,f:x=>x[1]==='margin'?pct(pl.margin):usd(pl[x[1]])},{h:'Fark',n:1,f:x=>{const d=(x[1]==='margin'?pl.margin:pl[x[1]])-s.pl[x[1]];return Math.abs(d)<0.005?'—':`<b class="${cls(['act','paid','vendorRem','receivable'].includes(x[1])?-d:d)}">${x[1]==='margin'?pct(d):usd(d)}</b>`}}],rows)}</div>`:''}`}
ACT.finSnapXls=id=>{const o=byId('orgs',id);if(!o.closeSnap){toast('İlk kapanış raporu yok.',true);return}
 try{const bk=withSnapshotDB(o,so=>orgWorkbook(so));saveBlob(XW.build(bk,`${o.code} ilk kapanış`),`${o.code}-ilk-kapanis-${o.closeSnap.date}.xlsx`);toast('İlk kapanış finans dosyası indirildi.')}catch(e){toast('Oluşturulamadı: '+e.message,true)}};
const AUD_F={price:'Satış fiyatı',discount:'İndirim',extra:'Ek hizmet',cur:'Döviz',rate:'Kur',status:'Durum',cancelFee:'İptal kesintisi',amount:'Tutar',usd:'USD',qty:'Adet',days:'Gün/gece',est:'Tahmini birim',unit:'Gerçek birim',vendorId:'Firma',accountId:'Hesap',date:'Tarih',type:'Tür',name:'Ad',room:'Oda',locked:'Kesin',note:'Açıklama',costId:'Maliyet kaydı',reversed:'Ters kaydı alındı'};
const audVal=v=>v===null||v===undefined?'—':typeof v==='object'?JSON.stringify(v).slice(0,60):String(v);
function auditCard(o){const L=Audit.forOrg(o.id).slice().reverse();if(!L.length)return'';const onlyC=ST.audAll?L:L.filter(a=>a.closed);
 return`<div class="card"><div class="row sp"><h3>İşlem geçmişi ${ST.audAll?'(tümü)':'(kapanış sonrası düzeltmeler)'}</h3><button class="btn sm ghost" data-act="audToggle">${ST.audAll?'Yalnız kapanış sonrası düzeltmeler':'Bütün işlemleri göster ('+L.length+')'}</button></div>
 ${tbl([{h:'Zaman',f:a=>new Date(a.ts).toLocaleString('tr-TR')},{h:'Kullanıcı',f:a=>esc(a.user)},{h:'Kayıt',f:a=>AUDIT_LABEL[a.col]||a.col},{h:'İşlem',f:a=>esc(a.action)+(a.closed?' <span class="badge r">kapalıyken</span>':'')},
  {h:'Eski → yeni',f:a=>a.action==='değiştir'?Object.keys(a.after||{}).slice(0,5).map(f=>`<div><span class="hint">${AUD_F[f]||f}:</span> ${esc(audVal(a.before[f]))} → <b>${esc(audVal(a.after[f]))}</b></div>`).join(''):a.action==='ekle'?`<span class="hint">yeni kayıt</span> ${esc(a.after&&(a.after.name||a.after.note||a.after.receipt||'')||'')} ${a.after&&a.after.amount?money(a.after.amount,a.after.cur):''}`:a.action==='sil'?`<span class="hint">silinen</span> ${esc(a.before&&(a.before.name||'')||'')} ${a.before&&a.before.amount?money(a.before.amount,a.before.cur):''}`:esc(audVal(a.after))},
  {h:'Gerekçe',f:a=>esc(a.reason||'')}],onlyC.slice(0,300))}${onlyC.length>300?'<p class="hint">İlk 300 kayıt gösteriliyor.</p>':''}<p class="hint">Entegrasyonda işlem geçmişi sunucuda, değiştirilemez bir tabloda tutulmalıdır.</p></div>`}
ACT.audToggle=()=>{ST.audAll=!ST.audAll;render()};
/* Seçili organizasyon kapalıysa tahsilat / maliyet / firma ödemesi ekranlarında belirgin uyarı */
{const _r2=render;render=function(){_r2();try{if(['coll','costs','vend','pax'].includes(ST.view)&&ST.orgId&&isClosed(ST.orgId)){const v=$('#view');if(!$('.closedbar',v))v.insertAdjacentHTML('afterbegin',closedBanner(ST.orgId))}
 const nav=$('#nav');if(nav)$$('a[data-go]',nav).forEach(a=>{const vp=VIEW_PERM[a.dataset.go];a.classList.toggle('nop',!!(vp&&!Auth.can(vp)))})}catch(e){console.error(e)}}}
/* İçe aktarma: tür → yetki */
{const _open=IW.open.bind(IW);IW.open=function(t,file,orgId){const P={pax:'finans_goruntule',coll:'tahsilat_giris',cost:'maliyet_giris',pay:'firma_odeme',hotel:'alis_fiyati',svc:'alis_fiyati'};if(P[t]&&!Auth.require(P[t]))return;return _open(t,file,orgId)}}
/* Ayarlar: yetki bağlantı noktası testi (yalnız yerel) */
function authCard(){return`<div class="card"><h3>Yetki bağlantı noktaları (yalnız yerel test)</h3><p class="hint">Bu seçim yalnız arayüzdeki bağlantı noktalarını denemek içindir ve <b>güvenlik sağlamaz</b>. Gerçek yetkilendirme admin paneli entegrasyonunda sunucu ve veritabanı seviyesinde yapılacaktır.</p>
 <div class="row"><label class="fld" style="min-width:240px"><span>Test rolü</span><select id="roleSel">${optsHtml(Object.entries(ROLES).map(([k,r])=>[k,r.ad]),Auth.user.role)}</select></label><span class="hint">Rolün yetkileri: ${ROLES[Auth.user.role].p.map(p=>PERMS[p]).join(', ')||'yok'}</span></div>
 <p class="hint">Veri bağdaştırıcısı: <b>${esc(Store.adapter.name)}</b> · İşlem geçmişi kaydı: ${(DB.audit||[]).length}</p></div>`}
document.addEventListener('change',e=>{if(e.target.id==='roleSel'){Auth.setRole(e.target.value);render();toast('Test rolü: '+ROLES[e.target.value].ad)}});
/* ---------- Başlangıç ---------- */
function init(){
 const first=load();
 if(!DB.accounts.length)DB.accounts=defaultAccounts();
 $('#burger').onclick=()=>{const s=$('#side');if(window.innerWidth<=860){s.classList.toggle('open');$('#mobOvl').classList.toggle('on',s.classList.contains('open'))}else s.classList.toggle('collapsed')};
 $('#mobOvl').onclick=()=>{$('#side').classList.remove('open');$('#mobOvl').classList.remove('on')};
 ['input','change'].forEach(ev=>$('#view').addEventListener(ev,e=>{if(ST.view==='quote')qHandler(e)}));
 render();
 if(first){openModal('Hoş geldiniz – Umre Finans V1.6 FINAL',`<p>Nasıl başlamak istersiniz?</p><p class="hint">Demo veriler tamamen kurgusaldır ve <span class="demo">DEMO</span> olarak işaretlidir. Daha sonra Ayarlar ekranından tek tıkla temizlenebilir.</p>`,
  [{t:'Demo verilerle başla',cls:'red',fn:o=>{seedDemo();saveNow();closeModal(o);render()}},{t:'Boş veriyle başla',fn:o=>{saveNow();closeModal(o);render()}}])}
 else saveNow();
}
init();