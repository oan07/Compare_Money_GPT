const fs=require('fs');
let p='assets/js/investments.js',s=fs.readFileSync(p,'utf8');
s=s.replace(/const metrics = .*?;\r?\n/,`const metrics = [['รายการลงทุน',s.count+' รายการ'],['จำนวนเงินลงทุนทั้งหมด',formatMoney(s.cost)],['กำไรรวม',formatMoney(s.net)],['เงินบัตร: เงินลงทุน / กำไร',formatMoney(s.card.cost)+' / '+formatMoney(s.card.net)],['เงินส่วนตัว: เงินลงทุน / กำไร',formatMoney(s.personal.cost)+' / '+formatMoney(s.personal.net)],['แหล่งเงินอื่น: เงินลงทุน / กำไร',formatMoney(s.system.cost)+' / '+formatMoney(s.system.net)]];\n`);
s=s.replace(/document.getElementById\('portfolio-status'\).textContent=.*?;/,`document.getElementById('portfolio-status').textContent='กรอกกำไรที่ได้รับโดยตรง ถ้าขาดทุนให้ใส่จำนวนติดลบ เช่น -500 • วันขายเว้นว่างได้';`);
s=s.replace(/el.innerHTML=`.*?`;\r?\n/,`el.innerHTML=\`<h3>\${escapeInvestment(r.description)}</h3><p>แหล่งเงินลงทุน: \${escapeInvestment(source)}</p><p>จำนวนเงินลงทุนทั้งหมด: \${formatMoney(r.cost)}</p><p>กำไร: \${r.net_profit===null?'ยังไม่ระบุ':formatMoney(r.net_profit)}</p><p>วันซื้อ: \${escapeInvestment(r.purchase_date || 'ยังไม่ระบุ')} · วันขาย: \${escapeInvestment(r.sale_date || 'ยังไม่ขาย')}</p><p>หมายเหตุ: \${escapeInvestment(r.notes || '—')}</p><div style="display:flex;gap:8px"><button class="btn btn-outline">แก้ไข</button><button class="btn btn-danger">ลบ</button></div>\`;\n`);
s=s.replace(/const metricFilters=\[.*?\];/,"const metricFilters=[{}, {}, {valued:true}, {source:'card'}, {source:'personal'}, {source:'system'}];");
const start=s.indexOf('function editInvestment('),end=s.indexOf('async function deleteInvestment',start);
s=s.slice(0,start)+`function editInvestment(id, seed={}) {
  const existing=portfolio.find(r=>r.id===id);
  const r=existing || {funding_type:'personal',purchase_date:new Date().toLocaleDateString('en-CA'),...seed};
  document.getElementById('investment-editor')?.remove();
  const modal=document.createElement('div');modal.id='investment-editor';modal.className='modal open';
  const input=(name,label,type='text',value=r[name]??'',required=false)=>\`<label>\${label}<input name="\${name}" class="form-input" type="\${type}" \${required?'required':''} \${type==='number'?'step="0.01"':''} value="\${escapeInvestment(value)}"></label>\`;
  const cashTypes=['cashcard','cash','line'];
  const sources=cards.map(c=>\`<option value="\${escapeInvestment(c.id)}">\${escapeInvestment(c.name)} — \${cashTypes.includes(c.type)?'บัตรกดเงินสด':c.type==='credit'?'บัตรเครดิต':'แหล่งเงินในระบบ'}</option>\`).join('');
  modal.innerHTML=\`<div class="modal-dialog"><div class="modal-header"><h3>\${id?'แก้ไข':'เพิ่ม'}การลงทุน</h3><button type="button" aria-label="ปิด">×</button></div><form><div class="modal-body investment-fields">\${input('description','ชื่อการลงทุน','text',r.description??'',true)}<label>แหล่งเงินลงทุน<select name="source" class="form-select" required><option value="personal">เงินส่วนตัว / เงินนอกระบบ</option>\${sources}</select></label>\${input('cost','จำนวนเงินลงทุนทั้งหมด','number',r.cost??'',true)}\${input('profit','กำไร (ขาดทุนใส่ติดลบ)','number',r.net_profit??'',true)}\${input('purchase_date','วันซื้อ','date',r.purchase_date??'',true)}\${input('sale_date','วันขาย (เว้นว่างถ้ายังไม่ขาย)','date')}<label>หมายเหตุ<textarea name="notes" class="form-input">\${escapeInvestment(r.notes)}</textarea></label></div><p class="modal-body" role="alert" id="investment-error"></p><div class="modal-footer"><button type="submit" class="btn btn-primary">บันทึก</button><button type="button" class="btn btn-secondary">ยกเลิก</button></div></form></div>\`;
  document.body.append(modal);const form=modal.querySelector('form');
  form.elements.source.value=r.source_id || 'personal';form.elements.cost.min='0';
  for(const button of modal.querySelectorAll('button[type="button"]'))button.onclick=()=>modal.remove();
  form.onsubmit=async event=>{
    event.preventDefault();const payload=Object.fromEntries(new FormData(form));
    const source=cards.find(c=>c.id===payload.source);
    payload.funding_type=source?(['credit',...cashTypes].includes(source.type)?'card':'system'):'personal';
    payload.source_id=source?.id??null;payload.status=payload.sale_date?'sold':'holding';
    payload.asset_type=r.asset_type||'การลงทุน';
    payload.linked_item_id=payload.source_id===r.source_id?r.linked_item_id:null;
    if(id)payload.id=id;
    const button=form.querySelector('button[type="submit"]');button.disabled=true;
    try{const response=await fetch('api/investments.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const result=await response.json();if(!response.ok||!result.success)throw new Error(result.error||'บันทึกไม่ได้');
      modal.remove();await loadInvestments();
    }catch(error){modal.querySelector('#investment-error').textContent=error.message;}finally{button.disabled=false;}
  };
  form.elements.description.focus();
}
`+s.slice(end);fs.writeFileSync(p,s);
p='api/investments.php';s=fs.readFileSync(p,'utf8');const marker="foreach (['asset_type'";
s=s.replace(marker,`if (array_key_exists('profit', $data)) {
    if (!is_numeric($data['profit']) || !is_finite((float)$data['profit']) || abs((float)$data['profit'])>9999999999999999) invalidInvestment('กำไรไม่ถูกต้อง');
    $data['entered_profit'] = $data['profit'];
    // The simplified form preserves legacy valuation and fee data when editing.
    if (!empty($data['id'])) {
        $s=$pdo->prepare('SELECT * FROM investments WHERE id=?'); $s->execute([$data['id']]); $old=$s->fetch();
        if ($old) foreach (['current_value','sale_value','interest_fees','linked_costs_enabled'] as $field) $data[$field]=$old[$field];
    }
    if ($data['status']==='sold' && ($data['sale_value'] ?? null)===null) $data['sale_value']=0;
}
`+marker);
s=s.replace("'linked_costs_enabled','notes'];","'linked_costs_enabled','notes','entered_profit'];");
s=s.replace("if ($data['status']==='sold' && ($data['sale_value']===null", "if ($data['status']==='sold' && ($data['sale_value']===null");
fs.writeFileSync(p,s);
p='api/investment-math.php';s=fs.readFileSync(p,'utf8').replace("    return $r;",`    if (isset($r['entered_profit'])) {
        $r['net_profit']=(float)$r['entered_profit'];
        $r['gross_profit']=$r['net_profit']+$r['total_fees'];
        $r['effective_value']=(float)$r['cost']+$r['gross_profit'];
    }
    return $r;`);fs.writeFileSync(p,s);
p='db/security.sql';s=fs.readFileSync(p,'utf8').replace(' cost DECIMAL',' entered_profit DECIMAL(18,2) NULL,\n cost DECIMAL');fs.writeFileSync(p,s);
p='views/app.html';s=fs.readFileSync(p,'utf8').replaceAll('ต้นทุนแยกตามแหล่งเงิน','เงินลงทุนแยกตามแหล่งเงิน').replaceAll('ต้นทุนเทียบมูลค่าปัจจุบัน / ยอดขาย','จำนวนเงินลงทุนแต่ละรายการ').replaceAll('กำไร / ขาดทุนสุทธิรายสินทรัพย์','กำไรแต่ละการลงทุน').replaceAll('กำไรสุทธิ Realized / Unrealized','กำไรแยกตามวันขาย').replace('<option value="card">เงินบัตร</option>','<option value="card">บัตรเครดิต / บัตรกดเงินสด</option>');fs.writeFileSync(p,s);
p='assets/js/portfolio-charts.js';s=fs.readFileSync(p,'utf8').replaceAll("'เงินบัตร'","'บัตรเครดิต / บัตรกดเงินสด'").replaceAll("'ต้นทุน'","'เงินลงทุน'").replaceAll("'กำไร/ขาดทุนสุทธิ'","'กำไร'").replaceAll("'ขายแล้ว (Realized)'","'มีวันขาย'").replaceAll("'ยังถืออยู่ (Unrealized)'","'ยังไม่มีวันขาย'");
s=s.replace(",{label:'มูลค่าปัจจุบัน / ยอดขาย',data:records.map(r=>r.effective_value===null?null:Number(r.effective_value)),backgroundColor:'#14b8a6'}",'');fs.writeFileSync(p,s);
