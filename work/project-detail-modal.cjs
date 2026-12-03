const fs=require('fs'),p='assets/js/project-extras.js';let s=fs.readFileSync(p,'utf8');
s=s.replace(" const previous=renderProjects;",` const dialog=document.createElement('dialog');dialog.className='project-detail-dialog';dialog.innerHTML='<header><h2></h2><button type="button" class="btn btn-outline" aria-label="ปิดรายละเอียดเป้าหมาย">×</button></header><div class="project-detail-body"></div>';document.body.append(dialog);dialog.querySelector('header button').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 const previous=renderProjects;`);
const a=s.indexOf(' function renderProjectExtras(){'),b=s.indexOf("   const box=document.createElement",a);
s=s.slice(0,a)+` function renderProjectExtras(){document.querySelectorAll('.project-card[data-project-id]').forEach(card=>{card.classList.add('project-card-openable');card.tabIndex=0;card.setAttribute('aria-label','เปิดรายละเอียด '+(projects.find(p=>p.id===card.dataset.projectId)?.name||'เป้าหมาย'));card.onclick=e=>{if(e.target.closest('button,a,input,select,textarea,label'))return;openDetails(card.dataset.projectId);};card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openDetails(card.dataset.projectId);}};});}
 function openDetails(id){dialog.querySelector('h2').textContent=projects.find(p=>p.id===id)?.name||'รายละเอียดเป้าหมาย';dialog.querySelector('.project-detail-body').replaceChildren();if(!dialog.open)dialog.showModal();
`+s.slice(b);
s=s.replace('   card.append(box);',"   dialog.querySelector('.project-detail-body').append(box);");
s=s.replace('project-comments-panel" hidden','project-comments-panel"');
s=s.replace("   refresh();\n  });\n }", "   refresh();\n }");
fs.writeFileSync(p,s);
