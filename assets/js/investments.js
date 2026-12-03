let portfolio = [];
let portfolioSummary = null;
let portfolioReady = false;
let portfolioFocusId = null;
let portfolioStatusFilter = 'all';
let portfolioOnlyValued = false;
let portfolioRecordIds = null;
const escapeInvestment = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let portfolioLoadVersion=0;
async function loadInvestments() {
  const version=++portfolioLoadVersion;
  try {
    const response = await fetch('api/investments.php', {cache:'no-store'});
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.error || 'โหลดพอร์ตไม่ได้');
    if(version!==portfolioLoadVersion)return;
    portfolio = data.investments; portfolioSummary = data.summary; portfolioReady = true;
    renderInvestmentPortfolio();
    if (typeof renderOverviewDetails==='function') renderOverviewDetails();
  } catch(error) { document.getElementById('portfolio-status').textContent=error.message; }
}
renderInvestmentPortfolio = function() {
  if (!portfolioReady) return;
  const filter=document.getElementById('portfolio-source').value;
  const displayed=portfolio.filter(r=>!Number(r.archived)&&(filter==='all'||r.funding_type===filter) && (!portfolioRecordIds||portfolioRecordIds.has(r.id)) && (!portfolioFocusId||r.id===portfolioFocusId) && (portfolioStatusFilter==='all'||r.status===portfolioStatusFilter) && (!portfolioOnlyValued||r.net_profit!==null));
  const s={count:displayed.length,cost:0,net:0,unvalued:0,card:{cost:0,net:0},personal:{cost:0,net:0},system:{cost:0,net:0}};
  for(const r of displayed){s.cost+=Number(r.cost);s[r.funding_type].cost+=Number(r.cost);if(r.net_profit===null){s.unvalued++;continue;}s.net+=Number(r.net_profit);s[r.funding_type].net+=Number(r.net_profit);}

  const sourceMetric=type=>{const records=displayed.filter(r=>r.funding_type===type);if(!records.length)return 'ไม่มีรายการ';const known=records.filter(r=>r.net_profit!==null).length;return formatMoney(s[type].cost)+' / '+(known?formatMoney(s[type].net)+(known<records.length?' (บางส่วน)':''):'ยังไม่ทราบ');};
  const metrics = [['รายการลงทุน',s.count+' รายการ'],['จำนวนเงินลงทุนทั้งหมด',formatMoney(s.cost)],['กำไรรวม',formatMoney(s.net)],['เงินบัตร: เงินลงทุน / กำไร',sourceMetric('card')],['เงินส่วนตัว: เงินลงทุน / กำไร',sourceMetric('personal')],['แหล่งเงินอื่น: เงินลงทุน / กำไร',sourceMetric('system')]];
  document.getElementById('portfolio-summary').innerHTML=metrics.map(([label,value],i)=>`<article class="investment-stat investment-stat-${i}"><span class="investment-stat-icon"><i class="fa-solid ${['fa-chart-line','fa-wallet','fa-coins','fa-credit-card','fa-money-bill-wave','fa-layer-group'][i]}"></i></span><span class="investment-stat-label">${label}</span><strong>${value}</strong><span class="investment-stat-hint">ดูรายการที่เกี่ยวข้อง <i class="fa-solid fa-arrow-right"></i></span></article>`).join('');
  document.getElementById('portfolio-status').textContent='กำไรจากรายการบัตร = ยอดผ่อนต่อเดือน × งวดที่เหลือ − จำนวนเงิน • ใช้ข้อมูลเดียวกับหน้าบัตร'+(s.unvalued ? ' • '+s.unvalued+' รายการเดิมยังไม่ระบุกำไร และยังไม่รวมในกำไรรวม' : '');

  const container=document.getElementById('portfolio-entries'); container.innerHTML='';
  const history=portfolio.filter(r=>Number(r.archived)&&(filter==='all'||r.funding_type===filter));
  for(const r of [...displayed,...history]) {
    if(Number(r.archived) && !container.querySelector('.investment-history-heading')){const header=document.createElement('h3');header.className='investment-history-heading';header.textContent='ประวัติ / รายการต้นทางไม่อยู่แล้ว — ไม่รวมในยอดปัจจุบัน';container.append(header);}
    const el=document.createElement('article'); el.className='portfolio-entry';
    el.dataset.investmentId=r.id;if(Number(r.archived))el.classList.add('investment-archived');
    const source=r.project_id?('เป้าหมายการเงิน'+(r.project_account?' • '+r.project_account:'')):(cards.find(c=>c.id===r.source_id)?.name || (r.funding_type==='personal'?'เงินส่วนตัว / นอกระบบ':'แหล่งเงินเดิม'));
    const profit=r.net_profit;
    const positive=profit!==null&&profit>=0;
    el.innerHTML=`<header class="investment-entry-header"><span class="investment-entry-icon"><i class="fa-solid ${r.funding_type==='card'?'fa-credit-card':'fa-money-bill-wave'}"></i></span><div><h3>${escapeInvestment(r.description)}</h3><span class="investment-source-label">${escapeInvestment(source)}</span></div><span class="investment-profit-badge ${positive?'positive':'negative'}">${profit===null?'ยังไม่ระบุ':(positive?'+':'')+formatMoney(profit)}</span></header><div class="investment-amounts"><div><span>เงินลงทุน</span><strong>${formatMoney(r.cost)}</strong></div><div><span>กำไร / ขาดทุน</span><strong class="${positive?'profit-positive':'profit-negative'}">${profit===null?'ยังไม่ระบุ':formatMoney(profit)}</strong></div></div><div class="investment-calculation">${r.calculation_mode==='card_installments'?(r.cash_profit?(r.net_profit===null?'เงินลงทุน '+formatMoney(r.cost)+' • ยังไม่ทราบกำไร':'เงินลงทุน + กำไร = เงินรวม '+formatMoney(r.effective_value)):'ยอดผ่อน '+formatMoney(r.monthly_payment)+' × '+r.remaining_installments+' งวด = '+formatMoney(r.effective_value)):'วันซื้อ '+escapeInvestment(r.purchase_date||'ยังไม่ระบุ')+(r.sale_date?' · วันขาย '+escapeInvestment(r.sale_date):'')}</div>${r.due_date?'<p class="investment-note">กำหนดชำระ / สิ้นสุด: '+escapeInvestment(r.due_date)+'</p>':''}${r.notes?'<p class="investment-note">'+escapeInvestment(r.notes)+'</p>':''}${r.source_missing?'<p class="investment-note">ข้อมูลลงทุนที่เก็บไว้ — ไม่พบรายการต้นทาง กรุณาตรวจสอบกำไรก่อนแก้ไข</p>':''}<div class="investment-entry-actions"><button class="btn btn-outline"><i class="fa-solid fa-pen"></i> แก้ไข</button><button class="btn btn-danger"><i class="fa-solid fa-trash"></i> ลบ</button></div>`;
    el.querySelectorAll('button')[0].onclick=()=>editInvestment(r.id);
    el.querySelectorAll('button')[1].onclick=()=>deleteInvestment(r.id);
    if(r.project_id){const origin=document.createElement('button');origin.className='btn btn-outline';origin.textContent='📈 ลงทุน • ดูเป้าหมายต้นทาง';origin.onclick=()=>{switchTab('goals');openProjectModal(r.project_id);};el.append(origin);el.querySelectorAll('button')[1].textContent='จัดการแท็ก';}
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
  if(!displayed.length&&!history.length) container.textContent='ไม่มีสินทรัพย์ที่ตรงกับตัวกรองนี้';
  const metricFilters=[{}, {}, {valued:true}, {source:'card'}, {source:'personal'}, {source:'system'}];
  document.querySelectorAll('#portfolio-summary article').forEach((el,i)=>{
    el.setAttribute('role','button');el.tabIndex=0;el.title='ดูรายการที่ใช้คำนวณยอดนี้';
    el.onclick=()=>showPortfolioRecords(metricFilters[i]);
    el.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();el.click();}};
  });
  renderPortfolioCharts(displayed);
  for(const id of ['overview-kpi-total-invest','stat-dashboard-invest-total']) { const el=document.getElementById(id); if(el) el.textContent=formatMoney(portfolioSummary.cost); }
  const count=document.getElementById('stat-dashboard-invest-count'); if(count) count.textContent=portfolioSummary.count+' รายการลงทุน';
  const desc=document.getElementById('overview-kpi-invest-desc'); if(desc) desc.textContent='ต้นทุนสินทรัพย์ในพอร์ต';
};
function editInvestment(id, seed={}) {
  const goalRecord=portfolio.find(r=>r.id===id);
  if(goalRecord?.project_id){switchTab('goals');openProjectModal(goalRecord.project_id);return;}
  const existing=portfolio.find(r=>r.id===id);
  if(existing?.source_missing){restoreInvestmentSource(existing);return;}
  if(existing?.calculation_mode==='card_installments'){editItem(existing.linked_item_id);return;}
  if(!id && !Object.keys(seed).length){openAddItemModal(null,'investment');return;}
  if(id&&!existing){showToast('ไม่พบรายการ กรุณาโหลดหน้าใหม่','warning');return;}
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
    payload.linked_item_id=payload.source_id===r.source_id?(r.linked_item_id || (r.id?.startsWith('legacy-') && items.some(i=>i.id===r.id.slice(7)&&i.cardId===payload.source_id)?r.id.slice(7):null)):null;
    if(id)payload.id=id;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try{const response=await fetch('api/investments.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok||!result.success)throw new Error(result.error||'บันทึกไม่ได้');
      modal.remove();portfolioFocusId=null;portfolioRecordIds=null;portfolioStatusFilter='all';portfolioOnlyValued=false;document.getElementById('portfolio-source').value='all';await loadInvestments();
    }catch(error){modal.querySelector('#investment-error').textContent=error.message;}finally{button.disabled=false;}
  };
  form.elements.description.focus();
}
async function deleteInvestment(id) {
  const linked=portfolio.find(r=>r.id===id);
  if(linked?.project_id){switchTab('goals');openProjectModal(linked.project_id);showToast('เปลี่ยนแท็กเป็นเป้าหมายเก็บเงินทั่วไปเพื่อยกเลิกการเชื่อมลงทุน','info');return;}
  if(!linked?.source_missing && linked?.calculation_mode==='card_installments'){deleteItem(linked.linked_item_id);return;}
  if(!confirm('ลบสินทรัพย์นี้จากพอร์ต? รายการหนี้บัตรเดิมจะยังอยู่'))return;
  const response=await fetch('api/investments.php',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
  if(response.ok){portfolioFocusId=null;portfolioRecordIds=null;portfolioStatusFilter='all';portfolioOnlyValued=false;await loadInvestments();}else document.getElementById('portfolio-status').textContent='ลบไม่ได้ กรุณาลองอีกครั้ง';
}
document.addEventListener('DOMContentLoaded',()=>loadInvestments());
const renderPreviousApp=renderApp;
renderApp=function() { renderPreviousApp();renderInvestmentPortfolio(); };
const renderPreviousOverview=renderOverviewDashboard;
renderOverviewDashboard=function() { renderPreviousOverview();renderInvestmentPortfolio(); };

function restoreInvestmentSource(record){
 const snapshot=record.source_snapshot;
 openAddItemModal(null,'investment');
 document.getElementById('modal-item-title').textContent='กู้รายการลงทุน — ตรวจข้อมูลก่อนบันทึก';
 const fieldMap={'item-id':'id','item-name':'name','item-amount':'amount','item-borrower':'borrower','item-due-date':'due_date','item-monthly-payment':'monthly_payment','item-remaining-installments':'remaining_installments','item-current-installment':'current_installment','item-status':'status','item-notes':'notes'};
 for(const [element,field] of Object.entries(fieldMap))document.getElementById(element).value=snapshot?.[field] ?? ({id:record.id.startsWith('legacy-')?record.id.slice(7):'',name:record.description,amount:record.cost,notes:record.notes,status:'unpaid'}[field]??'');
 const source=snapshot?.card_id||record.source_id||'cash_bank';
 const select=document.getElementById('item-card-id');select.value=[...select.options].some(o=>o.value===source)?source:'cash_bank';
 const mapped=snapshot?{cardId:snapshot.card_id,category:'investment',installmentInfo:snapshot.installment_info}:null;
 document.getElementById('item-cash-profit').value=mapped?(cashInvestmentProfit(mapped)??''):(record.net_profit??'');
 updateModalInstallmentPreview();
}
