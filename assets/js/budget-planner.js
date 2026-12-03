function monthlyGoal(row, month) {
 if(!(Number(row.target)>0)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.targetMonth||''))return null;
 const [year,m]=month.split('-').map(Number),[endYear,endMonth]=row.targetMonth.split('-').map(Number);
 const months=Math.max(1,(endYear-year)*12+endMonth-m+1);
 const left=Math.max(0,Math.round((Number(row.target)-Number(row.saved||0))*100));
 return {months,remaining:left/100,monthly:Math.ceil(left/months)/100,overdue:row.targetMonth<month};
}
function calculateBudget(income, rows) {
 let remaining=Math.max(0,Math.round(Number(income)*100));
 const ranks={high:0,normal:1,low:2};
 return rows.map((r,index)=>({...r,index})).sort((a,b)=>ranks[a.priority]-ranks[b.priority]||a.index-b.index).map(r=>{
  const wanted=Math.max(0,Math.round(Number(r.amount)*100)),allocated=Math.min(remaining,wanted);remaining-=allocated;
  return {...r,allocated:allocated/100,shortfall:(wanted-allocated)/100};
 });
}
function budgetGoalRows(goals, month, savedRows) {
 const active=goals.filter(p=>p.status!=='completed'&&Number(p.currentAmount||0)<Number(p.targetAmount||0));
 const manual=savedRows.filter(r=>!r.projectId&&!active.some(p=>p.name===r.name));
 return [...manual,...active.map(p=>{
  const previous=savedRows.find(r=>r.projectId===p.id||r.name===p.name);
  const row={projectId:p.id,name:p.name,target:Number(p.targetAmount||0),saved:Number(p.currentAmount||0),targetMonth:(p.targetDate||'').slice(0,7),priority:previous?.priority||'normal',amount:0};
  const goal=monthlyGoal(row,month);
  row.amount=Math.min(Math.max(0,row.target-row.saved),Number(p.monthlyPlan)>0?Number(p.monthlyPlan):(goal?.monthly||0));
  row.goalMonthlyAmount=row.amount;row.planDefined=Number(p.monthlyPlan)>0;return row;
 })];
}
document.addEventListener('DOMContentLoaded',()=>{
 const nav=document.querySelector('.nav-item[data-tab="cashflow"]');
 const group=document.createElement('div');group.className='cashflow-nav-group';nav.before(group);const header=document.createElement('div');header.className='cashflow-nav-header';group.append(header);header.append(nav);
 const toggle=document.createElement('button');toggle.className='cashflow-nav-toggle';toggle.setAttribute('aria-label','เมนูย่อยรายรับรายจ่าย');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','cashflow-submenu');toggle.innerHTML='<i class="fa-solid fa-chevron-down"></i>';header.append(toggle);
 const submenu=document.createElement('div');submenu.id='cashflow-submenu';submenu.hidden=true;group.append(submenu);
 const link=document.createElement('a');link.href='#budget';link.className='nav-item budget-submenu-item';link.dataset.tab='budget';link.innerHTML='<i class="fa-solid fa-wallet"></i><span>ช่วยแบ่งเงิน</span>';submenu.append(link);
 toggle.onclick=()=>{submenu.hidden=!submenu.hidden;toggle.setAttribute('aria-expanded',String(!submenu.hidden));};
 nav.addEventListener('click',()=>{submenu.hidden=false;toggle.setAttribute('aria-expanded','true');});
 link.onclick=e=>{e.preventDefault();switchTab('budget');renderRows();document.getElementById('sidebar')?.classList.remove('mobile-open');};
 const section=document.createElement('section');section.id='tab-budget';section.className='tab-content';section.innerHTML=`<div class="od-heading"><div><h2>รายได้ก้อนนี้ แบ่งไปทำอะไรบ้าง?</h2><p>ใส่เงินที่ใช้ได้และงบแต่ละรายการ ระบบจัดสรรตามลำดับความสำคัญ พร้อมแจ้งยอดที่ยังขาด</p></div></div><div class="budget-controls od-card"><label>เดือน<input id="budget-month" type="month" class="form-input"></label><label>รายได้ / เงินที่ใช้ได้ (บาท)<input id="budget-income" type="number" min="0" max="999999999" step="0.01" class="form-input" value="0"></label><button class="btn btn-outline" id="budget-import-income">ใช้รายรับที่บันทึกเดือนนี้</button></div><div class="budget-toolbar"><button class="btn btn-outline" id="budget-add">+ เพิ่มรายการแบ่งเงิน</button><button class="btn btn-outline" id="budget-goals">ดึงเป้าหมายออมเงิน</button><button class="btn btn-outline" id="budget-todos">ดึงงาน To-do</button><button class="btn btn-primary" id="budget-save">บันทึกแผน</button></div><p id="budget-message" role="status"></p><div class="od-grid"><article class="od-card"><h3>รายการที่ต้องแบ่งเงิน</h3><p>กดดึงรายการเพื่อเติมยอดตามเป้า แล้วแก้จำนวนเงินที่ต้องการแบ่งได้</p><div id="budget-rows"></div></article><article class="od-card"><h3>แผนแบ่งเงิน</h3><div id="budget-totals" class="budget-totals"></div><div class="od-chart"><canvas id="budget-chart" role="img" aria-label="สัดส่วนแบ่งเงิน"></canvas><p id="budget-empty">ใส่รายได้เพื่อดูกราฟ</p></div><div id="budget-result"></div></article></div>`;
 document.getElementById('tab-overview').after(section);
 const names=document.createElement('datalist');names.id='budget-name-options';section.append(names);
 const history=document.createElement('article');history.className='od-card budget-history';history.innerHTML='<div class="budget-history-heading"><h3>ประวัติการบันทึกแผน</h3><select id="budget-history-filter" class="form-select" aria-label="กรองเดือนประวัติ"><option value="all">ทุกเดือน</option><option value="current">เดือนที่เลือก</option><option value="trash">ถังขยะ / กู้คืน</option></select></div><p id="budget-history-status" role="status"></p><button id="budget-history-undo" class="btn btn-outline" hidden>กู้คืนประวัติที่เพิ่งลบ</button><div id="budget-history-list"></div><button id="budget-history-more" class="btn btn-outline" hidden>ดูประวัติเก่าเพิ่มเติม</button><div id="budget-history-detail" hidden></div>';section.append(history);
 const $=id=>document.getElementById('budget-'+id);let rows=[],chart,ringChart,loading=false;
 const ringBox=document.createElement('div');ringBox.className='od-chart budget-ring-chart';ringBox.innerHTML='<canvas id="budget-ring" role="img" aria-label="สัดส่วนยอดแบ่งเงินและเงินเหลือ"></canvas><p id="budget-ring-empty">ใส่รายได้เพื่อดูสัดส่วนแบ่งเงิน</p>';
 $('chart').parentElement.before(ringBox);
 $('result').hidden=true;
 const now=new Date();$('month').value=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
 function refreshGoals(){const latest=budgetGoalRows(projects,$('month').value,[]);rows=rows.map(row=>{const source=latest.find(r=>r.projectId===row.projectId);return source?{...source,amount:row.amount,priority:row.priority}:row;});}
 window.refreshBudgetGoals=()=>{if(!loading){refreshGoals();renderRows();}};
 function renderRows(){refreshGoals();const suggestions=[...new Set(['ค่าอาหาร','ค่าเดินทาง','ค่าเช่า','ค่าบัตร','เงินออม','เงินสำรองฉุกเฉิน',...projects.map(p=>p.name),...rows.map(r=>r.name)].filter(Boolean))];$('name-options').innerHTML=suggestions.map(name=>`<option value="${escapeHtml(name)}"></option>`).join('');$('rows').innerHTML=rows.map((r,i)=>`<div class="budget-compact-item" data-index="${i}"><div class="budget-compact-fields"><input aria-label="ชื่อรายการ" placeholder="เลือกหรือพิมพ์ชื่อรายการ" list="budget-name-options" class="form-input" data-field="name" value="${escapeHtml(r.name)}" ${r.projectId?'readonly':''}><input aria-label="งบที่ต้องการ" class="form-input" data-field="amount" type="number" min="0" max="999999999" step="0.01" value="${r.amount}"><select aria-label="ความสำคัญ" class="form-select" data-field="priority">${[['high','จำเป็นก่อน'],['normal','สำคัญ'],['low','ถ้ามีเงินเหลือ']].map(([value,label])=>`<option value="${value}" ${r.priority===value?'selected':''}>${label}</option>`).join('')}</select><button class="btn btn-outline" data-remove="${i}" aria-label="นำรายการออกจากแผน">×</button></div><p class="budget-goal-hint"></p></div>`).join('');renderResult(); }
 function renderResult(){rows.forEach((r,i)=>{const card=$('rows').querySelector(`[data-index="${i}"]`),hint=card?.querySelector('.budget-goal-hint');if(hint)hint.textContent=r.projectId?`ตามเป้าหมาย: เก็บเดือนละ ${formatMoney(r.goalMonthlyAmount||0)} • เก็บแล้ว ${formatMoney(r.saved)} / ${formatMoney(r.target)} • ยังขาด ${formatMoney(Math.max(0,r.target-r.saved))}`:'';});const income=Number($('income').value)||0,result=calculateBudget(income,rows),allocated=result.reduce((s,r)=>s+Math.round(r.allocated*100),0)/100,wanted=result.reduce((s,r)=>s+Math.round(Number(r.amount)*100),0)/100,left=Math.max(0,Math.round((income-allocated)*100)/100);
 const shortfall=Math.max(0,Math.round((wanted-allocated)*100)/100);
 $('totals').innerHTML=[['เงินที่ใช้ได้',income],['งบที่ต้องการทั้งหมด',wanted],['แบ่งได้แล้ว',allocated],['เงินเหลือ',left],['ยังขาด',shortfall]].map(([label,value])=>`<span>${label}<strong class="${label==='ยังขาด'&&value>0?'profit-negative':''}">${formatMoney(value)}</strong></span>`).join('');
 const percent=value=>income>0?(value/income*100).toFixed(1)+'%':'—';
 ringChart?.destroy();ringChart=null;
 const parts=result.filter(r=>r.allocated>0).map(r=>({name:r.name||'ยังไม่ตั้งชื่อ',amount:r.allocated}));
 if(left>0)parts.push({name:'เงินเหลือ',amount:left});
 $('ring').hidden=!parts.length;$('ring-empty').hidden=parts.length>0;
 if(parts.length)ringChart=new Chart($('ring'),{type:'doughnut',data:{labels:parts.map(r=>r.name),datasets:[{data:parts.map(r=>r.amount),backgroundColor:['#2563eb','#10b981','#06b6d4','#8b5cf6','#ec4899','#f59e0b','#64748b']}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>`${c.label}: ${formatMoney(c.raw)} (${percent(c.raw)})`}}}}});
 chart?.destroy();chart=null;const hasRows=result.length>0;$('empty').hidden=hasRows;$('empty').textContent='เพิ่มรายการแบ่งเงินหรือดึงเป้าหมายเพื่อดูกราฟ';$('chart').hidden=!hasRows;
 $('chart').setAttribute('aria-label','เปรียบเทียบงบที่ต้องการกับยอดที่แบ่งได้แต่ละรายการ');
 $('chart').parentElement.style.height='310px';
 if(hasRows)chart=new Chart($('chart'),{type:'bar',data:{labels:result.map(r=>r.name||'ยังไม่ตั้งชื่อ'),datasets:[{label:'งบที่ต้องการ',data:result.map(r=>Number(r.amount)),backgroundColor:'#cbd5e1'},{label:'แบ่งได้จริง',data:result.map(r=>r.allocated),backgroundColor:'#2563eb'}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'x',animation:false,scales:{y:{beginAtZero:true},x:{ticks:{callback:function(value){const label=this.getLabelForValue(value);return label.length>12?label.slice(0,12)+'…':label;}}}},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${formatMoney(c.raw)}`,afterBody:items=>{const r=result[items[0]?.dataIndex];return r?['ยังขาด: '+formatMoney(r.shortfall),'สัดส่วนรายได้: '+percent(r.allocated)]:[];}}}}}});}
 function load(){rows=[];$('income').value=0;renderRows();$('message').textContent='เริ่มแผนใหม่ กรอกรายได้และรายการแบ่งเงินได้เลย';}
 window.resetBudgetDraft=()=>{load();++detailVersion;$('history-detail').hidden=true;loadHistory();};
 $('rows').oninput=e=>{const row=e.target.closest('[data-index]');if(!row||!e.target.dataset.field)return;rows[Number(row.dataset.index)][e.target.dataset.field]=['amount','target','saved'].includes(e.target.dataset.field)?Number(e.target.value)||0:e.target.value;renderResult();$('message').textContent='มีการแก้ไข ยังไม่ได้บันทึก';};
 $('rows').onclick=e=>{const origin=e.target.closest('[data-project]');if(origin){switchTab('goals');openProjectModal(origin.dataset.project);return;}const button=e.target.closest('[data-remove]');if(button){rows.splice(Number(button.dataset.remove),1);renderRows();}};
 $('income').oninput=renderResult;$('month').onchange=()=>{load();loadHistory();};
 function add(name,priority='normal',amount=0){if(rows.length>=100)return;rows.push({name,amount,priority});renderRows();}
 $('add').onclick=()=>{add('');$('rows').querySelector('[data-index="'+(rows.length-1)+'"] [data-field="name"]').focus();};
 $('goals').hidden=false;$('todos').hidden=true;
 $('goals').textContent='ดึงรายการจากเป้าหมาย';
 $('goals').onclick=()=>{rows=budgetGoalRows(projects,$('month').value,rows);renderRows();$('message').textContent='ดึงยอดตามเป้าหมายแล้ว แก้จำนวนเงินที่จะแบ่งเดือนนี้ได้เลย';};
 $('todos').onclick=()=>{todoTasks.filter(t=>!Number(t.completed)).forEach(t=>{if(!rows.some(r=>r.name===t.title))add(t.title,t.priority==='high'?'high':'normal');});$('message').textContent='กรอกงบที่แต่ละงานต้องใช้';};
 $('import-income').onclick=()=>{$('income').value=transactions.filter(t=>t.type==='income'&&(t.date||'').startsWith($('month').value)).reduce((s,t)=>s+Number(t.amount||0),0);renderResult();};
 $('save').onclick=async()=>{if(loading)return;const month=$('month').value;if(!rows.every(r=>r.name.trim()&&r.amount>=0&&r.amount<=999999999)||!$('income').checkValidity()){ $('message').textContent='ตรวจชื่อรายการและจำนวนเงิน';return;}loading=true;$('save').disabled=true;try{const res=await fetch('api/budget-plans.php',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':APP_CSRF},body:JSON.stringify({month,income:Number($('income').value),rows})});const data=await res.json();if(!res.ok)throw Error(data.error||'บันทึกไม่ได้');$('message').textContent='บันทึกแผนเดือน '+month+' และเก็บประวัติแล้ว';await loadHistory();}catch(e){$('message').textContent='ยังไม่บันทึก: '+e.message;}finally{loading=false;$('save').disabled=false;}};

 let historyBefore=null,historyVersion=0;
 async function importHistory(id,button){
  if(loading)return;
  const version=++detailVersion;button.disabled=true;
  try{
   const res=await fetch('api/budget-plans.php?history_id='+encodeURIComponent(id)),data=await res.json();
   if(!res.ok)throw Error(data.error||'ดึงแผนไม่ได้');
   if(version!==detailVersion || !section.classList.contains('active'))return;
   const entry=data.entry;
   rows=entry.plan.rows.map(row=>({...row}));
   $('month').value=entry.month_key;$('income').value=entry.plan.income;
   renderRows();$('history-detail').hidden=true;
   $('message').textContent='ดึงแผนเดือน '+entry.month_key+' มาแก้ไขแล้ว • บันทึกครั้งถัดไปจะสร้างประวัติใหม่';
   $('income').focus();
  }catch(e){$('history-status').textContent=e.message;}finally{button.disabled=false;}
 }
 const historyDate=value=>new Date(Number(value)*1000).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'medium'});
 async function loadHistory(more=false){const version=++historyVersion;$('history-status').textContent='กำลังโหลดประวัติ';$('history-more').disabled=true;try{let url='api/budget-plans.php?history=1';if($('history-filter').value==='trash')url+='&deleted=1';if($('history-filter').value==='current')url+='&month='+$('month').value;if(more&&historyBefore)url+='&before='+historyBefore;const res=await fetch(url),data=await res.json();if(!res.ok)throw Error(data.error||'โหลดประวัติไม่ได้');if(version!==historyVersion)return;if(!more)$('history-list').innerHTML='';for(const r of data.entries){const button=document.createElement('button');button.className='budget-history-entry';button.dataset.historyId=r.id;button.disabled=$('history-filter').value==='trash';button.innerHTML=`<span><strong>แผนเดือน ${escapeHtml(r.month_key)}</strong><small>${historyDate(r.saved_time)}</small></span><span>รายได้ ${formatMoney(r.income)}<small>${r.row_count} รายการ · ดูรายละเอียด →</small></span>`;const row=document.createElement('div');row.className='budget-history-with-delete';const remove=document.createElement('button');remove.type='button';remove.className='btn btn-danger';remove.dataset.historyDelete=r.id;remove.dataset.historyMethod=$('history-filter').value==='trash'?'PATCH':'DELETE';remove.innerHTML=$('history-filter').value==='trash'?'กู้คืน':'<i class="fa-solid fa-trash"></i> ลบ';remove.setAttribute('aria-label',($('history-filter').value==='trash'?'กู้คืน':'ลบ')+'ประวัติแผน '+r.month_key+' '+historyDate(r.saved_time));row.append(button);if($('history-filter').value!=='trash'){const edit=document.createElement('button');edit.type='button';edit.className='btn btn-outline';edit.textContent='ดึงมาแก้ไข';edit.dataset.historyImport=r.id;row.append(edit);}row.append(remove);$('history-list').append(row);}historyBefore=data.entries.at(-1)?.id||historyBefore;$('history-more').hidden=!data.more;$('history-status').textContent=$('history-list').children.length?'แต่ละครั้งที่บันทึกจะเก็บแผนไว้แยกกัน':'ยังไม่มีประวัติการบันทึก';}catch(e){$('history-status').textContent=e.message;}finally{if(version===historyVersion)$('history-more').disabled=false;}}
 let detailVersion=0;
 $('history-list').onclick=async e=>{const edit=e.target.closest('[data-history-import]');if(edit){await importHistory(edit.dataset.historyImport,edit);return;}const remove=e.target.closest('[data-history-delete]');if(remove){await changeHistory(remove.dataset.historyDelete,remove.dataset.historyMethod,remove);return;}const button=e.target.closest('[data-history-id]');if(!button)return;const version=++detailVersion;$('history-detail').hidden=false;$('history-detail').textContent='กำลังเปิดประวัติ';try{const res=await fetch('api/budget-plans.php?history_id='+button.dataset.historyId),data=await res.json();if(!res.ok)throw Error(data.error||'เปิดประวัติไม่ได้');if(version!==detailVersion)return;const r=data.entry,result=calculateBudget(r.plan.income,r.plan.rows),used=result.reduce((total,row)=>total+row.allocated,0);$('history-detail').innerHTML=`<h4>แผนเดือน ${escapeHtml(r.month_key)} · ${historyDate(r.saved_time)}</h4><p>รายได้ ${formatMoney(r.plan.income)} • แบ่งแล้ว ${formatMoney(used)} • เงินเหลือ ${formatMoney(Math.max(0,r.plan.income-used))}</p>${result.map(row=>`<div class="budget-result-row"><span><strong>${escapeHtml(row.name)}</strong><small>ตั้งงบ ${formatMoney(row.amount)}${row.projectId?' · ตามเป้า '+formatMoney(row.goalMonthlyAmount||0)+'/เดือน':''}</small></span><span>แบ่งได้ ${formatMoney(row.allocated)}${row.shortfall?' · ขาด '+formatMoney(row.shortfall):''}</span></div>`).join('')}<button class="btn btn-outline" id="budget-history-close">ปิดรายละเอียด</button>`;$('history-close').onclick=()=>{$('history-detail').hidden=true;};}catch(e){if(version===detailVersion)$('history-detail').textContent=e.message;}};
 $('history-filter').onchange=()=>loadHistory();$('history-more').onclick=()=>loadHistory(true);

 let lastDeletedHistory=null;
 async function changeHistory(id,method,button){button.disabled=true;try{const res=await fetch('api/budget-plans.php',{method,headers:{'Content-Type':'application/json','X-CSRF-Token':APP_CSRF},body:JSON.stringify({history_id:id})});const data=await res.json();if(!res.ok)throw Error(data.error||'เปลี่ยนประวัติไม่สำเร็จ');if(method==='DELETE'){lastDeletedHistory=id;$('history-undo').hidden=false;}else{$('history-undo').hidden=true;lastDeletedHistory=null;}++detailVersion;$('history-detail').hidden=true;await loadHistory();$('history-status').textContent=method==='DELETE'?'ลบประวัติแล้ว กดกู้คืนได้':'กู้คืนประวัติแล้ว';}catch(e){$('history-status').textContent=e.message;}finally{button.disabled=false;}}
 $('history-undo').onclick=()=>changeHistory(lastDeletedHistory,'PATCH',$('history-undo'));
 loadHistory();
 load();
});
