let todoTasks=[];
let todoDeletedId=null;
const todoEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function todoRequest(payload,method='POST'){
 const response=await fetch('api/todos.php',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const data=await response.json();if(!response.ok||!data.success)throw Error(data.error||'บันทึกไม่ได้');return data;
}
async function loadTodos(){try{const r=await fetch('api/todos.php',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw Error(d.error||'โหลดงานไม่ได้');todoTasks=d.tasks;renderTodos();}catch(e){document.getElementById('todo-message').textContent=e.message;}}
function renderTodos(){
 const today=new Date().toLocaleDateString('en-CA');const filter=document.getElementById('todo-filter').value;const search=document.getElementById('todo-search').value.toLowerCase();
 const pending=todoTasks.filter(t=>!Number(t.completed));
 document.getElementById('todo-summary').textContent=`ทั้งหมด ${todoTasks.length} งาน · ยังไม่เสร็จ ${pending.length} · เสร็จแล้ว ${todoTasks.length-pending.length} · เลยกำหนด ${pending.filter(t=>t.due_date&&t.due_date<today).length}`;
 const shown=todoTasks.filter(t=>(filter==='all'||(filter==='done'?Number(t.completed):filter==='overdue'?!Number(t.completed)&&t.due_date&&t.due_date<today:!Number(t.completed)))&&`${t.title} ${t.notes}`.toLowerCase().includes(search));
 document.getElementById('todo-list').innerHTML=['todo','doing','done'].map((stage,index)=>{
 const group=shown.filter(t=>t.board_status===stage);
 return `<section class="todo-column" data-todo-column="${stage}"><header><h3><span class="todo-column-dot"></span>${['ต้องทำ','กำลังทำ','เสร็จแล้ว'][index]}</h3><span>${group.length}</span></header><div class="todo-column-cards">${group.map(t=>`<article class="todo-task" draggable="true" data-todo-card="${t.id}"><div class="todo-content"><h3>${todoEscape(t.title)}</h3><p>${todoEscape(t.notes)}</p><div class="todo-tags">${t.priority==='high'?'<span class="todo-priority">สำคัญ</span>':''}${t.due_date?'<span>'+todoEscape(t.due_date)+'</span>':''}</div><select class="form-select todo-move" data-todo-move="${t.id}" aria-label="ย้ายงาน: ${todoEscape(t.title)}">${['todo','doing','done'].map((v,i)=>'<option value="'+v+'" '+(v===stage?'selected':'')+'>'+['ต้องทำ','กำลังทำ','เสร็จแล้ว'][i]+'</option>').join('')}</select></div><div class="todo-actions"><button class="btn btn-outline" data-todo-edit="${t.id}">แก้ไข</button><button class="btn btn-danger" data-todo-delete="${t.id}">ลบ</button></div></article>`).join('') || '<p class="todo-column-empty">ยังไม่มีการ์ด</p>'}</div><button class="btn btn-outline todo-column-add" onclick="editTodo(null,'${stage}')">+ เพิ่มการ์ด</button></section>`;
 }).join('');
}
function editTodo(id,stage='todo'){const form=document.getElementById('todo-form');form.hidden=false;form.reset();const task=todoTasks.find(t=>String(t.id)===String(id));for(const field of ['id','title','notes','due_date','priority','board_status'])form.elements[field].value=task?.[field]??(field==='priority'?'normal':field==='board_status'?stage:'');document.getElementById('todo-save').textContent=task?'บันทึกการแก้ไข':'เพิ่มงาน';form.elements.title.focus();}
document.addEventListener('DOMContentLoaded',()=>{
 loadTodos();document.getElementById('todo-filter').onchange=renderTodos;document.getElementById('todo-search').oninput=renderTodos;
 document.getElementById('todo-cancel').onclick=()=>{document.getElementById('todo-form').hidden=true;};
 document.getElementById('todo-form').onsubmit=async event=>{event.preventDefault();const button=document.getElementById('todo-save');button.disabled=true;try{await todoRequest(Object.fromEntries(new FormData(event.target)));document.getElementById('todo-form').hidden=true;document.getElementById('todo-message').textContent='บันทึกแล้ว';await loadTodos();}catch(e){document.getElementById('todo-message').textContent=e.message;}finally{button.disabled=false;}};
 document.getElementById('todo-list').onclick=async event=>{const target=event.target.closest('[data-todo-edit],[data-todo-delete],[data-todo-check]');if(!target)return;try{if(target.dataset.todoEdit){editTodo(target.dataset.todoEdit);return;}if(target.dataset.todoDelete){todoDeletedId=target.dataset.todoDelete;await todoRequest({id:todoDeletedId},'DELETE');document.getElementById('todo-undo').hidden=false;}else await todoRequest({id:target.dataset.todoCheck,completed:target.checked});await loadTodos();}catch(e){document.getElementById('todo-message').textContent=e.message;await loadTodos();}};
 document.getElementById('todo-undo').onclick=async()=>{try{await todoRequest({id:todoDeletedId,restore:true});document.getElementById('todo-undo').hidden=true;await loadTodos();}catch(e){document.getElementById('todo-message').textContent=e.message;}};
});

async function moveTodo(id,stage){try{await todoRequest({id,board_status:stage});await loadTodos();document.getElementById('todo-message').textContent='ย้ายการ์ดแล้ว';}catch(e){document.getElementById('todo-message').textContent=e.message;await loadTodos();}}
document.addEventListener('DOMContentLoaded',()=>{
 const board=document.getElementById('todo-list');
 board.addEventListener('change',e=>{if(e.target.dataset.todoMove)moveTodo(e.target.dataset.todoMove,e.target.value);});
 board.addEventListener('dragstart',e=>{const card=e.target.closest('[data-todo-card]');if(card){e.dataTransfer.setData('text/plain',card.dataset.todoCard);e.dataTransfer.effectAllowed='move';}});
 board.addEventListener('dragover',e=>{if(e.target.closest('[data-todo-column]'))e.preventDefault();});
 board.addEventListener('drop',e=>{const column=e.target.closest('[data-todo-column]');if(column){e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(todoTasks.some(t=>String(t.id)===id))moveTodo(id,column.dataset.todoColumn);}});
});
