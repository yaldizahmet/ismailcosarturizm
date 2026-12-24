/* Umre Finans – hesaplama motoru bağımsız testi (tarayıcı/DOM yok). Çalıştırma: node motor-test.js <src klasörü> */
const fs=require('fs'),vm=require('vm'),path=require('path');
const dir=process.argv[2]||path.join(__dirname,'..','src');
const ctx={console,TextEncoder,TextDecoder,Blob,Uint8Array,Uint32Array,DataView,ArrayBuffer,Math,Date,JSON,Intl};vm.createContext(ctx);
['01-motor-cekirdek.js','02-teklif-motoru.js','05-excel.js','06-raporlama.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f}));
let pass=0,fail=0;const R=[];
const chk=(n,a,e,t=0.01)=>{const ok=typeof e==='number'?Math.abs(a-e)<=t:JSON.stringify(a)===JSON.stringify(e);ok?pass++:fail++;R.push((ok?'PASS ':'FAIL ')+n+(ok?'':` -> ${a} beklenen ${e}`))};
const run=code=>vm.runInContext(code,ctx);
chk('DOM yok (document tanımsız)',run('typeof document'),'undefined');
run(`var DB=emptyDB();DB.accounts=defaultAccounts();
 var o={id:'o1',code:'S1',name:'S1',dep:'2027-01-10',ret:'2027-01-20',paidPax:26,freePax:2,staff:2,mkN:5,mdN:4,status:'Planlama'};DB.orgs.push(o);
 COST_TPL.forEach(([cat,,items])=>items.forEach(([name,calc,per])=>DB.costs.push({id:uid(),orgId:'o1',cat,name,calc,per:per||'',qty:0,days:0,est:0,unit:0,cur:'USD',rate:1})));
 var P=(n,v)=>DB.passengers.push({id:uid(),no:nextPaxNo(),orgId:'o1',name:n,type:'paid',age:'adult',status:'aktif',room:'Dört kişilik',price:1500,cur:'USD',rate:1,discount:0,extra:0,...(v||{})});
 for(var i=0;i<26;i++)P('Y'+i);P('F1',{type:'free'});P('F2',{type:'free'});P('P1',{type:'staff'});P('P2',{type:'staff'});
 var S=(cat,name,v)=>Object.assign(DB.costs.find(c=>c.cat===cat&&c.name===name),v);
 S('A','Yetişkin uçak bileti',{qty:30,unit:600});S('B','Umre vizesi',{qty:30,unit:120});S('C','Dört kişilik oda',{qty:7,days:5,unit:400,cur:'SAR',rate:3.75});S('C','İki kişilik oda',{qty:1,days:5,unit:320,cur:'SAR',rate:3.75});
 S('D','Dört kişilik oda',{qty:7,days:4,unit:330,cur:'SAR',rate:3.75});S('D','İki kişilik oda',{qty:1,days:4,unit:270,cur:'SAR',rate:3.75});S('G','Mekke yemek',{qty:30,days:9,unit:8});S('E','Cidde–Mekke transferi',{qty:1,unit:1800,cur:'SAR',rate:3.75});S('H','Yerel rehber',{qty:1,unit:300});
 var pl=orgPL(o),an=orgAnalysis(o,pl);`);
const pl=run('pl'),an=run('an');
chk('net satış (ücretsiz/personel hariç)',pl.net,39000);chk('gerçekleşen maliyet',pl.act,31452);chk('kâr',pl.profit,7548);chk('marj',pl.margin,19.3538,0.001);chk('ücretli yolcu başı maliyet',pl.perPaid,31452/26);
chk('ücretsiz yolcu maliyeti',an.freeCost,2076.8);chk('personel maliyeti',an.staffCost,2376.8);chk('geçici değil',pl.provisional,false);
run(`DB.collections.push({id:'c1',date:'2026-12-01',orgId:'o1',paxId:DB.passengers[0].id,type:'tahsilat',amount:63000,cur:'TRY',rate:42,usd:1500,accountId:DB.accounts[1].id})`);
chk('TL tahsilat USD satış borcunu kapattı',run('paxCalc(DB.passengers[0]).bal'),0);chk('tahsilat net satışı değiştirmedi',run('orgPL(o).net'),39000);
run(`DB.settings.rates.TRY=50`);chk('güncel kur değişince geçmiş tahsilat değişmedi',run('orgPL(o).coll'),1500);
run(`S('K','Beklenmeyen giderler',{est:200})`);chk('eksik maliyet → geçici sonuç',run('orgPL(o).provisional'),true);
/* kapanış anlık görüntüsü ve geçici bağlam */
run(`o.status='Kapatıldı';o.closed='2026-12-20';o.closeSnap=makeCloseSnap(o);S('A','Yetişkin uçak bileti',{unit:650})`);
chk('kapanış raporu korunur (ilk maliyet)',run('o.closeSnap.pl.act'),31452);chk('güncel maliyet ayrı',run('orgPL(o).act'),31452+1500);
chk('anlık görüntü bağlamında hesap',run('withSnapshotDB(o,so=>orgPL(so).act)'),31452);chk('bağlam sonrası canlı veri değişmedi',run('orgPL(o).act'),31452+1500);
/* teklif motoru */
run(`DB.hotels.push({id:'h1',name:'H Mekke',city:'Mekke',category:'Ekonomik',p1:300,p2:320,p3:360,p4:400,p5:0,px:90,cur:'SAR',season:'Normal',start:'2027-01-01',end:'2027-06-30'},{id:'h2',name:'H Medine',city:'Medine',category:'Ekonomik',p1:250,p2:270,p3:300,p4:330,p5:0,px:80,cur:'SAR',season:'Normal',start:'2027-01-01',end:'2027-06-30'});
 var q={ad:4,ch:0,inf:0,rooms:{r1:0,r2:0,r3:0,r4:1,r5:0,eb:0},mkN:5,mdN:4,useMk:true,useMd:true,order:'mk',chMode:'bed',infMode:'free',pm:'pp',pv:150,round:'0',ga:'ac',svcs:[{key:'ucak',label:'Uçak',on:true,basis:'kisi',a:650,c:520,i:120,qty:1,cur:'USD',rate:1}]};
 var col={mk:resolveHotel('Mekke','H Mekke','2027-01-10',5),md:resolveHotel('Medine','H Medine','2027-01-15',4)};var r=calcQuote(q,col);`);
chk('teklif maliyeti (otel + uçak)',run('r.total'),(400*5+330*4)/3.75+4*650);chk('teklif satış (+150×4)',run('r.sale'),(400*5+330*4)/3.75+4*650+600);
run(`var col2={mk:resolveHotel('Mekke','H Mekke','2028-01-10',5),md:col.md}; var r2=calcQuote(q,col2)`);chk('geçerli fiyat yok → hesap durur',run('r2.ok'),false);
chk('müşteri metninde maliyet yok',run(`/maliyet|kâr/i.test(waText(Object.assign({},q,{customer:'X',valid:7,cols:[{name:'Ekonomik',...col}],svcs:q.svcs}),0,r,''))`),false);
/* raporlama: finans dosyası tarayıcısız üretilebilir */
const bk=run('orgWorkbook(o)');chk('finans dosyası 20 sayfa (DOM olmadan)',bk.sheets.length,20);
const blob=run('XW.build(orgWorkbook(o),"test")');
blob.arrayBuffer().then(b=>{const u=new Uint8Array(b);chk('XLSX zip imzası',u[0]===0x50&&u[1]===0x4B,true);fs.writeFileSync(path.join(__dirname,'motor-test-cikti.xlsx'),u);
 R.forEach(x=>console.log(x));console.log(`\nSONUÇ: ${pass} başarılı, ${fail} başarısız`);process.exit(fail?1:0)});
