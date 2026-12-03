const fs=require('fs'),p='assets/js/budget-planner.js';let s=fs.readFileSync(p,'utf8');
s=s.replace('<option value="current">เดือนที่เลือก</option>','<option value="current">เดือนที่เลือก</option><option value="trash">ถังขยะ / กู้คืน</option>');
s=s.replace("let url='api/budget-plans.php?history=1';", "let url='api/budget-plans.php?history=1';if($('history-filter').value==='trash')url+='&deleted=1';");
s=s.replace("remove.innerHTML='<i class=\"fa-solid fa-trash\"></i> ลบ';", "remove.dataset.historyMethod=$('history-filter').value==='trash'?'PATCH':'DELETE';remove.innerHTML=$('history-filter').value==='trash'?'กู้คืน':'<i class=\"fa-solid fa-trash\"></i> ลบ';");
s=s.replace("remove.setAttribute('aria-label','ลบประวัติแผน '","remove.setAttribute('aria-label',($('history-filter').value==='trash'?'กู้คืน':'ลบ')+'ประวัติแผน '");
s=s.replace("changeHistory(remove.dataset.historyDelete,'DELETE',remove)","changeHistory(remove.dataset.historyDelete,remove.dataset.historyMethod,remove)");
fs.writeFileSync(p,s);
