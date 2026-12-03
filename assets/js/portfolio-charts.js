const portfolioCharts=new Map();
function showPortfolioRecords({id=null,ids=null,source='all',status='all',valued=false}={}) {
  portfolioRecordIds=ids ? new Set(ids) : null;
  portfolioFocusId=id;portfolioStatusFilter=status;portfolioOnlyValued=valued;
  document.getElementById('portfolio-source').value=source;
  switchTab('investment');switchInvestSubView('portfolio');
  renderInvestmentPortfolio();document.getElementById('sidebar')?.classList.remove('mobile-open');
  const focus=id ? document.querySelector(`[data-investment-id="${CSS.escape(id)}"]`) : document.getElementById('portfolio-entries');
  focus?.scrollIntoView({behavior:'smooth',block:'start'});
  if(id){focus?.classList.add('origin-highlight');setTimeout(()=>focus?.classList.remove('origin-highlight'),2200);}
}
function renderPortfolioCharts(records) {
  if(typeof Chart==='undefined')return;
  const money=value=>formatMoney(value);
  const text=document.body.classList.contains('theme-light')?'#475569':'#cbd5e1';
  const plot=(id,type,labels,datasets,onClick)=>{
    portfolioCharts.get(id)?.destroy();
    const canvas=document.getElementById(id);if(!canvas)return;
    const empty=!datasets.some(ds=>ds.data.some(v=>v!==null&&v!==0));
    canvas.hidden=empty;document.getElementById(id+'-empty').hidden=!empty;
    if(empty){portfolioCharts.delete(id);return;}
    for(const ds of datasets){ds.borderWidth=0;if(type==='bar'){ds.borderRadius=7;ds.maxBarThickness=52;ds.borderSkipped=false;}else{ds.spacing=3;ds.hoverOffset=7;}}
    portfolioCharts.set(id,new Chart(canvas,{type,data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,animation:false,onClick:(event,hits)=>{if(hits.length)onClick(hits[0].index);},plugins:{legend:{position:'bottom',labels:{color:text,usePointStyle:true,pointStyle:'circle',padding:18,font:{family:'Prompt',size:11}}},tooltip:{callbacks:{label:context=>`${context.dataset.label || context.label}: ${money(typeof context.parsed==='number'?context.parsed:context.parsed.y)}`}}},...(type==='bar'?{scales:{x:{grid:{display:false},border:{display:false},ticks:{color:text,font:{family:'Prompt',size:11},callback:function(value){const label=this.getLabelForValue(value);return label.length>18?label.slice(0,18)+'…':label;}}},y:{grid:{color:'rgba(148,163,184,0.12)'},border:{display:false},ticks:{color:text,callback:value=>Math.abs(value)>=1000?(value/1000)+'k':value,font:{family:'Prompt',size:11}},beginAtZero:true}}}:{cutout:'64%'})}}));
  };
  const sources=['card','personal','system'];
  plot('portfolio-chart-source','doughnut',['บัตรเครดิต / บัตรกดเงินสด','เงินส่วนตัว','แหล่งเงินอื่น'],[{label:'เงินลงทุน',data:sources.map(source=>records.filter(r=>r.funding_type===source).reduce((s,r)=>s+Number(r.cost),0)),backgroundColor:['#6366f1','#14b8a6','#f59e0b']}],i=>showPortfolioRecords({source:sources[i]}));
  // Unknown market values are null, so the chart never presents them as a loss.
  plot('portfolio-chart-values','bar',records.map(r=>r.description),[{label:'เงินลงทุน',data:records.map(r=>Number(r.cost)),backgroundColor:'#6366f1'}],i=>showPortfolioRecords({id:records[i].id}));
  const valued=records.filter(r=>r.net_profit!==null);
  plot('portfolio-chart-profit','bar',valued.map(r=>r.description),[{label:'กำไร',data:valued.map(r=>r.net_profit),backgroundColor:valued.map(r=>r.net_profit<0?'#fb7185':'#14b8a6')}],i=>showPortfolioRecords({id:valued[i].id}));
  plot('portfolio-chart-status','bar',['สิ้นสุดแล้ว','กำลังดำเนินการ'],[{label:'กำไร',data:['sold','holding'].map(status=>valued.filter(r=>r.status===status).reduce((s,r)=>s+r.net_profit,0)),backgroundColor:['#6366f1','#14b8a6']}],i=>showPortfolioRecords({status:i===0?'sold':'holding',valued:true}));
}
