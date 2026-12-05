/* Version 3.44 — WH Invoice Balance cloud upload */
(()=>{
  const API='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-api';
  const ROLE=()=>localStorage.getItem('kamuInvCloudRole')||'';
  const TOKEN=()=>localStorage.getItem('kamuInvCloudToken')||'';
  const T2=v=>String(v??'').trim();
  const N2=v=>{const s=String(v??'').trim().replace(/,/g,'');if(!s)return null;const n=Number(s);return Number.isFinite(n)?n:null};
  if(!Array.isArray(S.whInvoice))S.whInvoice=[];

  async function api(action,data={}){
    const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(TOKEN()?{'Authorization':'Bearer '+TOKEN()}:{})},body:JSON.stringify({action,...data})});
    let x={};try{x=await r.json()}catch{}
    if(!r.ok||x.ok===false)throw Error(x.message||x.error||('HTTP '+r.status));
    return x;
  }
  function nk(v){return String(v??'').trim().toLowerCase().replace(/[\s_\-./():'"]/g,'')}
  const aliases={
    branch:new Set(['warehousecode','shopcode','branchcode','branch','storecode','warehouse','shop','สาขา','รหัสสาขา','รหัสคลังสินค้า']),
    code:new Set(['itemcode','rmcode','code','materialcode','productcode','รหัสสินค้า','รหัสวัตถุดิบ','รหัส']),
    desc:new Set(['description','itemname','rmdescription','detailrawmaterial','productname','ชื่อสินค้า','ชื่อวัตถุดิบ','รายละเอียด']),
    qty:new Set(['invoicebalance','balance','qty','quantity','onhand','remaining','stockbalance','invoiceqty','ยอดคงเหลือ','คงเหลือ','จำนวน']),
    unit:new Set(['unit','uom','stockunitname','unitname','หน่วย','หน่วยนับ']),
    date:new Set(['date','invoicedate','balancedate','stockdate','documentdate','วันที่','วันที่เอกสาร']),
    invoice:new Set(['invoice','invoiceno','invoicenumber','documentno','docno','เลขที่เอกสาร','เลขที่invoice'])
  };
  function findCol(row,set){
    for(let i=0;i<row.length;i++)if(set.has(nk(row[i])))return i;
    return -1;
  }
  function parseDate(v){
    if(v instanceof Date&&!isNaN(v))return v.toISOString().slice(0,10);
    const s=T2(v);if(!s)return'';
    let m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(m)return `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
    m=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);if(m)return `${m[3]}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;
    const d=new Date(s);return isNaN(d)?s:d.toISOString().slice(0,10);
  }
  function parseWhFile(file){
    return new Promise(async(resolve,reject)=>{
      try{
        if(!window.XLSX)throw Error('ตัวอ่าน Excel ยังโหลดไม่สำเร็จ กรุณา Refresh แล้วลองใหม่');
        const buf=await file.arrayBuffer(),wb=XLSX.read(buf,{type:'array',cellDates:true});
        let best=null;
        for(const sn of wb.SheetNames){
          const ws=wb.Sheets[sn],a=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false});
          for(let i=0;i<Math.min(80,a.length);i++){
            const row=a[i]||[],ci=findCol(row,aliases.code),qi=findCol(row,aliases.qty);
            if(ci<0||qi<0)continue;
            const candidate={ws,a,h:i,ci,qi,bi:findCol(row,aliases.branch),di:findCol(row,aliases.desc),ui:findCol(row,aliases.unit),dti:findCol(row,aliases.date),ii:findCol(row,aliases.invoice),sheet:sn};
            best=candidate;break;
          }
          if(best)break;
        }
        if(!best)throw Error('ไม่พบ Header ที่ต้องมีอย่างน้อย Code / RM Code และ Invoice Balance / Balance / Qty');
        const {a,h,ci,qi,bi,di,ui,dti,ii}=best,rows=[];
        for(let i=h+1;i<a.length;i++){
          const r=a[i]||[],c=T2(r[ci]),qty=N2(r[qi]);
          if(!c||qty===null)continue;
          rows.push({
            branch_code:bi>=0?T2(r[bi]):'',
            code:c,
            description:di>=0?T2(r[di]):'',
            qty,
            unit:ui>=0?T2(r[ui]):'',
            date:dti>=0?parseDate(r[dti]):'',
            invoice_no:ii>=0?T2(r[ii]):''
          });
        }
        if(!rows.length)throw Error('ไม่พบข้อมูล WH Invoice Balance ที่ใช้งานได้');
        resolve({rows,sheet:best.sheet});
      }catch(e){reject(e)}
    });
  }
  async function saveCloud(rows,file,sheet){
    const chunks=[];for(let i=0;i<rows.length;i+=500)chunks.push(rows.slice(i,i+500));
    const dates=rows.map(x=>x.date).filter(Boolean).sort(),latest=dates.at(-1)||'';
    const meta={file_name:file.name,rows:rows.length,branches:new Set(rows.map(x=>x.branch_code).filter(Boolean)).size,stock_date:latest,sheet,source:'wh_invoice_balance'};
    const begin=await api('begin_upload',{dataset_type:'wh_invoice',expected_chunks:chunks.length,expected_rows:rows.length,metadata:meta});
    try{
      for(let i=0;i<chunks.length;i++){
        await api('upload_chunk',{upload_id:begin.upload_id,chunk_index:i,payload:chunks[i]});
        setMeta(`กำลัง Upload Cloud... ${i+1}/${chunks.length} chunk`,'loading');
      }
      await api('commit_upload',{upload_id:begin.upload_id});
      return meta;
    }catch(e){
      try{await api('abort_upload',{upload_id:begin.upload_id})}catch{}
      throw e;
    }
  }
  function setMeta(text,state=''){
    const el=document.querySelector('#mWhInvoice');if(!el)return;
    el.textContent=text||'';el.className='subtle'+(state?' '+state:'');
  }
  function refreshMeta(){
    const rows=S.whInvoice||[],meta=S.meta?.wh_invoice||{};
    if(!rows.length){setMeta('ยังไม่มีข้อมูล');return}
    const branches=new Set(rows.map(x=>T2(x.branch_code)).filter(Boolean)).size;
    const dates=rows.map(x=>T2(x.date)).filter(Boolean).sort();
    setMeta(`${meta||'WH Invoice Balance'} • ${rows.length.toLocaleString('th-TH')} rows • ${branches.toLocaleString('th-TH')} สาขา${dates.length?' • ล่าสุด '+dates.at(-1):''}`);
  }
  async function upload(file){
    if(ROLE()!=='user'){alert('WH Invoice Balance เป็นข้อมูลแยกตาม User กรุณา Login ด้วย User ที่ต้องการ Upload');return}
    const inp=document.querySelector('#fWhInvoice');
    try{
      setMeta(`กำลังอ่าน ${file.name} ...`,'loading');
      const parsed=await parseWhFile(file);
      setMeta(`อ่านได้ ${parsed.rows.length.toLocaleString('th-TH')} rows • กำลัง Upload Cloud...`,'loading');
      const meta=await saveCloud(parsed.rows,file,parsed.sheet);
      S.whInvoice=parsed.rows;S.meta=S.meta||{};S.meta.wh_invoice=meta.file_name;
      refreshMeta();
      const page=document.querySelector('#kamuWhInvoice.active');
      if(page&&typeof window.kamuRenderYotheParity==='function')window.kamuRenderYotheParity();
      document.dispatchEvent(new CustomEvent('kamu:wh-invoice-ready',{detail:{rows:S.whInvoice.length}}));
    }catch(e){
      setMeta('Upload ไม่สำเร็จ: '+(e?.message||e),'bad');alert('Upload WH Invoice Balance ไม่สำเร็จ: '+(e?.message||e));
    }finally{if(inp)inp.value=''}
  }
  function ensureCard(){
    const grid=document.querySelector('#upload .upload-grid')||document.querySelector('#upload .grid');if(!grid)return;
    let card=document.querySelector('#whInvoiceUploadCard');
    if(!card){
      card=document.createElement('div');card.id='whInvoiceUploadCard';card.className='card upload-card';
      card.innerHTML='<div class="upload-icon">🧾</div><b>5. WH Invoice Balance</b><input type="file" id="fWhInvoice" accept=".xlsx,.xls,.xlsm,.csv"><div id="mWhInvoice" class="subtle">ยังไม่มีข้อมูล</div><div class="wh-upload-help">รองรับ Code / RM Code + Balance / Qty • Branch, Description, Unit, Date และ Invoice No เป็น Optional</div>';
      grid.appendChild(card);
      card.querySelector('#fWhInvoice').onchange=e=>{const f=e.target.files?.[0];if(f)upload(f)};
    }
    card.style.display=ROLE()==='user'?'':'none';refreshMeta();
  }

  const baseConfigure=typeof configureRoleUI==='function'?configureRoleUI:null;
  if(baseConfigure)configureRoleUI=function(){
    const out=baseConfigure.apply(this,arguments);
    setTimeout(ensureCard,0);return out;
  };

  window.kamuWhInvoiceUpload={parseWhFile,upload,refreshMeta};
  ensureCard();setTimeout(ensureCard,300);setTimeout(ensureCard,1000);
  document.addEventListener('kamu:data-ready',()=>setTimeout(()=>{ensureCard();refreshMeta()},80));

  const css=document.createElement('style');css.textContent=`
    #whInvoiceUploadCard .wh-upload-help{font-size:9px;color:#748a7e;margin-top:7px;line-height:1.35}
    #mWhInvoice.loading{color:#8a6500}#mWhInvoice.bad{color:#b42318}
  `;document.head.appendChild(css);

  const v=document.querySelector('.version');if(v){const fresh=v.cloneNode(false);fresh.textContent='Version 3.44 • Public Multi‑User Cloud';v.replaceWith(fresh)}
})();