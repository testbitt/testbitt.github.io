/* Version 3.44 — Fast Login + WH Invoice dataset */
(()=>{
const API='https://jbagitudrjpentdneiju.supabase.co/functions/v1/kamu-inventory-api';
let cloudRole='',cloudToken='',cloudUser=null,cloudReady=false,adminUsers=[],adminLogs=[],adminSelectedUser='';
let baseReadCloud=read,baseSaveCloud=save;
const CLOUD_ROLE_KEY='kamuInvCloudRole',CLOUD_TOKEN_KEY='kamuInvCloudToken',CLOUD_USER_KEY='kamuInvCloudUser';
function escCloud(v){return String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function fmtDate(v){if(!v)return'-';try{return new Date(v).toLocaleString('th-TH')}catch{return String(v)}}
function cloudError(code){const m={INVALID_LOGIN:'Username หรือ Password ไม่ถูกต้อง',USERNAME_EXISTS:'Username นี้ถูกใช้แล้ว',USER_LIMIT_REACHED:'ครบจำนวนผู้ใช้งาน 20 คนแล้ว',USERNAME_LENGTH:'Username ต้องมี 2–40 ตัวอักษร',PASSWORD_LENGTH:'Password ต้องมีอย่างน้อย 4 ตัวอักษร',UNAUTHORIZED:'Session หมดอายุ กรุณา Login ใหม่',SERVER_ERROR:'ระบบ Cloud มีปัญหา กรุณาลองใหม่',INVALID_DATASET:'ประเภทข้อมูลไม่ถูกต้อง'};return m[code]||code||'เกิดข้อผิดพลาด'}
async function api(action,data={},token=cloudToken){const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'Authorization':'Bearer '+token}:{})},body:JSON.stringify({action,...data})});let out={};try{out=await r.json()}catch{}if(!r.ok||out.ok===false){const e=new Error(cloudError(out.error)||`HTTP ${r.status}`);e.code=out.error;e.payload=out;throw e}return out}
function saveSession(role,token){cloudRole=role;cloudToken=token;localStorage.setItem(CLOUD_ROLE_KEY,role);localStorage.setItem(CLOUD_TOKEN_KEY,token)}
function rememberCloudUser(user){cloudUser=user||cloudUser;if(cloudUser)try{localStorage.setItem(CLOUD_USER_KEY,JSON.stringify({id:cloudUser.id||'',username:cloudUser.username||'',created_at:cloudUser.created_at||'',last_login_at:cloudUser.last_login_at||''}))}catch{}}
function readRememberedCloudUser(){try{return JSON.parse(localStorage.getItem(CLOUD_USER_KEY)||'null')}catch{return null}}
function clearSession(){cloudRole='';cloudToken='';cloudUser=null;cloudReady=false;localStorage.removeItem(CLOUD_ROLE_KEY);localStorage.removeItem(CLOUD_TOKEN_KEY);localStorage.removeItem(CLOUD_USER_KEY)}
function clearLocalCounts(){for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith('count:'))localStorage.removeItem(k)}}
const CLOUD_BUNDLE_CACHE_PREFIX='kamuInvCloudBundle:';
function cloudBundleCacheKey(user=cloudUser){const id=T(user?.id||user?.username||'');return id?CLOUD_BUNDLE_CACHE_PREFIX+id:''}
async function readCloudBundleCache(user=cloudUser){const k=cloudBundleCacheKey(user);if(!k)return null;try{return await dbGet(k)}catch(e){console.warn('Cloud bundle cache read',e);return null}}
async function writeCloudBundleCache(bundle,user=cloudUser){const k=cloudBundleCacheKey(user);if(!k||!bundle)return;try{await dbPut(k,{saved_at:Date.now(),bundle})}catch(e){console.warn('Cloud bundle cache write',e)}}
function ensureCloudSyncBadge(){
 let e=$('#cloudSyncBadge');
 if(!e){e=document.createElement('div');e.id='cloudSyncBadge';e.className='cloud-sync-badge';document.body.appendChild(e)}
 return e
}
function setCloudSync(text,state='loading'){
 const e=ensureCloudSyncBadge();e.textContent=text||'';e.className='cloud-sync-badge '+state;
 if(!text)e.hidden=true;else e.hidden=false
}
function populateCounts(rows=[]){clearLocalCounts();for(const x of rows){const k='count:'+T(x.branch_code)+':'+T(x.stock_date)+':'+T(x.rm_code);if(x.count_value!==null&&x.count_value!==undefined)localStorage.setItem(k,String(x.count_value))}}
function metadataName(meta,def=''){return T(meta?.file_name||meta?.name||def)}
function applyBundle(bundle,readOnly=false){const ds=bundle?.datasets||{},md=bundle?.metadata||{},bom=ds.bom||{};S.stock=Array.isArray(ds.stock)?ds.stock:[];S.item=Array.isArray(ds.item)?ds.item:[];S.whInvoice=Array.isArray(ds.wh_invoice)?ds.wh_invoice:[];S.recipe=Array.isArray(bom.recipe)?bom.recipe:[];S.wip=Array.isArray(bom.wip)?bom.wip:[];S.convert=Array.isArray(ds.convert)?ds.convert:[];S.cupMapping=Array.isArray(ds.cup_mapping)?ds.cup_mapping:[];S.usageSource=Array.isArray(ds.usage_source)?ds.usage_source:[];S.ratio=Array.isArray(ds.ratio)?ds.ratio:[];S.stockDate=T(md.stock?.stock_date||md.stock?.stockDate||'');S.meta={stock:metadataName(md.stock),item:metadataName(md.item),wh_invoice:metadataName(md.wh_invoice),bom:metadataName(md.bom),convert:metadataName(md.convert),cup_mapping:metadataName(md.cup_mapping),usage_source:metadataName(md.usage_source),ratio:metadataName(md.ratio)};customChecks=bundle?.customChecks&&typeof bundle.customChecks==='object'?bundle.customChecks:{};activeCustomCheck='';customDirty=false;selectedRM.clear();localStorage.removeItem('inventory:lastCustomCheck');populateCounts(bundle?.counts||[]);S.analysis=[];S.needs=[];S.recon=[];S.currentExpected=new Map();buildIndexes();refresh();renderCustomChecks();compute();setDashboardReadOnly(readOnly);document.dispatchEvent(new CustomEvent('kamu:data-ready'))}
function emptyUserBundleWithMasters(m){return {datasets:{stock:m?.datasets?.stock||[],item:m?.datasets?.item||[],wh_invoice:[],bom:m?.datasets?.bom||{recipe:[],wip:[]},convert:m?.datasets?.convert||[],cup_mapping:m?.datasets?.cup_mapping||[],usage_source:m?.datasets?.usage_source||[],ratio:m?.datasets?.ratio||[]},metadata:{stock:m?.metadata?.stock||{},item:m?.metadata?.item||{},wh_invoice:{},bom:m?.metadata?.bom||{},convert:m?.metadata?.convert||{},cup_mapping:m?.metadata?.cup_mapping||{},usage_source:m?.metadata?.usage_source||{},ratio:m?.metadata?.ratio||{}},customChecks:{},counts:[]}}
function setDashboardReadOnly(ro){setTimeout(()=>{$$('.count').forEach(x=>x.disabled=!!ro);['saveCustom','updateCustom','deleteCustom'].forEach(id=>{const e=$('#'+id);if(e)e.disabled=!!ro||e.disabled});const use=$('#useReport'),clr=$('#clearCount');if(use)use.style.display=ro?'none':'';if(clr)clr.style.display=ro?'none':''},0)}
function ensureAuthUI(){if($('#cloudAuth'))return;const st=document.createElement('style');st.textContent=`body.cloud-locked>header,body.cloud-locked>main{filter:blur(5px);pointer-events:none;user-select:none}.cloud-auth{position:fixed;inset:0;z-index:12000;background:linear-gradient(145deg,#eefbf2,#dff4e7);display:grid;place-items:center;padding:18px}.cloud-auth[hidden]{display:none}.cloud-login{width:min(460px,96vw);background:#fff;border:1px solid #cce6d5;border-radius:24px;padding:22px;box-shadow:0 24px 70px rgba(23,101,62,.22)}.cloud-logo{display:flex;align-items:center;gap:12px;margin-bottom:16px}.cloud-logo i{width:48px;height:48px;border-radius:16px;background:#dff6e8;display:grid;place-items:center;font-style:normal;font-size:24px}.cloud-logo h2{margin:0;font-size:21px}.cloud-logo p{margin:2px 0 0;color:#658071;font-size:12px}.cloud-modes{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:14px}.cloud-mode{border:1px solid #cfe6d7;border-radius:12px;padding:9px 5px;background:#f7fff9;color:#17653e;font-weight:800;cursor:pointer}.cloud-mode.active{background:#238a55;color:#fff;border-color:#238a55}.cloud-form{display:grid;gap:10px}.cloud-form[hidden]{display:none}.cloud-form label{font-size:11px;font-weight:800;color:#466b55}.cloud-form input{width:100%;min-height:44px;border:1px solid #bfdcc9;border-radius:12px;padding:10px 12px;font-size:16px;outline:none}.cloud-form input:focus{border-color:#7acb9a;box-shadow:0 0 0 3px rgba(73,170,112,.12)}.cloud-submit{min-height:44px}.cloud-auth-msg{min-height:22px;margin-top:8px;font-size:12px;font-weight:700;color:#b42318}.cloud-note{margin-top:12px;padding:9px 11px;border-radius:12px;background:#f2fbf5;color:#587062;font-size:11px}.cloud-userbar{max-width:1440px;margin:10px auto -8px;padding:0 20px;display:flex;justify-content:flex-end;gap:8px;align-items:center}.cloud-pill{display:flex;align-items:center;gap:7px;padding:7px 10px;background:#fff;border:1px solid #cfe6d7;border-radius:999px;font-size:11px;color:#315e46;box-shadow:0 4px 12px rgba(35,116,73,.08)}.admin-user-field{border:1px solid #a9d5b8;background:#effaf3;border-radius:14px;padding:8px}.admin-user-field label{color:#17653e}.admin-log-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}.admin-stat{padding:12px;border:1px solid #d5eadc;border-radius:14px;background:#f8fdf9;color:#658071;font-size:11px}.admin-stat b{display:block;font-size:23px;color:#17653e;margin-top:2px}.admin-table td,.admin-table th{font-size:11px}.cloud-master-badge{display:inline-flex;padding:4px 8px;border-radius:999px;background:#e7f8ed;color:#17653e;font-size:10px;font-weight:800}.cloud-master-badge.miss{background:#fff3d6;color:#8a5500}.cloud-sync-badge{position:fixed;right:18px;top:16px;z-index:11950;padding:9px 13px;border-radius:999px;background:#fff;color:#315e46;border:1px solid #cfe6d7;box-shadow:0 8px 24px rgba(23,101,62,.15);font-size:11px;font-weight:850}.cloud-sync-badge.loading{background:#fff8dc;color:#735500;border-color:#efd98c}.cloud-sync-badge.ok{background:#e9f8ee;color:#16653e;border-color:#b8dfc7}.cloud-sync-badge.bad{background:#fff0ee;color:#a52b22;border-color:#efc4bf}@media(max-width:640px){.cloud-modes{grid-template-columns:1fr}.cloud-userbar{padding:0 10px;flex-wrap:wrap}.admin-log-grid{grid-template-columns:1fr}.admin-user-field{grid-column:1/-1}}`;document.head.appendChild(st);const a=document.createElement('div');a.id='cloudAuth';a.className='cloud-auth';a.innerHTML=`<div class="cloud-login"><div class="cloud-logo"><i>📦</i><div><h2>KAMU Inventory Stock Checker</h2><p>Public Multi‑User • Cloud Database</p></div></div><div class="cloud-modes"><button class="cloud-mode active" data-mode="login" type="button">User Login</button><button class="cloud-mode" data-mode="register" type="button">สมัครครั้งแรก</button><button class="cloud-mode" data-mode="admin" type="button">Admin</button></div><form class="cloud-form" id="cloudLoginForm"><label>Username<input id="cloudLoginUser" autocomplete="username"></label><label>Password<input id="cloudLoginPass" type="password" autocomplete="current-password"></label><button class="btn cloud-submit" type="submit">เข้าใช้งาน</button></form><form class="cloud-form" id="cloudRegisterForm" hidden><label>ตั้งชื่อ Username<input id="cloudRegUser" autocomplete="username"></label><label>ตั้ง Password<input id="cloudRegPass" type="password" autocomplete="new-password"></label><label>ยืนยัน Password<input id="cloudRegPass2" type="password" autocomplete="new-password"></label><button class="btn cloud-submit" type="submit">สร้าง User และเข้าใช้งาน</button></form><form class="cloud-form" id="cloudAdminForm" hidden><label>Admin Password<input id="cloudAdminPass" type="password" inputmode="numeric" autocomplete="current-password"></label><button class="btn cloud-submit" type="submit">เข้า Admin Dashboard</button></form><div class="cloud-auth-msg" id="cloudAuthMsg"></div><div class="cloud-note">User แต่ละคนเห็นเฉพาะ Stock Movement / Item Sale ของตนเอง และใช้ BOM / Convert ส่วนกลางจาก Admin</div></div>`;document.body.appendChild(a);document.body.classList.add('cloud-locked');$$('.cloud-mode').forEach(b=>b.onclick=()=>switchAuthMode(b.dataset.mode));$('#cloudLoginForm').onsubmit=loginSubmit;$('#cloudRegisterForm').onsubmit=registerSubmit;$('#cloudAdminForm').onsubmit=adminSubmit}
function switchAuthMode(mode){$$('.cloud-mode').forEach(x=>x.classList.toggle('active',x.dataset.mode===mode));$('#cloudLoginForm').hidden=mode!=='login';$('#cloudRegisterForm').hidden=mode!=='register';$('#cloudAdminForm').hidden=mode!=='admin';$('#cloudAuthMsg').textContent='';const f=mode==='login'?$('#cloudLoginUser'):mode==='register'?$('#cloudRegUser'):$('#cloudAdminPass');setTimeout(()=>f?.focus(),0)}
function authMsg(t,ok=false){const e=$('#cloudAuthMsg');if(e){e.textContent=t||'';e.style.color=ok?'#147645':'#b42318'}}
async function loginSubmit(e){
 e.preventDefault();
 const btn=$('#cloudLoginForm .cloud-submit');if(btn){btn.disabled=true;btn.textContent='กำลัง Login...'}
 authMsg('กำลังตรวจสอบ Username / Password...');
 try{
  const x=await api('login',{username:$('#cloudLoginUser').value,password:$('#cloudLoginPass').value},'');
  saveSession('user',x.token);rememberCloudUser(x.user);
  startUser().catch(err=>{console.warn(err);if(!cloudReady){clearSession();showAuth();authMsg(err.message)}});
  authMsg('');
 }catch(err){authMsg(err.message)}
 finally{if(btn){btn.disabled=false;btn.textContent='เข้าใช้งาน'}}
}
async function registerSubmit(e){e.preventDefault();const p=$('#cloudRegPass').value,p2=$('#cloudRegPass2').value;if(p!==p2){authMsg('Password และยืนยัน Password ไม่ตรงกัน');return}authMsg('กำลังสร้าง User...');try{const x=await api('register',{username:$('#cloudRegUser').value,password:p},'');saveSession('user',x.token);cloudUser=x.user;await startUser();authMsg('')}catch(err){authMsg(err.message)}}
async function adminSubmit(e){
 e.preventDefault();const btn=$('#cloudAdminForm .cloud-submit');if(btn){btn.disabled=true;btn.textContent='กำลังตรวจสอบ...'}authMsg('กำลังตรวจสอบ...');
 try{
  const legacy={recipe:[...(S.recipe||[])],wip:[...(S.wip||[])],convert:[...(S.convert||[])],meta:{...(S.meta||{})}};
  const x=await api('admin_login',{password:$('#cloudAdminPass').value},'');
  saveSession('admin',x.token);
  startAdmin(legacy).catch(err=>{console.warn(err);if(!cloudReady){clearSession();showAuth();authMsg(err.message)}});
  authMsg('');
 }catch(err){authMsg(err.message)}
 finally{if(btn){btn.disabled=false;btn.textContent='เข้า Admin Dashboard'}}
}
function showApp(){$('#cloudAuth').hidden=true;document.body.classList.remove('cloud-locked');cloudReady=true;ensureUserBar();const v=document.querySelector('.version');if(v&&!/Version 3\.\d+/.test(v.textContent||''))v.textContent='Version 3.44 • Public Multi‑User Cloud'}
function showAuth(){ensureAuthUI();$('#cloudAuth').hidden=false;document.body.classList.add('cloud-locked');cloudReady=false;switchAuthMode('login')}
function ensureUserBar(){let bar=$('#cloudUserbar');if(!bar){bar=document.createElement('div');bar.id='cloudUserbar';bar.className='cloud-userbar';document.querySelector('main')?.before(bar)}bar.innerHTML=`<span class="cloud-pill">${cloudRole==='admin'?'🛡️ Admin':'👤 '+escCloud(cloudUser?.username||'User')}</span><button class="btn alt small" id="cloudLogout" type="button">ออกจากระบบ</button>`;$('#cloudLogout').onclick=logoutCloud}
async function logoutCloud(){try{await api('logout')}catch{}clearSession();S.stock=[];S.item=[];S.whInvoice=[];S.recipe=[];S.wip=[];S.convert=[];clearLocalCounts();showAuth()}
function configureRoleUI(){const reconTab=$('.tab[data-p="recon"]'),convTab=$('.tab[data-p="conversion"]'),cards=$$('#upload .upload-card');if(cloudRole==='user'){if(reconTab)reconTab.style.display='none';if(convTab)convTab.style.display='none';cards.forEach((c,i)=>c.style.display=i<2?'':'none');removeAdminUI();const tab=$('.tab[data-p="dashboard"]');tab?.click()}else{if(reconTab)reconTab.style.display='';if(convTab)convTab.style.display='';cards.forEach(c=>c.style.display='');ensureAdminUI()}}
function ensureAdminUI(){if(!$('#adminUserField')){const f=document.createElement('div');f.className='field admin-user-field';f.id='adminUserField';f.innerHTML='<label>ดูข้อมูล User</label><select id="adminUserSelect"><option value="">-- เลือก User --</option></select>';$('.filters')?.prepend(f);$('#adminUserSelect').onchange=()=>loadAdminUser($('#adminUserSelect').value)}if(!$('.tab[data-p="adminlog"]')){const t=document.createElement('button');t.className='tab';t.dataset.p='adminlog';t.innerHTML='<span>👥</span> User & Log';$('.tabs')?.appendChild(t);const sec=document.createElement('section');sec.id='adminlog';sec.className='page';sec.innerHTML=`<div class="card"><div class="section-head"><div class="section-title"><div class="icon">👥</div><div><h3>User Management & Log</h3><div class="subtle">รายชื่อผู้ใช้งาน การสมัคร การ Login และการ Upload</div></div></div><button class="btn alt small" id="refreshAdminLog">🔄 Refresh</button></div><div class="admin-log-grid"><div class="admin-stat">User ทั้งหมด<b id="adminUserCount">0 / 20</b></div><div class="admin-stat">เข้าใช้งานแล้ว<b id="adminLoginCount">0</b></div><div class="admin-stat">Log ล่าสุด<b id="adminLogCount">0</b></div></div><div class="tablewrap"><table class="admin-table"><thead><tr><th>Username</th><th>สร้างเมื่อ</th><th>Login ล่าสุด</th><th>สถานะ</th></tr></thead><tbody id="adminUsersBody"></tbody></table></div></div><div class="card"><div class="section-title"><div class="icon">🧾</div><div><h3>Activity Log</h3><div class="subtle">Password ไม่ถูกเก็บหรือแสดงใน Log</div></div></div><div class="tablewrap" style="margin-top:10px"><table class="admin-table"><thead><tr><th>เวลา</th><th>User</th><th>Event</th><th>Detail</th></tr></thead><tbody id="adminLogsBody"></tbody></table></div></div>`;document.querySelector('main')?.appendChild(sec);t.onclick=()=>{$$('.tab').forEach(x=>x.classList.remove('active'));$$('.page').forEach(x=>x.classList.remove('active'));t.classList.add('active');sec.classList.add('active');refreshAdminOverview()};$('#refreshAdminLog').onclick=refreshAdminOverview}}
function removeAdminUI(){$('#adminUserField')?.remove();$('.tab[data-p="adminlog"]')?.remove();$('#adminlog')?.remove()}
function renderAdminOverview(){const s=$('#adminUserSelect');if(s){const keep=adminSelectedUser;s.innerHTML='<option value="">-- เลือก User --</option>'+adminUsers.map(u=>`<option value="${escCloud(u.id)}">${escCloud(u.username)}</option>`).join('');if(keep&&adminUsers.some(x=>x.id===keep))s.value=keep}if($('#adminUserCount'))$('#adminUserCount').textContent=`${adminUsers.length} / 20`;if($('#adminLoginCount'))$('#adminLoginCount').textContent=adminUsers.filter(x=>x.last_login_at).length;if($('#adminLogCount'))$('#adminLogCount').textContent=adminLogs.length;if($('#adminUsersBody'))$('#adminUsersBody').innerHTML=adminUsers.map(u=>`<tr><td><b>${escCloud(u.username)}</b></td><td>${escCloud(fmtDate(u.created_at))}</td><td>${escCloud(fmtDate(u.last_login_at))}</td><td>${u.is_active?'<span class="ok">Active</span>':'<span class="bad">Disabled</span>'}</td></tr>`).join('');if($('#adminLogsBody'))$('#adminLogsBody').innerHTML=adminLogs.map(l=>`<tr><td>${escCloud(fmtDate(l.created_at))}</td><td>${escCloud(l.username||'-')}</td><td><b>${escCloud(l.event_type)}</b></td><td>${escCloud(JSON.stringify(l.detail||{}))}</td></tr>`).join('')}
async function refreshAdminOverview(){if(cloudRole!=='admin')return;try{const x=await api('admin_overview');adminUsers=x.users||[];adminLogs=x.logs||[];renderAdminOverview()}catch(e){console.warn(e)}}
async function migrateLegacyMastersIfNeeded(legacy,overview){try{if(!overview?.masters?.bom?.has_data&&legacy?.recipe?.length)await api('admin_save_master',{dataset_type:'bom',payload:{recipe:legacy.recipe,wip:legacy.wip||[]},metadata:{file_name:legacy.meta?.bom||'Migrated local BOM',rows:(legacy.recipe?.length||0)+(legacy.wip?.length||0),source:'local_migration'}});if(!overview?.masters?.convert?.has_data&&legacy?.convert?.length)await api('admin_save_master',{dataset_type:'convert',payload:legacy.convert,metadata:{file_name:legacy.meta?.convert||'Migrated local Convert',rows:legacy.convert.length,source:'local_migration'}})}catch(e){console.warn('Master migration warning',e)}}
async function startAdmin(legacy=null){
 showApp();configureRoleUI();setCloudSync('กำลังโหลดข้อมูล Admin...','loading');
 try{
  const [ov,masters]=await Promise.all([api('admin_overview'),api('admin_load_masters')]);
  adminUsers=ov.users||[];adminLogs=ov.logs||[];
  if(legacy)migrateLegacyMastersIfNeeded(legacy,ov);
  applyBundle(emptyUserBundleWithMasters(masters),true);
  cloudUser=null;adminSelectedUser='';configureRoleUI();renderAdminOverview();
  setCloudSync('พร้อมใช้งาน','ok');setTimeout(()=>setCloudSync(''),1000);
 }catch(e){setCloudSync('โหลดข้อมูล Admin ไม่สำเร็จ','bad');cloudReady=false;throw e}
}
async function startUser(){
 showApp();configureRoleUI();setCloudSync('กำลังโหลดข้อมูลล่าสุด...','loading');
 const loginUser=cloudUser;
 let cacheApplied=false;
 const cachePromise=readCloudBundleCache(loginUser).then(cached=>{
  const b=cached?.bundle;
  if(b&&cloudRole==='user'){
   cacheApplied=true;
   applyBundle(b,false);
   configureRoleUI();
   setCloudSync('แสดงข้อมูลล่าสุด • กำลัง Sync Cloud...','loading');
  }
  return b||null
 }).catch(()=>null);
 const cloudPromise=api('load_user');
 try{
  await cachePromise;
  const x=await cloudPromise;
  rememberCloudUser(x.user||cloudUser);
  applyBundle(x,false);
  configureRoleUI();
  writeCloudBundleCache(x,cloudUser);
  setCloudSync('Sync Cloud สำเร็จ','ok');
  setTimeout(()=>setCloudSync(''),1200);
 }catch(e){
  if(cacheApplied){
   console.warn('Cloud refresh failed; using cache',e);
   setCloudSync('ใช้ข้อมูลล่าสุดในเครื่อง • Sync Cloud ไม่สำเร็จ','bad');
   setTimeout(()=>setCloudSync(''),3500);
   return;
  }
  setCloudSync('โหลดข้อมูลไม่สำเร็จ','bad');
  cloudReady=false;
  throw e;
 }
}
async function loadAdminUser(id){adminSelectedUser=id||'';if(!id){const m=await api('admin_load_masters');applyBundle(emptyUserBundleWithMasters(m),true);renderAdminOverview();return}try{const x=await api('admin_load_user',{user_id:id});applyBundle(x,true);renderAdminOverview()}catch(e){alert(e.message)}}
function cloudDatasetMeta(type,file){if(type==='stock')return{file_name:file.name,rows:S.stock.length,branches:new Set(S.stock.map(r=>T(V(r,'wh'))).filter(Boolean)).size,stock_date:S.stockDate||''};if(type==='item')return{file_name:file.name,rows:S.item.length,branches:new Set(S.item.map(r=>T(V(r,'wh'))).filter(Boolean)).size};if(type==='bom')return{file_name:file.name,rows:S.recipe.length+S.wip.length,recipe_rows:S.recipe.length,wip_rows:S.wip.length};if(type==='convert')return{file_name:file.name,rows:S.convert?.length||0};return{file_name:file.name}}
async function cloudPersistParsed(type,file){const meta=cloudDatasetMeta(type,file);if(cloudRole==='user'){if(!['stock','item'].includes(type))throw Error('User Upload ได้เฉพาะ Stock Movement และ Item Sale');await api('save_dataset',{dataset_type:type,payload:type==='stock'?S.stock:S.item,metadata:meta})}else if(cloudRole==='admin'){if(!['bom','convert'].includes(type))throw Error('Admin Upload ส่วนกลางได้เฉพาะ BOM / Bomb และ Convert');const payload=type==='bom'?{recipe:S.recipe,wip:S.wip}:S.convert;await api('admin_save_master',{dataset_type:type,payload,metadata:meta});await refreshAdminOverview()}}
read=async function(file,type){if(!cloudReady)throw Error('กรุณา Login ก่อนใช้งาน');if(cloudRole==='user'&&!['stock','item'].includes(type))throw Error('เมนูนี้สำหรับ Admin');if(cloudRole==='admin'&&!['bom','convert'].includes(type))throw Error('ข้อมูล Stock Movement / Item Sale ต้อง Upload จาก User');await baseReadCloud(file,type);const el=type==='stock'?$('#mStock'):type==='item'?$('#mItem'):type==='bom'?$('#mBom'):$('#mConvert');if(el)el.insertAdjacentHTML('beforeend',' <span class="warn">☁ กำลังบันทึก Cloud...</span>');await cloudPersistParsed(type,file);if(el){el.querySelectorAll('.warn').forEach(x=>x.remove());el.insertAdjacentHTML('beforeend',' <span class="ok">☁ Cloud Saved</span>')}}
save=async function(){await baseSaveCloud();if(cloudReady&&cloudRole==='admin'&&Array.isArray(S.convert)){try{await api('admin_save_master',{dataset_type:'convert',payload:S.convert,metadata:{file_name:S.meta?.convert||'Conversion Master Editor',rows:S.convert.length,source:'editor'},silent:true})}catch(e){console.warn('Convert cloud autosave',e)}}}
persistCustomChecks=async function(){if(cloudReady&&cloudRole==='user')await api('save_custom_checks',{custom_checks:customChecks});else await dbPut('customChecks',customChecks)}
function installCountCloudSync(){const tbl=$('#tbl');if(!tbl||tbl.dataset.cloudCounts)return;tbl.dataset.cloudCounts='1';tbl.addEventListener('change',e=>{const i=e.target;if(cloudRole!=='user'||!i?.classList?.contains('count'))return;api('save_count',{branch_code:$('#branch').value,stock_date:S.stockDate||'',rm_code:i.dataset.rm,count_value:i.value===''?null:Number(i.value)}).catch(console.warn)});const use=$('#useReport');if(use)use.onclick=async()=>{if(cloudRole!=='user')return;const b=$('#branch').value,rows=[];for(const x of S.analysis){localStorage.setItem(countsKey(b,x.rm),x.reportActual);rows.push({branch_code:b,stock_date:S.stockDate||'',rm_code:x.rm,count_value:x.reportActual})}compute();try{await api('save_counts_bulk',{counts:rows})}catch(e){alert(e.message)}};const clr=$('#clearCount');if(clr)clr.onclick=async()=>{if(cloudRole!=='user')return;const b=$('#branch').value;for(const x of S.analysis)localStorage.removeItem(countsKey(b,x.rm));compute();try{await api('clear_counts',{branch_code:b,stock_date:S.stockDate||''})}catch(e){alert(e.message)}}}
const renderCloudBase=render;render=function(){renderCloudBase();installCountCloudSync();if(cloudRole==='admin')setDashboardReadOnly(true)}
async function restoreSession(){
 ensureAuthUI();const role=localStorage.getItem(CLOUD_ROLE_KEY)||'',token=localStorage.getItem(CLOUD_TOKEN_KEY)||'';
 if(!role||!token){showAuth();return}
 cloudRole=role;cloudToken=token;if(role==='user')cloudUser=readRememberedCloudUser();
 try{
  if(role==='admin')startAdmin().catch(e=>{console.warn(e);clearSession();showAuth()});
  else startUser().catch(e=>{console.warn(e);clearSession();showAuth()});
 }catch(e){console.warn(e);clearSession();showAuth()}
}
ensureAuthUI();showAuth();setTimeout(restoreSession,80);
})();
