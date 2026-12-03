(() => {
 if(typeof Chart==='undefined')return;
 const palette=['#2563eb','#10b981','#06b6d4','#8b5cf6','#ec4899','#f59e0b','#f97316','#64748b'];
 Chart.defaults.font.family="'Prompt', sans-serif";
 Chart.defaults.font.size=11;
 Chart.register({id:'moneyChartStyle',beforeInit(chart){
  const options=chart.config.options;
  const light=document.body.classList.contains('theme-light');
  const text=light?'#475569':'#cbd5e1';
  const ring=['doughnut','pie'].includes(chart.config.type);
  options.responsive=true;options.maintainAspectRatio=false;
  options.layout={...options.layout,padding:8};
  const plugins=options.plugins ||= {};
  const legend=plugins.legend ||= {};
  if(ring)legend.position=chart.width>=560?'right':'bottom';
  legend.labels={...legend.labels,color:text,usePointStyle:true,pointStyle:'circle',boxWidth:9,boxHeight:9,padding:16,font:{family:'Prompt',size:11,weight:'500'}};
  const tooltip=plugins.tooltip ||= {};
  Object.assign(tooltip,{backgroundColor:'#0f172a',titleColor:'#fff',bodyColor:'#e2e8f0',cornerRadius:10,padding:12,displayColors:true,boxPadding:5,borderWidth:0});
  for(const [i,ds] of chart.data.datasets.entries()){
   if(chart.config.type==='bar'){
    ds.borderRadius=8;ds.borderSkipped=false;ds.borderWidth=0;ds.maxBarThickness=38;
    // Multi-series and profit charts retain their meaningful colour assignments.
    if(chart.data.datasets.length===1 && !/profit|status|balance|goals/.test(chart.canvas.id))ds.backgroundColor=ds.data.map((_,index)=>palette[index%palette.length]);
   }else if(ring){
    ds.borderWidth=2;ds.borderColor=light?'#fff':'#111827';ds.borderRadius=4;ds.spacing=1;ds.hoverOffset=5;
   }else if(chart.config.type==='line'){
    ds.borderWidth=2.5;ds.pointRadius=2;ds.pointHoverRadius=5;ds.tension=.3;
   }
  }
  if(chart.config.type==='doughnut')options.cutout='72%';
  if(!ring){
   const scales=options.scales ||= {};
   const valueAxis=options.indexAxis==='y'?'x':'y';
   for(const axis of ['x','y']){
    const scale=scales[axis] ||= {};
    scale.border={...scale.border,display:false};
    scale.grid={...scale.grid,display:axis===valueAxis,color:light?'rgba(148,163,184,.13)':'rgba(148,163,184,.16)',drawTicks:false};
    scale.ticks={...scale.ticks,color:text,padding:8,maxRotation:0,font:{family:'Prompt',size:11,weight:axis===valueAxis?'400':'500'}};
    if(axis===valueAxis && !scale.ticks.callback)scale.ticks.callback=value=>new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(value);
   }
  }
 }});
})();
