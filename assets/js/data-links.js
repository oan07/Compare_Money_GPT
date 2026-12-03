function makeOriginAction(element, action, title='ดูข้อมูลต้นทาง') {
  if(!element)return;
  element.classList.add('source-link');element.tabIndex=0;element.setAttribute('role','button');element.title=title;
  element.onclick=event=>{if(event.target.closest('button,a,input,select') && event.target!==element)return;event.stopPropagation();action();};
  element.onkeydown=event=>{if(event.target===element&&(event.key==='Enter'||event.key===' ')){event.preventDefault();action();}};
}
function openCardOrigin(id) {
  if(!cards.some(c=>c.id===id)){showToast('ไม่พบบัตรต้นทาง อาจถูกลบไปแล้ว','warning');return;}
  switchTab('cards');document.getElementById('sidebar')?.classList.remove('mobile-open');
  openAccordionCard(id);
}
function openItemOrigin(id) {
  const item=items.find(i=>i.id===id);
  if(!item){showToast('ไม่พบรายการต้นทาง อาจถูกลบไปแล้ว','warning');return;}
  openItemRecords({card:item.cardId});editItem(id);
}
let originItemIds=null;
function openItemRecords({card='all',category='all',text='',ids=null}={}) {
  originItemIds=ids ? new Set(ids) : null;
  switchTab('breakdown');
  document.getElementById('filter-card').value=card;
  document.getElementById('filter-category').value=category;
  document.getElementById('filter-item-text').value=text;
  renderAllItemsTable();document.getElementById('sidebar')?.classList.remove('mobile-open');
  let context=document.getElementById('origin-item-context');
  if(!context){context=document.createElement('p');context.id='origin-item-context';document.getElementById('all-items-table').parentElement.before(context);}
  context.replaceChildren();
  if(ids){context.append('รายการต้นทางของยอดสรุป '+ids.length+' รายการ ');const clear=document.createElement('button');clear.className='btn btn-outline';clear.textContent='แสดงทั้งหมด';clear.onclick=()=>openItemRecords();context.append(clear);}
}
let originCashflowIds=null;
function openCashflowRecords(type='all',category='all',{ids=null,month=currentCashflowMonth}={}) {
  originCashflowIds=ids ? new Set(ids) : null;currentCashflowMonth=month;
  switchTab('cashflow');
  document.getElementById('cashflow-filter-type').value=type;
  document.getElementById('cashflow-filter-category').value=category;
  document.getElementById('cashflow-search').value='';
  renderCashflowTable();document.getElementById('sidebar')?.classList.remove('mobile-open');
}
async function openInvestmentFromItem(id) {
  await loadInvestments();
  const record=portfolio.find(r=>r.linked_item_id===id || r.id==='legacy-'+id);
  if(record){showPortfolioRecords({id:record.id});return;}
  const item=items.find(i=>i.id===id);
  if(!item){showToast('ไม่พบรายการต้นทาง','warning');return;}
  showPortfolioRecords();
  const source=cards.find(c=>c.id===item.cardId);
  editInvestment(null,{description:item.name,asset_type:'อื่น ๆ',funding_type:source ? (['credit','cash','cashcard','line'].includes(source.type)?'card':'system') : 'personal',source_id:item.cardId,linked_item_id:source?item.id:null,cost:item.amount,purchase_date:'',notes:'เชื่อมจากรายการบัตร กรุณาตรวจต้นทุนจริงและวันที่ซื้อ'});
}
function itemCategoryLink(item) {
  const e=value=>escapeHtml(String(value??''));
  return `<button type="button" class="mini-item-tag tag-${e(item.category)} source-link" data-origin-item="${e(item.id)}" data-origin-kind="${item.category==='investment'?'investment':'item'}" title="${item.category==='investment'?'เปิดสินทรัพย์ลงทุนที่เชื่อมกับรายการนี้':'ดูรายการต้นทาง'}">${getCategoryLabel(item.category)}</button>`;
}
document.addEventListener('click',event=>{
  const borrower=event.target.closest('[data-origin-borrower]');
  if(borrower){const name=borrower.dataset.originBorrower;openItemRecords({ids:items.filter(i=>i.status!=='paid'&&(i.borrower||'ไม่ระบุชื่อ').trim()===name).map(i=>i.id)});return;}
  const transaction=event.target.closest('[data-origin-transaction]');
  if(transaction&&!event.target.closest('button,a,input,select')){event.stopPropagation();editCashflowTransaction(transaction.dataset.originTransaction);return;}
  const card=event.target.closest('[data-origin-card]');
  if(card&&!event.target.closest('button,a,input,select')){event.stopPropagation();openCardOrigin(card.dataset.originCard);return;}
  const target=event.target.closest('[data-origin-item]');if(!target)return;
  event.preventDefault();event.stopPropagation();
  if(target.dataset.originKind==='investment')openInvestmentFromItem(target.dataset.originItem);
  else openItemOrigin(target.dataset.originItem);
});
document.addEventListener('keydown',event=>{const target=event.target.closest('[data-origin-item],[data-origin-transaction],[data-origin-card],[data-origin-borrower]');if(target&&(event.key==='Enter'||event.key===' ')){event.preventDefault();target.click();}});
document.addEventListener('change',event=>{if(['filter-card','filter-category'].includes(event.target.id)){originItemIds=null;document.getElementById('origin-item-context')?.replaceChildren();}},true);
document.addEventListener('change',event=>{if(['cashflow-filter-type','cashflow-filter-category','cashflow-month-input'].includes(event.target.id))originCashflowIds=null;},true);
document.addEventListener('input',event=>{if(event.target.id==='filter-item-text')originItemIds=null;},true);
function wireSummarySources() {
  const map={
    'overview-kpi-net-cash':()=>{currentCashflowMonth='all';openCashflowRecords();},
    'overview-kpi-total-debt':()=>openItemRecords({ids:items.filter(i=>i.status!=='paid'&&!isCashSource(i.cardId)).map(i=>i.id)}),
    'overview-kpi-total-invest':()=>showPortfolioRecords(),
    'overview-kpi-total-lent':()=>{switchTab('lent-tracker');},
    'stat-total-debt':()=>openItemRecords({ids:items.filter(i=>i.status!=='paid'&&!isCashSource(i.cardId)).map(i=>i.id)}),
    'stat-dashboard-invest-total':()=>showPortfolioRecords(),
    'stat-lent-debt':()=>{switchTab('lent-tracker');},
    'stat-personal-debt':()=>openItemRecords({ids:items.filter(i=>i.status!=='paid'&&!isCashSource(i.cardId)&&!['investment','lent'].includes(i.category)).map(i=>i.id)}),
    'stat-total-limit':()=>switchTab('cards'),
    'cashflow-stat-income':()=>openCashflowRecords('income'),
    'cashflow-stat-expense':()=>openCashflowRecords('expense'),
    'cashflow-stat-net':()=>openCashflowRecords(),
    'stat-projects-total-target':()=>{document.getElementById('projects-filter-status').value='all';renderProjects();document.getElementById('projects-list')?.scrollIntoView({block:'start'});},
    'stat-projects-total-saved':()=>{document.getElementById('projects-filter-status').value='all';renderProjects();},
    'stat-projects-total-remaining':()=>{document.getElementById('projects-filter-status').value='active';renderProjects();},
    'stat-projects-avg-progress':()=>{document.getElementById('projects-filter-status').value='all';renderProjects();}
  };
  for(const [id,action] of Object.entries(map)) makeOriginAction(document.getElementById(id)?.closest('.stat-card'),action);
  for(const id of ['overview-kpi-savings','cashflow-stat-savings']) makeOriginAction(document.getElementById(id),()=>openCashflowRecords('expense','all',{month:id.startsWith('overview')?'all':currentCashflowMonth,ids:transactions.filter(t=>t.type==='expense'&&['savings','invest_expense','emergency_fund'].includes(t.category)).map(t=>t.id)}));
  for(const id of ['month-summary-total-due','month-summary-personal-due','month-summary-lent-due']) {
    makeOriginAction(document.getElementById(id),()=>id.includes('lent')?switchTab('lent-tracker'):openItemRecords());
  }
}
document.addEventListener('DOMContentLoaded',wireSummarySources);
