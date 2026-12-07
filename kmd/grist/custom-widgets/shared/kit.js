/* =====================================================================
   widget kit — shared logic for the Back-Office hosted workbenches
   ---------------------------------------------------------------------
   RULES (keep them or the whole point is lost):
     * NO markup, NO colours, NO class names in here — only behaviour.
     * Visual defaults live in kit.css and are driven by CSS variables.
     * Name collisions: this file defines plain globals (T, esc, fmtM …)
       exactly as the widgets always did, so widget code needs no changes.
     * A widget that wants a different look simply does not link kit.css,
       or overrides the --k-* variables. A widget that needs different
       behaviour wraps these functions instead of forking the kit.
   Bump the ?v= on the <script src> when this file changes.
   ===================================================================== */
(function(){
'use strict';

var KIT_VERSION = 1;

/* ---------- shared caches & session ---------- */
var T = {};        // table cache (id column present) — widgets read T['INVOICES'] etc.
var FULL = {};     // same objects, kept until invalidate()
var me = { userId:null, email:null, docId:null };
var CAP = {};      // capabilities resolved from ROLES
var ROLE = '';     // role names, for display

/* ---------- dom / text ---------- */
function $(id){ return document.getElementById(id); }
function esc(v){
  return String(v==null?'':v).replace(/[&<>"']/g,function(c){
    return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
  });
}
function q(v){ return (v==null||isNaN(v))?0:Number(v); }

/* ---------- toast ---------- */
var TOAST_TIMER = null;
function toastEl(){
  var el = document.getElementById('msg') || document.getElementById('toast');
  if(!el){
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText = 'position:fixed;z-index:99998;bottom:14px;right:14px;padding:8px 12px;border-radius:10px;'+
      'font-size:12px;font-weight:800;box-shadow:0 8px 24px rgba(15,23,42,.18);display:none;max-width:70vw';
    document.body.appendChild(el);
  }
  return el;
}
/* kind is optional: inferred from the text, like the workbenches always did */
function msg(t, kind){
  var el = toastEl();
  if(t==null || t===''){ el.style.display='none'; el.innerHTML=''; return; }
  if(!kind){
    if(/DENIED|ERR|fail|refused|blocked|duplicate|cannot|no rights|only one|must be|is required/i.test(t)) kind='err';
    else if(/\u2713|saved|deleted|attached|created|removed|added|posted|updated|cancel|exported/i.test(t)) kind='ok';
    else kind='warn';
  }
  var st = { ok:  {bg:'#d1fae5', bd:'#059669', fg:'#065f46', ic:'\u2714'},
             warn:{bg:'#fef3c7', bd:'#d97706', fg:'#92400e', ic:'\u26a0'},
             err: {bg:'#fee2e2', bd:'#dc2626', fg:'#991b1b', ic:'\u2716'} }[kind] ||
           {bg:'#f1f5f9', bd:'#94a3b8', fg:'#334155', ic:'\u2139'};
  el.style.display='flex'; el.style.alignItems='flex-start'; el.style.gap='8px';
  el.style.background=st.bg; el.style.border='1px solid '+st.bd; el.style.borderLeft='4px solid '+st.bd;
  el.style.color=st.fg; el.style.padding='6px 8px 6px 10px'; el.style.borderRadius='8px';
  el.style.fontSize='12px'; el.style.fontWeight='800';
  el.innerHTML='<span style="flex:0 0 auto">'+st.ic+'</span>'+
    '<span style="flex:1 1 auto;line-height:1.35">'+esc(t)+'</span>'+
    '<button type="button" data-msgclose="1" title="Close" style="flex:0 0 auto;border:none;background:transparent;color:'+
    st.fg+';opacity:.6;font-size:15px;line-height:1;cursor:pointer;padding:0 2px">\u00d7</button>';
  var cb = el.querySelector('[data-msgclose]');
  if(cb) cb.onclick=function(){ el.style.display='none'; el.innerHTML=''; };
  clearTimeout(TOAST_TIMER);
  if(el.id==='toast') TOAST_TIMER=setTimeout(function(){ el.style.display='none'; }, 4200);
}

/* ---------- numbers & money ---------- */
function fmtM(v, sym){
  sym = sym || 'Rp';
  var dec = /Rp/.test(sym) ? 0 : 2;
  return (Number(v)||0).toLocaleString('en-US',{minimumFractionDigits:dec, maximumFractionDigits:dec});
}
function fmtq(v){
  return (Math.round((Number(v)||0)*1000)/1000).toLocaleString('en-US',{maximumFractionDigits:3});
}
function pct(v){ return (Number(v)||0).toFixed(1)+'%'; }

/* ---------- dates ---------- */
var MON3  = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MONLM = {'01':'Jan','02':'Feb','03':'Mar','04':'Apr','05':'May','06':'Jun','07':'Jul','08':'Aug','09':'Sep','10':'Oct','11':'Nov','12':'Dec'};

function fmtDate(ts){
  if(ts==null) return '';
  var d=new Date(Number(ts)*1000);
  return String(d.getDate()).padStart(2,'0')+' '+MON3[d.getMonth()]+' '+d.getFullYear();
}
function dateStr(ts){
  if(ts==null) return '';
  var d=new Date(Number(ts)*1000);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function tsOf(str){
  if(!str) return null;
  var p=String(str).split('-');
  return Math.floor(new Date(Number(p[0]), Number(p[1])-1, Number(p[2]), 0,0,0).getTime()/1000);
}
function ym(ts){
  if(ts==null) return '';
  var d=new Date(Number(ts)*1000);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function ymLabel(k){
  if(!k) return '—';
  var p=String(k).split('-');
  return (MONLM[p[1]]||p[1])+' '+p[0];
}
/* strict YYYY-MM-DD: null = empty, undefined = invalid */
function parseYmd(str){
  var v=String(str==null?'':str).trim();
  if(!v) return null;
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if(!m) return undefined;
  var mo=+m[2], d=+m[3];
  if(mo<1||mo>12||d<1||d>31) return undefined;
  var t=tsOf(v);
  return dateStr(t)===v ? t : undefined;
}
/* lenient: accepts 2026-3-5 / 2026/03/05 / 2026.03.05 */
function isoFromText(txt){
  if(!txt) return null;
  var m=String(txt).trim().match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  if(!m) return NaN;
  var y=+m[1], mo=+m[2], d=+m[3];
  if(mo<1||mo>12||d<1||d>31) return NaN;
  var dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCMonth()!==mo-1 || dt.getUTCDate()!==d) return NaN;
  return Math.floor(dt.getTime()/1000);
}

/* ---------- data access ---------- */
async function ensureTable(tid){
  if(FULL[tid]) return FULL[tid];
  try{
    var cols = await grist.docApi.fetchTable(tid);
    if(cols && cols.id){ for(var k in cols) if(!cols[k]) cols[k]=[]; FULL[tid]=cols; T[tid]=cols; return cols; }
  }catch(e){ /* fall through to an empty cache so callers never crash */ }
  FULL[tid] = { id:[] }; T[tid] = FULL[tid];
  return FULL[tid];
}
async function reloadOne(tid){ delete FULL[tid]; return ensureTable(tid); }
function invalidate(tid){ delete FULL[tid]; }
function col(tbl, name){ var t=T[tbl]; return t && t[name] ? t[name] : []; }
function rowOf(tbl, id){ var t=T[tbl]; return t ? t.id.indexOf(id) : -1; }
function patchRowLocal(tbl, id, fields){
  var t=T[tbl]; if(!t) return;
  var r=t.id.indexOf(id); if(r<0) return;
  for(var f in fields){ if(!t[f]) t[f]=[]; while(t[f].length<t.id.length) t[f].push(null); t[f][r]=fields[f]; }
}

/* ---------- cell decoders ---------- */
function refIds(cell){
  if(cell==null) return [];
  if(Array.isArray(cell)){ var out=[]; for(var i=0;i<cell.length;i++) if(typeof cell[i]==='number') out.push(cell[i]); return out; }
  if(cell.rowIds) return cell.rowIds.map(Number);
  return [];
}
function cellAttIds(cell){
  if(cell==null) return [];
  if(typeof cell==='object' && cell.rowIds) return cell.rowIds.map(Number);
  if(Array.isArray(cell)){
    var ids=[];
    for(var i=0;i<cell.length;i++){
      var v=cell[i];
      if(typeof v==='number') ids.push(v);
      else if(Array.isArray(v)) for(var j=0;j<v.length;j++) if(typeof v[j]==='number') ids.push(v[j]);
    }
    return ids.filter(function(x,k,arr){ return arr.indexOf(x)===k; });
  }
  if(typeof cell==='object' && cell.display) return cell.display.filter(function(x){ return typeof x==='number'; });
  return [];
}
/* JSON columns arrive as object, JSON string, or Grist typed wrapper ["O",{…}] / ["L",…] */
function jsonCell(v){
  if(v==null) return null;
  if(typeof v==='string'){
    var t=String(v).trim();
    if(!t || (t[0]!=='{' && t[0]!=='[')) return null;
    try{ v=JSON.parse(t); }catch(e){ return null; }
  }
  if(Array.isArray(v)){
    if(v[0]==='O') return (v[1] && typeof v[1]==='object') ? v[1] : null;
    if(v[0]==='L') return v.slice(1).map(jsonCell).filter(function(x){ return x!=null; });
    return v.map(jsonCell).filter(function(x){ return x!=null; });
  }
  return (typeof v==='object') ? v : null;
}

/* ---------- domain lookups (they only read T, no layout) ---------- */
function nameOf(tbl, id, cols){
  var t=T[tbl]; if(!t||id==null) return '';
  var i=t.id.indexOf(id); if(i<0) return '';
  for(var c=0;c<cols.length;c++) if(t[cols[c]] && t[cols[c]][i]) return t[cols[c]][i];
  return '#'+id;
}
function custName(id){ return nameOf('CUSTOMERS', id, ['Full_Name']); }
function vendName(id){ return nameOf('VENDORS', id, ['Vendor_Name','Vendor_Name_zh']); }
function cargoName(id){ return nameOf('CARGOS', id, ['Name','Name_zh']); }
function curName(id){ return nameOf('CURRENCIES', id, ['Name']); }
function curSym(id){ return nameOf('CURRENCIES', id, ['Symbol']); }
function curSymByName(name){
  var t=T['CURRENCIES']; if(!t||!name) return '';
  for(var i=0;i<t.id.length;i++) if(String(t.Name[i]).toUpperCase()===String(name).toUpperCase()) return t.Symbol[i]||'';
  return '';
}
function curRefByName(name){
  var t=T['CURRENCIES']; if(!t||!name) return null;
  for(var i=0;i<t.id.length;i++) if(String(t.Name[i]).toUpperCase()===String(name).toUpperCase()) return t.id[i];
  return null;
}
function bankName(id){
  var b=T['BANK_ACCOUNTS']; if(!b||id==null) return '';
  var i=b.id.indexOf(id); if(i<0) return '';
  if(b.Display && b.Display[i]) return b.Display[i];
  return (b.Bank_Code&&b.Bank_Code[i] ? b.Bank_Code[i]+' ' : '')+
         (b.Bank_Acc_Name&&b.Bank_Acc_Name[i] ? b.Bank_Acc_Name[i] : ('#'+id));
}

/* ---------- identity & roles ---------- */
function b64url(s){
  s=s.replace(/-/g,'+').replace(/_/g,'/');
  var b=atob(s), o='';
  for(var i=0;i<b.length;i++) o+='%'+('00'+b.charCodeAt(i).toString(16)).slice(-2);
  return decodeURIComponent(o);
}
var CAP_KEYS = ['see_ven_cost','see_cus_price','see_margin','can_edit_sales',
  'can_edit_purchase','can_edit_finance','can_edit_warehouse','can_post_sales','can_post_purchase','see_all_audit','is_admin',
  'see_cargo_cus_price','see_cargo_ven_cost','can_edit_cargo_sales','can_edit_cargo_purchase',
  'can_edit_cargo_packing','can_post_cargo'];

async function identity(){
  me.userId = null; me.email = null; me.name = null; me.source = '';
  /* 1) the plugin API may already expose the signed-in user */
  try{
    var u = (typeof grist !== 'undefined' && grist.user) ? grist.user : null;
    if(u){
      if(u.id!=null)    { me.userId = Number(u.id); }
      if(u.email)       { me.email = u.email; }
      if(u.name)        { me.name = u.name; }
      if(u.access)      { me.access = u.access; }
      if(me.userId!=null || me.email) me.source = 'grist.user';
    }
  }catch(e){}
  /* 2) token claims — accept the alternative spellings Grist has used */
  try{
    var i = await grist.docApi.getAccessToken({readOnly:true});
    var p = JSON.parse(b64url(i.token.split('.')[1]));
    me.docId = p.docId || me.docId || null;
    if(me.userId==null){ var v = (p.userId!=null?p.userId:(p.id!=null?p.id:null)); if(v!=null) me.userId = Number(v); }
    if(!me.email) me.email = p.email || p.userEmail || null;
    if(!me.name)  me.name  = p.name  || p.userName  || null;
    me.claims = Object.keys(p);
    if(!me.source && (me.userId!=null || me.email)) me.source = 'token';
  }catch(e){}
}
/* short label for the workbench header: who am I, and did we even get an identity? */
function whoLabel(){
  var who = me.userId!=null ? ('uid:'+me.userId) : (me.email || 'anon');
  if(me.email && me.userId!=null) who += ' · '+me.email;
  if(me.unlinked)  who += '  ·  NOT LINKED — send this id to your admin: uid:'+(me.userId!=null?me.userId:'?');
  if(me.inactive)  who += '  ·  INACTIVE — ask your admin to activate this account';
  try{
    if(/[?&]debug=1/.test(location.search||'')){
      who += '  [token: '+((me.claims&&me.claims.length)?me.claims.join(','):'none')+']';
    }
  }catch(e){}
  return who;
}
function may(cap){ return !!CAP[cap]; }
/* unknown user or missing Active flag → VIEWER (no capabilities) */
async function loadRole(){
  CAP_KEYS.forEach(function(k){ CAP[k]=false; });
  ROLE = '';
  try{
    var roles=await ensureTable('ROLES'), mem=await ensureTable('TEAM_MEMBERS'), rel=await ensureTable('TEAM_ROLE_MEMBERS');
    /* email first — it is the same key the ACLs use (USER_CAPS.Email) and it never needs maintaining;
       User_Id is only a fallback (and feeds AUDIT_LOG.User_Name for display) */
    var mi=-1;
    if(me.email){
      var want=String(me.email).trim().toLowerCase();
      for(var e2=0;e2<mem.id.length;e2++)
        if(String(mem.Email&&mem.Email[e2]||'').trim().toLowerCase()===want){ mi=e2; break; }
    }
    if(mi<0 && me.userId){
      for(var i=0;i<mem.id.length;i++) if(mem.User_Id[i]===me.userId){ mi=i; break; }
    }
    if(mi<0){ me.unlinked = true; ROLE='VIEWER'; return; }          // token id not in TEAM_MEMBERS
    if(mem.Active[mi]===false || mem.Active[mi]==null || mem.Active[mi]===0){ me.inactive = true; ROLE='VIEWER'; return; }
    var mine={};
    for(var j=0;j<rel.id.length;j++)
      if(rel.Member[j]===mem.id[mi] && rel.Active[j]!==false) mine[rel.Role[j]]=1;
    var names=[];
    for(var k=0;k<roles.id.length;k++){
      if(!mine[roles.id[k]]) continue;
      names.push(roles.Role[k]||'');
      for(var c=0;c<CAP_KEYS.length;c++) if(roles[CAP_KEYS[c]] && roles[CAP_KEYS[c]][k]===1) CAP[CAP_KEYS[c]]=true;
    }
    ROLE = names.join(', ') || 'VIEWER';
  }catch(e){ ROLE='VIEWER'; }
}

/* ---------- audit trail ----------
   AUDIT_LOG columns: Event_Date (data; written here), User_Id, User_Email, Role, Object_Table,
   Object_Ref, Object_Label, Action, Summary, Prev_Value, New_Value, User_Name (formula).
   Signature keeps the workbench order: (objTable, objRef, objLabel, action, summary, prev, next). */
async function audit(objTable, objRef, objLabel, action, summary, prev, next){
  try{
    await grist.docApi.applyUserActions([['AddRecord','AUDIT_LOG',null,{
      Event_Date: Math.floor(Date.now()/1000),
      User_Id: me.userId, User_Email: me.email||'', Role: ROLE,
      Object_Table: String(objTable||''), Object_Ref: (objRef==null?null:objRef),
      Object_Label: String(objLabel||''), Action: String(action||''),
      Summary: String(summary||''), Prev_Value: String(prev||''), New_Value: String(next||'')
    }]]);
  }catch(e){ /* auditing must never break the action itself */ }
}

/* ---------- change diffs for the audit summary ---------- */
/* diffText([['amount','Rp 4,000,000','Rp 4,118,000'], ['bank','BCA','Mandiri']])
   → "amount Rp 4,000,000 → Rp 4,118,000 · bank BCA → Mandiri"
   Rows whose value did not change (compared as trimmed strings) are skipped. */
function diffText(pairs){
  var out=[];
  (pairs||[]).forEach(function(p){
    var label=p[0], before=(p[1]==null?'':String(p[1])).trim(), after=(p[2]==null?'':String(p[2])).trim();
    if(before===after) return;
    out.push(label+' '+(before||'\u2014')+' \u2192 '+(after||'\u2014'));
  });
  return out.join(' \u00b7 ');
}

/* ---------- validation reasons ---------- */
/* Mirrors each table's Val_Error formula, but returns a readable list instead of one boolean,
   so "cannot post" can say WHY. Unknown tables fall back to a generic message. */
function valReasons(tblName, t, i){
  if(!t || i==null || i<0) return [];
  var out=[], st=t.Status?t.Status[i]:'';
  function has(k){ return t[k] && t[k][i]!==undefined; }
  function money(k){ return q(t[k]?t[k][i]:0); }
  function listLen(k){ return refIds(t[k]?t[k][i]:null).length; }
  function reason(){ return (t.Cancel_Reason&&t.Cancel_Reason[i])||''; }

  if(tblName==='SALES_ORDERS'){
    if(t.Duplicate_in_SO_ID && t.Duplicate_in_SO_ID[i]) out.push('SO_ID is duplicated');
    if(t.Pref2 && !q(t.Pref2[i])) out.push('sequence number (Pref2) is missing');
  } else if(tblName==='PURCHASE_ORDERS'){
    if(t.Duplicate_in_PO_ID && t.Duplicate_in_PO_ID[i]) out.push('PO_ID is duplicated');
  } else if(tblName==='CARGO_ORDERS'){
    var soId=t.Sales_Order?t.Sales_Order[i]:null;
    var so=T['SALES_ORDERS'], soRow=so?so.id.indexOf(soId):-1;
    var soSt=soRow>=0?(so.Status?so.Status[soRow]:''):'';
    if(st!=='Draft' && soSt!=='Posted') out.push('its sales order is '+(soSt||'missing')+' (post it first)');
    if(st==='Posted' && !money('Total_Colly')) out.push('no colly yet — add at least one packing row');
    if(st==='Canceled'){ if(!reason()) out.push('cancel reason missing'); }
  } else if(tblName==='INVOICES' || tblName==='CARGO_INVOICES'){
    var paid = tblName==='INVOICES' ? money('Payment_Paid_Sum') : money('Cargo_Payment_Paid_Sum');
    var alloc = tblName==='INVOICES' ? listLen('Customer_Payment_To_Invoice_List') : listLen('Customer_Payment_To_Cargo_Invoice_List');
    if(tblName==='INVOICES'){
      if(t.Duplicate_in_Invoice_ID && t.Duplicate_in_Invoice_ID[i]) out.push('invoice number is duplicated');
      var s2=T['SALES_ORDERS'], sr=s2?s2.id.indexOf(t.Sales_Order?t.Sales_Order[i]:null):-1;
      var sSt=sr>=0?(s2.Status?s2.Status[sr]:''):'';
      if(sSt!=='Posted') out.push('its sales order is '+(sSt||'missing')+' (post it first)');
    }
    if(st==='Canceled'){ if(paid>0) out.push('canceled but has payments'); if(alloc) out.push('canceled but still allocated'); if(!reason()) out.push('cancel reason missing'); }
    if(st==='Draft'){ if(paid>0.004) out.push('draft with money already received'); if(alloc) out.push('draft with allocations'); }
  } else if(tblName==='BILLS' || tblName==='CARGO_BILLS'){
    var bpaid=money('Bill_Paid_Sum'), balloc=listLen('Payout_To_Bill_List');
    if(st==='Canceled'){ if(bpaid>0) out.push('canceled but has payouts'); if(balloc) out.push('canceled but still allocated'); if(!reason()) out.push('cancel reason missing'); }
    if(st==='Draft'){ if(bpaid>0.004) out.push('draft with money already paid'); if(balloc) out.push('draft with allocations'); }
    if(tblName==='BILLS' && st==='Posted'){
      var po=T['PURCHASE_ORDERS'], pr=po?po.id.indexOf(t.Purchase_Order?t.Purchase_Order[i]:null):-1;
      if(pr>=0 && po.Status && po.Status[pr]==='Canceled') out.push('posted bill on a canceled purchase order');
    }
  } else if(tblName==='PACKINGS' || tblName==='DELIVERIES'){
    var s3=T['SALES_ORDERS'], r3=s3?s3.id.indexOf(t.Sales_Order?t.Sales_Order[i]:null):-1;
    var st3=r3>=0?(s3.Status?s3.Status[r3]:''):'';
    if(st3!=='Posted') out.push('its sales order is '+(st3||'missing')+' (post it first)');
  } else {
    if(t.Val_Error && t.Val_Error[i]) out.push('validation failed on this record');
  }
  return out;
}

/* ---------- audit timeline (per document) ---------- */
/* entries are keyed by Object_Table + Object_Ref, written by every widget via audit() */
async function auditFor(table, refId, limit){
  if(!table || refId==null) return [];
  var t = await ensureTable('AUDIT_LOG');
  var out=[];
  for(var i=0;i<t.id.length;i++){
    if(!t.Object_Table || t.Object_Table[i]!==table) continue;
    if(t.Object_Ref==null || Number(t.Object_Ref[i])!==Number(refId)) continue;
    out.push({
      id: t.id[i],
      at: t.Event_Date ? t.Event_Date[i] : null,
      by: (t.User_Name && t.User_Name[i]) || (t.User_Email && t.User_Email[i]) || '',
      role: t.Role ? t.Role[i] : '',
      action: t.Action ? t.Action[i] : '',
      summary: t.Summary ? t.Summary[i] : '',
      prev: t.Prev_Value ? t.Prev_Value[i] : '',
      next: t.New_Value ? t.New_Value[i] : ''
    });
  }
  out.sort(function(a,b){ return ((b.at||0)-(a.at||0)) || (b.id-a.id); });
  return out.slice(0, limit||50);
}
var TL_TONE={ Created:'#0f766e', Posted:'#15803d', Canceled:'#b91c1c', Deleted:'#b91c1c',
              Edited:'#b45309', Allocated:'#0369a1', 'Receipt uploaded':'#7e22ce', 'Receipt removed':'#b91c1c' };
function timelineHtml(entries, label){
  if(!entries || !entries.length) return '';
  var rows = entries.map(function(e){
    var c = TL_TONE[e.action] || '#475569';
    return '<div style="display:flex;gap:8px;align-items:baseline;padding:2px 0;border-bottom:1px dashed #f1f5f9">'+
      '<span style="flex:0 0 84px;font-family:ui-monospace,Menlo,monospace;font-size:9.5px;color:#94a3b8">'+esc(fmtDate(e.at))+'</span>'+
      '<span style="flex:0 0 96px;font-weight:800;font-size:10px;color:'+c+'">'+esc(e.action||'\u2014')+'</span>'+
      '<span style="flex:0 0 104px;font-weight:700;font-size:10px;color:#334155;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(e.role)+'">'+esc(e.by||'\u2014')+'</span>'+
      '<span style="flex:1 1 auto;font-size:10px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(e.summary)+'">'+esc(e.summary||'')+
        (e.prev||e.next ? '<span style="color:#94a3b8"> \u00b7 '+esc(e.prev||'\u2014')+' \u2192 '+esc(e.next||'\u2014')+'</span>' : '')+
      '</span>'+
    '</div>';
  }).join('');
  return '<details style="margin-top:10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff">'+
    '<summary style="cursor:pointer;padding:5px 9px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#475569">'+
      '\ud83d\udd58 '+esc(label||'History')+' ('+entries.length+')</summary>'+
    '<div style="padding:2px 9px 6px">'+rows+'</div></details>';
}
/* Mounts the timeline for one document.
   parentId = the detail container the widget already has; mode 'after' places it below that box.
   The block is created once and refreshed on every render; silent when there is nothing to show. */
async function mountTimeline(parentId, table, refId, label, mode){
  var parent = document.getElementById(parentId);
  if(!parent) return;
  var elId = 'tl_' + parentId;
  var el = document.getElementById(elId);
  var html = '';
  try{ html = timelineHtml(await auditFor(table, refId), label); }catch(e){ html=''; }
  if(!html){ if(el) el.innerHTML=''; return; }          // nothing to show → stay invisible
  if(!el){
    el = document.createElement('div');
    el.id = elId;
    if(mode==='after' && parent.insertAdjacentElement) parent.insertAdjacentElement('afterend', el);
    else parent.appendChild(el);
  }
  el.innerHTML = html;
}

/* ---------- attachments ---------- */
var ATKN=null;
function attToken(){
  if(ATKN) return Promise.resolve(ATKN);
  return grist.docApi.getAccessToken({readOnly:true}).then(function(t){ ATKN=t; return t; });
}
function attUrl(kn, aid, inline){
  return kn.baseUrl+'/attachments/'+aid+'/download?auth='+encodeURIComponent(kn.token)+(inline?'&inline=1':'');
}
function attReset(){ ATKN=null; }
function isImgExt(e){ return /^(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(String(e||'').replace(/^\./,'')); }
async function findUploaded(ageMs, name){
  ageMs = ageMs || 60000;
  var t = await grist.docApi.fetchTable('_grist_Attachments');
  var ids=t.id||[], up=t.timeUploaded||[], nm=t.fileName||[];
  var best=-1, bestNamed=-1, now=Date.now();
  for(var i=0;i<ids.length;i++){
    if(typeof up[i]==='number' && (now-up[i])<ageMs){
      if(best<0 || ids[i]>ids[best]) best=i;
      if(name && nm[i]===name && (bestNamed<0 || ids[i]>ids[bestNamed])) bestNamed=i;
    }
  }
  var pick = bestNamed>=0 ? bestNamed : best;
  return pick<0 ? null : ids[pick];
}

/* ---------- actor line (derived from AUDIT_LOG via *Created/Posted/Canceled_By) ---------- */
function actorTxt(tbl, row){
  if(!tbl || row==null || row<0) return '';
  var parts=[];
  if(tbl.Created_By  && tbl.Created_By[row])  parts.push('created '+tbl.Created_By[row]+(tbl.Created_At&&tbl.Created_At[row]?' '+fmtDate(tbl.Created_At[row]):''));
  if(tbl.Posted_By   && tbl.Posted_By[row])   parts.push('posted '+tbl.Posted_By[row]+(tbl.Posted_At&&tbl.Posted_At[row]?' '+fmtDate(tbl.Posted_At[row]):''));
  if(tbl.Canceled_By && tbl.Canceled_By[row]) parts.push('canceled '+tbl.Canceled_By[row]);
  return parts.join('  ·  ');
}
function actorHtml(tbl, row){
  var t=actorTxt(tbl,row);
  return t ? '<div class="text-[9px] mt-0.5 truncate" style="color:#94a3b8">'+esc(t)+'</div>' : '';
}

/* ---------- csv ---------- */
function csvEscape(v){ return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'; }
function downloadCsv(name, text){
  var blob=new Blob([text],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); URL.revokeObjectURL(a.href); }, 500);
}

/* ---------- printing (layout-neutral: the widget passes its own html) ---------- */
function printDoc(title, bodyHtml, subtitle, css){
  var w=window.open('','_blank');
  if(!w){ msg('popup blocked — allow popups to print','err'); return; }
  var base="*{box-sizing:border-box}html,body{margin:0;padding:0}"+
    "body{font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;color:#0f172a;background:#fff;padding:10px;font-size:10px}"+
    ".pbtn{background:#0f766e;color:#fff;border:0;border-radius:7px;padding:7px 13px;font-size:11px;font-weight:800;cursor:pointer}"+
    "h1{font-size:15px;margin:0 0 2px}.sub{font-size:9px;color:#64748b;font-weight:700;margin-bottom:8px}"+
    "table{width:100%;border-collapse:collapse;margin-bottom:9px}"+
    "th{background:#e6fffb;color:#115e59;font-size:8px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:3px 5px;border-bottom:1px solid #99f6e4}"+
    "td{padding:3px 5px;border-bottom:1px solid #eef2f7}td.r,th.r{text-align:right}td.c,th.c{text-align:center}"+
    "tfoot td{background:#f8fafc;font-weight:800;border-top:1px solid #94a3b8}"+
    ".kpi{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}"+
    ".kpi div{border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px}.kpi b{display:block;font-size:12px}"+
    "@page{size:A4 landscape;margin:8mm}"+
    "@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}";
  var head='<div class="no-print" style="margin-bottom:8px"><button class="pbtn" onclick="window.print()">Print / Save PDF</button></div>';
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+
    base+(css||'')+'</style></head><body>'+head+
    '<h1>'+esc(title)+'</h1><div class="sub">'+esc(subtitle||'')+'</div>'+bodyHtml+
    '<scr'+'ipt>window.onload=function(){setTimeout(function(){window.print();},300);};</scr'+'ipt>'+
    '</body></html>');
  w.document.close();
}

/* ---------- popup calendar (native showPicker is refused inside the Grist iframe) ---------- */
var CAL=null;
function kitVar(name, fallback){
  try{
    var v=getComputedStyle(document.documentElement).getPropertyValue(name) ||
          getComputedStyle(document.body).getPropertyValue(name);
    return (v&&v.trim()) || fallback;
  }catch(e){ return fallback; }
}
function closeCal(){
  if(CAL){ try{ CAL.remove(); }catch(e){} CAL=null; document.removeEventListener('mousedown', calOut, true); }
}
function calOut(e){ if(CAL && !CAL.contains(e.target)) closeCal(); }
function openCal(btn, target){
  closeCal();
  var acc   = kitVar('--k-accent','#0f766e');
  var soft  = kitVar('--k-accent-soft','#f0fdfa');
  var line  = kitVar('--k-line','#ccfbf1');
  var ink   = kitVar('--k-ink','#115e59');

  var cur = isoFromText(target.value);
  if(cur===null || cur===undefined || isNaN(cur)) cur = Math.floor(Date.now()/1000);
  var selDate=new Date(cur*1000), viewY=selDate.getFullYear(), viewM=selDate.getMonth();
  var box=document.createElement('div');
  box.style.cssText='position:fixed;z-index:99999;background:#fff;border:1px solid '+line+';border-radius:12px;'+
    'box-shadow:0 12px 28px rgba(15,23,42,.18);padding:10px;width:238px;font-size:12px;font-family:inherit';
  function pad(x){ return String(x).padStart(2,'0'); }
  function render(){
    var startDow=(new Date(viewY,viewM,1).getDay()+6)%7;   // Monday first
    var days=new Date(viewY,viewM+1,0).getDate();
    var nav='display:inline-flex;align-items:center;justify-content:center;height:22px;width:22px;border-radius:6px;'+
            'border:1px solid '+line+';background:'+soft+';color:'+acc+';font-weight:800;cursor:pointer';
    var h='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">'+
      '<button type="button" data-nav="-1" style="'+nav+'">‹</button>'+
      '<b style="color:'+ink+';font-size:12px">'+MON3[viewM]+' '+viewY+'</b>'+
      '<button type="button" data-nav="1" style="'+nav+'">›</button></div>'+
      '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;color:'+acc+';'+
      'font-size:8.5px;font-weight:800;letter-spacing:.04em;margin-bottom:3px">'+
      ['Mo','Tu','We','Th','Fr','Sa','Su'].map(function(x){ return '<div>'+x+'</div>'; }).join('')+'</div>'+
      '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px">';
    for(var i=0;i<startDow;i++) h+='<div></div>';
    for(var day=1;day<=days;day++){
      var isSel=(selDate.getFullYear()===viewY && selDate.getMonth()===viewM && selDate.getDate()===day);
      h+='<button type="button" data-day="'+day+'" style="padding:4px 0;border:none;border-radius:6px;cursor:pointer;'+
         'font-weight:700;font-size:11px;color:'+(isSel?'#fff':ink)+';background:'+(isSel?acc:'transparent')+'">'+day+'</button>';
    }
    h+='</div><div style="display:flex;justify-content:space-between;gap:6px;margin-top:8px">'+
      '<button type="button" data-today="1" style="flex:1;font-size:10px;font-weight:800;color:'+acc+';background:'+soft+';'+
      'border:1px solid '+line+';border-radius:6px;padding:4px 0;cursor:pointer">Today</button>'+
      '<button type="button" data-clear="1" style="flex:1;font-size:10px;font-weight:800;color:#64748b;background:#fff;'+
      'border:1px solid #e2e8f0;border-radius:6px;padding:4px 0;cursor:pointer">Clear</button></div>';
    box.innerHTML=h;
    Array.prototype.forEach.call(box.querySelectorAll('[data-nav]'), function(b){
      b.onclick=function(){
        viewM+=Number(b.getAttribute('data-nav'));
        if(viewM<0){ viewM=11; viewY--; }
        if(viewM>11){ viewM=0; viewY++; }
        render();
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-day]'), function(b){
      b.onclick=function(){
        var dd=Number(b.getAttribute('data-day')), dt=new Date(viewY,viewM,dd);
        target.value=dt.getFullYear()+'-'+pad(dt.getMonth()+1)+'-'+pad(dt.getDate());
        target.dispatchEvent(new Event('change'));
        closeCal();
      };
    });
    var tb=box.querySelector('[data-today]');
    if(tb) tb.onclick=function(){
      var d0=new Date();
      target.value=d0.getFullYear()+'-'+pad(d0.getMonth()+1)+'-'+pad(d0.getDate());
      target.dispatchEvent(new Event('change')); closeCal();
    };
    var cb=box.querySelector('[data-clear]');
    if(cb) cb.onclick=function(){ target.value=''; target.dispatchEvent(new Event('change')); closeCal(); };
  }
  render();
  document.body.appendChild(box);
  var r=btn.getBoundingClientRect();
  var left=Math.min(r.left, (window.innerWidth||900)-250);
  var top=r.bottom+4;
  box.style.left=Math.max(6,left)+'px';
  box.style.top=top+'px';
  if(top+box.offsetHeight > (window.innerHeight||600)-8) box.style.top=Math.max(6, r.top-box.offsetHeight-4)+'px';
  CAL=box;
  setTimeout(function(){ document.addEventListener('mousedown', calOut, true); }, 0);
}
/* wires every <button data-cal="inputId"> inside the current DOM */
function wireDatePickers(){
  Array.prototype.forEach.call(document.querySelectorAll('button[data-cal]'), function(b){
    var target=document.getElementById(b.getAttribute('data-cal'));
    if(!target) return;
    b.onclick=function(ev){ ev.preventDefault(); if(target.disabled) return; openCal(b, target); };
  });
}

/* ---------- export ---------- */
window.KIT = {
  version: KIT_VERSION,
  T:T, FULL:FULL, me:me, CAP:CAP, get ROLE(){ return ROLE; }, CAP_KEYS:CAP_KEYS,
  $:$, esc:esc, q:q, msg:msg, may:may, identity:identity, whoLabel:whoLabel, loadRole:loadRole,
  fmtM:fmtM, fmtq:fmtq, pct:pct,
  fmtDate:fmtDate, dateStr:dateStr, tsOf:tsOf, ym:ym, ymLabel:ymLabel,
  parseYmd:parseYmd, isoFromText:isoFromText, MON3:MON3,
  ensureTable:ensureTable, reloadOne:reloadOne, invalidate:invalidate,
  col:col, rowOf:rowOf, patchRowLocal:patchRowLocal,
  refIds:refIds, cellAttIds:cellAttIds, jsonCell:jsonCell,
  custName:custName, vendName:vendName, cargoName:cargoName,
  curName:curName, curSym:curSym, curSymByName:curSymByName, curRefByName:curRefByName, bankName:bankName,
  audit:audit, valReasons:valReasons, auditFor:auditFor, timelineHtml:timelineHtml, mountTimeline:mountTimeline, attToken:attToken, attUrl:attUrl, attReset:attReset, isImgExt:isImgExt, findUploaded:findUploaded,
  csvEscape:csvEscape, downloadCsv:downloadCsv, printDoc:printDoc, diffText:diffText,
  openCal:openCal, closeCal:closeCal, wireDatePickers:wireDatePickers, kitVar:kitVar
};

/* plain globals, so existing widget code keeps working unchanged */
window.T=T; window.FULL=FULL; window.me=me; window.CAP=CAP;
window.$=$; window.esc=esc; window.q=q; window.msg=msg; window.may=may;
window.identity=identity; window.whoLabel=whoLabel; window.loadRole=loadRole;
window.fmtM=fmtM; window.fmtq=fmtq; window.pct=pct;
window.fmtDate=fmtDate; window.dateStr=dateStr; window.tsOf=tsOf;
window.ym=ym; window.ymLabel=ymLabel; window.parseYmd=parseYmd; window.isoFromText=isoFromText;
window.MON3=MON3;
window.ensureTable=ensureTable; window.reloadOne=reloadOne; window.invalidate=invalidate;
window.col=col; window.rowOf=rowOf; window.patchRowLocal=patchRowLocal;
window.refIds=refIds; window.cellAttIds=cellAttIds; window.jsonCell=jsonCell;
window.custName=custName; window.vendName=vendName; window.cargoName=cargoName;
window.vendorName=vendName;                 // older spelling
window.curSymById=curSym; window.curNameById=curName;
window.toDateStr=dateStr;                   // older spelling
window.actorTxt=actorTxt; window.actorHtml=actorHtml;
window.curName=curName; window.curSym=curSym; window.curSymByName=curSymByName;
window.curRefByName=curRefByName; window.bankName=bankName;
window.audit=audit; window.valReasons=valReasons; window.auditFor=auditFor; window.timelineHtml=timelineHtml; window.mountTimeline=mountTimeline; window.attToken=attToken; window.attUrl=attUrl; window.attReset=attReset;
window.isImgExt=isImgExt; window.findUploaded=findUploaded;
window.downloadCsv=downloadCsv; window.csvEscape=csvEscape; window.printDoc=printDoc; window.diffText=diffText;
window.openCal=openCal; window.closeCal=closeCal; window.wireDatePickers=wireDatePickers;

/* `ROLE` is read as a variable by the widgets, so mirror it after loadRole() */
Object.defineProperty(window, 'ROLE', { get:function(){ return ROLE; }, configurable:true });

})();
