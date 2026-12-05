/* Version 3.44 — Yothe menu parity reports for KAMU */
(()=>{
  const ROLE=()=>localStorage.getItem('kamuInvCloudRole')||'';
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const num=v=>{const n=Number(String(v??'').replace(/,/g,''));return Number.isFinite(n)?n:0};
  const fmt=v=>Number.isFinite(Number(v))?Number(v).toLocaleString('th-TH',{maximumFractionDigits:3}):'—';
  const intFmt=v=>Number.isFinite(Number(v))?Math.round(Number(v)).toLocaleString('th-TH'):'—';
  const code=v=>T(v).toUpperCase();
  const isReportCode=c=>!!c&&!/^WP/i.test(c);
  const PAGE_RENDER={};

  function branches(){
    try{if(typeof branchMaster==='function')return branchMaster()}catch{}
    const m=new Map();
    for(const r of S.stock||[]){
      const c=T(V(r,'wh')),n=T(V(r,'whn'));if(c&&!m.has(c))m.set(c,n||'');
    }
    for(const r of S.item||[]){
      const c=T(V(r,'wh')),n=T(V(r,'whn'));if(c&&!m.has(c))m.set(c,n||'');
    }
    for(const r of S.whInvoice||[]){
      const c=T(r.branch_code);if(c&&!m.has(c))m.set(c,'');
    }
    return [...m.entries()].map(([code,name])=>({code,name})).sort((a,b)=>a.code.localeCompare(b.code,'en',{numeric:true}));
  }
  function branchLabel(b){
    const x=branches().find(z=>z.code===b);return x?x.code+(x.name?' - '+x.name:''):b;
  }
  function fillBranch(sel,all=false){
    if(!sel)return;
    const keep=sel.value;
    const opts=(all?'<option value="">ทั้งหมด</option>':'')+branches().map(x=>`<option value="${esc(x.code)}">${esc(x.code+(x.name?' - '+x.name:''))}</option>`).join('');
    sel.innerHTML=opts;
    if(keep&&[...sel.options].some(o=>o.value===keep))sel.value=keep;
    else if(!all&&sel.options.length)sel.selectedIndex=0;
  }
  function itemDates(branch){
    return [...new Set((S.item||[]).filter(r=>!branch||T(V(r,'wh'))===branch).map(r=>T(V(r,'date'))).filter(Boolean))].sort();
  }
  function fillDate(sel,branch){
    if(!sel)return;
    const keep=sel.value;
    const ds=itemDates(branch);
    sel.innerHTML='<option value="">ทั้งหมด</option>'+ds.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join('');
    if(keep&&ds.includes(keep))sel.value=keep;
  }
  function usageDays(branch){return Math.max(1,itemDates(branch).length)}
  function parseDate(v){
    v=T(v);if(!v)return new Date();
    let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return new Date(+m[1],+m[2]-1,+m[3]);
    m=v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);if(m)return new Date(+m[3],+m[2]-1,+m[1]);
    const d=new Date(v);return isNaN(d)?new Date():d;
  }
  function dateText(d){return d instanceof Date&&!isNaN(d)?d.toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'}):'—'}

  function stockMap(branch=''){
    const m=new Map();
    for(const r of S.stock||[]){
      const b=T(V(r,'wh'));if(branch&&b!==branch)continue;
      const rm=code(V(r,'rm'));if(!rm||!isReportCode(rm))continue;
      let x=m.get(rm);
      if(!x){x={rm,desc:T(V(r,'rmd')),unit:T(V(r,'stocku'))||T(V(r,'stockuc')),actual:0,theory:0,sales:0,bf:0,branches:new Set()};m.set(rm,x)}
      if(!x.desc)x.desc=T(V(r,'rmd'));if(!x.unit)x.unit=T(V(r,'stocku'))||T(V(r,'stockuc'));
      x.actual+=num(V(r,'actual'));x.theory+=num(V(r,'theory'));x.sales+=num(V(r,'sales'));x.bf+=num(V(r,'bf'));if(b)x.branches.add(b);
    }
    return m;
  }
  function itemSaleRaw(branch,date=''){
    const sales=date?IDX.salesByDate?.get(branch+'\u0001'+date):IDX.salesAll?.get(branch);
    const out=new Map();if(!sales)return out;
    const merge=(map,rm,unit,qty)=>{rm=code(rm);if(!rm||!qty)return;const k=rm+'\u0001'+T(unit),old=map.get(k);if(old)old.qty+=qty;else map.set(k,{code:rm,unit:T(unit),qty})};
    for(const [item,qty] of sales){
      const rec=IDX.recipeByRec?.get(item)||[];
      for(const r of rec){
        const c=code(V(r,'comp')),q=num(qty)*num(V(r,'compq')),u=T(V(r,'unit'));
        if(!c||!q)continue;
        if(/^WP/i.test(c)){
          for(const p of (typeof wipUnitParts==='function'?wipUnitParts(c):[]))merge(out,p.code,p.unit||u,p.qty*q);
        }else merge(out,c,u,q);
      }
    }
    const grouped=new Map();
    for(const p of out.values()){
      if(!grouped.has(p.code))grouped.set(p.code,new Map());
      const u=grouped.get(p.code);u.set(p.unit,(u.get(p.unit)||0)+p.qty);
    }
    return grouped;
  }
  function salesBomRaw(branch){
    try{
      if(typeof window.kamuBomFromSalesUsage==='function')return window.kamuBomFromSalesUsage(branch);
      if(typeof expected==='function')return expected(branch,'');
    }catch(e){console.warn(e)}
    return new Map();
  }
  function convertUsage(raw,branch){
    const sm=stockMap(branch),global=stockMap(''),cm=new Map((S.convert||[]).map(x=>[code(x.code),x])),rows=[];
    for(const [rm,units] of raw||[]){
      if(!isReportCode(rm))continue;
      const st=sm.get(rm)||global.get(rm),cv=cm.get(rm),desc=st?.desc||T(cv?.desc),su=st?.unit||T(cv?.unit);
      let total=0,missing=[];
      for(const [bu,q] of units.entries()){
        let f=0;try{f=convFactor(rm,bu,su,desc)||0}catch{}
        if(f>0)total+=num(q)/f;
        else if(su&&(K(bu)===K(su)||unitKind(bu)===unitKind(su)))total+=num(q);
        else missing.push(T(bu)||'unit');
      }
      rows.push({rm,desc,unit:su,total:missing.length?null:total,raw:[...units.entries()].map(([u,q])=>`${fmt(q)} ${u||'unit'}`).join(' + '),missing});
    }
    return rows.sort((a,b)=>a.rm.localeCompare(b.rm,'en',{numeric:true}));
  }
  function bomSalesRows(branch){return convertUsage(salesBomRaw(branch),branch)}
  function itemUsageRows(branch,date=''){return convertUsage(itemSaleRaw(branch,date),branch)}

  function coverageRows(branch){
    const sm=stockMap(branch),usage=new Map(bomSalesRows(branch).map(x=>[x.rm,x])),days=usageDays(branch),base=parseDate(S.stockDate),out=[];
    for(const x of sm.values()){
      const u=usage.get(x.rm),daily=u?.total==null?null:u.total/days,current=x.actual;
      const cover=daily>0?Math.max(0,current)/daily:null;let until=null;
      if(cover!=null){until=new Date(base);until.setDate(until.getDate()+Math.floor(cover))}
      out.push({...x,usageTotal:u?.total??null,usageDays:days,dailyUsage:daily,coverDays:cover,until,missing:u?.missing||[]});
    }
    return out.sort((a,b)=>(a.coverDays??1e12)-(b.coverDays??1e12)||a.rm.localeCompare(b.rm,'en',{numeric:true}));
  }
  function itemProductRows(branch='',date=''){
    const m=new Map();
    for(const r of S.item||[]){
      const b=T(V(r,'wh')),d=T(V(r,'date'));if(branch&&b!==branch)continue;if(date&&d!==date)continue;
      const c=code(V(r,'item'));if(!c)continue;
      let x=m.get(c);if(!x){x={code:c,desc:T(V(r,'itemd')),qty:0,dates:new Set(),branches:new Set()};m.set(c,x)}
      x.qty+=num(V(r,'qty'));if(d)x.dates.add(d);if(b)x.branches.add(b);
    }
    return [...m.values()].map(x=>({...x,days:Math.max(1,x.dates.size),avg:x.qty/Math.max(1,x.dates.size)})).sort((a,b)=>b.qty-a.qty);
  }

  function tableRows(tbody,rows,cols,empty='ไม่พบข้อมูล'){
    if(!tbody)return;
    tbody.innerHTML=rows.length?rows.map(r=>'<tr>'+cols.map(c=>`<td class="${c.cls||''}">${typeof c.v==='function'?c.v(r):''}</td>`).join('')+'</tr>').join(''):`<tr><td colspan="${cols.length}" class="report-empty">${esc(empty)}</td></tr>`;
  }
  function exportTable(tableId,title){
    if(!window.XLSX){alert('Excel library ยังไม่พร้อม');return}
    const table=document.getElementById(tableId);if(!table)return;
    const ws=XLSX.utils.table_to_sheet(table,{raw:true}),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Report');
    XLSX.writeFile(wb,`KAMU_${title.replace(/[^a-zA-Z0-9ก-๙]+/g,'_')}_${new Date().toISOString().slice(0,10)}.xlsx`);
  }

  function pageTemplate(id,title,sub,controls,heads){
    if(document.getElementById(id))return;
    const s=document.createElement('section');s.id=id;s.className='page kamu-report-page';
    s.innerHTML=`
      <div class="card report-head">
        <div class="section-head"><div class="section-title"><div class="icon">📊</div><div><h3>${title}</h3><div class="subtle">${sub}</div></div></div>
        <button class="btn alt small report-export" data-table="${id}Tbl" data-title="${esc(title)}">📗 Excel</button></div>
        <div class="report-controls">${controls||''}</div>
      </div>
      <div class="report-kpis" id="${id}Kpi"></div>
      <div class="card"><div class="tablewrap"><table id="${id}Tbl"><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>`;
    document.querySelector('main')?.appendChild(s);
    s.querySelector('.report-export').onclick=e=>exportTable(e.currentTarget.dataset.table,e.currentTarget.dataset.title);
  }
  const branchCtl=(id,all=false)=>`<label>สาขา<select id="${id}Branch"></select></label>${all?'':''}`;
  const searchCtl=id=>`<label>ค้นหา<input id="${id}Search" placeholder="ค้นหารหัส / ชื่อสินค้า"></label>`;

  function ensurePages(){
    pageTemplate('kamuOverview','Dashboard','ภาพรวม Inventory ตามข้อมูล KAMU ปัจจุบัน',branchCtl('ov',true),['หัวข้อ','ค่า','รายละเอียด']);
    pageTemplate('kamuItemUsage','Item Sale Usage','Item Sale × Recipe/BOM × WIP แล้วแปลงกลับเป็นหน่วยวัตถุดิบ',branchCtl('iu')+`<label>วันที่<select id="iuDate"></select></label>`,['RM','Description','Unit','Item Sale BOM Usage','Raw BOM','Status']);
    pageTemplate('kamuRawUsage','Raw Usage 1–14 วัน','ยอดใช้เฉลี่ยต่อวัน × จำนวนวัน โดยยอดใช้หลักมาจาก Sales Usage → BOM/WIP',branchCtl('ru')+searchCtl('ru'),['RM','Description','Unit','Usage Total','เฉลี่ย/วัน','1 วัน','3 วัน','7 วัน','10 วัน','14 วัน']);
    pageTemplate('kamuSaleUsage','ยอดใช้สินค้า • Sale Usage','ยอด Sales Usage โดยตรงจาก Stock Movement',branchCtl('su')+searchCtl('su'),['RM','Description','Unit','Sales Usage','Actual Stock']);
    pageTemplate('kamuAvgSales','ยอดขายเฉลี่ยต่อวัน','Total Qty จาก Item Sale ÷ จำนวนวันที่มีข้อมูลจริง',branchCtl('as',true)+searchCtl('as'),['Item Code','Description','ขายรวม','จำนวนวัน','เฉลี่ย/วัน','จำนวนสาขา']);
    pageTemplate('kamuStockFocus','Stock Focus','โฟกัสรายการ RM จาก Custom Check/Shared Group พร้อม Stock Cover',branchCtl('sf')+`<label>Group<select id="sfGroup"></select></label>`+searchCtl('sf'),['RM','Description','Unit','Actual Stock','Daily Usage','Cover Days','ใช้ได้ถึง','Status']);
    pageTemplate('kamuStockBalance','ยอดคงเหลือสินค้า','ใช้ Actual Stock เป็นยอดคงเหลือหลัก',branchCtl('sb')+searchCtl('sb'),['RM','Description','Unit','Actual Stock','Report Theory','Sales Usage']);
    pageTemplate('kamuStockSummary','สรุปยอดคงเหลือ • Stock Summary','รวมยอด Actual Stock ของ RM เดียวกันจากทุกสาขา',searchCtl('ss'),['RM','Description','Unit','Actual Stock รวม','Report Theory รวม','Sales Usage รวม','จำนวนสาขา']);
    pageTemplate('kamuBranchSummary','สรุปรวมรายสาขา • Branch Stock Summary','สรุปจำนวน RM, Stock และ Coverage แยกตามสาขา','',['สาขา','RM ทั้งหมด','มี Stock','Stock ≤ 0','Sales Usage','Avg Cover Days','Item Sale Qty']);
    pageTemplate('kamuCoverage','ของใช้ได้ถึงวันไหน • Stock Coverage','Actual Stock ÷ Daily Usage • ไม่รวม WH ในการคำนวณวันใช้ได้',branchCtl('cv')+searchCtl('cv'),['RM','Description','Unit','Actual Stock','Usage Total','เฉลี่ย/วัน','ใช้ได้อีก (วัน)','ใช้ได้ถึง','Status']);
    pageTemplate('kamuItemSale','Item Sale','ยอดขายสินค้าและค่าเฉลี่ยต่อวันจาก Item Sale',branchCtl('is',true)+`<label>วันที่<select id="isDate"></select></label>`+searchCtl('is'),['Item Code','Description','Total Qty','จำนวนวัน','เฉลี่ย/วัน','จำนวนสาขา']);
    pageTemplate('kamuWhInvoice','WH Invoice Balance','ยอดคงเหลือจากไฟล์ WH Invoice Balance ที่ User Upload',branchCtl('wh',true)+searchCtl('wh'),['Code','Description','Unit','Invoice Balance','Invoice Count','วันที่ล่าสุด','สาขา']);

    fillBranch($('#ovBranch'),true);fillBranch($('#iuBranch'));fillBranch($('#ruBranch'));fillBranch($('#suBranch'));fillBranch($('#asBranch'),true);fillBranch($('#sfBranch'));fillBranch($('#sbBranch'));fillBranch($('#cvBranch'));fillBranch($('#isBranch'),true);fillBranch($('#whBranch'),true);
    fillDate($('#iuDate'),$('#iuBranch')?.value||'');fillDate($('#isDate'),$('#isBranch')?.value||'');

    ['ov','iu','ru','su','as','sf','sb','cv','is','wh'].forEach(k=>{
      const b=$('#'+k+'Branch');if(b)b.onchange=()=>{if(k==='iu')fillDate($('#iuDate'),b.value);if(k==='is')fillDate($('#isDate'),b.value);renderActiveReport()};
      const q=$('#'+k+'Search');if(q)q.oninput=renderActiveReport;
    });
    $('#iuDate').onchange=renderActiveReport;$('#isDate').onchange=renderActiveReport;
    $('#sfGroup').onchange=renderActiveReport;
  }

  function kpis(el,items){
    if(!el)return;el.innerHTML=items.map(x=>`<div class="card report-kpi"><span>${esc(x[0])}</span><b>${x[1]}</b></div>`).join('');
  }

  PAGE_RENDER.kamuOverview=()=>{
    const b=$('#ovBranch')?.value||'',sm=stockMap(b),prods=itemProductRows(b,''),br=b?[b]:branches().map(x=>x.code),covers=br.flatMap(x=>coverageRows(x)).filter(x=>x.coverDays!=null);
    const sales=[...sm.values()].reduce((s,x)=>s+x.sales,0),itemQty=prods.reduce((s,x)=>s+x.qty,0),low=covers.filter(x=>x.coverDays<3).length;
    kpis($('#kamuOverviewKpi'),[['สาขา',b?'1':branches().length],['RM',sm.size],['Sales Usage',fmt(sales)],['Item Sale Qty',fmt(itemQty)],['Cover < 3 วัน',low]]);
    const rows=[
      ['สาขาที่เลือก',b?branchLabel(b):'ทั้งหมด','อ้างอิง Stock Movement / Item Sale'],
      ['Stock Date',S.stockDate||'—','',''],
      ['จำนวน RM',sm.size.toLocaleString('th-TH'),'รหัสวัตถุดิบใน Stock Movement'],
      ['Sales Usage รวม',fmt(sales),'ยอดใช้จาก Stock Movement'],
      ['Item Sale Qty รวม',fmt(itemQty),'Total Qty'],
      ['Average Stock Cover',covers.length?fmt(covers.reduce((a,x)=>a+x.coverDays,0)/covers.length)+' วัน':'—','Actual Stock ÷ Daily Usage'],
      ['WH Invoice Rows',(S.whInvoice||[]).length.toLocaleString('th-TH'),'ข้อมูล Upload ของ User']
    ];
    tableRows($('#kamuOverviewTbl tbody'),rows,[{v:r=>esc(r[0])},{v:r=>'<b>'+esc(r[1])+'</b>'},{v:r=>esc(r[2]||'')}]);
  };

  PAGE_RENDER.kamuItemUsage=()=>{
    const b=$('#iuBranch')?.value||'',d=$('#iuDate')?.value||'',rows=itemUsageRows(b,d);
    kpis($('#kamuItemUsageKpi'),[['RM ที่แตกได้',rows.length],['Usage รวม',fmt(rows.reduce((s,x)=>s+(x.total||0),0))],['Need Conversion',rows.filter(x=>x.missing.length).length]]);
    tableRows($('#kamuItemUsageTbl tbody'),rows,[
      {v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>x.total==null?'—':fmt(x.total)},{v:x=>esc(x.raw)},{v:x=>x.missing.length?'<span class="bad">Needs conversion</span>':'<span class="ok">พร้อม</span>'}
    ]);
  };

  PAGE_RENDER.kamuRawUsage=()=>{
    const b=$('#ruBranch')?.value||'',q=K($('#ruSearch')?.value||''),days=usageDays(b),rows=bomSalesRows(b).filter(x=>!q||K(x.rm+' '+x.desc).includes(q)).map(x=>({...x,daily:x.total==null?null:x.total/days}));
    kpis($('#kamuRawUsageKpi'),[['ฐานข้อมูล',days+' วัน'],['RM',rows.length],['Usage Total',fmt(rows.reduce((s,x)=>s+(x.total||0),0))]]);
    tableRows($('#kamuRawUsageTbl tbody'),rows,[
      {v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>x.total==null?'—':fmt(x.total)},{cls:'num',v:x=>x.daily==null?'—':fmt(x.daily)},
      ...[1,3,7,10,14].map(d=>({cls:'num',v:x=>x.daily==null?'—':fmt(x.daily*d)}))
    ]);
  };

  PAGE_RENDER.kamuSaleUsage=()=>{
    const b=$('#suBranch')?.value||'',q=K($('#suSearch')?.value||''),rows=[...stockMap(b).values()].filter(x=>!q||K(x.rm+' '+x.desc).includes(q)).sort((a,b)=>b.sales-a.sales);
    kpis($('#kamuSaleUsageKpi'),[['RM',rows.length],['Sales Usage รวม',fmt(rows.reduce((s,x)=>s+x.sales,0))],['Actual Stock รวม',fmt(rows.reduce((s,x)=>s+x.actual,0))]]);
    tableRows($('#kamuSaleUsageTbl tbody'),rows,[{v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.sales)},{cls:'num',v:x=>fmt(x.actual)}]);
  };

  PAGE_RENDER.kamuAvgSales=()=>{
    const b=$('#asBranch')?.value||'',q=K($('#asSearch')?.value||''),rows=itemProductRows(b,'').filter(x=>!q||K(x.code+' '+x.desc).includes(q)).sort((a,b)=>b.avg-a.avg);
    kpis($('#kamuAvgSalesKpi'),[['สินค้า',rows.length],['ขายรวม',fmt(rows.reduce((s,x)=>s+x.qty,0))],['เฉลี่ย/วันรวม',fmt(rows.reduce((s,x)=>s+x.avg,0))]]);
    tableRows($('#kamuAvgSalesTbl tbody'),rows,[{v:x=>'<b>'+esc(x.code)+'</b>'},{v:x=>esc(x.desc)},{cls:'num',v:x=>fmt(x.qty)},{cls:'num',v:x=>x.days},{cls:'num',v:x=>fmt(x.avg)},{cls:'num',v:x=>x.branches.size}]);
  };

  function fillFocusGroups(){
    const s=$('#sfGroup');if(!s)return;const keep=s.value;
    const names=Object.keys(typeof customChecks==='object'&&customChecks?customChecks:{}).sort((a,b)=>a.localeCompare(b,'th',{numeric:true}));
    s.innerHTML='<option value="">ทั้งหมด</option>'+names.map(n=>`<option value="${esc(n)}">${esc(n)} (${(customChecks[n]||[]).length})</option>`).join('');
    if(keep&&names.includes(keep))s.value=keep;
  }
  PAGE_RENDER.kamuStockFocus=()=>{
    fillFocusGroups();const b=$('#sfBranch')?.value||'',group=$('#sfGroup')?.value||'',q=K($('#sfSearch')?.value||''),set=group?new Set(customChecks[group]||[]):null;
    const rows=coverageRows(b).filter(x=>(!set||set.has(x.rm))&&(!q||K(x.rm+' '+x.desc).includes(q)));
    kpis($('#kamuStockFocusKpi'),[['รายการ',rows.length],['ต่ำกว่า 3 วัน',rows.filter(x=>x.coverDays!=null&&x.coverDays<3).length],['Stock ≤ 0',rows.filter(x=>x.actual<=0).length]]);
    tableRows($('#kamuStockFocusTbl tbody'),rows,[
      {v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.actual)},{cls:'num',v:x=>x.dailyUsage==null?'—':fmt(x.dailyUsage)},{cls:'num',v:x=>x.coverDays==null?'—':fmt(x.coverDays)},{v:x=>dateText(x.until)},{v:x=>x.dailyUsage==null?'<span class="warn">ไม่มี Usage</span>':x.coverDays<3?'<span class="bad">เร่งเติม</span>':'<span class="ok">เพียงพอ</span>'}
    ]);
  };

  PAGE_RENDER.kamuStockBalance=()=>{
    const b=$('#sbBranch')?.value||'',q=K($('#sbSearch')?.value||''),rows=[...stockMap(b).values()].filter(x=>!q||K(x.rm+' '+x.desc).includes(q)).sort((a,b)=>a.rm.localeCompare(b.rm,'en',{numeric:true}));
    kpis($('#kamuStockBalanceKpi'),[['RM',rows.length],['Actual Stock > 0',rows.filter(x=>x.actual>0).length],['Actual Stock ≤ 0',rows.filter(x=>x.actual<=0).length]]);
    tableRows($('#kamuStockBalanceTbl tbody'),rows,[{v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.actual)},{cls:'num',v:x=>fmt(x.theory)},{cls:'num',v:x=>fmt(x.sales)}]);
  };

  PAGE_RENDER.kamuStockSummary=()=>{
    const q=K($('#ssSearch')?.value||''),rows=[...stockMap('').values()].filter(x=>!q||K(x.rm+' '+x.desc).includes(q)).sort((a,b)=>b.actual-a.actual);
    kpis($('#kamuStockSummaryKpi'),[['RM',rows.length],['จำนวนสาขา',branches().length],['Stock ≤ 0',rows.filter(x=>x.actual<=0).length]]);
    tableRows($('#kamuStockSummaryTbl tbody'),rows,[{v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.actual)},{cls:'num',v:x=>fmt(x.theory)},{cls:'num',v:x=>fmt(x.sales)},{cls:'num',v:x=>x.branches.size}]);
  };

  PAGE_RENDER.kamuBranchSummary=()=>{
    const rows=branches().map(b=>{
      const sm=[...stockMap(b.code).values()],cv=coverageRows(b.code).filter(x=>x.coverDays!=null),item=itemProductRows(b.code,'');
      return{branch:b.code,name:b.name,rm:sm.length,positive:sm.filter(x=>x.actual>0).length,zero:sm.filter(x=>x.actual<=0).length,sales:sm.reduce((s,x)=>s+x.sales,0),cover:cv.length?cv.reduce((s,x)=>s+x.coverDays,0)/cv.length:null,item:item.reduce((s,x)=>s+x.qty,0)};
    });
    kpis($('#kamuBranchSummaryKpi'),[['สาขา',rows.length],['RM รวม',rows.reduce((s,x)=>s+x.rm,0)],['Stock ≤ 0',rows.reduce((s,x)=>s+x.zero,0)]]);
    tableRows($('#kamuBranchSummaryTbl tbody'),rows,[{v:x=>'<b>'+esc(x.branch)+'</b>'+ (x.name?'<br><small>'+esc(x.name)+'</small>':'')},{cls:'num',v:x=>x.rm},{cls:'num',v:x=>x.positive},{cls:'num',v:x=>x.zero},{cls:'num',v:x=>fmt(x.sales)},{cls:'num',v:x=>x.cover==null?'—':fmt(x.cover)},{cls:'num',v:x=>fmt(x.item)}]);
  };

  PAGE_RENDER.kamuCoverage=()=>{
    const b=$('#cvBranch')?.value||'',q=K($('#cvSearch')?.value||''),rows=coverageRows(b).filter(x=>!q||K(x.rm+' '+x.desc).includes(q));
    const covers=rows.filter(x=>x.coverDays!=null);
    kpis($('#kamuCoverageKpi'),[['RM',rows.length],['Avg Cover',covers.length?fmt(covers.reduce((s,x)=>s+x.coverDays,0)/covers.length)+' วัน':'—'],['< 3 วัน',covers.filter(x=>x.coverDays<3).length]]);
    tableRows($('#kamuCoverageTbl tbody'),rows,[{v:x=>'<b>'+esc(x.rm)+'</b>'},{v:x=>esc(x.desc)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.actual)},{cls:'num',v:x=>x.usageTotal==null?'—':fmt(x.usageTotal)},{cls:'num',v:x=>x.dailyUsage==null?'—':fmt(x.dailyUsage)},{cls:'num',v:x=>x.coverDays==null?'—':fmt(Math.floor(x.coverDays))},{v:x=>dateText(x.until)},{v:x=>x.dailyUsage==null?'<span class="warn">ไม่มี Usage</span>':x.coverDays<3?'<span class="bad">ต่ำ</span>':'<span class="ok">ปกติ</span>'}]);
  };

  PAGE_RENDER.kamuItemSale=()=>{
    const b=$('#isBranch')?.value||'',d=$('#isDate')?.value||'',q=K($('#isSearch')?.value||''),rows=itemProductRows(b,d).filter(x=>!q||K(x.code+' '+x.desc).includes(q));
    kpis($('#kamuItemSaleKpi'),[['สินค้า',rows.length],['Total Qty',fmt(rows.reduce((s,x)=>s+x.qty,0))],['จำนวนวัน',itemDates(b).length]]);
    tableRows($('#kamuItemSaleTbl tbody'),rows,[{v:x=>'<b>'+esc(x.code)+'</b>'},{v:x=>esc(x.desc)},{cls:'num',v:x=>fmt(x.qty)},{cls:'num',v:x=>x.days},{cls:'num',v:x=>fmt(x.avg)},{cls:'num',v:x=>x.branches.size}]);
  };

  PAGE_RENDER.kamuWhInvoice=()=>{
    const b=$('#whBranch')?.value||'',q=K($('#whSearch')?.value||''),m=new Map();
    for(const r of S.whInvoice||[]){
      if(b&&T(r.branch_code)!==b)continue;const c=code(r.code);if(!c)continue;
      if(q&&!K(c+' '+T(r.description)).includes(q))continue;
      const key=c+'\u0001'+T(r.unit)+'\u0001'+T(r.branch_code);let x=m.get(key);
      if(!x){x={code:c,description:T(r.description),unit:T(r.unit),qty:0,count:0,date:'',branch:T(r.branch_code)};m.set(key,x)}
      x.qty+=num(r.qty);x.count++;if(T(r.date)>x.date)x.date=T(r.date);
    }
    const rows=[...m.values()].sort((a,b)=>b.qty-a.qty);
    kpis($('#kamuWhInvoiceKpi'),[['รายการ',rows.length],['Rows Upload',(S.whInvoice||[]).length],['สาขา',new Set((S.whInvoice||[]).map(x=>T(x.branch_code)).filter(Boolean)).size]]);
    tableRows($('#kamuWhInvoiceTbl tbody'),rows,[{v:x=>'<b>'+esc(x.code)+'</b>'},{v:x=>esc(x.description)},{v:x=>esc(x.unit)},{cls:'num',v:x=>fmt(x.qty)},{cls:'num',v:x=>x.count},{v:x=>esc(x.date||'—')},{v:x=>esc(x.branch||'—')}], 'ยังไม่มีข้อมูล WH Invoice Balance — Upload ได้ที่เมนู Upload');
  };

  function renderActiveReport(){
    const active=document.querySelector('.kamu-report-page.active');if(active&&PAGE_RENDER[active.id])PAGE_RENDER[active.id]();
  }
  window.kamuRenderYotheParity=renderActiveReport;

  function activateNew(id){
    $$('.tab').forEach(x=>x.classList.remove('active'));
    $$('.page').forEach(x=>x.classList.remove('active'));
    const p=document.getElementById(id);if(p)p.classList.add('active');
    setActiveNav(id);PAGE_RENDER[id]?.();
    window.scrollTo({top:document.querySelector('.kamu-shell')?.offsetTop||0,behavior:'smooth'});
  }
  function clickExisting(id){
    const t=document.querySelector(`.tab[data-p="${id}"]`);
    if(t){t.click();setActiveNav(id);return true}
    return false;
  }
  function navAction(action){
    if(action==='custom'){clickExisting('dashboard');setTimeout(()=>document.querySelector('.custom-check')?.scrollIntoView({behavior:'smooth',block:'start'}),80);setActiveNav('custom');return}
    if(action==='history'){clickExisting('dashboard');setTimeout(()=>document.querySelector('#auditHistory')?.click(),100);setActiveNav('history');return}
    if(PAGE_RENDER[action]){activateNew(action);return}
    if(clickExisting(action))return;
  }
  function setActiveNav(id){document.querySelectorAll('.kamu-side-item').forEach(b=>b.classList.toggle('active',b.dataset.target===id))}

  const NAV=[
    ['📊','Dashboard','', 'kamuOverview'],
    ['📋','Inventory Audit','', 'dashboard'],
    ['⭐','Custom Check','', 'custom'],
    ['🕘','ประวัติการตรวจ','Audit History','history'],
    ['📦','Item Sale Usage','', 'kamuItemUsage'],
    ['📈','Raw Usage 1–14 วัน','', 'kamuRawUsage'],
    ['🥤','Cup Usage','', 'cups'],
    ['▣','ยอดใช้สินค้า','Sale Usage','kamuSaleUsage'],
    ['📈','ยอดขายเฉลี่ยต่อวัน','', 'kamuAvgSales'],
    ['🔎','Stock Focus','', 'kamuStockFocus'],
    ['📦','ยอดคงเหลือสินค้า','', 'kamuStockBalance'],
    ['⚖️','อัตราส่วนการแปลงวัตถุดิบ','Raw Material Ratio','conversion'],
    ['📋','สรุปยอดคงเหลือ','Stock Summary','kamuStockSummary'],
    ['🏪','สรุปรวมรายสาขา','Branch Stock Summary','kamuBranchSummary'],
    ['📅','ของใช้ได้ถึงวันไหน','Stock Coverage','kamuCoverage'],
    ['📈','Item Sale','', 'kamuItemSale'],
    ['🧾','WH Invoice Balance','', 'kamuWhInvoice'],
    ['⬆️','Upload','', 'upload']
  ];
  const EXTRA=[
    ['🔎','Reconciliation','', 'recon','admin'],
    ['📦','Daily Usage & Plan','', 'planning','user'],
    ['🏭','WIP Conversion Master','', 'wipmaster','admin'],
    ['👥','User & Log','', 'adminlog','admin']
  ];

  function ensureShell(){
    ensurePages();
    if(document.querySelector('.kamu-shell')){syncSidebarRole();return}
    const main=document.querySelector('main');if(!main)return;
    const shell=document.createElement('div');shell.className='kamu-shell';
    main.parentNode.insertBefore(shell,main);
    const side=document.createElement('aside');side.className='kamu-sidebar';side.innerHTML='<div class="kamu-side-title">KAMU Inventory</div><div class="kamu-side-menu"></div><div class="kamu-side-extra"><b>KAMU TOOLS</b></div>';
    shell.append(side,main);
    const menu=side.querySelector('.kamu-side-menu');
    const add=(x,extra=false)=>{
      const [icon,th,en,target,role]=x,b=document.createElement('button');b.type='button';b.className='kamu-side-item';b.dataset.target=target;if(role)b.dataset.role=role;
      b.innerHTML=`<span class="kamu-side-icon">${icon}</span><span><strong>${esc(th)}</strong>${en?`<small>${esc(en)}</small>`:''}</span>`;b.onclick=()=>navAction(target);
      (extra?side.querySelector('.kamu-side-extra'):menu).appendChild(b);
    };
    NAV.forEach(x=>add(x,false));EXTRA.forEach(x=>add(x,true));
    document.body.classList.add('kamu-yothe-nav');
    document.querySelector('.tabs')?.classList.add('kamu-tabs-hidden');
    syncSidebarRole();
    const current=document.querySelector('.page.active')?.id||'dashboard';setActiveNav(current);
  }
  function syncSidebarRole(){
    const role=ROLE();
    document.querySelectorAll('.kamu-side-item[data-role]').forEach(b=>b.style.display=b.dataset.role===role?'':'none');
  }

  if(typeof configureRoleUI==='function'){
    const baseConfigure=configureRoleUI;
    configureRoleUI=function(){
      const out=baseConfigure.apply(this,arguments);
      ensureShell();syncSidebarRole();
      if(ROLE()==='user'){
        const conv=document.querySelector('.tab[data-p="conversion"]');if(conv)conv.style.display='';
      }
      return out;
    };
  }

  const css=document.createElement('style');css.textContent=`
    .kamu-shell{max-width:1720px;margin:0 auto;display:grid;grid-template-columns:265px minmax(0,1fr);gap:16px;padding:18px 18px 30px}
    .kamu-shell>main{max-width:none!important;margin:0!important;padding:0!important;min-width:0}
    .kamu-sidebar{position:sticky;top:12px;align-self:start;max-height:calc(100vh - 24px);overflow:auto;background:rgba(255,255,255,.96);border:1px solid #d6eadc;border-radius:22px;padding:13px;box-shadow:8px 8px 22px rgba(31,105,64,.10)}
    .kamu-side-title{font-weight:950;color:#17653e;padding:8px 10px 12px;border-bottom:1px solid #e4f0e8;margin-bottom:5px}
    .kamu-side-menu,.kamu-side-extra{display:flex;flex-direction:column;gap:3px}.kamu-side-extra{margin-top:12px;border-top:1px solid #e4f0e8;padding-top:10px}.kamu-side-extra>b{font-size:9px;letter-spacing:.15em;color:#8aa095;padding:0 9px 4px}
    .kamu-side-item{width:100%;border:0;background:transparent;border-radius:11px;padding:8px 9px;display:grid;grid-template-columns:25px minmax(0,1fr);gap:7px;text-align:left;color:#1c392b;cursor:pointer}
    .kamu-side-item:hover{background:#eef8f2}.kamu-side-item.active{background:linear-gradient(145deg,#2f9a63,#237f50);color:#fff;box-shadow:3px 4px 10px rgba(31,105,64,.18)}
    .kamu-side-item strong{display:block;font-size:11px;line-height:1.25}.kamu-side-item small{display:block;font-size:9px;opacity:.72;margin-top:1px}.kamu-side-icon{font-size:15px;line-height:1.3}
    .kamu-tabs-hidden{display:none!important}
    .report-head .section-head{margin-bottom:10px}.report-controls{display:flex;gap:9px;align-items:end;flex-wrap:wrap}.report-controls label{font-size:11px;font-weight:800;color:#496c5a;min-width:180px}.report-controls select,.report-controls input{display:block;width:100%;margin-top:4px;border:1px solid #c7dfcf;border-radius:10px;padding:8px 9px;background:#fbfffc;color:#183126}
    .report-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:12px}.report-kpi{padding:12px!important;margin:0!important}.report-kpi span{display:block;font-size:10px;color:#6d8577}.report-kpi b{display:block;font-size:20px;color:#17653e;margin-top:4px}
    .kamu-report-page table th,.kamu-report-page table td{font-size:11px;white-space:nowrap}.kamu-report-page table td:nth-child(2){white-space:normal;min-width:180px}.kamu-report-page td.num{text-align:right;font-variant-numeric:tabular-nums}.report-empty{text-align:center!important;color:#809287;padding:26px!important}
    @media(max-width:1100px){.kamu-shell{grid-template-columns:220px minmax(0,1fr)}.report-kpis{grid-template-columns:repeat(3,1fr)}}
    @media(max-width:800px){.kamu-shell{display:block;padding:10px}.kamu-sidebar{position:sticky;top:0;z-index:300;max-height:none;overflow-x:auto;display:flex;gap:6px;border-radius:16px;margin-bottom:10px;padding:8px}.kamu-side-title,.kamu-side-extra>b{display:none}.kamu-side-menu,.kamu-side-extra{display:flex;flex-direction:row;gap:5px;margin:0;padding:0;border:0}.kamu-side-item{min-width:150px;grid-template-columns:22px 1fr;padding:8px}.report-kpis{grid-template-columns:repeat(2,1fr)}}
    @media(max-width:520px){.report-kpis{grid-template-columns:1fr 1fr}.report-controls label{min-width:100%;}.kamu-side-item{min-width:138px}}
  `;document.head.appendChild(css);

  ensureShell();
  setTimeout(ensureShell,300);
  setTimeout(()=>{ensureShell();renderActiveReport()},1200);
  document.addEventListener('kamu:data-ready',()=>setTimeout(()=>{fillBranch($('#ovBranch'),true);fillBranch($('#iuBranch'));fillBranch($('#ruBranch'));fillBranch($('#suBranch'));fillBranch($('#asBranch'),true);fillBranch($('#sfBranch'));fillBranch($('#sbBranch'));fillBranch($('#cvBranch'));fillBranch($('#isBranch'),true);fillBranch($('#whBranch'),true);renderActiveReport()},120));
  document.addEventListener('click',e=>{const t=e.target?.closest?.('.tab[data-p]');if(t)setTimeout(()=>setActiveNav(t.dataset.p),0)},true);

  const v=document.querySelector('.version');if(v){const fresh=v.cloneNode(false);fresh.textContent='Version 3.44 • Public Multi‑User Cloud';v.replaceWith(fresh)}
})();