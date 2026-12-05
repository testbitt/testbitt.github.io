/* Version 3.44 — Raw Material Ratio Master UI */
(()=>{
  const API='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-api';
  const ROLE=()=>localStorage.getItem('kamuInvCloudRole')||'';
  const TOKEN=()=>localStorage.getItem('kamuInvCloudToken')||'';
  const T2=v=>String(v??'').trim();
  const N2=v=>{const s=String(v??'').trim().replace(/,/g,'');if(!s)return 0;const n=Number(s);return Number.isFinite(n)?n:0};
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let saveTimer=0;

  async function api(action,data={}){
    const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(TOKEN()?{'Authorization':'Bearer '+TOKEN()}:{})},body:JSON.stringify({action,...data})});
    let x={};try{x=await r.json()}catch{}
    if(!r.ok||x.ok===false)throw Error(x.message||x.error||('HTTP '+r.status));
    return x;
  }
  function stockMaster(){
    const m=new Map();
    for(const r of S.stock||[]){
      const c=T2(V(r,'rm'));if(!c||/^WP/i.test(c))continue;
      const d=T2(V(r,'rmd')),u=T2(V(r,'stocku'))||T2(V(r,'stockuc'));
      if(!m.has(c))m.set(c,{code:c,desc:d,unit:u});
      else{const x=m.get(c);if(!x.desc&&d)x.desc=d;if(!x.unit&&u)x.unit=u}
    }
    return [...m.values()].sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
  }
  function ratioMap(){return new Map((Array.isArray(S.ratio)?S.ratio:[]).map(x=>[T2(x.code),x]).filter(x=>x[0]))}
  function visibleRows(){
    const master=stockMaster(),ratio=ratioMap(),q=(document.querySelector('#ratioSearch')?.value||'').trim().toLowerCase();
    const configuredFirst=document.querySelector('#ratioConfiguredOnly')?.checked||false;
    return master.map(s=>{
      const r=ratio.get(s.code)||{},pack=N2(r.pack_size),usage=N2(r.usage_per_recipe),yieldQty=usage>0?pack/usage:N2(r.yield_recipes);
      return{...s,pack,usage,yieldQty,configured:pack>0&&usage>0,raw:r};
    }).filter(x=>(!configuredFirst||x.configured)&&(!q||(x.code+' '+x.desc).toLowerCase().includes(q)))
      .sort((a,b)=>(b.configured-a.configured)||a.code.localeCompare(b.code,'en',{numeric:true}));
  }
  function ensurePage(){
    if(document.querySelector('#kamuRatio'))return;
    const main=document.querySelector('main');if(!main)return;
    const s=document.createElement('section');s.id='kamuRatio';s.className='page kamu-report-page';
    s.innerHTML=`
      <div class="card">
        <div class="section-head">
          <div class="section-title"><div class="icon">⚖️</div><div><h3>อัตราส่วนการแปลงวัตถุดิบ</h3><div class="subtle">Raw Material Ratio • Pack Size ÷ Usage ต่อสูตร = จำนวนสูตรที่ใช้ได้</div></div></div>
          <span id="ratioSaveState" class="ratio-state">พร้อม</span>
        </div>
        <div class="ratio-tools">
          <input id="ratioSearch" placeholder="ค้นหา RM Code / ชื่อวัตถุดิบ">
          <label class="ratio-check"><input id="ratioConfiguredOnly" type="checkbox"> แสดงเฉพาะที่กำหนดแล้ว</label>
          <span id="ratioCount" class="subtle"></span>
        </div>
        <div class="notice">สูตร: <b>Yield Recipes = Pack Size ÷ Usage / Recipe</b> • หน้านี้เป็น Master อัตราส่วนและไม่เปลี่ยน Logic BOM Usage ปัจจุบันโดยอัตโนมัติ</div>
      </div>
      <div class="card"><div class="tablewrap"><table id="ratioTbl"><thead><tr><th>RM Code</th><th>Description</th><th>Stock Unit</th><th>Pack Size</th><th>Usage / Recipe</th><th>Yield Recipes</th><th>Status</th><th></th></tr></thead><tbody></tbody></table></div></div>`;
    main.appendChild(s);
    s.querySelector('#ratioSearch').oninput=render;
    s.querySelector('#ratioConfiguredOnly').onchange=render;
  }
  function state(text,cls=''){
    const e=document.querySelector('#ratioSaveState');if(!e)return;e.textContent=text;e.className='ratio-state '+cls;
  }
  function render(){
    ensurePage();const body=document.querySelector('#ratioTbl tbody');if(!body)return;
    const rows=visibleRows(),admin=ROLE()==='admin',configured=rows.filter(x=>x.configured).length;
    document.querySelector('#ratioCount').textContent=`แสดง ${rows.length.toLocaleString('th-TH')} RM • กำหนดแล้ว ${configured.toLocaleString('th-TH')}`;
    body.innerHTML=rows.length?rows.map(x=>`<tr data-code="${esc(x.code)}">
      <td><b>${esc(x.code)}</b></td><td>${esc(x.desc||'-')}</td><td>${esc(x.unit||'-')}</td>
      <td>${admin?`<input class="ratio-input" data-field="pack" type="number" min="0" step="any" value="${x.pack||''}" placeholder="0">`:x.pack?fmtRatio(x.pack):'—'}</td>
      <td>${admin?`<input class="ratio-input" data-field="usage" type="number" min="0" step="any" value="${x.usage||''}" placeholder="0">`:x.usage?fmtRatio(x.usage):'—'}</td>
      <td class="num ratio-yield"><b>${x.yieldQty>0?fmtRatio(x.yieldQty):'—'}</b></td>
      <td>${x.configured?'<span class="ok">พร้อม</span>':'<span class="warn">ยังไม่กำหนด</span>'}</td>
      <td>${admin&&x.configured?'<button class="btn danger small ratio-delete" type="button">ล้าง</button>':''}</td>
    </tr>`).join(''):'<tr><td colspan="8" class="report-empty">ไม่พบรายการ RM</td></tr>';
    if(admin){
      body.querySelectorAll('.ratio-input').forEach(i=>{i.oninput=()=>{updateYield(i.closest('tr'));scheduleSave(i.closest('tr'))};i.onchange=()=>scheduleSave(i.closest('tr'),true)});
      body.querySelectorAll('.ratio-delete').forEach(b=>b.onclick=()=>clearRow(b.closest('tr')));
    }
  }
  function fmtRatio(v){return Number(v).toLocaleString('th-TH',{maximumFractionDigits:4})}
  function updateYield(tr){
    if(!tr)return;const p=N2(tr.querySelector('[data-field="pack"]')?.value),u=N2(tr.querySelector('[data-field="usage"]')?.value),y=u>0?p/u:0;
    const e=tr.querySelector('.ratio-yield');if(e)e.innerHTML='<b>'+(y>0?fmtRatio(y):'—')+'</b>';
  }
  function scheduleSave(tr,now=false){
    clearTimeout(saveTimer);state('รอบันทึก...','saving');
    saveTimer=setTimeout(()=>persistRow(tr),now?80:650);
  }
  async function persistRow(tr){
    if(!tr||ROLE()!=='admin')return;
    const c=T2(tr.dataset.code),pack=N2(tr.querySelector('[data-field="pack"]')?.value),usage=N2(tr.querySelector('[data-field="usage"]')?.value);
    if(!c)return;if((pack>0)!==(usage>0)){state('กรอก Pack Size และ Usage ให้ครบ','warn');return}
    const master=stockMaster().find(x=>x.code===c),all=Array.isArray(S.ratio)?[...S.ratio]:[],idx=all.findIndex(x=>T2(x.code)===c);
    if(pack<=0&&usage<=0){if(idx>=0)all.splice(idx,1)}
    else{
      const old=idx>=0?all[idx]:{},row={...old,code:c,detail:master?.desc||old.detail||'',unit:master?.unit||old.unit||'',pack_size:pack,usage_per_recipe:usage,yield_recipes:pack/usage};
      if(idx>=0)all[idx]=row;else all.push(row);
    }
    state('กำลังบันทึก Cloud...','saving');
    try{
      await api('admin_save_master',{dataset_type:'ratio',payload:all,metadata:{file_name:S.meta?.ratio||'Raw Material Ratio Master',rows:all.length,source:'ratio_editor'},silent:true});
      S.ratio=all;S.meta=S.meta||{};S.meta.ratio=S.meta.ratio||'Raw Material Ratio Master';state('บันทึกแล้ว','saved');setTimeout(()=>state('พร้อม'),1000);render();
    }catch(e){state('บันทึกไม่สำเร็จ','bad');alert('บันทึก Ratio ไม่สำเร็จ: '+(e?.message||e))}
  }
  async function clearRow(tr){
    const c=T2(tr?.dataset.code);if(!c||!confirm(`ล้างอัตราส่วนของ ${c} หรือไม่?`))return;
    const all=(Array.isArray(S.ratio)?S.ratio:[]).filter(x=>T2(x.code)!==c);
    state('กำลังบันทึก Cloud...','saving');
    try{
      await api('admin_save_master',{dataset_type:'ratio',payload:all,metadata:{file_name:S.meta?.ratio||'Raw Material Ratio Master',rows:all.length,source:'ratio_editor_clear'},silent:true});
      S.ratio=all;state('บันทึกแล้ว','saved');render();
    }catch(e){state('ลบไม่สำเร็จ','bad');alert('ล้าง Ratio ไม่สำเร็จ: '+(e?.message||e))}
  }
  function wireSidebar(){
    document.querySelectorAll('.kamu-side-item').forEach(b=>{
      if((b.textContent||'').includes('อัตราส่วนการแปลงวัตถุดิบ')){
        b.dataset.target='kamuRatio';b.onclick=()=>activate();
      }
    });
    const extra=document.querySelector('.kamu-side-extra');
    if(extra&&!extra.querySelector('[data-target="conversion"]')){
      const b=document.createElement('button');b.type='button';b.className='kamu-side-item';b.dataset.target='conversion';b.dataset.role='admin';b.innerHTML='<span class="kamu-side-icon">🔄</span><span><strong>Unit Conversion</strong><small>KAMU Master</small></span>';
      b.onclick=()=>{document.querySelector('.tab[data-p="conversion"]')?.click();document.querySelectorAll('.kamu-side-item').forEach(x=>x.classList.toggle('active',x===b))};extra.appendChild(b);
    }
  }
  function activate(){
    ensurePage();document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));
    document.querySelector('#kamuRatio')?.classList.add('active');document.querySelectorAll('.kamu-side-item').forEach(b=>b.classList.toggle('active',b.dataset.target==='kamuRatio'));render();
  }
  const css=document.createElement('style');css.textContent=`
    .ratio-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}.ratio-tools>input{min-width:300px;flex:1;border:1px solid #c8e0d0;border-radius:11px;padding:9px 11px}.ratio-check{font-size:11px;font-weight:800;color:#52705f;display:flex;align-items:center;gap:6px}.ratio-input{width:110px;border:1px solid #c6decf;border-radius:9px;padding:7px 8px;text-align:right}.ratio-state{display:inline-flex;padding:6px 10px;border-radius:999px;background:#eef5f0;color:#597164;font-size:10px;font-weight:850}.ratio-state.saving{background:#fff6d8;color:#7c5d00}.ratio-state.saved{background:#e6f8ec;color:#17653e}.ratio-state.warn,.ratio-state.bad{background:#fff0ee;color:#a52b22}
  `;document.head.appendChild(css);
  ensurePage();wireSidebar();setTimeout(()=>{ensurePage();wireSidebar()},350);setTimeout(()=>{wireSidebar();if(document.querySelector('#kamuRatio.active'))render()},1200);
  document.addEventListener('kamu:data-ready',()=>setTimeout(()=>{wireSidebar();if(document.querySelector('#kamuRatio.active'))render()},100));
})();