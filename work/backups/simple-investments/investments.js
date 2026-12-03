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
  const metrics = [['รายการลงทุน',s.count+' รายการ'],['ต้นทุนรวม',formatMoney(s.cost)],['มูลค่าปัจจุบัน / ยอดขายรวม',formatMoney(s.value)],['กำไร/ขาดทุนก่อนค่าใช้จ่าย',formatMoney(s.gross)],['กำไร/ขาดทุนสุทธิรวม',formatMoney(s.net)],['Realized (ขายแล้ว)',formatMoney(s.realized)],['Unrealized (ยังถืออยู่)',formatMoney(s.unrealized)],['เงินบัตร: ต้นทุน / กำไรสุทธิ',formatMoney(s.card.cost)+' / '+formatMoney(s.card.net)],['เงินส่วนตัว: ต้นทุน / กำไรสุทธิ',formatMoney(s.personal.cost)+' / '+formatMoney(s.personal.net)],['แหล่งเงินอื่น: ต้นทุน / กำไรสุทธิ',formatMoney(s.system.cost)+' / '+formatMoney(s.system.net)]];
  document.getElementById('portfolio-summary').innerHTML=metrics.map(([label,value])=>`<article>${label}<strong>${value}</strong></article>`).join('');
  document.getElementById('portfolio-status').textContent=s.unvalued ? `${s.unvalued} รายการยังไม่ระบุมูลค่า จึงยังไม่รวมในมูลค่าและกำไร/ขาดทุน กรุณาแก้ไขข้อมูลเดิม` : 'กำไรสุทธิ = มูลค่าหรือยอดขาย − ต้นทุน − ค่าใช้จ่าย';
  const filter=document.getElementById('portfolio-source').value;
  const container=document.getElementById('portfolio-entries'); container.innerHTML='';
  const displayed=portfolio.filter(r=>(filter==='all'||r.funding_type===filter) && (!portfolioRecordIds||portfolioRecordIds.has(r.id)) && (!portfolioFocusId||r.id===portfolioFocusId) && (portfolioStatusFilter==='all'||r.status===portfolioStatusFilter) && (!portfolioOnlyValued||r.net_profit!==null));
  for(const r of displayed) {
    const el=document.createElement('article'); el.className='portfolio-entry';
    el.dataset.investmentId=r.id;
    const source=cards.find(c=>c.id===r.source_id)?.name || (r.funding_type==='personal'?'เงินส่วนตัว / นอกระบบ':'แหล่งเงินเดิม');
    el.innerHTML=`<h3>${escapeInvestment(r.description)}</h3><p>${escapeInvestment(r.asset_type)} · ${escapeInvestment(source)} · ${r.status==='sold'?'ขายแล้ว (Realized)':'ถืออยู่ (Unrealized)'}</p><p>ต้นทุน ${formatMoney(r.cost)} · มูลค่า/ยอดขาย ${r.effective_value===null?'ยังไม่ระบุ':formatMoney(r.effective_value)}</p><p>ค่าใช้จ่าย ${formatMoney(r.total_fees)} (จากยอดผ่อน ${formatMoney(r.linked_fees)}) · กำไรสุทธิ ${r.net_profit===null?'รอระบุมูลค่า':formatMoney(r.net_profit)}</p><p>ซื้อ ${escapeInvestment(r.purchase_date || 'ยังไม่ระบุ')} ${r.sale_date?'· ขาย '+escapeInvestment(r.sale_date):''}</p><p>${escapeInvestment(r.notes)}</p><div style="display:flex;gap:8px"><button class="btn btn-outline">แก้ไข</button><button class="btn btn-danger">ลบ</button></div>`;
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
  const metricFilters=[{}, {}, {valued:true}, {valued:true}, {valued:true}, {status:'sold',valued:true}, {status:'holding',valued:true}, {source:'card'}, {source:'personal'}, {source:'system'}];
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
  const r=portfolio.find(r=>r.id===id) || {funding_type:'personal',status:'holding',purchase_date:new Date().toLocaleDateString('en-CA'),interest_fees:0,...seed};
  document.getElementById('investment-editor')?.remove();
  const modal=document.createElement('div'); modal.id='investment-editor'; modal.className='modal open';
  const input=(name,label,type='text',required=false)=>`<label>${label}<input name="${name}" class="form-input" type="${type}" ${required?'required':''} ${type==='number'?'min="0" step="0.01"':''} value="${escapeInvestment(r[name]??'')}"></label>`;
  modal.innerHTML=`<div class="modal-dialog"><div class="modal-header"><h3>${id?'แก้ไข':'เพิ่ม'}การลงทุน</h3><button type="button" aria-label="ปิด">×</button></div><form><div class="modal-body investment-fields">${input('asset_type','ประเภทสินทรัพย์ เช่น ทอง หุ้น', 'text',true)}${input('description','รายละเอียด','text',true)}<label>ประเภทแหล่งเงิน<select name="funding_type" class="form-select"><option value="personal">เงินส่วนตัว / เงินนอกระบบ</option><option value="card">เงินบัตรเครดิต</option><option value="system">แหล่งเงินอื่นในระบบ</option></select></label><label>บัตร / แหล่งเงิน<select name="source_id" class="form-select"><option value="">เลือกแหล่งเงิน</option>${cards.map(c=>`<option value="${escapeInvestment(c.id)}">${escapeInvestment(c.name)}</option>`).join('')}</select></label><label>เชื่อมรายการบัตร<select name="linked_item_id" class="form-select"><option value="">ไม่มีรายการเชื่อมโยง</option></select></label><label><span><input name="linked_costs_enabled" type="checkbox" value="1"> หักส่วนต่างยอดผ่อนเป็นค่าใช้จ่ายบัตร</span><small>เลือกเมื่อยอดผ่อนเป็นเงินที่ชำระให้บัตร ไม่ใช่เงินคืนหรือผลตอบแทนจากผู้ยืม</small></label>${input('cost','ต้นทุนลงทุน','number',true)}${input('current_value','มูลค่าปัจจุบัน (เว้นว่างถ้ายังไม่ทราบ)','number')}${input('sale_value','ยอดขาย','number')}${input('purchase_date','วันที่ซื้อ','date',true)}${input('sale_date','วันที่ขาย','date')}<label>สถานะ<select name="status" class="form-select"><option value="holding">ยังถืออยู่</option><option value="sold">ขายแล้ว</option></select></label>${input('interest_fees','ค่าธรรมเนียม / ดอกเบี้ยเพิ่มเติม (ไม่รวมยอดผ่อนที่คำนวณให้)','number')}<label>หมายเหตุ<textarea name="notes" class="form-input">${escapeInvestment(r.notes)}</textarea></label></div><p class="modal-body" role="alert" id="investment-error"></p><div class="modal-footer"><button type="submit" class="btn btn-primary">บันทึก</button><button type="button" class="btn btn-secondary">ยกเลิก</button></div></form></div>`;
  document.body.append(modal);
  const form=modal.querySelector('form');
  for(const name of ['funding_type','source_id','status']) form.elements[name].value=r[name]??'';
  form.elements.linked_costs_enabled.checked=Number(r.linked_costs_enabled)===1;
  const updateLinks=()=>{const source=form.elements.source_id.value;form.elements.linked_item_id.innerHTML='<option value="">ไม่มีรายการเชื่อมโยง</option>'+items.filter(i=>i.cardId===source).map(i=>`<option value="${escapeInvestment(i.id)}">${escapeInvestment(i.name)}</option>`).join('');};
  updateLinks(); form.elements.linked_item_id.value=r.linked_item_id??'';
  form.elements.source_id.onchange=updateLinks;
  const updateState=()=>{
    const sold=form.elements.status.value==='sold';
    form.elements.sale_value.required=sold;form.elements.sale_date.required=sold;
    form.elements.current_value.disabled=sold;
    form.elements.sale_value.disabled=!sold;form.elements.sale_date.disabled=!sold;
    form.elements.source_id.disabled=form.elements.funding_type.value==='personal';
    form.elements.linked_item_id.disabled=form.elements.funding_type.value==='personal';
  };
  form.elements.status.onchange=updateState; form.elements.funding_type.onchange=updateState;updateState();
  for(const button of modal.querySelectorAll('button[type="button"]')) button.onclick=()=>modal.remove();
  form.onsubmit=async event=>{
    event.preventDefault();const payload=Object.fromEntries(new FormData(form));if(id)payload.id=id;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try {
      const response=await fetch('api/investments.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok||!result.success)throw new Error(result.error||'บันทึกไม่ได้');
      modal.remove();await loadInvestments();
    } catch(error) { modal.querySelector('#investment-error').textContent=error.message; } finally {button.disabled=false;}
  };
  form.elements.asset_type.focus();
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
