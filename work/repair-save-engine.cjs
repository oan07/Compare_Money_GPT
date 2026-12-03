const fs=require('fs');const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
let p='assets/js/app.js',s=read(p);
s=s.replace('function saveData() {','function saveData() {');s=s.replace('  saveDataToSql(fullBundle);','  return saveDataToSql(fullBundle);');
const a=s.indexOf('async function saveDataToSql('),b=s.indexOf('window.saveDataToSql =',a);
s=s.slice(0,a)+`let sqlSavePromise=null;
let syncConflict=false;
async function saveDataToSql(dataBundle) {
  const next=dataBundle || getFullAppStateJson();
  if(appDataRevision===null && next.baseRevision!==null && next.baseRevision!==undefined)appDataRevision=Number(next.baseRevision);
  pendingSqlPayload=next;
  localStorage.setItem('cb_full_state_bundle',JSON.stringify(next));
  localStorage.setItem('cb_sql_pending','1');
  if(sqlSavePromise)return sqlSavePromise;
  isSavingToSql=true;
  sqlSavePromise=(async()=>{
    try {
      if(syncConflict){await recoverPendingSql();return false;}
      if(appDataRevision===null){await recoverPendingSql();return false;}
      while(pendingSqlPayload){
        const payload=pendingSqlPayload;pendingSqlPayload=null;
        payload.baseRevision=appDataRevision;
        localStorage.setItem('cb_full_state_bundle',JSON.stringify(payload));
        updateSyncBadgeState('syncing');
        const resp=await fetch('api/sync.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
        const res=await resp.json();
        if(!resp.ok||!res.success){if(resp.status===409)syncConflict=true;throw new Error(res.error||'บันทึกไม่สำเร็จ');}
        appDataRevision=Number(res.revision);lastDbSyncSuccessTime=new Date();if(res.source)currentDbEngine=res.source;
        if(!pendingSqlPayload){payload.baseRevision=appDataRevision;localStorage.setItem('cb_full_state_bundle',JSON.stringify(payload));}
      }
      localStorage.removeItem('cb_sql_pending');document.getElementById('sql-recovery-panel')?.remove();
      updateSyncBadgeState('synced_sqlite');showToast('บันทึกลงฐานข้อมูลสำเร็จ','success');
      if(typeof loadInvestments==='function')await loadInvestments();
      return true;
    }catch(err){updateSyncBadgeState('error');showToast('ยังบันทึกไม่สำเร็จ: '+err.message,'error');if(syncConflict)await recoverPendingSql();return false;}
    finally{isSavingToSql=false;sqlSavePromise=null;}
  })();
  return sqlSavePromise;
}
async function recoverPendingSql(){
  try{
    const response=await fetch('api/sync.php',{cache:'no-store'});const remote=await response.json();if(!response.ok||!remote.success)throw new Error('โหลดข้อมูลล่าสุดไม่ได้');
    const local=JSON.parse(localStorage.getItem('cb_full_state_bundle')||'null');
    if(!local)return false;
    if(!isSavingToSql && local.baseRevision!==null && local.baseRevision!==undefined && Number(local.baseRevision)===Number(remote.revision)){
      appDataRevision=Number(remote.revision);syncConflict=false;return await saveDataToSql(local);
    }
    syncConflict=true;
    let panel=document.getElementById('sql-recovery-panel');if(!panel){panel=document.createElement('section');panel.id='sql-recovery-panel';panel.className='sql-recovery-panel';document.querySelector('.topbar').after(panel);}
    const fields=['cards','items','transactions','projects','keepNotes'];
    const counts=fields.map((key,i)=>{const before=new Map((remote[key]||[]).map(r=>[r.id,r]));const current=new Map((local[key]||[]).map(r=>[r.id,r]));const added=[...current.keys()].filter(id=>!before.has(id)).length;const removed=[...before.keys()].filter(id=>!current.has(id)).length;return ['บัตร','รายการบัตร','รายรับรายจ่าย','เป้าหมาย','โน้ต'][i]+': ในเครื่อง '+current.size+' / ฐานข้อมูล '+before.size+' (เพิ่ม '+added+', ขาด '+removed+')';});
    panel.innerHTML='<h3>ข้อมูลยังไม่บันทึก — ต้องตรวจสอบก่อนซิงค์</h3><p>เก็บข้อมูลในเครื่องไว้แล้ว ข้อมูลฐานข้อมูลอาจเปลี่ยนจากอีกหน้า เลือกดาวน์โหลดสำเนาก่อนตัดสินใจ</p><pre></pre><div><button class="btn btn-outline" data-recover="download">ดาวน์โหลดข้อมูลค้าง</button><button class="btn btn-outline" data-recover="server">เปิดข้อมูลฐานข้อมูลล่าสุด</button><button class="btn btn-primary" data-recover="local">ใช้ข้อมูลในเครื่องแทนฐานข้อมูล</button></div><p role="status" class="recovery-result"></p>';
    panel.querySelector('pre').textContent=counts.join('\\n');
    panel.querySelector('[data-recover="download"]').onclick=()=>{const blob=new Blob([JSON.stringify(local,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='compare-money-unsaved.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
    panel.querySelector('[data-recover="server"]').onclick=async()=>{
      localStorage.setItem('cb_recovery_backup',JSON.stringify(local));localStorage.removeItem('cb_sql_pending');pendingSqlPayload=null;syncConflict=false;appDataRevision=null;
      if(await loadDataFromSqlite())panel.remove();else{localStorage.setItem('cb_sql_pending','1');panel.querySelector('.recovery-result').textContent='ยังโหลดไม่ได้ สำเนาข้อมูลยังเก็บไว้';}
    };
    panel.querySelector('[data-recover="local"]').onclick=async()=>{
      if(!confirm('ใช้ข้อมูลในเครื่องแทนข้อมูลล่าสุดของฐานข้อมูล? รายการที่ไม่มีในเครื่องจะถูกนำออกจากข้อมูลปัจจุบัน กรุณาดาวน์โหลดสำเนาและตรวจยอดก่อน'))return;
      localStorage.setItem('cb_recovery_backup',JSON.stringify(local));appDataRevision=Number(remote.revision);syncConflict=false;const payload={...local,baseRevision:appDataRevision};
      const ok=await saveDataToSql(payload);if(ok){panel.remove();await loadDataFromSqlite();}else panel.querySelector('.recovery-result').textContent='ยังบันทึกไม่ได้ สำเนาข้อมูลยังอยู่';
    };
    return false;
  }catch(e){updateSyncBadgeState('error');showToast('ข้อมูลค้างยังอยู่ในเครื่อง: '+e.message,'warning');return false;}
}
`+s.slice(b);
s=s.replace("  if (isSavingToSql || localStorage.getItem('cb_sql_pending')) {\n    updateSyncBadgeState(isSavingToSql ? 'syncing' : 'error');\n    return false;\n  }","  if(isSavingToSql)return false;\n  if(localStorage.getItem('cb_sql_pending'))return await recoverPendingSql();");
// Give every finance form provisional feedback; final success comes only from SQL response.
s=s.replace(/showToast\(([^\n]*?), 'success'\);/g,(match,args)=>{if(/เพิ่ม|อัปเดต|บันทึก|ลบ|โปรเจกต์|เป้าหมาย|โน้ต|นำเข้า/.test(args)&&!args.includes('ลงฐานข้อมูล'))return "showToast('เก็บการเปลี่ยนแปลงในเครื่องแล้ว กำลังบันทึกฐานข้อมูล', 'info');";return match;});
s=s.replace("document.getElementById('item-cash-profit').value='0';","document.getElementById('item-cash-profit').value='';");
s=s.replace("document.getElementById('item-cash-profit').value=cashInvestmentProfit(item) ?? getItemInstallmentDiff(item).diff;","document.getElementById('item-cash-profit').value=cashInvestmentProfit(item) ?? ''; ");
s=s.replace("ถ้ายังไม่ทราบ ใส่ 0","ถ้ายังไม่ทราบ เว้นว่างได้");s=s.replace("document.getElementById('item-cash-profit').required=cash;","document.getElementById('item-cash-profit').required=false;");
s=s.replace("document.getElementById('item-cash-total').textContent='เงินลงทุน '","document.getElementById('item-cash-total').textContent=document.getElementById('item-cash-profit').value===''?'เงินลงทุน '+formatMoney(capital)+' • ยังไม่ทราบกำไร': 'เงินลงทุน '");
s=s.replace("Number(document.getElementById('item-cash-profit').value);","(document.getElementById('item-cash-profit').value===''?'ยังไม่ทราบ':Number(document.getElementById('item-cash-profit').value));");
s=s.replace('    if (itemId) {\n      // Edit','    if (itemId && items.some(it=>it.id===itemId)) {\n      // Edit');s=s.replace("id: 'item-' + Date.now(),","id: itemId || ('item-' + Date.now()),");
fs.writeFileSync(p,s);
p='views/app.html';s=read(p).replace('step="0.01" value="0"><small>','step="0.01" placeholder="เว้นว่างถ้ายังไม่ทราบ"><small>');fs.writeFileSync(p,s);
p='api/investment-math.php';s=read(p).replace("        $r['due_date']=$linked['due_date'];",`        if ($r['cash_profit'] && preg_match('/^เงินลงทุน: [0-9.]+ \\| กำไร: ยังไม่ทราบ$/u',$linked['installment_info'] ?? '')) {
            $r['net_profit']=null;$r['gross_profit']=null;$r['effective_value']=null;
        }
        $r['due_date']=$linked['due_date'];`);fs.writeFileSync(p,s);
