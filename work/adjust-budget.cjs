const fs=require('fs'),p='assets/js/budget-planner.js';let s=fs.readFileSync(p,'utf8');
s=s.replace('function renderRows(){ ', 'function renderRows(){ refreshGoals(); ');
for(const value of ['escapeHtml(r.name)','Number(r.target)||0','Number(r.saved)||0',"escapeHtml(r.targetMonth||'')"]){s=s.replace(`value="\${${value}}">`,`value="\${${value}}" \${r.projectId?'readonly':''}>`);}
s=s.replace('<button class="btn btn-outline" data-remove="${i}" aria-label="นำรายการออกจากแผน">×</button>', '${r.projectId?\'<button class="btn btn-outline" data-project="\'+escapeHtml(r.projectId)+\'">ดูเป้าหมาย</button>\':\'<button class="btn btn-outline" data-remove="\'+i+\'" aria-label="นำรายการออกจากแผน">×</button>\'}');
s=s.replace('if(goal)r.amount=goal.monthly;', 'if(goal&&!r.projectId)r.amount=goal.monthly;').replace('amount.readOnly=!!goal;', 'amount.readOnly=!!goal||!!r.projectId;');
s=s.replace('if(hint)hint.textContent=goal?', "if(hint)hint.textContent=r.projectId?(r.amount>0?`ตามเป้าหมาย: เก็บเดือนละ ${formatMoney(r.amount)} • เก็บแล้ว ${formatMoney(r.saved)} / ${formatMoney(r.target)} • ยังขาด ${formatMoney(Math.max(0,r.target-r.saved))}`:'ยังไม่ได้กำหนดยอดเก็บรายเดือนหรือวันเป้าหมาย — กดดูเป้าหมายเพื่อกำหนด') :goal?");
s=s.replace("$('rows').onclick=e=>{const button", "$('rows').onclick=e=>{const origin=e.target.closest('[data-project]');if(origin){switchTab('goals');openProjectModal(origin.dataset.project);return;}const button");
s=s.replace("$('goals').hidden=true;", "$('goals').hidden=false;");
const start=s.indexOf(" $('goals').onclick="),end=s.indexOf(" $('todos').onclick=",start);
s=s.slice(0,start)+" $('goals').onclick=()=>{renderRows();$('message').textContent='ดึงข้อมูลและยอดเก็บรายเดือนจากเป้าหมายการเงินแล้ว';};\n"+s.slice(end);
fs.writeFileSync(p,s);
