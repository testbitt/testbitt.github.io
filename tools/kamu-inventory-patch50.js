/* Version 3.42 — Add/Remove items inside saved Custom Check groups */
(()=>{
  const API='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-api';
  const PREFIX='🌐 ';
  const ROLE=()=>localStorage.getItem('kamuInvCloudRole')||'';
  const TOKEN=()=>localStorage.getItem('kamuInvCloudToken')||'';
  const T2=v=>String(v??'').trim();
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let sharedMap={};

  async function api(action,data={}){
    const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(TOKEN()?{'Authorization':'Bearer '+TOKEN()}:{})},body:JSON.stringify({action,...data})});
    let x={};try{x=await r.json()}catch{}
    if(!r.ok||x.ok===false)throw Error(x.message||x.error||('HTTP '+r.status));
    return x;
  }
  function selectedNames(){return String(activeCustomCheck||'').split(' + ').map(T2).filter(Boolean)}
  function rawShared(n){return String(n||'').startsWith(PREFIX)?String(n).slice(PREFIX.length):''}
  function isShared(n){return String(n||'').startsWith(PREFIX)}
  function canEdit(name){
    if(!name||name==='Standard')return false;
    if(isShared(name))return ROLE()==='admin';
    return ROLE()==='user';
  }

  async function loadShared(){
    if(!TOKEN())return;
    try{
      const x=await api('load_shared_custom_checks');
      sharedMap={};
      for(const g of Array.isArray(x.groups)?x.groups:[]){
        const n=T2(g.name);if(n)sharedMap[n]=Array.isArray(g.rm_codes)?g.rm_codes.map(T2).filter(Boolean):[];
      }
    }catch(e){console.warn('load shared groups',e)}
  }

  function groupCodes(name){
    if(isShared(name))return [...(sharedMap[rawShared(name)]||[])];
    return Array.isArray(customChecks?.[name])?[...customChecks[name]]:[];
  }

  function rmCatalog(existing=[]){
    const map=new Map();
    const put=(code,name='',unit='')=>{
      code=T2(code);if(!code||code==='รหัสวัตถุดิบ')return;
      const old=map.get(code)||{code,name:'',unit:''};
      if(!old.name&&name)old.name=T2(name);
      if(!old.unit&&unit)old.unit=T2(unit);
      map.set(code,old);
    };
    try{
      for(const x of Array.isArray(S.analysis)?S.analysis:[])put(x.rm,x.desc,x.unit);
      for(const r of Array.isArray(S.stock)?S.stock:[])put(V(r,'rm'),V(r,'rmd'),V(r,'stocku'));
    }catch{}
    for(const c of existing)put(c,'','');
    return [...map.values()].sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
  }

  function openEditor(){
    const arr=selectedNames();
    if(arr.length!==1){alert('กรุณาเลือก Custom Check เพียง 1 Group ก่อนเพิ่ม/ลดรายการ');return}
    const name=arr[0];
    if(name==='Standard'){alert('Standard เป็น Group ระบบและรวม RM อัตโนมัติ จึงไม่สามารถเพิ่ม/ลดรายการเองได้');return}
    if(!canEdit(name)){
      alert(isShared(name)?'Shared Group แก้ไขรายการได้โดย Admin เท่านั้น':'ชุดส่วนตัวของ User แก้ไขได้จากบัญชี User เจ้าของชุดเท่านั้น');
      return;
    }

    const original=groupCodes(name);
    const selected=new Set(original);
    const catalog=rmCatalog(original);

    const wrap=document.createElement('div');
    wrap.className='cc-item-editor-backdrop';
    wrap.innerHTML=`
      <div class="cc-item-editor" role="dialog" aria-modal="true">
        <div class="cc-item-head">
          <div>
            <span class="cc-item-eyebrow">${isShared(name)?'SHARED CUSTOM CHECK':'CUSTOM CHECK'}</span>
            <h3>➕➖ เพิ่ม / ลดรายการ</h3>
            <p><b>${esc(isShared(name)?rawShared(name):name)}</b> • เลือกรายการ RM ที่ต้องการเก็บไว้ในชุด</p>
          </div>
          <button type="button" class="cc-item-close">×</button>
        </div>
        <div class="cc-item-tools">
          <input id="ccItemSearch" placeholder="ค้นหา RM Code หรือชื่อสินค้า">
          <button type="button" class="btn alt small" id="ccItemAll">เลือกทั้งหมด</button>
          <button type="button" class="btn alt small" id="ccItemNone">ไม่เลือกทั้งหมด</button>
        </div>
        <div class="cc-item-summary">
          <span>รายการทั้งหมด <b id="ccItemTotal">${catalog.length.toLocaleString('th-TH')}</b></span>
          <span>เลือกแล้ว <b id="ccItemSelected">${selected.size.toLocaleString('th-TH')}</b></span>
          <span>เพิ่ม <b id="ccItemAdded">0</b></span>
          <span>ลด <b id="ccItemRemoved">0</b></span>
        </div>
        <div class="cc-item-list" id="ccItemList"></div>
        <div class="cc-item-foot">
          <span class="cc-item-note">รายการที่ไม่มีในข้อมูลปัจจุบันจะขึ้นว่า “ไม่พบใน Stock ปัจจุบัน” และยังสามารถเอาออกจากชุดได้</span>
          <div class="cc-item-actions">
            <button type="button" class="btn alt" id="ccItemCancel">ยกเลิก</button>
            <button type="button" class="btn" id="ccItemSave">💾 บันทึกรายการในชุด</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);

    const list=wrap.querySelector('#ccItemList');
    const search=wrap.querySelector('#ccItemSearch');
    const originalSet=new Set(original);

    const updateSummary=()=>{
      wrap.querySelector('#ccItemSelected').textContent=selected.size.toLocaleString('th-TH');
      let added=0,removed=0;
      for(const c of selected)if(!originalSet.has(c))added++;
      for(const c of originalSet)if(!selected.has(c))removed++;
      wrap.querySelector('#ccItemAdded').textContent=added.toLocaleString('th-TH');
      wrap.querySelector('#ccItemRemoved').textContent=removed.toLocaleString('th-TH');
    };

    const renderList=()=>{
      const q=T2(search.value).toLowerCase();
      const rows=catalog.filter(x=>!q||(x.code+' '+x.name).toLowerCase().includes(q));
      list.innerHTML=rows.length?rows.map(x=>{
        const missing=!x.name&&!x.unit;
        return `<label class="cc-item-row ${missing?'missing':''}">
          <input type="checkbox" value="${esc(x.code)}" ${selected.has(x.code)?'checked':''}>
          <span class="cc-item-code">${esc(x.code)}</span>
          <span class="cc-item-name">${esc(x.name||'ไม่พบใน Stock ปัจจุบัน')}</span>
          <span class="cc-item-unit">${esc(x.unit||'')}</span>
        </label>`;
      }).join(''):'<div class="cc-item-empty">ไม่พบรายการ</div>';
      list.querySelectorAll('input[type=checkbox]').forEach(ch=>ch.onchange=()=>{
        if(ch.checked)selected.add(ch.value);else selected.delete(ch.value);
        updateSummary();
      });
    };

    search.oninput=renderList;
    wrap.querySelector('#ccItemAll').onclick=()=>{for(const x of catalog)selected.add(x.code);renderList();updateSummary()};
    wrap.querySelector('#ccItemNone').onclick=()=>{selected.clear();renderList();updateSummary()};
    const close=()=>wrap.remove();
    wrap.querySelector('.cc-item-close').onclick=close;
    wrap.querySelector('#ccItemCancel').onclick=close;
    wrap.onclick=e=>{if(e.target===wrap)close()};

    wrap.querySelector('#ccItemSave').onclick=async()=>{
      if(!selected.size){alert('Custom Check ต้องมีอย่างน้อย 1 รายการ');return}
      const btn=wrap.querySelector('#ccItemSave');btn.disabled=true;btn.textContent='กำลังบันทึก...';
      const codes=[...selected].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
      try{
        if(isShared(name)){
          const raw=rawShared(name);
          await api('admin_save_shared_custom_check',{name:raw,rm_codes:codes});
          sharedMap[raw]=codes;
          if(customChecks&&typeof customChecks==='object')customChecks[name]=codes;
        }else{
          customChecks[name]=codes;
          await persistCustomChecks();
        }
        selectedRM=new Set(codes.filter(c=>catalog.some(x=>x.code===c)));
        customDirty=false;
        if(typeof renderRMFilter==='function')renderRMFilter(true);
        if(typeof render==='function')render();
        if(typeof renderCustomChecks==='function')renderCustomChecks();
        setCustomMessage?.(`บันทึกรายการชุด “${isShared(name)?rawShared(name):name}” แล้ว • ${codes.length.toLocaleString('th-TH')} รายการ`,'ok');
        close();
      }catch(e){
        alert('บันทึกรายการไม่สำเร็จ: '+(e?.message||e));
        btn.disabled=false;btn.textContent='💾 บันทึกรายการในชุด';
      }
    };

    renderList();updateSummary();setTimeout(()=>search.focus(),50);
  }

  function ensureButton(){
    const actions=document.querySelector('#ccMainActions');
    if(!actions)return;
    let b=document.querySelector('#editCustomItems');
    if(!b){
      b=document.createElement('button');
      b.id='editCustomItems';b.type='button';b.className='btn alt small';
      b.textContent='➕➖ เพิ่ม/ลดรายการ';
      const rename=document.querySelector('#renameCustom');
      if(rename&&rename.parentElement===actions)rename.insertAdjacentElement('afterend',b);else actions.appendChild(b);
      b.onclick=openEditor;
    }
    const arr=selectedNames(),name=arr.length===1?arr[0]:'';
    b.disabled=arr.length!==1||!canEdit(name);
    b.title=arr.length!==1?'เลือก 1 Group เพื่อเพิ่ม/ลดรายการ':name==='Standard'?'Standard ซิงก์ RM อัตโนมัติ':!canEdit(name)?'ไม่มีสิทธิ์แก้ไข Group นี้':'เพิ่มหรือลด RM ในชุดที่เลือก';

    const sharedActions=document.querySelector('#sharedCustomAdmin .shared-admin-actions');
    if(sharedActions&&ROLE()==='admin'){
      let sb=document.querySelector('#editSharedItems');
      if(!sb){
        sb=document.createElement('button');
        sb.id='editSharedItems';sb.type='button';sb.className='btn alt small';sb.textContent='➕➖ เพิ่ม/ลดรายการ';
        const del=document.querySelector('#deleteSharedCustom');
        if(del)del.insertAdjacentElement('beforebegin',sb);else sharedActions.appendChild(sb);
        sb.onclick=openEditor;
      }
      const shared=arr.length===1&&isShared(name);
      sb.disabled=!shared;
      sb.title=shared?'เพิ่มหรือลด RM ใน Shared Group ที่เลือก':'เลือก Shared Group 1 ชุดก่อน';
    }
  }

  if(typeof renderCustomChecks==='function'){
    const base=renderCustomChecks;
    renderCustomChecks=function(){
      const out=base.apply(this,arguments);
      ensureButton();
      return out;
    };
  }

  const css=document.createElement('style');
  css.textContent=`
    .cc-item-editor-backdrop{position:fixed;inset:0;z-index:18000;background:rgba(8,38,24,.5);backdrop-filter:blur(5px);display:grid;place-items:center;padding:18px}
    .cc-item-editor{width:min(920px,96vw);max-height:92vh;display:grid;grid-template-rows:auto auto auto minmax(220px,1fr) auto;background:#fff;border-radius:22px;box-shadow:0 30px 90px rgba(5,45,25,.28);overflow:hidden}
    .cc-item-head{display:flex;justify-content:space-between;gap:14px;padding:20px 22px 14px;border-bottom:1px solid #e0eee5}.cc-item-head h3{margin:3px 0;font-size:22px;color:#164e35}.cc-item-head p{margin:0;color:#6b8175;font-size:13px}.cc-item-eyebrow{font-size:10px;letter-spacing:.14em;font-weight:900;color:#258c59}.cc-item-close{width:36px;height:36px;border:0;border-radius:11px;background:#f0f5f2;font-size:25px;cursor:pointer;color:#496658}
    .cc-item-tools{display:flex;gap:8px;padding:12px 22px}.cc-item-tools input{flex:1;min-width:0;height:42px;border:1px solid #bfd8c8;border-radius:12px;padding:0 12px;font-size:14px;outline:none}.cc-item-tools input:focus{border-color:#298a59;box-shadow:0 0 0 3px rgba(41,138,89,.1)}
    .cc-item-summary{display:flex;gap:8px;flex-wrap:wrap;padding:0 22px 10px}.cc-item-summary span{padding:6px 9px;border-radius:999px;background:#edf7f1;color:#526e60;font-size:11px}.cc-item-summary b{color:#17653e}
    .cc-item-list{overflow:auto;border-top:1px solid #edf3ef;border-bottom:1px solid #edf3ef;padding:5px 12px}.cc-item-row{display:grid;grid-template-columns:28px 120px minmax(220px,1fr) 90px;gap:8px;align-items:center;padding:9px 10px;border-radius:10px;cursor:pointer}.cc-item-row:hover{background:#f2faf5}.cc-item-row input{width:18px;height:18px;accent-color:#238a55}.cc-item-code{font-weight:850;color:#1f5339}.cc-item-name{font-size:13px;color:#405d4d}.cc-item-unit{font-size:11px;color:#788d81}.cc-item-row.missing{background:#fff8e9}.cc-item-row.missing .cc-item-name{color:#966b16}.cc-item-empty{text-align:center;padding:30px;color:#7b8f84}
    .cc-item-foot{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:14px 22px}.cc-item-note{font-size:10px;color:#73887c;max-width:55%}.cc-item-actions{display:flex;gap:8px}
    @media(max-width:700px){.cc-item-editor{max-height:95vh}.cc-item-tools{flex-wrap:wrap}.cc-item-tools input{flex-basis:100%}.cc-item-row{grid-template-columns:28px 90px minmax(150px,1fr)}.cc-item-unit{display:none}.cc-item-foot{align-items:stretch;flex-direction:column}.cc-item-note{max-width:none}.cc-item-actions .btn{flex:1}}
  `;
  document.head.appendChild(css);

  loadShared();
  ensureButton();
  setTimeout(()=>{loadShared();ensureButton()},300);
  setTimeout(ensureButton,1200);
  document.addEventListener('kamu:data-ready',()=>setTimeout(()=>{loadShared();ensureButton()},100));

  const v=document.querySelector('.version');
  if(v){const fresh=v.cloneNode(false);fresh.textContent='Version 3.42 • Public Multi‑User Cloud';v.replaceWith(fresh)}
})();