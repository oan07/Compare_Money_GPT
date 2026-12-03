(() => {
 let root,categoryChart,dayChart;
 let settingsLoaded;
 function restoreSettings(){
  const raw=localStorage.getItem('cb_daily_chart_settings')||'';
  if(raw===settingsLoaded)return;settingsLoaded=raw;
  try{const s=JSON.parse(raw);if(!s)return;for(const [key,selector] of Object.entries({range:'.daily-chart-range',start:'.daily-chart-start',end:'.daily-chart-end',ceiling:'.daily-chart-ceiling',date:'[type="date"]'})){if(s[key]!==undefined)root.querySelector(selector).value=s[key];}}catch{}
 }
 const valueLabels={id:'dailyExpenseValues',afterDatasetsDraw(chart){
  const ctx=chart.ctx,meta=chart.getDatasetMeta(0);ctx.save();ctx.font='500 10px Prompt';ctx.fillStyle=document.body.classList.contains('theme-light')?'#9f1239':'#fda4af';
  meta.data.forEach((bar,index)=>{const value=chart.data.datasets[0].data[index];if(!value)return;ctx.save();ctx.translate(bar.x,bar.y-7);if(chart.chartArea.width/meta.data.length<48){ctx.rotate(-Math.PI/4);ctx.textAlign='left';}else ctx.textAlign='center';ctx.fillText(Number(value).toLocaleString('en-US',{maximumFractionDigits:2}),0,0);ctx.restore();});ctx.restore();
 }};
 const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
 const sum=rows=>Math.round(rows.reduce((s,r)=>s+Number(r.amount||0),0)*100)/100;
 function render(){
  if(!root)return;
  restoreSettings();
  const date=root.querySelector('[type="date"]').value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const day=transactions.filter(t=>t.date?.slice(0,10)===date),expenses=day.filter(t=>t.type==='expense'),income=sum(day.filter(t=>t.type==='income')),total=sum(expenses);
  root.querySelector('.daily-expense-metrics').innerHTML=[['รายจ่ายวันนี้',formatMoney(total)],['จำนวนรายจ่าย',expenses.length+' รายการ'],['รายรับวันนี้',formatMoney(income)],['ส่วนต่างของวัน',formatMoney(income-total)]].map(([name,value])=>`<div class="od-metric"><span>${name}</span><strong>${value}</strong></div>`).join('');
  const categories=new Map();for(const r of expenses)categories.set(r.category,(categories.get(r.category)||0)+Number(r.amount||0));
  const cats=[...categories].sort((a,b)=>b[1]-a[1]);
  const names=getDropdownOptions('cashflow_expense_categories');
  const label=id=>names.find(c=>c.id===id)?.name||id||'ไม่ระบุ';
  categoryChart?.destroy();categoryChart=null;
  const canvas=root.querySelector('.daily-category-chart');canvas.hidden=!cats.length;root.querySelector('.daily-category-empty').hidden=!!cats.length;
  if(cats.length)categoryChart=new Chart(canvas,{type:'doughnut',data:{labels:cats.map(c=>label(c[0])),datasets:[{data:cats.map(c=>c[1]),backgroundColor:['#ef4444','#f59e0b','#8b5cf6','#06b6d4','#ec4899','#2563eb']}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{tooltip:{callbacks:{label:c=>`${c.label}: ${formatMoney(c.raw)}`}}}}});
  const [year,month]=date.split('-').map(Number),days=new Date(year,month,0).getDate();
  const range=root.querySelector('.daily-chart-range').value;
  const startInput=root.querySelector('.daily-chart-start'),endInput=root.querySelector('.daily-chart-end');
  startInput.max=days;endInput.max=days;
  const start=range==='custom'?Math.min(days,Math.max(1,Number(startInput.value)||1)):1;
  const end=range==='custom'?Math.min(days,Math.max(start,Number(endInput.value)||days)):range==='half'?Math.min(15,days):days;
  if(range==='custom'){startInput.value=start;endInput.value=end;}
  root.querySelector('.daily-chart-custom').hidden=range!=='custom';
  const dates=Array.from({length:end-start+1},(_,i)=>date.slice(0,7)+'-'+String(start+i).padStart(2,'0'));
  const monthly=transactions.filter(t=>t.type==='expense'&&t.date?.startsWith(date.slice(0,7)));
  const totals=dates.map(key=>sum(monthly.filter(t=>t.date.slice(0,10)===key)));
  const monthTotal=Math.round(totals.reduce((a,b)=>a+b,0)*100)/100,average=monthTotal/dates.length,max=Math.max(...totals),peak=totals.indexOf(max);
  const ceilingInput=root.querySelector('.daily-chart-ceiling'),ceiling=Number(ceilingInput.value);
  const fixed=ceilingInput.value!=='' && Number.isFinite(ceiling) && ceiling>0;
  root.querySelector('.daily-chart-overflow').textContent=fixed&&max>ceiling?`${totals.filter(v=>v>ceiling).length} วันเกิน ${formatMoney(ceiling)} • กราฟขยายให้เห็นยอดเต็มแล้ว`:'';
  root.querySelector('[type="month"]').value=date.slice(0,7);
  root.querySelector('.daily-month-summary').textContent=`วันที่ ${start}–${end} • รวมช่วงนี้ ${formatMoney(monthTotal)} • เฉลี่ย ${formatMoney(average)} / วัน (หาร ${dates.length} วันในช่วงที่เลือก) • ${max>0?'จ่ายสูงสุดวันที่ '+(peak+start)+' = '+formatMoney(max):'ยังไม่มีรายจ่าย'} • วันที่ไม่มีรายการแสดง 0 บาท`;
  dayChart?.destroy();dayChart=new Chart(root.querySelector('.daily-month-chart'),{type:'bar',plugins:[valueLabels],data:{labels:dates.map(d=>Number(d.slice(-2))),datasets:[{label:'รายจ่ายต่อวัน',data:totals,backgroundColor:dates.map(d=>d===date?'#ef4444':'#fca5a5')},{type:'line',label:'ค่าเฉลี่ยต่อวันในช่วงที่เลือก',data:dates.map(()=>average),borderColor:'#2563eb',borderWidth:2,borderDash:[5,5],pointRadius:0,fill:false}]},options:{responsive:true,maintainAspectRatio:false,animation:false,onClick:(event,hits)=>{if(hits.length){root.querySelector('[type="date"]').value=dates[hits[0].index];render();}},scales:{y:{min:0,suggestedMax:Math.max(fixed?ceiling:0,max*1.2)},x:{ticks:{autoSkip:false}}},plugins:{legend:{display:true,position:'bottom'},tooltip:{callbacks:{title:items=>dates[items[0].dataIndex],label:c=>`${c.dataset.label}: ${formatMoney(c.raw)}`,afterBody:entries=>{const i=entries[0].dataIndex;if(i===0)return [];const diff=Math.round((totals[i]-totals[i-1])*100)/100;return ['เทียบวันก่อนหน้า: '+(diff>0?'เพิ่ม ':diff<0?'ลด ':'เท่ากัน ')+formatMoney(Math.abs(diff))];}}}}}});
  const list=root.querySelector('.daily-expense-list');list.replaceChildren();
  if(!expenses.length){list.textContent='ไม่มีรายการรายจ่ายในวันที่เลือก';return;}
  for(const r of expenses){const button=document.createElement('button');button.type='button';button.className='daily-expense-entry';button.innerHTML=`<span><strong>${escapeHtml(r.title||'ไม่ระบุชื่อ')}</strong><small>${escapeHtml(label(r.category))}${r.account?' • '+escapeHtml(r.account):''}</small></span><strong>${formatMoney(r.amount)}</strong>`;button.onclick=()=>{openCashflowRecords('expense','all',{ids:[r.id],month:date.slice(0,7)});document.getElementById('cashflow-table').scrollIntoView({behavior:'smooth',block:'center'});};list.append(button);}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  root=document.createElement('section');root.className='daily-expenses od-card';root.innerHTML='<header class="daily-expense-heading"><div><h3>แดชบอร์ดรายจ่ายรายวัน</h3><p>เลือกวันที่ หรือกดแท่งกราฟเพื่อดูรายจ่ายของวันนั้น</p></div><div class="daily-expense-controls"><button class="btn btn-outline daily-prev" aria-label="วันก่อนหน้า">‹</button><label>วันที่<input type="date" class="form-input" required></label><button class="btn btn-outline daily-next" aria-label="วันถัดไป">›</button><button class="btn btn-outline daily-today">วันนี้</button></div></header><div class="daily-expense-metrics od-metrics"></div><div class="od-grid"><article><h4>รายจ่ายแต่ละวันในเดือนที่เลือก</h4><div class="od-chart"><canvas class="daily-month-chart" id="daily-expense-balance-chart" role="img" aria-label="รายจ่ายแต่ละวันในเดือนที่เลือก"></canvas></div></article><article><h4>รายจ่ายแยกหมวดของวันที่เลือก</h4><div class="od-chart"><canvas class="daily-category-chart" role="img" aria-label="รายจ่ายแยกหมวดของวันที่เลือก"></canvas><p class="daily-category-empty">ไม่มีรายจ่ายในวันนี้</p></div></article></div><h4>รายการรายจ่ายของวันที่เลือก</h4><div class="daily-expense-list"></div><p class="daily-expense-note">ใช้วันที่ในรายการรายรับ–รายจ่าย รวมเงินออมที่บันทึกเป็นรายจ่าย • กดรายการเพื่อเปิดต้นทาง</p>';
  document.getElementById('tab-cashflow').prepend(root);
  const monthLabel=document.createElement('label');monthLabel.innerHTML='เดือนที่เปรียบเทียบ<input type="month" class="form-input" required>';
  root.querySelector('.daily-expense-controls').prepend(monthLabel);
  const chartPanel=root.querySelector('.daily-month-chart').closest('article');chartPanel.classList.add('daily-month-comparison');
  const controls=document.createElement('div');controls.className='daily-chart-settings';controls.innerHTML='<label>ช่วงวันที่<select class="form-select daily-chart-range"><option value="full">1–วันสุดท้ายของเดือน</option><option value="half">1–15</option><option value="custom">กำหนดเอง</option></select></label><div class="daily-chart-custom" hidden><label>ตั้งแต่วันที่<input class="form-input daily-chart-start" type="number" min="1" max="31" value="1"></label><label>ถึงวันที่<input class="form-input daily-chart-end" type="number" min="1" max="31" value="31"></label></div><label>ช่วงยอดเงินเริ่มต้น (บาท)<input class="form-input daily-chart-ceiling" type="number" min="1" step="any" placeholder="อัตโนมัติ เช่น 3000"></label><button type="button" class="btn btn-outline daily-chart-auto">ยอดเงินอัตโนมัติ</button>';
  chartPanel.querySelector('h4').after(controls);
  const notice=document.createElement('p');notice.className='daily-chart-overflow';controls.after(notice);
  controls.querySelectorAll('input,select').forEach(el=>el.addEventListener('change',render));controls.querySelector('button').onclick=()=>{controls.querySelector('.daily-chart-ceiling').value='';render();};
  const save=document.createElement('button');save.type='button';save.className='btn btn-primary';save.textContent='บันทึกค่ากราฟ';controls.append(save);
  const status=document.createElement('p');status.className='daily-chart-save-status';status.setAttribute('role','status');controls.after(status);
  save.onclick=async()=>{render();const settings={range:controls.querySelector('.daily-chart-range').value,start:controls.querySelector('.daily-chart-start').value,end:controls.querySelector('.daily-chart-end').value,ceiling:controls.querySelector('.daily-chart-ceiling').value,date:root.querySelector('[type="date"]').value};localStorage.setItem('cb_daily_chart_settings',JSON.stringify(settings));settingsLoaded=JSON.stringify(settings);save.disabled=true;status.textContent='กำลังบันทึก';try{const ok=await saveDataToSql();status.textContent=ok?'บันทึกค่ากราฟแล้ว เปิดครั้งถัดไปใช้ค่านี้':'เก็บค่าในเครื่องแล้ว ยังซิงค์ฐานข้อมูลไม่สำเร็จ';}catch{status.textContent='เก็บค่าในเครื่องแล้ว ยังซิงค์ฐานข้อมูลไม่สำเร็จ';}finally{save.disabled=false;}};
  const summary=document.createElement('p');summary.className='daily-month-summary';chartPanel.querySelector('h4').after(summary);
  monthLabel.querySelector('input').onchange=e=>{if(!e.target.value)return;root.querySelector('[type="date"]').value=e.target.value+'-01';render();};
  const input=root.querySelector('[type="date"]');input.value=today();input.onchange=render;
  const move=delta=>{const d=new Date(input.value+'T12:00:00');d.setDate(d.getDate()+delta);input.value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;render();};
  root.querySelector('.daily-prev').onclick=()=>move(-1);root.querySelector('.daily-next').onclick=()=>move(1);root.querySelector('.daily-today').onclick=()=>{input.value=today();render();};render();
 });
 const previous=renderCashflow;renderCashflow=function(){previous();render();};
})();
