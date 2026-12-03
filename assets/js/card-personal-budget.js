(() => {
 const panels=[];
 const monthKey=()=>`${selectedSummaryYear}-${String(selectedSummaryMonth+1).padStart(2,'0')}`;
 function budgets(){try{return JSON.parse(localStorage.getItem('cb_card_personal_budgets')||'{}')||{};}catch{return {};}}
 function render(){
  for(const panel of panels){

   const now=new Date(),current=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
   if(panel.canvas.id==='dashboard-personal-budget-chart')panel.month.value=current;
   const month=panel.month.value || monthKey();
   const value=month===current?items.filter(i=>i.status!=='paid'&&!isCashSource(i.cardId)&&i.category==='personal').reduce((sum,i)=>sum+Number(i.amount||0),0):(MONTHLY_JSON_FALLBACK[month]?.personalOnlyDue??null);
   const used=value===null?null:Math.max(0,Number(value)||0),saved=budgets()[month];
   const target=Number(saved??9000),left=Math.max(0,target-used),over=Math.max(0,used-target);
   if(document.activeElement!==panel.input)panel.input.value=target;
   panel.metrics.innerHTML=`<div><span>ยอดส่วนตัวในรอบบิล</span><strong class="personal-budget-red">${formatMoney(used)}</strong></div><div><span>งบที่กำหนด</span><strong>${formatMoney(target)}</strong></div><div><span>${over>0?'เกินงบ':'งบเหลือ'}</span><strong class="${over>0?'personal-budget-red':''}">${formatMoney(over||left)}</strong></div>`;
   panel.message.textContent=(target>0?`คิดเป็น ${(used/target*100).toFixed(1)}% ของงบ`:'ตั้งงบมากกว่า 0 เพื่อดูสัดส่วน')+(saved===undefined?' • ตัวอย่างงบ 9,000 บาท กดบันทึกงบเพื่อใช้จริง':'');
   panel.chart?.destroy();panel.chart=null;
   panel.canvas.closest('.personal-budget-card').querySelector('.personal-budget-origin').disabled=month!==current;
   if(used===null){panel.canvas.hidden=true;panel.metrics.innerHTML='<p>ยังไม่มีสรุปรายการส่วนตัวสำหรับเดือนนี้</p><strong>งบที่กำหนด '+formatMoney(target)+'</strong>';panel.message.textContent='เลือกเดือนปัจจุบันเพื่อดูรายการส่วนตัวที่คงค้าง';continue;}
   panel.canvas.hidden=!(used>0||target>0);
   if(used>0||target>0)panel.chart=new Chart(panel.canvas,{type:'doughnut',data:{labels:['ยอดส่วนตัวในรอบบิล','งบเหลือ'],datasets:[{data:[used,left],backgroundColor:['#ef4444','#e2e8f0']}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>`${c.label}: ${formatMoney(c.raw)}`}}}}});
  }
 }
 document.addEventListener('DOMContentLoaded',()=>{
  for(const page of ['overview','dashboard']){
   const card=document.createElement('article');card.className='od-card personal-budget-card';
   card.innerHTML=`<header><div><h3>งบใช้บัตร • รายการส่วนตัว</h3><p>นับเฉพาะประเภทรายการ “ส่วนตัว”</p></div></header><form class="personal-budget-controls"><label>เดือน<input type="month" class="form-input" required></label><label>งบไม่เกิน (บาท)<input type="number" class="form-input" min="0.01" max="999999999" step="0.01" required></label><button class="btn btn-primary" type="submit">บันทึกงบ</button></form><div class="personal-budget-layout"><div class="od-chart"><canvas aria-label="งบใช้บัตรส่วนตัวเทียบยอดคงค้าง" role="img"></canvas></div><div><div class="personal-budget-metrics"></div><p class="personal-budget-message" role="status"></p><button class="btn btn-outline personal-budget-origin" type="button">ดูรายการส่วนตัวต้นทาง</button><p class="personal-budget-note">ไม่รวมผ่อนชำระ บิลประจำ คนอื่นยืม และลงทุน • ยอดคงค้างอาจรวมรายการจากเดือนก่อน</p></div></div>`;
   const anchor=page==='overview'?document.getElementById('od-credit'):document.getElementById('tab-dashboard');
   if(!anchor)continue;
   if(page==='overview')anchor.querySelector('.od-heading').after(card);else anchor.firstElementChild.after(card);
   const panel={month:card.querySelector('[type="month"]'),input:card.querySelector('[type="number"]'),metrics:card.querySelector('.personal-budget-metrics'),message:card.querySelector('.personal-budget-message'),canvas:card.querySelector('canvas')};
   panel.canvas.id=`${page}-personal-budget-chart`;const initialDate=new Date();panel.month.value=page==='dashboard'?`${initialDate.getFullYear()}-${String(initialDate.getMonth()+1).padStart(2,'0')}`:monthKey();panels.push(panel);
   if(page==='dashboard'){panel.month.disabled=true;panel.month.title='แสดงเฉพาะเดือนปัจจุบัน';}else panel.month.onchange=render;
   card.querySelector('form').onsubmit=async e=>{e.preventDefault();const value=Number(panel.input.value);if(!Number.isFinite(value)||value<=0||value>999999999)return;const settings=budgets();if(page==='dashboard'){const d=new Date();panel.month.value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;}settings[panel.month.value]=value;localStorage.setItem('cb_card_personal_budgets',JSON.stringify(settings));const button=e.target.querySelector('button');button.disabled=true;try{const ok=await saveDataToSql();render();panel.message.textContent=ok?'บันทึกงบเดือน '+panel.month.value+' แล้ว':'เก็บงบในเครื่องแล้ว ยังซิงค์ฐานข้อมูลไม่สำเร็จ';}finally{button.disabled=false;}};
   card.querySelector('.personal-budget-origin').onclick=()=>{openItemRecords({ids:items.filter(i=>i.status!=='paid'&&!isCashSource(i.cardId)&&i.category==='personal').map(i=>i.id)});};
  }
  render();
 });
 const previous=renderApp;renderApp=function(){previous();render();};
 const previousMonth=updateMonthSummary;updateMonthSummary=async function(){await previousMonth();for(const panel of panels){if(panel.canvas.id!=='dashboard-personal-budget-chart')panel.month.value=monthKey();}render();};
})();
