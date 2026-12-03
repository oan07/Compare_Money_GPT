(() => {
  const graphs = new Map();
  let chartRoutes={},tableRoutes={};
  const colors=['#6366f1','#14b8a6','#f59e0b','#f472b6','#38bdf8','#a78bfa','#fb7185','#84cc16','#22d3ee','#f97316','#94a3b8'];
  const $=id=>document.getElementById('od-'+id);
  const n=v=>Number.isFinite(Number(v))?Number(v):0;
  const sum=rows=>rows.reduce((s,r)=>s+n(r.amount),0);
  const group=(rows,key)=>{const map=new Map();for(const row of rows){const label=key(row);map.set(label,(map.get(label)||0)+n(row.amount));}return [...map].sort((a,b)=>b[1]-a[1]);};
  function category(id,type){return getDropdownOptions(type==='income'?'cashflow_income_categories':type==='expense'?'cashflow_expense_categories':'item_categories').find(c=>c.id===id)?.name || id || 'ไม่ระบุหมวด';}
  function metrics(id,entries){$(id).replaceChildren(...entries.map(([label,value])=>{const d=document.createElement('div');d.className='od-metric';const s=document.createElement('span');s.textContent=label;const strong=document.createElement('strong');strong.textContent=value;d.append(s,strong);return d;}));}
  function table(id,rows){$(id).replaceChildren(...rows.map((row,i)=>{const tr=document.createElement('tr');for(const [j,value] of row.entries()){const td=document.createElement('td');if(j===0&&value!=='—'){const button=document.createElement('button');button.className='btn btn-outline';button.textContent=value;button.title='ดูข้อมูลต้นทาง';button.onclick=()=>tableRoutes[id]?.(i);td.append(button);}else td.textContent=value;tr.append(td);}return tr;}));}
  function plot(id,type,labels,datasets,{horizontal=false,stacked=false,money=true}={}){
    graphs.get(id)?.destroy();graphs.delete(id);
    const empty=!datasets.some(ds=>ds.data.some(v=>v!==0));$('empty-'+id).hidden=!empty;$(id).hidden=empty;
    if(empty||typeof Chart==='undefined')return;
    const light=document.body.classList.contains('theme-light'),text=light?'#475569':'#cbd5e1',grid=light?'#e2e8f0':'#334155';
    const options={responsive:true,maintainAspectRatio:false,animation:false,indexAxis:horizontal?'y':'x',onClick:(event,hits)=>{if(hits.length)chartRoutes[id]?.(hits[0].index,hits[0].datasetIndex);},plugins:{legend:{position:'bottom',labels:{color:text,usePointStyle:true,boxWidth:9,font:{size:11}}},tooltip:{callbacks:{label:c=>`${c.dataset.label || c.label}: ${money?formatMoney(typeof c.parsed==='number'?c.parsed:c.parsed[horizontal?'x':'y']):(typeof c.parsed==='number'?c.parsed:c.parsed[horizontal?'x':'y'])+' งาน'}`}}}};
    if(type!=='doughnut')options.scales={x:{stacked,grid:{color:grid},ticks:{color:text,maxRotation:0,autoSkip:true}},y:{stacked,beginAtZero:true,grid:{color:grid},ticks:{color:text}}};
    else options.cutout='65%';
    graphs.set(id,new Chart($(id),{type,data:{labels,datasets},options}));
  }
  function bars(id,entries,label){plot(id,'bar',entries.map(e=>e[0]),[{label,data:entries.map(e=>e[1]),backgroundColor:colors,borderRadius:5}],{horizontal:true});}
  function render(){
    if(!$('month'))return;
    const previous=$('month').value || 'all';const months=[...new Set(transactions.map(t=>(t.date||'').slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort().reverse();
    $('month').replaceChildren(...['all',...months].map(m=>{const o=document.createElement('option');o.value=m;o.textContent=m==='all'?'ทั้งหมด':new Date(m+'-01T12:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'});return o;}));
    $('month').value=months.includes(previous)?previous:'all';$('month').onchange=render;
    const tx=transactions.filter(t=>$('month').value==='all'||(t.date||'').startsWith($('month').value));
    const inc=tx.filter(t=>t.type==='income'),exp=tx.filter(t=>t.type==='expense');
    metrics('flow-metrics',[['รายรับ',formatMoney(sum(inc))],['รายจ่าย (รวมเงินออม)',formatMoney(sum(exp))],['ส่วนต่างเงินเข้า–ออก',formatMoney(sum(inc)-sum(exp))]]);
    const monthsInView=[...new Set(tx.map(t=>(t.date||'').slice(0,7)))].filter(Boolean).sort();
    plot('monthly','bar',monthsInView,[{label:'รายรับ',data:monthsInView.map(m=>sum(inc.filter(t=>t.date.startsWith(m)))),backgroundColor:'#14b8a6',borderRadius:5},{label:'รายจ่าย',data:monthsInView.map(m=>sum(exp.filter(t=>t.date.startsWith(m)))),backgroundColor:'#fb7185',borderRadius:5}]);
    const days=[...new Set(tx.map(t=>t.date))].filter(Boolean).sort();let balance=0;
    plot('daily','line',days,[{label:'ส่วนต่างสะสม',data:days.map(d=>balance+=sum(inc.filter(t=>t.date===d))-sum(exp.filter(t=>t.date===d))),borderColor:'#6366f1',backgroundColor:'rgba(99,102,241,.12)',fill:true,tension:0,pointRadius:4}]);
    bars('income',group(inc,t=>category(t.category,'income')),'รายรับ');bars('expense',group(exp,t=>category(t.category,'expense')),'รายจ่าย');
    table('transactions',[...tx].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,10).map(t=>[t.date,t.title,category(t.category,t.type),t.account||'ไม่ระบุ',`${t.type==='income'?'+':'−'}${formatMoney(t.amount)}`]));
    if(!tx.length)table('transactions',[['—','ยังไม่มีรายการในช่วงนี้','—','—','—']]);
    const active=items.filter(i=>i.status!=='paid');
    const invest=(typeof portfolioReady!=='undefined' && portfolioReady) ? portfolio.filter(r=>!Number(r.archived)).map(r=>({id:r.id,name:r.description,amount:Number(r.cost),cardId:r.source_id,funding_type:r.funding_type})) : [];
    const credit=invest.filter(i=>i.funding_type==='card'),cash=invest.filter(i=>i.funding_type!=='card');
    metrics('invest-metrics',[['ต้นทุนสินทรัพย์ทั้งหมด',formatMoney(sum(invest))],['เงินบัตร',formatMoney(sum(credit))],['เงินส่วนตัว / แหล่งอื่น',formatMoney(sum(cash))]]);
    const ranked=[...invest].sort((a,b)=>n(b.amount)-n(a.amount));const entries=ranked.slice(0,10).map(i=>[i.name,n(i.amount)]);if(ranked.length>10)entries.push(['รายการอื่น ๆ',sum(ranked.slice(10))]);bars('invest-items',entries,'เงินต้น');
    const sources=group(invest,i=>i.funding_type==='personal'?'เงินส่วนตัว / นอกระบบ':getSourceInfo(i.cardId).name);plot('invest-source','doughnut',sources.map(e=>e[0]),[{data:sources.map(e=>e[1]),backgroundColor:colors}]);
    const usage=cards.map(c=>({card:c,used:sum(active.filter(i=>i.cardId===c.id))}));const debt=sum(active.filter(i=>!isCashSource(i.cardId)));
    metrics('card-metrics',[['ยอดคงค้างรวม',formatMoney(debt)],['บัตรที่มียอด',`${usage.filter(c=>c.used>0).length} / ${cards.length} ใบ`],['รายการค้างบนบัตร',`${active.filter(i=>!isCashSource(i.cardId)).length} รายการ`]]);
    plot('card-usage','bar',usage.map(c=>c.card.name),[{label:'ยอดคงค้าง',data:usage.map(c=>c.used),backgroundColor:'#6366f1',borderRadius:4},{label:'วงเงินคงเหลือตามที่กรอก',data:usage.map(c=>Math.max(0,n(c.card.limit)-c.used)),backgroundColor:document.body.classList.contains('theme-light')?'#cbd5e1':'#475569',borderRadius:4}],{horizontal:true,stacked:true});
    bars('card-category',group(active.filter(i=>!isCashSource(i.cardId)),i=>category(i.category)),'ยอดคงค้าง');
    table('card-table',usage.map(c=>[c.card.name,formatMoney(c.used),formatMoney(c.card.limit),n(c.card.limit)>0?`${(100*c.used/n(c.card.limit)).toFixed(1)}%`:'ไม่ระบุวงเงิน',c.card.dueDay?`วันที่ ${c.card.dueDay}`:'ยังไม่ระบุ']));
    const valued=typeof portfolio!=='undefined'?portfolio.filter(r=>!Number(r.archived)&&r.net_profit!==null):[];
    if($('profit'))plot('profit','bar',valued.map(r=>r.description),[{label:'กำไร / ขาดทุน',data:valued.map(r=>n(r.net_profit)),backgroundColor:valued.map(r=>n(r.net_profit)<0?'#fb7185':'#14b8a6'),borderRadius:6}],{horizontal:true});
    const receivables=group(active.filter(i=>i.category==='lent'||(i.borrower&& !['ตัวเอง','-'].includes(i.borrower.trim()))),i=>i.borrower||'ไม่ระบุชื่อ');
    if($('receivables'))bars('receivables',receivables,'ยอดรอรับคืน');
    const goals=typeof projects!=='undefined'?projects:[];
    if($('goals'))plot('goals','bar',goals.map(p=>p.name||p.title||'เป้าหมาย'),[{label:'สะสมแล้ว',data:goals.map(p=>n(p.currentAmount)),backgroundColor:'#14b8a6',borderRadius:6},{label:'ยังขาด',data:goals.map(p=>Math.max(0,n(p.targetAmount)-n(p.currentAmount))),backgroundColor:lightGoalColor(),borderRadius:6}],{horizontal:true,stacked:true});
    const tasks=typeof todoTasks!=='undefined'?todoTasks:[];
    if($('tasks'))plot('tasks','doughnut',['ต้องทำ','กำลังทำ','เสร็จแล้ว'],[{data:['todo','doing','done'].map(status=>tasks.filter(t=>(Number(t.completed)?'done':t.board_status||'todo')===status).length),backgroundColor:['#6366f1','#f59e0b','#14b8a6']}],{money:false});
    const flow=(records,type='all')=>openCashflowRecords(type,'all',{month:$('month').value,ids:records.map(t=>t.id)});
    chartRoutes={
      goals:i=>{switchTab('goals');openProjectModal(goals[i].id);},tasks:()=>switchTab('todo'),
      profit:i=>showPortfolioRecords({id:valued[i].id}),receivables:i=>openItemRecords({ids:active.filter(r=>(r.borrower||'ไม่ระบุชื่อ')===receivables[i][0]).map(r=>r.id)}),
      monthly:(i,d)=>flow(tx.filter(t=>t.date.startsWith(monthsInView[i])&&t.type===(d===0?'income':'expense')),d===0?'income':'expense'),
      daily:i=>flow(tx.filter(t=>t.date<=days[i])),
      income:i=>{const label=group(inc,t=>category(t.category,'income'))[i][0];flow(inc.filter(t=>category(t.category,'income')===label),'income');},
      expense:i=>{const label=group(exp,t=>category(t.category,'expense'))[i][0];flow(exp.filter(t=>category(t.category,'expense')===label),'expense');},
      'invest-items':i=>i<10?showPortfolioRecords({id:ranked[i].id}):showPortfolioRecords({ids:ranked.slice(10).map(r=>r.id)}),
      'invest-source':i=>showPortfolioRecords({ids:invest.filter(r=>(r.funding_type==='personal'?'เงินส่วนตัว / นอกระบบ':getSourceInfo(r.cardId).name)===sources[i][0]).map(r=>r.id)}),
      'card-usage':i=>openCardOrigin(usage[i].card.id),
      'card-category':i=>{const label=group(active.filter(r=>!isCashSource(r.cardId)),r=>category(r.category))[i][0];openItemRecords({ids:active.filter(r=>!isCashSource(r.cardId)&&category(r.category)===label).map(r=>r.id)});}
    };
    tableRoutes={transactions:i=>editCashflowTransaction([...tx].sort((a,b)=>(b.date||'').localeCompare(a.date||''))[i].id),'card-table':i=>openCardOrigin(usage[i].card.id)};
    const metricActions={'flow-metrics':[()=>flow(inc,'income'),()=>flow(exp,'expense'),()=>flow(tx)],'invest-metrics':[()=>showPortfolioRecords(),()=>showPortfolioRecords({source:'card'}),()=>showPortfolioRecords({ids:cash.map(r=>r.id)})],'card-metrics':[()=>openItemRecords({ids:active.filter(r=>!isCashSource(r.cardId)).map(r=>r.id)}),()=>switchTab('cards'),()=>openItemRecords({ids:active.filter(r=>!isCashSource(r.cardId)).map(r=>r.id)})]};
    for(const [id,actions] of Object.entries(metricActions)) [...$(id).children].forEach((el,i)=>makeOriginAction(el,actions[i]));
  }
  function lightGoalColor(){return document.body.classList.contains('theme-light')?'#e2e8f0':'#475569';}
  window.renderOverviewDetails=render;
})();
