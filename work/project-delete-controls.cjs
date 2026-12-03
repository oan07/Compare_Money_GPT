const fs=require('fs'),p='assets/js/project-extras.js';let s=fs.readFileSync(p,'utf8');
s=s.replace('<p class="project-extras-status"', '<button type="button" class="btn btn-outline project-trash-toggle">ถังขยะ / กู้คืน</button><p class="project-extras-status"');
s=s.replace('   async function refresh(){',`   let trash=false;
   function action(kind,key){const button=document.createElement('button');button.type='button';button.className=trash?'btn btn-outline':'btn btn-danger';button.textContent=trash?'กู้คืน':'ลบ';button.setAttribute('aria-label',(trash?'กู้คืน':'ลบ')+(kind==='photo'?'รูป':'คอมเมนต์'));button.onclick=async()=>{button.disabled=true;try{const res=await fetch('api/project-extras.php',{method:trash?'PATCH':'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({project_id:id,kind,id:key})}),data=await res.json();if(!res.ok)throw Error(data.error||'เปลี่ยนรายการไม่สำเร็จ');status.textContent=trash?'กู้คืนแล้ว':'ลบแล้ว กู้คืนได้จากถังขยะ';await refresh();}catch(e){status.textContent=e.message;}finally{button.disabled=false;}};return button;}
   box.querySelector('.project-trash-toggle').onclick=()=>{trash=!trash;box.querySelector('.project-trash-toggle').textContent=trash?'กลับดูรูปและคอมเมนต์':'ถังขยะ / กู้คืน';refresh();};
   let refreshVersion=0;
   async function refresh(){const version=++refreshVersion;`);
s=s.replace("encodeURIComponent(id)),data", "encodeURIComponent(id)+(trash?'&trash=1':'')),data");
s=s.replace('if(!box.isConnected)return;', 'if(!box.isConnected||version!==refreshVersion)return;');
s=s.replace('link.append(image);gallery.append(link);',"link.append(image);const photoBox=document.createElement('div');photoBox.className='project-photo-item';photoBox.append(link,action('photo',photo.id));gallery.append(photoBox);");
s=s.replace('item.append(header,body);list.append(item);',"const top=document.createElement('div');top.className='project-comment-heading';top.append(header,action('comment',comment.id));item.append(top,body);list.append(item);");
fs.writeFileSync(p,s);
