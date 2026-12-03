const fs=require('fs');const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
let p='api/card-investments.php',s=read(p);s=s.replace("    $count=0;", "    $snapshot=$pdo->prepare('UPDATE investments SET item_snapshot=?,archived=0,archive_reason=NULL WHERE id=?');\n    $count=0;");s=s.replace("        if($existing){", "        if($existing){\n            $snapshot->execute([json_encode($r,JSON_UNESCAPED_UNICODE),$existing['id']]);");s=s.replace("        $count++;", "        $snapshot->execute([json_encode($r,JSON_UNESCAPED_UNICODE),$id]);\n        $count++;");s=s.replace("        $excluded->execute([$r['id']]);if($excluded->fetchColumn())continue;", "        $excluded->execute([$r['id']]);if($excluded->fetchColumn())continue;");fs.writeFileSync(p,s);
p='api/sync.php';s=read(p);s=s.replace("        protectInvestmentCategory($data, $pdo);",`        protectInvestmentCategory($data, $pdo);
        // Snapshot the database state before replacement removes any source records.
        syncCardInvestments($pdo);`);s=s.replace("        syncCardInvestments($pdo);\n        $pdo->prepare(\"UPDATE system_configs",`        syncCardInvestments($pdo);
        $pdo->exec("UPDATE investments v LEFT JOIN items i ON (i.id=v.linked_item_id OR CONCAT('legacy-',i.id)=v.id) SET v.archived=1,v.archive_reason='source_removed' WHERE (v.linked_item_id IS NOT NULL OR v.id LIKE 'legacy-%') AND (i.id IS NULL OR i.category<>'investment')");
        $pdo->prepare("UPDATE system_configs`);fs.writeFileSync(p,s);
p='api/investments.php';s=read(p);
s=s.replace("else{$row['source_missing']=true;$row['linked_item_id']=null;$independent[]=$row;}","else{$row['source_missing']=true;$row['archived']=1;$row['archive_reason']=$row['archive_reason'] ?: 'source_missing';$row['source_snapshot']=json_decode($row['item_snapshot'] ?? 'null',true);$row['linked_item_id']=null;$independent[]=$row;}");
s=s.replace("        if($item['status']==='paid' && !str_starts_with($item['card_id'],'cash_') && $item['card_id']!=='cash')continue;",'');s=s.replace("        $row['linked_item_id']=$item['id'];", "        $row['archived']=$item['status']==='paid'?1:0;$row['archive_reason']=$item['status']==='paid'?'completed':null;\n        $row['linked_item_id']=$item['id'];");
s=s.replace("$summary = ['count'=>count($rows)","$summary = ['count'=>0");s=s.replace("        $r = investmentResult($r, $linked);", "        $r = investmentResult($r, $linked ?: ($r['source_snapshot'] ?? null));\n        if(!empty($r['archived']))continue;\n        $summary['count']++;");fs.writeFileSync(p,s);
p='assets/js/investments.js';s=read(p);
s=s.replace("const displayed=portfolio.filter(r=>", "const displayed=portfolio.filter(r=>!Number(r.archived)&&");
s=s.replace("  for(const r of displayed) {",`  const history=portfolio.filter(r=>Number(r.archived)&&(filter==='all'||r.funding_type===filter));
  for(const r of [...displayed,...history]) {
    if(Number(r.archived) && !container.querySelector('.investment-history-heading')){const header=document.createElement('h3');header.className='investment-history-heading';header.textContent='ประวัติ / รายการต้นทางไม่อยู่แล้ว — ไม่รวมในยอดปัจจุบัน';container.append(header);}`);
s=s.replace("    el.dataset.investmentId=r.id;","    el.dataset.investmentId=r.id;if(Number(r.archived))el.classList.add('investment-archived');");
s=s.replace("(r.cash_profit?'เงินลงทุน + กำไร = เงินรวม '+formatMoney(r.effective_value)","(r.cash_profit?(r.net_profit===null?'เงินลงทุน '+formatMoney(r.cost)+' • ยังไม่ทราบกำไร':'เงินลงทุน + กำไร = เงินรวม '+formatMoney(r.effective_value))");
s=s.replace("if(!displayed.length) container.textContent", "if(!displayed.length&&!history.length) container.textContent");
s=s.replace("  if(existing?.calculation_mode==='card_installments')", "  if(existing?.source_missing){restoreInvestmentSource(existing);return;}\n  if(existing?.calculation_mode==='card_installments')");
s+=`\nfunction restoreInvestmentSource(record){
 const snapshot=record.source_snapshot;
 openAddItemModal(null,'investment');
 document.getElementById('modal-item-title').textContent='กู้รายการลงทุน — ตรวจข้อมูลก่อนบันทึก';
 const fieldMap={'item-id':'id','item-name':'name','item-amount':'amount','item-borrower':'borrower','item-due-date':'due_date','item-monthly-payment':'monthly_payment','item-remaining-installments':'remaining_installments','item-current-installment':'current_installment','item-status':'status','item-notes':'notes'};
 for(const [element,field] of Object.entries(fieldMap))document.getElementById(element).value=snapshot?.[field] ?? ({id:record.id.startsWith('legacy-')?record.id.slice(7):'',name:record.description,amount:record.cost,notes:record.notes,status:'unpaid'}[field]??'');
 const source=snapshot?.card_id||record.source_id||'cash_bank';
 const select=document.getElementById('item-card-id');select.value=[...select.options].some(o=>o.value===source)?source:'cash_bank';
 const mapped=snapshot?{cardId:snapshot.card_id,category:'investment',installmentInfo:snapshot.installment_info}:null;
 document.getElementById('item-cash-profit').value=mapped?(cashInvestmentProfit(mapped)??''):(record.net_profit??'');
 updateModalInstallmentPreview();
}
`;
fs.writeFileSync(p,s);
p='db/security.sql';s=read(p).replace(' notes TEXT NULL,',' item_snapshot LONGTEXT NULL,\n archived TINYINT NOT NULL DEFAULT 0,\n archive_reason VARCHAR(40) NULL,\n notes TEXT NULL,');fs.writeFileSync(p,s);
