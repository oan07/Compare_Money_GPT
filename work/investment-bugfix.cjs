const fs=require('fs');let p='assets/js/investments.js',s=fs.readFileSync(p,'utf8');s=s.replace('async function loadInvestments() {','let portfolioLoadVersion=0;\nasync function loadInvestments() {\n  const version=++portfolioLoadVersion;').replace('    portfolio = data.investments;','    if(version!==portfolioLoadVersion)return;\n    portfolio = data.investments;');s=s.replace('modal.remove();await loadInvestments();',"modal.remove();portfolioFocusId=null;portfolioRecordIds=null;portfolioStatusFilter='all';portfolioOnlyValued=false;document.getElementById('portfolio-source').value='all';await loadInvestments();");s=s.replace("if(response.ok)await loadInvestments();", "if(response.ok){portfolioFocusId=null;portfolioRecordIds=null;portfolioStatusFilter='all';portfolioOnlyValued=false;await loadInvestments();}");s=s.replace("  const r=existing ||", "  if(id&&!existing){showToast('ไม่พบรายการ กรุณาโหลดหน้าใหม่','warning');return;}\n  const r=existing ||");s=s.replace("payload.linked_item_id=payload.source_id===r.source_id?r.linked_item_id:null;", "payload.linked_item_id=payload.source_id===r.source_id?(r.linked_item_id || (r.id?.startsWith('legacy-') && items.some(i=>i.id===r.id.slice(7))?r.id.slice(7):null)):null;");fs.writeFileSync(p,s);
p='api/card-investments.php';s=fs.readFileSync(p,'utf8').replace("    $insert=$pdo", "    $excluded=$pdo->prepare('SELECT item_id FROM investment_card_exclusions WHERE item_id=?');\n    $insert=$pdo").replace("        $find->execute([$r['id'],$id]);if ($find->fetchColumn()) continue;", "        $excluded->execute([$r['id']]);if($excluded->fetchColumn())continue;\n        $find->execute([$r['id'],$id]);if ($find->fetchColumn()) continue;");fs.writeFileSync(p,s);
p='api/investments.php';s=fs.readFileSync(p,'utf8').replace("    $pdo->prepare('DELETE FROM investments WHERE id=?')->execute([$data['id'] ?? '']);",`    $pdo->beginTransaction();
    try {
        $q=$pdo->prepare('SELECT id,linked_item_id FROM investments WHERE id=? FOR UPDATE');$q->execute([$data['id'] ?? '']);$row=$q->fetch();
        if($row){
            $itemId=$row['linked_item_id'] ?: (str_starts_with($row['id'],'legacy-') ? substr($row['id'],7) : null);
            if($itemId)$pdo->prepare('INSERT IGNORE INTO investment_card_exclusions (item_id) VALUES (?)')->execute([$itemId]);
            $pdo->prepare('DELETE FROM investments WHERE id=?')->execute([$row['id']]);
        }
        $pdo->commit();
    } catch(Throwable $e){if($pdo->inTransaction())$pdo->rollBack();sendJsonResponse(['success'=>false,'error'=>'ลบไม่ได้ กรุณาลองอีกครั้ง'],500);}`);
s=s.replace("$id=$data['id'] ?? bin2hex",`if (!empty($data['linked_item_id'])) {
    $q=$pdo->prepare('SELECT id FROM investments WHERE linked_item_id=?');$q->execute([$data['linked_item_id']]);$owner=$q->fetchColumn();
    if($owner && $owner!==($data['id'] ?? null))invalidInvestment('รายการบัตรนี้มีการลงทุนเชื่อมอยู่แล้ว กรุณาแก้ไขรายการเดิม');
}
$id=$data['id'] ?? bin2hex`);fs.writeFileSync(p,s);
