<?php
/** Add card investment records without overwriting manually edited investments. Caller owns transaction. */
function syncCardInvestments(PDO $pdo): int {
    $rows=$pdo->query("SELECT i.*,c.type AS source_type FROM items i LEFT JOIN cards c ON c.id=i.card_id WHERE i.category='investment'")->fetchAll();
    $find=$pdo->prepare('SELECT id FROM investments WHERE linked_item_id=? OR id=? LIMIT 1');
    $insert=$pdo->prepare('INSERT INTO investments (id,asset_type,description,funding_type,source_id,linked_item_id,cost,purchase_date,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?)');
    $count=0;
    foreach ($rows as $r) {
        $id='legacy-'.$r['id'];
        $find->execute([$r['id'],$id]);if ($find->fetchColumn()) continue;
        $isCard=!str_starts_with($r['card_id'],'cash_') && in_array($r['source_type'],['credit','cashcard','cash','line'],true);
        $source=$r['source_type'] ? $r['card_id'] : null;
        $insert->execute([$id,'การลงทุน',$r['name'],$isCard?'card':($source?'system':'personal'),$source,$source?$r['id']:null,$r['amount'],null,'holding',trim(($r['notes'] ?? '')."\nเพิ่มจากหน้าบัตร กรุณาระบุวันซื้อและกำไรในหน้าลงทุน")]);
        $count++;
    }
    return $count;
}
