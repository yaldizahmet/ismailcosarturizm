'use strict';
/* UMRE FİNANS V1.6 – KATMAN 6: EXCEL OKUMA/YAZMA (V1.2–V1.4 kodu korunmuştur; internet gerektirmez) */
/* KATMAN 5 – EXCEL İÇE/DIŞA AKTARMA ÇEKİRDEĞİ (zip, XLSX okuma/yazma). DOM yalnız readWorkbook içinde DOMParser olarak kullanılır. */
/* ---------- XLSX (internetsiz) – yazma ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function zipStore(files){ // files: [[name, Uint8Array]]
 const enc=new TextEncoder();const chunks=[],central=[];let off=0;
 const d=new Date();const dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
 files.forEach(([name,data])=>{const nb=enc.encode(name),crc=crc32(data);
  const lh=new DataView(new ArrayBuffer(30));lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,0,true);lh.setUint16(10,tm,true);lh.setUint16(12,dt,true);lh.setUint32(14,crc,true);lh.setUint32(18,data.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,nb.length,true);lh.setUint16(28,0,true);
  chunks.push(new Uint8Array(lh.buffer),nb,data);
  const ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,tm,true);ch.setUint16(14,dt,true);ch.setUint32(16,crc,true);ch.setUint32(20,data.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,nb.length,true);ch.setUint32(42,off,true);
  central.push(new Uint8Array(ch.buffer),nb);off+=30+nb.length+data.length;});
 const cs=sum(central,c=>c.length);const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...chunks,...central,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xesc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
const colName=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
/* sheets: [{name, headers:[], rows:[[...]]}] → Blob (.xlsx) */
function buildXlsx(sheets){
 const enc=new TextEncoder(),E=s=>enc.encode(s);
 const sheetXml=sh=>{const all=[sh.headers,...sh.rows];const w=sh.headers.map((h,i)=>Math.min(50,Math.max(10,...all.map(r=>String(r[i]??'').length+2))));
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x,i)=>`<col min="${i+1}" max="${i+1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${all.map((r,ri)=>`<row r="${ri+1}">${r.map((v,ci)=>{const ref=colName(ci)+(ri+1);if(v===null||v===undefined||v==='')return'';if(typeof v==='number'&&isFinite(v)&&ri>0)return`<c r="${ref}" s="2"><v>${Math.round(v*1e6)/1e6}</v></c>`;return`<c r="${ref}" t="inlineStr"${ri===0?' s="1"':''}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`}).join('')}</row>`).join('')}</sheetData></worksheet>`};
 const files=[
  ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
  ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xesc(String(s.name).replace(/[\\\/\?\*\[\]:]/g,' ').slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14285A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
  ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(s)])];
 return zipStore(files.map(([n,x])=>[n,E(x)]));
}
function exportXlsx(name,headers,rows,extraSheets){
 const b=buildXlsx([{name:'Rapor',headers,rows},...(extraSheets||[])]);
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name.replace(/\.xlsx$/,'')+'.xlsx';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},800);
}
/* ---------- XLSX – okuma (tarayıcının yerleşik açıcısı ile, internet gerekmez) ---------- */
async function unzip(buf){
 const u=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
 for(let i=u.length-22;i>=Math.max(0,u.length-65558);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break}}
 if(e<0)throw new Error('Geçerli bir XLSX (zip) dosyası değil');
 const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out={};const dec=new TextDecoder();
 for(let k=0;k<n;k++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
  const name=dec.decode(u.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
  if(!/\.xml$|\.rels$/.test(name))continue;
  const ln=dv.getUint16(lo+26,true),lx=dv.getUint16(lo+28,true);const data=u.subarray(lo+30+ln+lx,lo+30+ln+lx+csize);
  if(method===0)out[name]=dec.decode(data);
  else if(method===8){if(typeof DecompressionStream==='undefined')throw new Error('Bu tarayıcı sıkıştırılmış XLSX okuyamıyor; dosyayı CSV olarak kaydedin');
   const ds=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));out[name]=await new Response(ds).text()}
 }
 return out;
}
/* Çalışma kitabındaki bütün sayfaları okur: [{name, rows}] – tarih biçimli hücreler YYYY-AA-GG metnine çevrilir */
async function readWorkbook(buf){
 const f=await unzip(buf);const P=new DOMParser();const X=s=>P.parseFromString(s||'<x/>','application/xml');
 const RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const rels={};try{[...X(f['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship')].forEach(r=>{let t=r.getAttribute('Target').replace(/^\//,'');rels[r.getAttribute('Id')]=t.startsWith('xl/')?t:'xl/'+t})}catch(e){}
 let sheets=[];try{sheets=[...X(f['xl/workbook.xml']).getElementsByTagName('sheet')].map(sh=>({name:sh.getAttribute('name'),path:rels[sh.getAttribute('r:id')||sh.getAttributeNS(RNS,'id')]}))}catch(e){}
 if(!sheets.length)sheets=Object.keys(f).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort().map((k,i)=>({name:'Sayfa'+(i+1),path:k}));
 // paylaşılan metinler (fonetik rPh bölümleri hariç)
 const ss=f['xl/sharedStrings.xml']?[...X(f['xl/sharedStrings.xml']).getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].filter(t=>t.parentNode.nodeName!=='rPh').map(t=>t.textContent).join('')):[];
 // tarih biçimli stiller
 const dateXf=new Set();try{const st=X(f['xl/styles.xml']);const custom={};[...st.getElementsByTagName('numFmt')].forEach(n=>custom[n.getAttribute('numFmtId')]=n.getAttribute('formatCode'));
  const xfs=st.getElementsByTagName('cellXfs')[0];[...(xfs?xfs.getElementsByTagName('xf'):[])].forEach((xf,i)=>{const id=num(xf.getAttribute('numFmtId'));const code=(custom[id]||'').replace(/"[^"]*"|\[[^\]]*\]|\\./g,'');
   if((id>=14&&id<=22)||(id>=45&&id<=47)||(id>=164&&/[dmy]/i.test(code)&&!/^[#0.,\s%]+$/.test(code)))dateXf.add(i)})}catch(e){}
 const serial2iso=v=>{const d=new Date(Math.round((v-25569)*864e5));return isNaN(d)?'':d.toISOString().slice(0,10)};
 return sheets.map(sh=>{const doc=X(f[sh.path]);const rows=[];
  [...doc.getElementsByTagName('row')].forEach(r=>{const ri=num(r.getAttribute('r'))-1;const row=[];
   [...r.getElementsByTagName('c')].forEach(c=>{const ref=c.getAttribute('r')||'';const letters=ref.replace(/\d+/g,'');let ci=0;for(const ch of letters)ci=ci*26+(ch.charCodeAt(0)-64);ci--;
    const t=c.getAttribute('t');const vEl=c.getElementsByTagName('v')[0];let v;
    if(t==='s')v=ss[num(vEl&&vEl.textContent)]??'';else if(t==='inlineStr')v=[...c.getElementsByTagName('t')].map(x=>x.textContent).join('');else if(t==='b')v=vEl&&vEl.textContent==='1'?'Evet':'Hayır';else if(t==='str'||t==='e')v=vEl?vEl.textContent:'';
    else{v=vEl&&vEl.textContent!==''?Number(vEl.textContent):'';if(v!==''&&dateXf.has(num(c.getAttribute('s')))&&v>0&&v<2958466)v=serial2iso(v)}
    row[ci<0?row.length:ci]=v});
   rows[ri>=0?ri:rows.length]=Array.from(row,x=>x??'')});
  return{name:sh.name,rows:Array.from(rows,r=>r||[])}});
}
async function readXlsx(buf){const w=await readWorkbook(buf);return(w[0]?w[0].rows:[]).filter(r=>r&&r.some(c=>String(c).trim()!==''))}
/* Dosya türünü tanıyarak okur. Eski ikili XLS (Excel 97-2003) tarayıcıda okunamaz → dönüştürme uyarısı */
async function readAnyFile(file){
 const buf=await file.arrayBuffer();const u=new Uint8Array(buf.slice(0,8));
 if(u[0]===0x50&&u[1]===0x4B)return(await readWorkbook(buf)).map(s=>({name:s.name,rows:s.rows}));
 if(u[0]===0xD0&&u[1]===0xCF&&u[2]===0x11&&u[3]===0xE0)throw new Error('XLSDEGIL');
 let text=new TextDecoder('utf-8').decode(buf);if(text.includes('\uFFFD')){try{text=new TextDecoder('windows-1254').decode(buf)}catch(e){}}
 if(/^\s*</.test(text)&&/<table/i.test(text)){const doc=new DOMParser().parseFromString(text,'text/html');return[...doc.querySelectorAll('table')].map((t,i)=>({name:'Tablo'+(i+1),rows:[...t.rows].map(r=>[...r.cells].map(c=>c.textContent.trim()))}))}
 return[{name:file.name.replace(/\.[^.]+$/,''),rows:parseCSV(text)}];
}
const XLS_MSG='Bu dosya eski Excel 97-2003 (.xls) biçiminde ve tarayıcıda internetsiz okunamıyor. Excel\'de açıp Dosya → Farklı Kaydet → "Excel Çalışma Kitabı (.xlsx)" veya "CSV UTF-8 (virgülle ayrılmış)" seçerek kaydedin ve yeni dosyayı yükleyin.';
/* =========================================================
   V1.2 – Profesyonel XLSX yazıcı: stiller, formüller, filtre, sabit başlık, yazdırma düzeni, grafik
   (internetsiz; zipStore / xesc / colName V1.1'den)
   ========================================================= */
const XW=(()=>{
 const NAVY='14285A',RED='C8102E';
 const FMT={n:'#,##0.00',u:'#,##0.00 "$"',p:'#,##0.00 "$";[Red]-#,##0.00 "$"',pc:'0.0%',i:'0',r:'0.0000',d:'dd.mm.yyyy',t:'@'};
 // stil tanımları: font, dolgu, kenarlık, sayı biçimi, hizalama
 const SPEC={
  def:{},title:{font:'title',fill:NAVY,v:'center'},sub:{font:'sub'},info:{font:'info'},
  hdr:{font:'hdr',fill:NAVY,border:1,wrap:1,h:'center',v:'center'},
  in:{fill:'DDEBF7',border:1},inN:{fill:'DDEBF7',border:1,fmt:'n'},inI:{fill:'DDEBF7',border:1,fmt:'i'},inR:{fill:'DDEBF7',border:1,fmt:'r'},inD:{fill:'DDEBF7',border:1,fmt:'d'},
  tx:{border:1},txB:{border:1,font:'b'},txt:{border:1,fmt:'t'},num:{border:1,fmt:'n'},dat:{border:1,fmt:'d'},
  fN:{fill:'FFF2CC',border:1,fmt:'n'},fU:{fill:'FFF2CC',border:1,fmt:'u'},fP:{fill:'FFF2CC',border:1,fmt:'p'},fPc:{fill:'FFF2CC',border:1,fmt:'pc'},fI:{fill:'FFF2CC',border:1,fmt:'i'},fR:{fill:'FFF2CC',border:1,fmt:'r'},fT:{fill:'FFF2CC',border:1},
  vN:{border:1,fmt:'n'},vU:{border:1,fmt:'u'},vI:{border:1,fmt:'i'},vR:{border:1,fmt:'r'},
  tL:{font:'b',fill:'D9E1F2',border:1},tN:{font:'b',fill:'D9E1F2',border:1,fmt:'n'},tU:{font:'b',fill:'D9E1F2',border:1,fmt:'u'},tP:{font:'b',fill:'D9E1F2',border:1,fmt:'p'},tPc:{font:'b',fill:'D9E1F2',border:1,fmt:'pc'},tI:{font:'b',fill:'D9E1F2',border:1,fmt:'i'},
  kL:{font:'b',fill:'F2F2F2',border:1},sec:{font:'secw',fill:RED},link:{font:'link'},
  lgIn:{fill:'DDEBF7',border:1,font:'info'},lgF:{fill:'FFF2CC',border:1,font:'info'}
 };
 const KEYS=Object.keys(SPEC);const IDX=Object.fromEntries(KEYS.map((k,i)=>[k,i]));
 const FONTS=['def','title','sub','info','hdr','b','secw','link'];
 const fontXml={def:'<font><sz val="10"/><name val="Calibri"/></font>',title:'<font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',sub:`<font><b/><sz val="11"/><color rgb="FF${RED}"/><name val="Calibri"/></font>`,
  info:'<font><i/><sz val="9"/><color rgb="FF6B7590"/><name val="Calibri"/></font>',hdr:'<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',b:'<font><b/><sz val="10"/><name val="Calibri"/></font>',
  secw:'<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',link:`<font><u/><sz val="10"/><color rgb="FF${NAVY}"/><name val="Calibri"/></font>`};
 function stylesXml(){
  const fills=['none','gray125',...new Set(KEYS.map(k=>SPEC[k].fill).filter(Boolean))];
  const fmts=Object.keys(FMT);
  const xf=k=>{const s=SPEC[k];const fi=s.fill?fills.indexOf(s.fill):0;const fo=FONTS.indexOf(s.font||'def');const nf=s.fmt?164+fmts.indexOf(s.fmt):0;
   const al=(s.wrap||s.h||s.v)?`<alignment${s.h?` horizontal="${s.h}"`:''}${s.v?` vertical="${s.v}"`:''}${s.wrap?' wrapText="1"':''}/>`:'';
   return`<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${s.border?1:0}" xfId="0"${nf?' applyNumberFormat="1"':''}${fo?' applyFont="1"':''}${fi?' applyFill="1"':''}${s.border?' applyBorder="1"':''}${al?' applyAlignment="1">'+al+'</xf>':'/>'}`};
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="${fmts.length}">${fmts.map((k,i)=>`<numFmt numFmtId="${164+i}" formatCode="${xesc(FMT[k])}"/>`).join('')}</numFmts>`+
   `<fonts count="${FONTS.length}">${FONTS.map(f=>fontXml[f]).join('')}</fonts>`+
   `<fills count="${fills.length}">${fills.map(f=>f==='none'||f==='gray125'?`<fill><patternFill patternType="${f}"/></fill>`:`<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>`+
   `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(b=>`<${b} style="thin"><color rgb="FFC9D2E3"/></${b}>`).join('')}<diagonal/></border></borders>`+
   `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${KEYS.length}">${KEYS.map(xf).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><b/><color rgb="FF16824A"/></font></dxf><dxf><font><b/><color rgb="FFC8102E"/></font></dxf></dxfs></styleSheet>`;
 }
 const A=(r,c)=>colName(c)+r;            // r: 1 tabanlı satır, c: 0 tabanlı sütun
 const AA=(r,c)=>'$'+colName(c)+'$'+r;
 const serial=iso=>{if(!iso)return'';const t=Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10));return Math.round((t-Date.UTC(1899,11,30))/864e5)};
 function book(){return{sheets:[],add(name,opt={}){const s={name:String(name).replace(/[\\\/\?\*\[\]:]/g,' ').slice(0,31),cells:{},cols:opt.cols||[],merges:[],af:null,freeze:opt.freeze||null,pt:opt.pt||null,charts:[],links:[],dv:[],gizli:!!opt.gizli,land:opt.land!==false,heights:{},maxR:0,maxC:0};this.sheets.push(s);return s}}}
 function liste(s,ref,f,serbest){s.dv.push({ref,f,serbest:!!serbest})}
 function put(s,r,c,v,st='tx'){if(v===undefined||v===null)return;if(st==='fT'&&v&&typeof v==='object'&&v.f&&!/^T\(/.test(v.f))v={f:`T(${v.f})`,v:v.v==null?'':String(v.v)};(s.cells[r]||(s.cells[r]={}))[c]={v,s:IDX[st]??0};if(r>s.maxR)s.maxR=r;if(c>s.maxC)s.maxC=c}
 const F=(f,v)=>({f,v});
 const cellXml=(r,c,o)=>{const ref=A(r,c),v=o.v,s=o.s?` s="${o.s}"`:'';
  if(v&&typeof v==='object'&&'f' in v){const cv=v.v;const isS=typeof cv==='string';const ok=typeof cv==='number'&&isFinite(cv);
   return`<c r="${ref}"${s}${isS?' t="str"':''}><f>${xesc(v.f)}</f>${isS?`<v>${xesc(cv)}</v>`:ok?`<v>${Math.round(cv*1e8)/1e8}</v>`:''}</c>`}
  if(typeof v==='number')return isFinite(v)?`<c r="${ref}"${s}><v>${Math.round(v*1e8)/1e8}</v></c>`:`<c r="${ref}"${s}/>`;
  if(v==='')return`<c r="${ref}"${s}/>`;
  return`<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`};
 function sheetXml(s,i){
  const rows=Object.keys(s.cells).map(Number).sort((a,b)=>a-b);
  const fr=s.freeze?`<pane ySplit="${s.freeze-1}" topLeftCell="A${s.freeze}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${s.freeze}" sqref="A${s.freeze}"/>`:'';
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`+
   `<sheetPr><tabColor rgb="FF${i===0?RED:NAVY}"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${A(Math.max(1,s.maxR),Math.max(0,s.maxC))}"/>`+
   `<sheetViews><sheetView workbookViewId="0"${i===0?' tabSelected="1"':''} showGridLines="0">${fr}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`+
   (s.cols.length?`<cols>${s.cols.map((w,ci)=>`<col min="${ci+1}" max="${ci+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'')+
   `<sheetData>${rows.map(r=>{const cs=s.cells[r];const h=s.heights[r];return`<row r="${r}"${h?` ht="${h}" customHeight="1"`:''}>${Object.keys(cs).map(Number).sort((a,b)=>a-b).map(c=>cellXml(r,c,cs[c])).join('')}</row>`}).join('')}</sheetData>`+
   (s.af?`<autoFilter ref="${s.af}"/>`:'')+
   (s.merges.length?`<mergeCells count="${s.merges.length}">${s.merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>`:'')+
   (()=>{const pr=[IDX.fP,IDX.tP];const refs=[];rows.forEach(r=>Object.keys(s.cells[r]).forEach(c=>{if(pr.includes(s.cells[r][c].s))refs.push(A(r,+c))}));return refs.length?`<conditionalFormatting sqref="${refs.join(' ')}"><cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule><cfRule type="cellIs" dxfId="1" priority="2" operator="lessThan"><formula>0</formula></cfRule></conditionalFormatting>`:''})()+
   (s.dv.length?`<dataValidations count="${s.dv.length}">${s.dv.map(d=>`<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" errorStyle="${d.serbest?'information':'stop'}" errorTitle="Listede yok" error="${xesc(d.serbest?'Bu değer listede yok; yeni kayıt olarak eklenecek.':'Lütfen listeden seçin.')}" sqref="${d.ref}"><formula1>${xesc(d.f)}</formula1></dataValidation>`).join('')}</dataValidations>`:'')+
   (s.links.length?`<hyperlinks>${s.links.map(l=>`<hyperlink ref="${l.ref}" location="${xesc(l.loc)}" display="${xesc(l.text)}"/>`).join('')}</hyperlinks>`:'')+
   `<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.land?'landscape':'portrait'}" fitToWidth="1" fitToHeight="${s.fitH1?1:0}"/>`+
   `<headerFooter><oddFooter>&amp;L${xesc('İsmail Coşar Turizm – '+s.name)}&amp;RSayfa &amp;P / &amp;N</oddFooter></headerFooter>`+
   (s.charts.length?'<drawing r:id="rId1"/>':'')+`</worksheet>`;
 }
 function chartXml(ch){
  const strCache=a=>`<c:strCache><c:ptCount val="${a.length}"/>${a.map((x,i)=>`<c:pt idx="${i}"><c:v>${xesc(x)}</c:v></c:pt>`).join('')}</c:strCache>`;
  const numCache=a=>`<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${a.length}"/>${a.map((x,i)=>`<c:pt idx="${i}"><c:v>${Math.round((x||0)*100)/100}</c:v></c:pt>`).join('')}</c:numCache>`;
  const COL=['14285A','C8102E','16824A','B86E00','5B7DB8','8E44AD','2E86AB','E07A5F','3D405B','81B29A','F2CC8F'];
  const sp=c=>`<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr>`;
  const ser=`<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${xesc(ch.serName)}</c:v></c:tx>${ch.type==='bar'?sp(COL[0])+'<c:invertIfNegative val="0"/>':''}${ch.cats.map((_,i)=>`<c:dPt><c:idx val="${i}"/>${ch.type==='bar'?'<c:invertIfNegative val="0"/>':''}<c:bubble3D val="0"/>${sp(ch.colors?ch.colors[i]:COL[i%COL.length])}</c:dPt>`).join('')}`+
   (ch.type==='pie'?'<c:dLbls><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>':'<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>')+
   `<c:cat><c:strRef><c:f>${xesc(ch.catRef)}</c:f>${strCache(ch.cats)}</c:strRef></c:cat><c:val><c:numRef><c:f>${xesc(ch.valRef)}</c:f>${numCache(ch.vals)}</c:numRef></c:val></c:ser>`;
  const plot=ch.type==='pie'?`<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`:
   `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="80"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart><c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:tickLblPos val="low"/><c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx><c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:tickLblPos val="nextTo"/><c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="tr-TR" sz="1200" b="1"/><a:t>${xesc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea>${ch.type==='pie'?'<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>':''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
 }
 const drawingXml=charts=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${charts.map((ch,i)=>`<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${ch.at[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${ch.at[2]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.at[3]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i+2}" name="Grafik ${i+1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${i+1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')}</xdr:wsDr>`;
 const REL=t=>`http://schemas.openxmlformats.org/officeDocument/2006/relationships/${t}`;
 const relsXml=list=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id,t,tg])=>`<Relationship Id="${id}" Type="${REL(t)}" Target="${tg}"/>`).join('')}</Relationships>`;
 function build(bk,title){
  const enc=new TextEncoder(),E=x=>enc.encode(x);const files=[];let chartN=0,drawN=0;const ct=[];
  bk.sheets.forEach((s,i)=>{files.push([`xl/worksheets/sheet${i+1}.xml`,sheetXml(s,i)]);
   if(s.charts.length){drawN++;const d=drawN;files.push([`xl/worksheets/_rels/sheet${i+1}.xml.rels`,relsXml([['rId1','drawing',`../drawings/drawing${d}.xml`]])]);
    const rl=s.charts.map((ch,k)=>{chartN++;files.push([`xl/charts/chart${chartN}.xml`,chartXml(ch)]);ct.push(`<Override PartName="/xl/charts/chart${chartN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);return[`rId${k+1}`,'chart',`../charts/chart${chartN}.xml`]});
    files.push([`xl/drawings/drawing${d}.xml`,drawingXml(s.charts)],[`xl/drawings/_rels/drawing${d}.xml.rels`,relsXml(rl)]);ct.push(`<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`)}});
  const dn=[];bk.sheets.forEach((s,i)=>{const q=`'${s.name.replace(/'/g,"''")}'`;if(s.af)dn.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q}!${s.af.split(':').map(x=>x.replace(/([A-Z]+)(\d+)/,'$$$1$$$2')).join(':')}</definedName>`);if(s.pt)dn.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${q}!${s.pt}</definedName>`)});
  const now=new Date().toISOString().replace(/\.\d+Z$/,'Z');
  files.unshift(
   ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${bk.sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}${ct.join('')}</Types>`],
   ['_rels/.rels',relsXml([['rId1','officeDocument','xl/workbook.xml']]).replace('</Relationships>','<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>')],
   ['docProps/core.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xesc(title||'Umre Finans')}</dc:title><dc:creator>İsmail Coşar Turizm – Umre Finans V1.2</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`],
   ['docProps/app.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application><Company>İsmail Coşar Turizm</Company></Properties>`],
   ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000" activeTab="0"/></bookViews><sheets>${bk.sheets.map((s,i)=>`<sheet name="${xesc(s.name)}" sheetId="${i+1}"${s.gizli?' state="hidden"':''} r:id="rId${i+1}"/>`).join('')}</sheets>${dn.length?`<definedNames>${dn.join('')}</definedNames>`:''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
   ['xl/_rels/workbook.xml.rels',relsXml([...bk.sheets.map((_,i)=>[`rId${i+1}`,'worksheet',`worksheets/sheet${i+1}.xml`]),[`rId${bk.sheets.length+1}`,'styles','styles.xml']])],
   ['xl/styles.xml',stylesXml()]);
  return zipStore(files.map(([n,x])=>[n,E(x)]));
 }
 /* Kurumsal başlık: 1 firma, 2 sayfa başlığı, 3 bilgi, 4 renk açıklaması; başlık satırı hr (varsayılan 5) */
 function header(s,title,info,heads,hr=5,legend=true){
  const last=Math.max(heads.length-1,5);
  put(s,1,0,'İSMAİL COŞAR TURİZM – FİNANS VE MALİYET','title');for(let c=1;c<=last;c++)put(s,1,c,'','title');s.merges.push(`A1:${A(1,last)}`);s.heights[1]=24;
  put(s,2,0,title,'sub');put(s,3,0,info,'info');
  if(legend){put(s,4,0,'Veri girişi','lgIn');put(s,4,1,'Formül','lgF');put(s,4,2,'Excel\'de yapılan değişiklikler uygulamaya otomatik aktarılmaz.','info')}
  heads.forEach((h,c)=>put(s,hr,c,h,'hdr'));s.heights[hr]=30;s.freeze=hr+1;s.pt=`$${hr}:$${hr}`;
 }
 const filter=(s,hr,lastRow,nCols)=>{s.af=`A${hr}:${A(Math.max(hr,lastRow),nCols-1)}`};
 return{book,put,liste,F,A,AA,serial,build,header,filter,IDX};
})();
function parseCSV(t){t=t.replace(/^﻿/,'');const first=t.split(/\r?\n/)[0]||'';const cnt=ch=>(first.split(ch).length-1);const d=[';',',','\t'].sort((a,b)=>cnt(b)-cnt(a))[0];
 const rows=[];let row=[],cell='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}else if(ch==='"')q=true;else if(ch===d){row.push(cell);cell=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}
 if(cell||row.length){row.push(cell);rows.push(row)}return rows.filter(r=>r.some(c=>String(c).trim()))}
