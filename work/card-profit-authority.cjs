const fs=require('fs');let p='api/investment-math.php',s=fs.readFileSync(p,'utf8').replace('    return $r;',`    if ($linked && ($linked['category'] ?? '')==='investment') {
        $remaining=$linked['remaining_installments'] ?? (!empty($linked['total_installments']) ? max(0,(int)$linked['total_installments']-(int)($linked['current_installment'] ?: 1)+1) : 0);
        $monthly=(float)($linked['monthly_payment'] ?? 0);
        $r['cost']=(float)$linked['amount'];
        $r['description']=$linked['name'];$r['source_id']=$linked['card_id'];$r['linked_item_id']=$linked['id'];
        $r['notes']=$linked['notes'];$r['purchase_date']=null;$r['sale_date']=null;
        $r['status']=$linked['status']==='paid'?'sold':'holding';
        $r['effective_value']=$remaining>0 && $monthly>0 ? round($remaining*$monthly,2) : $r['cost'];
        $r['net_profit']=round($r['effective_value']-$r['cost'],2);$r['gross_profit']=$r['net_profit'];
        $r['linked_fees']=0;$r['total_fees']=0;
        $r['remaining_installments']=(int)$remaining;$r['monthly_payment']=$monthly;$r['card_status']=$linked['status'];
        $r['due_date']=$linked['due_date'];$r['calculation_mode']='card_installments';
    }
    return $r;`);fs.writeFileSync(p,s);
p='api/investments.php';s=fs.readFileSync(p,'utf8').replace("    $summary =",`    $cardItems=$pdo->query("SELECT i.*,c.type AS source_type FROM items i LEFT JOIN cards c ON c.id=i.card_id WHERE i.category='investment'")->fetchAll();
    $byItem=[];foreach($cardItems as $item)$byItem[$item['id']]=$item;
    $linkedRows=[];$independent=[];
    foreach($rows as $row){
        $itemId=$row['linked_item_id'] ?: (str_starts_with($row['id'],'legacy-')?substr($row['id'],7):null);
        if($itemId){if(isset($byItem[$itemId]))$linkedRows[$itemId]=$row;}
        else $independent[]=$row;
    }
    $rows=$independent;
    foreach($cardItems as $item){
        if($item['status']==='paid')continue;
        $row=$linkedRows[$item['id']] ?? ['id'=>'legacy-'.$item['id'],'asset_type'=>'การลงทุน','description'=>$item['name'],'cost'=>$item['amount'],'current_value'=>null,'sale_value'=>null,'purchase_date'=>null,'sale_date'=>null,'status'=>'holding','interest_fees'=>0,'notes'=>$item['notes']];
        $row['linked_item_id']=$item['id'];$row['source_id']=$item['card_id'];
        $row['funding_type']=!str_starts_with($item['card_id'],'cash_') && in_array($item['source_type'],['credit','cashcard','cash','line'],true)?'card':($item['source_type']?'system':'personal');
        $rows[]=$row;
    }
    $summary =`);fs.writeFileSync(p,s);
p='assets/js/investments.js';s=fs.readFileSync(p,'utf8').replace("  if(id&&!existing)","  if(existing?.calculation_mode==='card_installments'){openItemOrigin(existing.linked_item_id);return;}\n  if(!id && !Object.keys(seed).length){openAddItemModal(null,'investment');return;}\n  if(id&&!existing)");s=s.replace("  if(!confirm('ลบสินทรัพย์", "  const linked=portfolio.find(r=>r.id===id);\n  if(linked?.calculation_mode==='card_installments'){deleteItem(linked.linked_item_id);return;}\n  if(!confirm('ลบสินทรัพย์");s=s.replace("กรอกกำไรที่ได้รับโดยตรง ถ้าขาดทุนให้ใส่จำนวนติดลบ เช่น -500 • วันขายเว้นว่างได้","กำไรจากรายการบัตร = ยอดผ่อนต่อเดือน × งวดที่เหลือ − จำนวนเงิน • ใช้ข้อมูลเดียวกับหน้าบัตร");s=s.replace("    el.querySelectorAll('button')[0]",`    if(r.calculation_mode==='card_installments') {
      const details=document.createElement('p');details.textContent='ยอดผ่อน '+formatMoney(r.monthly_payment)+' × '+r.remaining_installments+' งวด = '+formatMoney(r.effective_value)+' • กำไร '+formatMoney(r.net_profit);
      el.querySelector('h3').after(details);
      const paragraphs=el.querySelectorAll('p');for(const paragraph of paragraphs)if(paragraph.textContent.startsWith('วันซื้อ:'))paragraph.textContent='กำหนดชำระ / สิ้นสุด: '+(r.due_date || 'ยังไม่ระบุ');
    }
    el.querySelectorAll('button')[0]`);fs.writeFileSync(p,s);
p='assets/js/data-links.js';s=fs.readFileSync(p,'utf8').replace("  if(!portfolioReady)await loadInvestments();","  await loadInvestments();");fs.writeFileSync(p,s);
