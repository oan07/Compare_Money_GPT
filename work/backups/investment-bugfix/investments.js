let portfolio = [];
let portfolioSummary = null;
let portfolioReady = false;
let portfolioFocusId = null;
let portfolioStatusFilter = 'all';
let portfolioOnlyValued = false;
let portfolioRecordIds = null;
const escapeInvestment = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function loadInvestments() {
  try {
    const response = await fetch('api/investments.php', {cache:'no-store'});
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || 'โหลดพอร์ตไม่ได้');
    portfolio = data.investments; portfolioSummary = data.summary; portfolioReady = true;
    renderInvestmentPortfolio();
    if (typeof renderOverviewDetails==='function') renderOverviewDetails();
  } catch(error) { document.getElementById('portfolio-status').textContent=error.message; }
}
renderInvestmentPortfolio = function() {
  if (!portfolioReady) return;
  const s = portfolioSummary;
  const metrics = [['รายการลงทุน',s.count+' รายการ'],['จำนวนเงินลงทุนทั้งหมด',formatMoney(s.cost)],['กำไรรวม',formatMoney(s.net)],['เงินบัตร: เงินลงทุน / กำไร',formatMoney(s.card.cost)+' / '+formatMoney(s.card.net)],['เงินส่วนตัว: เงินลงทุน / กำไร',formatMoney(s.personal.cost)+' / '+formatMoney(s.personal.net)],['แหล่งเงินอื่น: เงินลงทุน / กำไร',formatMoney(s.system.cost)+' / '+formatMoney(s.system.net)]];
  document.getElementById('portfolio-summary').innerHTML=metrics.map(([label,value])=>`<article>${label}<strong>${value}</strong></article>`).join('');
  document.getElementById('portfolio-status').textContent='กรอกกำไรที่ได้รับโดยตรง ถ้าขาดทุนให้ใส่จำนวนติดลบ เช่น -500 • วันขายเว้นว่างได้'+(s.unvalued ? ' • '+s.unvalued+' รายการเดิมยังไม่ระบุกำไร และยังไม่รวมในกำไรรวม' : '');
  const filter=document.getElementById('portfolio-source').value;
  const container=document.getElementById('portfolio-entries'); container.innerHTML='';
  const displayed=portfolio.filter(r=>(filter==='all'||r.funding_type===filter) && (!portfolioRecordIds||portfolioRecordIds.has(r.id)) && (!portfolioFocusId||r.id===portfolioFocusId) && (portfolioStatusFilter==='all'||r.status===portfolioStatusFilter) && (!portfolioOnlyValued||r.net_profit!==null));
  for(const r of displayed) {
    const el=document.createElement('article'); el.className='portfolio-entry';
    el.dataset.investmentId=r.id;
    const source=cards.find(c=>c.id===r.source_id)?.name || (r.funding_type==='personal'?'เงินส่วนตัว / นอกระบบ':'แหล่งเงินเดิม');
    el.innerHTML=`<h3>${escapeInvestment(r.description)}</h3><p>แหล่งเงินลงทุน: ${escapeInvestment(source)}</p><p>จำนวนเงินลงทุนทั้งหมด: ${formatMoney(r.cost)}</p><p>กำไร: ${r.net_profit===null?'ยังไม่ระบุ':formatMoney(r.net_profit)}</p><p>วันซื้อ: ${escapeInvestment(r.purchase_date || 'ยังไม่ระบุ')} · วันขาย: ${escapeInvestment(r.sale_date || 'ยังไม่ขาย')}</p><p>หมายเหตุ: ${escapeInvestment(r.notes || '—')}</p><div style="display:flex;gap:8px"><button class="btn btn-outline">แก้ไข</button><button class="btn btn-danger">ลบ</button></div>`;
    el.querySelectorAll('button')[0].onclick=()=>editInvestment(r.id);
    el.querySelectorAll('button')[1].onclick=()=>deleteInvestment(r.id);
    const links=document.createElement('div');links.className='portfolio-origin-links';
    const linkedId=r.linked_item_id || (r.id.startsWith('legacy-') && items.some(i=>i.id===r.id.slice(7)) ? r.id.slice(7) : null);
    if(linkedId) {
      const button=document.createElement('button');button.className='btn btn-outline';button.textContent='ดูรายการบัตรต้นทาง';
      button.onclick=()=>openItemOrigin(linkedId);links.append(button);
    }
    if(r.source_id && cards.some(c=>c.id===r.source_id)) {
      const button=document.createElement('button');button.className='btn btn-outline';button.textContent='ดูบัตร / แหล่งเงิน';
      button.onclick=()=>openCardOrigin(r.source_id);links.append(button);
    }
    el.append(links);
    container.append(el);
  }
  if(!displayed.length) container.textContent='ไม่มีสินทรัพย์ที่ตรงกับตัวกรองนี้';
  const metricFilters=[{}, {}, {valued:true}, {source:'card'}, {source:'personal'}, {source:'system'}];
  document.querySelectorAll('#portfolio-summary article').forEach((el,i)=>{
    el.setAttribute('role','button');el.tabIndex=0;el.title='ดูรายการที่ใช้คำนวณยอดนี้';
    el.onclick=()=>showPortfolioRecords(metricFilters[i]);
    el.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();el.click();}};
  });
  renderPortfolioCharts(displayed);
  for(const id of ['overview-kpi-total-invest','stat-dashboard-invest-total']) { const el=document.getElementById(id); if(el) el.textContent=formatMoney(s.cost); }
  const count=document.getElementById('stat-dashboard-invest-count'); if(count) count.textContent=s.count+' รายการสินทรัพย์';
  const desc=document.getElementById('overview-kpi-invest-desc'); if(desc) desc.textContent='ต้นทุนสินทรัพย์ในพอร์ต';
};
function editInvestment(id, seed={}) {
  const existing=portfolio.find(r=>r.id===id);
  const r=existing || {funding_type:'personal',purchase_date:new Date().toLocaleDateString('en-CA'),...seed};
  document.getElementById('investment-editor')?.remove();
  const modal=document.createElement('div');modal.id='investment-editor';modal.className='modal open';
  const input=(name,label,type='text',value=r[name]??'',required=false)=>`<label>${label}<input name="${name}" class="form-input" type="${type}" ${required?'required':''} ${type==='number'?'step="0.01"':''} value="${escapeInvestment(value)}"></label>`;
  const cashTypes=['cashcard','cash','line'];
  const sources=cards.map(c=>`<option value="${escapeInvestment(c.id)}">${escapeInvestment(c.name)} — ${cashTypes.includes(c.type)?'บัตรกดเงินสด':c.type==='credit'?'บัตรเครดิต':'แหล่งเงินในระบบ'}</option>`).join('');
  modal.innerHTML=`<div class="modal-dialog"><div class="modal-header"><h3>${id?'แก้ไข':'เพิ่ม'}การลงทุน</h3><button type="button" aria-label="ปิด">×</button></div><form><div class="modal-body investment-fields">${input('description','ชื่อการลงทุน','text',r.description??'',true)}<label>แหล่งเงินลงทุน<select name="source" class="form-select" required><option value="personal">เงินส่วนตัว / เงินนอกระบบ</option>${sources}</select></label>${input('cost','จำนวนเงินลงทุนทั้งหมด','number',r.cost??'',true)}${input('profit','กำไร (ขาดทุนใส่ติดลบ)','number',r.net_profit??'',true)}${input('purchase_date','วันซื้อ','date',r.purchase_date??'',true)}${input('sale_date','วันขาย (เว้นว่างถ้ายังไม่ขาย)','date')}<label>หมายเหตุ<textarea name="notes" class="form-input">${escapeInvestment(r.notes)}</textarea></label></div><p class="modal-body" role="alert" id="investment-error"></p><div class="modal-footer"><button type="submit" class="btn btn-primary">บันทึก</button><button type="button" class="btn btn-secondary">ยกเลิก</button></div></form></div>`;
  document.body.append(modal);const form=modal.querySelector('form');
  form.elements.source.value=r.source_id || 'personal';form.elements.cost.min='0';
  for(const button of modal.querySelectorAll('button[type="button"]'))button.onclick=()=>modal.remove();
  form.onsubmit=async event=>{
    event.preventDefault();const payload=Object.fromEntries(new FormData(form));
    const source=cards.find(c=>c.id===payload.source);
    payload.funding_type=source?(['credit',...cashTypes].includes(source.type)?'card':'system'):'personal';
    payload.source_id=source?.id??null;payload.status=payload.sale_date?'sold':'holding';
    payload.asset_type=r.asset_type||'การลงทุน';
    payload.linked_item_id=payload.source_id===r.source_id?r.linked_item_id:null;
    if(id)payload.id=id;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try{const response=await fetch('api/investments.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok||!result.success)throw new Error(result.error||'บันทึกไม่ได้');
      modal.remove();await loadInvestments();
    }catch(error){modal.querySelector('#investment-error').textContent=error.message;}finally{button.disabled=false;}
  };
  form.elements.description.focus();
}
async function deleteInvestment(id) {
  if(!confirm('ลบสินทรัพย์นี้จากพอร์ต? รายการหนี้บัตรเดิมจะยังอยู่'))return;
  const response=await fetch('api/investments.php',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
  if(response.ok)await loadInvestments();else document.getElementById('portfolio-status').textContent='ลบไม่ได้ กรุณาลองอีกครั้ง';
}
document.addEventListener('DOMContentLoaded',()=>loadInvestments());
const renderPreviousApp=renderApp;
renderApp=function() { renderPreviousApp();renderInvestmentPortfolio(); };
const renderPreviousOverview=renderOverviewDashboard;
renderOverviewDashboard=function() { renderPreviousOverview();renderInvestmentPortfolio(); };
