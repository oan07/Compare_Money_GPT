const fs=require('fs'),p='assets/js/budget-planner.js';let s=fs.readFileSync(p,'utf8');
s=s.replace('<div id="budget-history-list"></div>','<button id="budget-history-undo" class="btn btn-outline" hidden>กู้คืนประวัติที่เพิ่งลบ</button><div id="budget-history-list"></div>');
s=s.replace("$('history-list').append(button);",`const row=document.createElement('div');row.className='budget-history-with-delete';const remove=document.createElement('button');remove.type='button';remove.className='btn btn-danger';remove.dataset.historyDelete=r.id;remove.innerHTML='<i class="fa-solid fa-trash"></i> ลบ';remove.setAttribute('aria-label','ลบประวัติแผน '+r.month_key+' '+historyDate(r.saved_time));row.append(button,remove);$('history-list').append(row);`);
s=s.replace("$('history-list').onclick=async e=>{const button", "$('history-list').onclick=async e=>{const remove=e.target.closest('[data-history-delete]');if(remove){await changeHistory(remove.dataset.historyDelete,'DELETE',remove);return;}const button");
const end=s.lastIndexOf(' loadHistory();');
s=s.slice(0,end)+`
 let lastDeletedHistory=null;
 async function changeHistory(id,method,button){button.disabled=true;try{const res=await fetch('api/budget-plans.php',{method,headers:{'Content-Type':'application/json','X-CSRF-Token':APP_CSRF},body:JSON.stringify({history_id:id})});const data=await res.json();if(!res.ok)throw Error(data.error||'เปลี่ยนประวัติไม่สำเร็จ');if(method==='DELETE'){lastDeletedHistory=id;$('history-undo').hidden=false;}else{$('history-undo').hidden=true;lastDeletedHistory=null;}++detailVersion;$('history-detail').hidden=true;await loadHistory();$('history-status').textContent=method==='DELETE'?'ลบประวัติแล้ว กดกู้คืนได้':'กู้คืนประวัติแล้ว';}catch(e){$('history-status').textContent=e.message;}finally{button.disabled=false;}}
 $('history-undo').onclick=()=>changeHistory(lastDeletedHistory,'PATCH',$('history-undo'));
`+s.slice(end);
fs.writeFileSync(p,s);
