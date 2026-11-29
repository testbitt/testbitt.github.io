/* Version 3.41 — Admin User Import/Export + editable legacy Shared Custom Check */
(()=>{
  const MAIN='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-api';
  const ADMIN='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-admin-data';
  const PREFIX='🌐 ';
  const ROLE=()=>localStorage.getItem('kamuInvCloudRole')||'';
  const TOKEN=()=>localStorage.getItem('kamuInvCloudToken')||'';
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const txt=v=>String(v??'').trim();
  let sharedMap={};
  let originalHandlers=null;

  async function api(url,action,data={}){
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(TOKEN()?{'Authorization':'Bearer '+TOKEN()}:{})},body:JSON.stringify({action,...data})});
    let x={};try{x=await r.json()}catch{}
    if(!r.ok||x.ok===false){const e=Error(x.message||x.error||('HTTP '+r.status));e.code=x.error;throw e}
    return x;
  }

  function selectedNames(){
    return String(activeCustomCheck||'').split(' + ').map(txt).filter(Boolean);
  }
  function sharedSelected(){
    return selectedNames().filter(n=>n.startsWith(PREFIX));
  }
  function rawShared(n){return String(n||'').startsWith(PREFIX)?String(n).slice(PREFIX.length):''}

  async function refreshSharedMap(){
    if(!TOKEN())return;
    try{
      const x=await api(MAIN,'load_shared_custom_checks');
      sharedMap={};
      for(const g of Array.isArray(x.groups)?x.groups:[]){
        const n=txt(g.name);if(n)sharedMap[n]=Array.isArray(g.rm_codes)?g.rm_codes.map(txt).filter(Boolean):[];
      }
      repairCustomButtons();
    }catch(e){console.warn('load shared groups',e)}
  }

  function captureOriginalHandlers(){
    if(originalHandlers)return;
    const u=document.querySelector('#updateCustom'),r=document.querySelector('#renameCustom'),d=document.querySelector('#deleteCustom');
    if(!u||!r||!d)return;
    originalHandlers={update:u.onclick,rename:r.onclick,delete:d.onclick};
  }

  function sharedUpdateCodes(raw){
    const existing=(sharedMap[raw]||[]).map(txt).filter(Boolean);
    let choices=[];
    try{choices=typeof rmChoices==='function'?rmChoices():[]}catch{}
    const visible=new Set((choices||[]).map(x=>txt(x.code)).filter(Boolean));
    const chosen=new Set([...(selectedRM||[])].map(txt).filter(Boolean));
    if(!visible.size)return [...new Set(existing)];
    const keepHidden=existing.filter(c=>!visible.has(c));
    return [...new Set([...keepHidden,...chosen])].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
  }

  async function saveLegacyShared(){
    if(ROLE()!=='admin')return;
    const arr=sharedSelected();if(arr.length!==1)return;
    const raw=rawShared(arr[0]),codes=sharedUpdateCodes(raw);
    if(!codes.length){alert('Shared Group ต้องมีอย่างน้อย 1 RM');return}
    try{
      await api(MAIN,'admin_save_shared_custom_check',{name:raw,rm_codes:codes});
      sharedMap[raw]=codes;
      setCustomMessage?.(`บันทึกทับ Shared Group “${raw}” แล้ว • ${codes.length.toLocaleString('th-TH')} รายการ`,'ok');
      await refreshSharedMap();
      renderCustomChecks?.();
    }catch(e){alert('บันทึกชุดเก่าไม่สำเร็จ: '+(e?.message||e))}
  }

  async function renameLegacyShared(){
    if(ROLE()!=='admin')return;
    const arr=sharedSelected();if(arr.length!==1)return;
    const oldName=rawShared(arr[0]);
    let newName=prompt('แก้ชื่อ Shared Group',oldName);if(newName===null)return;
    newName=txt(newName);
    if(!newName||newName===oldName)return;
    if(newName.toLowerCase()==='standard'||newName.startsWith(PREFIX)){alert('ชื่อนี้สงวนไว้สำหรับระบบ');return}
    try{
      await api(MAIN,'admin_rename_shared_custom_check',{old_name:oldName,new_name:newName});
      delete sharedMap[oldName];await refreshSharedMap();
      if(typeof applyCustomCheck==='function')applyCustomCheck(PREFIX+newName,false);
      setCustomMessage?.(`เปลี่ยนชื่อ Shared Group เป็น “${newName}” แล้ว`,'ok');
    }catch(e){alert('แก้ชื่อชุดเก่าไม่สำเร็จ: '+(e?.message||e))}
  }

  async function deleteLegacyShared(){
    if(ROLE()!=='admin')return;
    const arr=sharedSelected();if(arr.length!==1)return;
    const raw=rawShared(arr[0]);
    if(!confirm(`ลบ Shared Group “${raw}” ออกจาก User ทุกคนหรือไม่?`))return;
    try{
      await api(MAIN,'admin_delete_shared_custom_check',{name:raw});
      delete sharedMap[raw];
      if(typeof applyCustomCheck==='function')applyCustomCheck('',false);
      setCustomMessage?.(`ลบ Shared Group “${raw}” แล้ว`,'warn');
      await refreshSharedMap();
    }catch(e){alert('ลบชุดเก่าไม่สำเร็จ: '+(e?.message||e))}
  }

  function repairCustomButtons(){
    captureOriginalHandlers();
    if(!originalHandlers)return;
    const u=document.querySelector('#updateCustom'),r=document.querySelector('#renameCustom'),d=document.querySelector('#deleteCustom');
    const su=document.querySelector('#updateSharedCustom'),sr=document.querySelector('#renameSharedCustom'),sd=document.querySelector('#deleteSharedCustom');
    const names=selectedNames(),shared=sharedSelected(),role=ROLE();
    const standard=names.includes('Standard');

    if(role==='admin'&&shared.length===1&&names.length===1){
      if(u){u.disabled=false;u.title='บันทึกทับ Shared Group ที่เลือก';u.onclick=saveLegacyShared}
      if(r){r.disabled=false;r.title='แก้ชื่อ Shared Group ที่เลือก';r.onclick=renameLegacyShared}
      if(d){d.disabled=false;d.title='ลบ Shared Group ที่เลือก';d.onclick=deleteLegacyShared}
      if(su){su.disabled=false;su.onclick=saveLegacyShared}
      if(sr){sr.disabled=false;sr.onclick=renameLegacyShared}
      if(sd){sd.disabled=false;sd.onclick=deleteLegacyShared}
      const note=document.querySelector('#sharedAdminNote');
      if(note){
        const raw=rawShared(shared[0]);
        note.innerHTML=`กำลังแก้ไขชุดเก่า <b>🌐 ${esc(raw)}</b> • ${(sharedMap[raw]||[]).length.toLocaleString('th-TH')} รายการ • รายการที่ไม่อยู่ในสาขาปัจจุบันจะถูกเก็บไว้ ไม่ถูกลบ`;
      }
      return;
    }

    if(u)u.onclick=originalHandlers.update;
    if(r)r.onclick=originalHandlers.rename;
    if(d)d.onclick=originalHandlers.delete;

    if(role==='user'){
      if(shared.length){
        if(u){u.disabled=true;u.title='Shared Group แก้ไขได้โดย Admin เท่านั้น'}
        if(r){r.disabled=true;r.title='Shared Group แก้ไขชื่อได้โดย Admin เท่านั้น'}
        if(d){d.disabled=true;d.title='Shared Group ลบได้โดย Admin เท่านั้น'}
      }else if(names.length===1&&!standard){
        if(u){u.disabled=false;u.title='บันทึกทับชุดเก่าที่เลือก'}
        if(r){r.disabled=false;r.title='แก้ชื่อชุดเก่าที่เลือก'}
        if(d){d.disabled=false;d.title='ลบชุดเก่าที่เลือก'}
      }
    }else if(role==='admin'&&names.length===1&&!shared.length){
      // User-owned Custom Check remains read-only when Admin is viewing a User.
      if(u){u.disabled=true;u.title='ชุดส่วนตัวของ User แก้ไขจาก Admin ไม่ได้'}
      if(r){r.disabled=true;r.title='ชุดส่วนตัวของ User แก้ไขจาก Admin ไม่ได้'}
      if(d){d.disabled=true;d.title='ชุดส่วนตัวของ User แก้ไขจาก Admin ไม่ได้'}
    }
  }

  // Run after all earlier Custom Check wrappers so legacy Shared groups are editable by Admin.
  if(typeof renderCustomChecks==='function'){
    const baseRenderCustom=renderCustomChecks;
    renderCustomChecks=function(){
      const out=baseRenderCustom.apply(this,arguments);
      repairCustomButtons();
      return out;
    };
  }

  function normalizeHeader(v){
    return String(v??'').trim().toLowerCase().replace(/[\s_\-./()]+/g,'');
  }
  const USER_HEADERS=new Set(['username','user','userid','login','ชื่อuser','ชื่อผู้ใช้','ชื่อเข้าใช้งาน']);
  const PASS_HEADERS=new Set(['password','pass','passcode','รหัสผ่าน','รหัส','passwordเริ่มต้น','รหัสผ่านเริ่มต้น']);

  function parseUserFile(file){
    return new Promise(async(resolve,reject)=>{
      try{
        if(!window.XLSX)throw Error('ตัวอ่าน Excel ยังโหลดไม่สำเร็จ กรุณา Refresh แล้วลองใหม่');
        const buf=await file.arrayBuffer();
        const wb=XLSX.read(buf,{type:'array',cellDates:true});
        const ws=wb.Sheets[wb.SheetNames[0]];
        const a=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false});
        let h=-1,ui=-1,pi=-1;
        for(let i=0;i<Math.min(a.length,50);i++){
          const row=a[i]||[];
          for(let j=0;j<row.length;j++){
            const k=normalizeHeader(row[j]);
            if(ui<0&&USER_HEADERS.has(k))ui=j;
            if(pi<0&&PASS_HEADERS.has(k))pi=j;
          }
          if(ui>=0&&pi>=0){h=i;break}
          ui=-1;pi=-1;
        }
        if(h<0)throw Error('ไม่พบ Header Username / Password ในไฟล์');
        const rows=[];
        for(let i=h+1;i<a.length;i++){
          const username=txt(a[i]?.[ui]),password=String(a[i]?.[pi]??'').trim();
          if(!username&&!password)continue;
          rows.push({username,password,row_no:i+1});
        }
        if(!rows.length)throw Error('ไม่พบข้อมูล User ในไฟล์');
        resolve(rows);
      }catch(e){reject(e)}
    });
  }

  async function importUsers(file){
    const input=document.querySelector('#adminImportUserFile');
    const btn=document.querySelector('#adminImportUsers');
    if(btn){btn.disabled=true;btn.textContent='กำลัง Import...'}
    try{
      const rows=await parseUserFile(file);
      const x=await api(ADMIN,'import_users',{users:rows,file_name:file.name});
      const created=Array.isArray(x.created)?x.created:[];
      const skipped=Array.isArray(x.skipped)?x.skipped:[];
      const errors=Array.isArray(x.errors)?x.errors:[];
      document.querySelector('#adminRefresh')?.click();
      let msg=`Import เสร็จ • สร้างใหม่ ${created.length} User • ข้ามซ้ำ ${skipped.length} • ผิดพลาด ${errors.length}`;
      if(errors.length){
        const details=errors.slice(0,12).map(e=>`แถว ${e.row}: ${e.username||'-'} — ${e.error}`).join('\n');
        alert(msg+'\n\n'+details+(errors.length>12?'\n...':''));
      }else{
        const toast=document.querySelector('#adminToast');
        if(toast){toast.textContent=msg;toast.className='admin-toast ok show';setTimeout(()=>toast.classList.remove('show'),3500)}
        else alert(msg);
      }
    }catch(e){alert('Import User ไม่สำเร็จ: '+(e?.message||e))}
    finally{if(input)input.value='';if(btn){btn.disabled=false;btn.textContent='⬆ Import User'}}
  }

  function userRows(users){
    return (users||[]).map(u=>[
      u.username||'',
      u.is_active?'Active':'Disabled',
      u.created_at?new Date(u.created_at).toLocaleString('th-TH'):'',
      u.last_login_at?new Date(u.last_login_at).toLocaleString('th-TH'):'ยังไม่เคย Login'
    ]);
  }

  async function exportUsersExcel(){
    try{
      if(!window.XLSX)throw Error('ตัวสร้าง Excel ยังโหลดไม่สำเร็จ');
      const x=await api(ADMIN,'export_users');
      const aoa=[
        ['KAMU Inventory Stock Checker — User Export'],
        ['หมายเหตุ','Password ถูกเข้ารหัสและไม่สามารถ Export กลับออกมาได้'],
        [],
        ['Username','Status','Created At','Last Login'],
        ...userRows(x.users)
      ];
      const ws=XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols']=[{wch:32},{wch:14},{wch:24},{wch:24}];
      const tpl=XLSX.utils.aoa_to_sheet([['Username','Password'],['store01','1234']]);
      tpl['!cols']=[{wch:30},{wch:20}];
      const wb=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb,ws,'Users');
      XLSX.utils.book_append_sheet(wb,tpl,'Import Template');
      const d=new Date().toISOString().slice(0,10);
      XLSX.writeFile(wb,`KAMU_Users_${d}.xlsx`);
    }catch(e){alert('Export User ไม่สำเร็จ: '+(e?.message||e))}
  }

  async function exportUsersCsv(){
    try{
      const x=await api(ADMIN,'export_users');
      const rows=[['Username','Status','Created At','Last Login'],...userRows(x.users)];
      const q=v=>'"'+String(v??'').replaceAll('"','""')+'"';
      const csv='\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='KAMU_Users_'+new Date().toISOString().slice(0,10)+'.csv';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){alert('Export CSV ไม่สำเร็จ: '+(e?.message||e))}
  }

  function exportTemplate(){
    if(!window.XLSX){alert('ตัวสร้าง Excel ยังโหลดไม่สำเร็จ');return}
    const ws=XLSX.utils.aoa_to_sheet([
      ['Username','Password'],
      ['store01','1234'],
      ['example.user','5678']
    ]);
    ws['!cols']=[{wch:32},{wch:20}];
    const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'User Import');
    XLSX.writeFile(wb,'KAMU_User_Import_Template.xlsx');
  }

  function ensureUserTools(){
    if(ROLE()!=='admin')return;
    const hero=document.querySelector('#adminlog .admin-manage-hero .hero-actions');
    if(!hero||document.querySelector('#adminImportUsers'))return;
    const input=document.createElement('input');
    input.type='file';input.id='adminImportUserFile';input.accept='.xlsx,.xls,.csv';input.hidden=true;
    hero.appendChild(input);

    const imp=document.createElement('button');imp.type='button';imp.className='btn alt';imp.id='adminImportUsers';imp.textContent='⬆ Import User';
    const exp=document.createElement('button');exp.type='button';exp.className='btn alt';exp.id='adminExportUsers';exp.textContent='⬇ Export Excel';
    const csv=document.createElement('button');csv.type='button';csv.className='btn alt';csv.id='adminExportUsersCsv';csv.textContent='CSV';
    const tpl=document.createElement('button');tpl.type='button';tpl.className='btn alt';tpl.id='adminUserTemplate';tpl.textContent='Template';

    hero.append(imp,exp,csv,tpl);
    imp.onclick=()=>input.click();
    input.onchange=()=>{const f=input.files?.[0];if(f)importUsers(f)};
    exp.onclick=exportUsersExcel;csv.onclick=exportUsersCsv;tpl.onclick=exportTemplate;

    const head=document.querySelector('#adminlog .manage-card .manage-head p');
    if(head)head.textContent='เพิ่ม User ทีละราย หรือ Import Excel/CSV • Password ถูกเข้ารหัสและไม่ถูก Export';
  }

  const css=document.createElement('style');
  css.textContent=`
    #adminImportUsers,#adminExportUsers,#adminExportUsersCsv,#adminUserTemplate{white-space:nowrap}
    @media(max-width:900px){#adminlog .admin-manage-hero .hero-actions{width:100%}#adminlog .admin-manage-hero .hero-actions .btn{flex:1 1 150px}}
  `;
  document.head.appendChild(css);

  refreshSharedMap();
  repairCustomButtons();
  let tries=0;
  const timer=setInterval(()=>{tries++;ensureUserTools();repairCustomButtons();if((document.querySelector('#adminImportUsers')||ROLE()!=='admin')&&tries>8)clearInterval(timer);if(tries>24)clearInterval(timer)},250);
  document.addEventListener('kamu:data-ready',()=>setTimeout(()=>{refreshSharedMap();ensureUserTools();repairCustomButtons()},120));
  document.addEventListener('click',e=>{if(e.target?.closest?.('.tab[data-p="adminlog"]'))setTimeout(ensureUserTools,80)},true);

  const v=document.querySelector('.version');
  if(v){const fresh=v.cloneNode(false);fresh.textContent='Version 3.41 • Public Multi‑User Cloud';v.replaceWith(fresh)}
})();