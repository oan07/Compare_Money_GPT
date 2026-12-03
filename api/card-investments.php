<?php
/** Add card investment records without overwriting manually edited investments. Caller owns transaction. */
function syncCardInvestments(PDO $pdo): int {
    $rows=$pdo->query("SELECT i.*,c.type AS source_type FROM items i LEFT JOIN cards c ON c.id=i.card_id WHERE i.category='investment'")->fetchAll();
    $find=$pdo->prepare('SELECT * FROM investments WHERE linked_item_id=? OR id=? LIMIT 1');
    $excluded=$pdo->prepare('SELECT item_id FROM investment_card_exclusions WHERE item_id=?');
    $insert=$pdo->prepare('INSERT INTO investments (id,asset_type,description,funding_type,source_id,linked_item_id,cost,purchase_date,status,notes) VALUES (?,?,?,?,?,?,?,?,?,?)');
    $snapshot=$pdo->prepare('UPDATE investments SET item_snapshot=?,archived=0,archive_reason=NULL WHERE id=?');
    $count=0;
    foreach ($rows as $r) {
        $id='legacy-'.$r['id'];
        $excluded->execute([$r['id']]);if($excluded->fetchColumn())continue;
        $find->execute([$r['id'],$id]);$existing=$find->fetch();
        $isCard=!str_starts_with($r['card_id'],'cash_') && in_array($r['source_type'],['credit','cashcard','cash','line'],true);
        $source=$r['source_type'] ? $r['card_id'] : null;
        if($existing){
            $snapshot->execute([json_encode($r,JSON_UNESCAPED_UNICODE),$existing['id']]);
            // Only untouched card imports follow card debt edits. Manual investment values stay independent.
            if($existing['purchase_date']===null && $existing['entered_profit']===null && $existing['current_value']===null && $existing['sale_value']===null){
                $pdo->prepare('UPDATE investments SET description=?,cost=?,funding_type=?,source_id=? WHERE id=?')->execute([$r['name'],$r['amount'],$isCard?'card':($source?'system':'personal'),$source,$existing['id']]);
            }
            continue;
        }
        $insert->execute([$id,'การลงทุน',$r['name'],$isCard?'card':($source?'system':'personal'),$source,$source?$r['id']:null,$r['amount'],null,'holding',trim(($r['notes'] ?? '')."\nเพิ่มจากหน้าบัตร กรุณาระบุวันซื้อและกำไรในหน้าลงทุน")]);
        $snapshot->execute([json_encode($r,JSON_UNESCAPED_UNICODE),$id]);
        $count++;
    }
    return $count;
}
