function renderOverviewQuick(){
 const profit=document.getElementById('overview-quick-profit');
 if(profit && portfolioSummary){profit.textContent=formatMoney(portfolioSummary.net);profit.style.color=portfolioSummary.net<0?'#e11d48':'#059669';document.getElementById('overview-quick-profit-note').textContent=portfolioSummary.unvalued?portfolioSummary.unvalued+' รายการยังไม่ระบุกำไร':'จากรายการลงทุนทั้งหมด';}
 const box=document.getElementById('overview-todo-preview');if(!box)return;
 const tasks=(typeof todoTasks!=='undefined'?todoTasks:[]).filter(t=>!Number(t.completed)).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'));
 document.getElementById('overview-todo-count').textContent=tasks.length+' งาน';
 box.innerHTML=tasks.slice(0,3).map(t=>`<button class="overview-quick-task" data-quick-task="${todoEscape(t.id)}"><span class="overview-task-dot ${t.board_status==='doing'?'doing':''}"></span><span><strong>${todoEscape(t.title)}</strong><small>${t.due_date?'ครบกำหนด '+todoEscape(t.due_date):'ไม่กำหนดวัน'} · ${t.board_status==='doing'?'กำลังทำ':'ต้องทำ'}</small></span><i class="fa-solid fa-arrow-right"></i></button>`).join('')||'<p class="overview-quick-empty">ไม่มีงานค้าง 🎉</p>';
 box.querySelectorAll('[data-quick-task]').forEach(button=>button.onclick=()=>{switchTab('todo');document.getElementById('todo-filter').value='all';document.getElementById('todo-search').value='';renderTodos();editTodo(button.dataset.quickTask);document.getElementById('todo-form').scrollIntoView({behavior:'smooth',block:'start'});});
}
document.addEventListener('DOMContentLoaded',()=>{
 const overview=document.getElementById('tab-overview');
 const stats=overview.querySelector('.stats-grid');stats.classList.add('overview-main-stats');
 const card=document.createElement('div');card.className='stat-card overview-profit-card';card.innerHTML='<div class="stat-icon success"><i class="fa-solid fa-coins"></i></div><div class="stat-info"><span class="stat-label">กำไรลงทุนรวม</span><h2 class="stat-value" id="overview-quick-profit">—</h2><span class="stat-desc" id="overview-quick-profit-note">กำลังโหลดข้อมูล</span></div>';stats.append(card);makeOriginAction(card,()=>showPortfolioRecords());
 const widget=document.createElement('article');widget.className='overview-widget-card overview-todo-widget';widget.innerHTML='<div class="overview-widget-header"><div><h3><i class="fa-solid fa-list-check"></i> งานที่ต้องทำ <span class="badge" id="overview-todo-count">0 งาน</span></h3><p>งานใกล้ครบกำหนด และงานที่กำลังทำ</p></div><button class="btn btn-outline" onclick="switchTab(\'todo\')">เปิดบอร์ด <i class="fa-solid fa-arrow-right"></i></button></div><div id="overview-todo-preview"></div>';
 const quickGrid=overview.querySelector('.dashboard-grid');
 if(quickGrid){stats.after(quickGrid);quickGrid.classList.add('overview-priority-grid');quickGrid.prepend(widget);}
 else stats.after(widget);
 const details=document.getElementById('overview-details');stats.after(details);
 const progress=document.createElement('section');progress.className='od-section';progress.innerHTML='<div class="od-heading"><div><span>ความคืบหน้า</span><h2>เป้าหมายและงานที่ต้องทำ</h2><p>กดบนกราฟเพื่อเปิดรายการต้นทาง</p></div></div><div class="od-grid"><article class="od-card"><h3>เป้าหมายการเงิน</h3><p>เงินที่สะสมแล้ว เทียบกับยอดเป้าหมาย</p><div class="od-chart"><canvas id="od-goals"></canvas><div class="od-empty" id="od-empty-goals">ยังไม่มีเป้าหมาย</div></div></article><article class="od-card"><h3>ความคืบหน้างาน</h3><p>จำนวนงานแยกตามสถานะ</p><div class="od-chart"><canvas id="od-tasks"></canvas><div class="od-empty" id="od-empty-tasks">ยังไม่มีงาน</div></div></article></div>';details.append(progress);
 const extra=document.createElement('div');extra.className='od-grid overview-extra-graphs';extra.innerHTML='<article class="od-card"><h3>กำไร / ขาดทุนแต่ละรายการ</h3><p>สีเขียวคือกำไร สีแดงคือขาดทุน • ไม่นับรายการที่ยังไม่ระบุกำไร</p><div class="od-chart"><canvas id="od-profit" role="img" aria-label="กำไรขาดทุนลงทุน"></canvas><div class="od-empty" id="od-empty-profit">ยังไม่มีข้อมูลกำไร</div></div></article><article class="od-card"><h3>ยอดรอรับคืนแยกตามคน</h3><p>ยอดเงินต้นที่ยังค้าง กดกราฟเพื่อดูรายการ</p><div class="od-chart"><canvas id="od-receivables" role="img" aria-label="ยอดรอรับคืน"></canvas><div class="od-empty" id="od-empty-receivables">ไม่มีรายการค้าง</div></div></article>';document.getElementById('od-invest').append(extra);
 details.querySelectorAll('.od-table-card').forEach(table=>{const fold=document.createElement('details');fold.className='overview-table-fold';const summary=document.createElement('summary');summary.textContent=table.querySelector('h3')?.textContent+' · กดเพื่อดูรายละเอียด';table.before(fold);fold.append(summary,table);});
 const previous=renderOverviewDashboard;renderOverviewDashboard=function(){previous();renderOverviewQuick();};
 const previousPortfolio=renderInvestmentPortfolio;renderInvestmentPortfolio=function(){previousPortfolio();renderOverviewQuick();};
 const previousTodos=renderTodos;renderTodos=function(){previousTodos();renderOverviewQuick();renderOverviewDetails();};
 renderOverviewQuick();
});
