<?php
if (PHP_SAPI !== 'cli') exit;
require dirname(__DIR__).'/api/db.php';
$pdo=getDbConnection();
$stmt=$pdo->prepare('INSERT INTO investments(id,asset_type,description,funding_type,source_id,linked_item_id,cost,current_value,purchase_date,status,notes) VALUES(?,?,?,?,?,?,?,NULL,NULL,?,?)');
$pdo->beginTransaction();
try {
 foreach ($pdo->query("SELECT i.*,c.type AS source_type FROM items i LEFT JOIN cards c ON c.id=i.card_id WHERE i.category='investment'")->fetchAll() as $r) {
    $id='legacy-'.$r['id'];
    $exists=$pdo->prepare('SELECT id FROM investments WHERE id=?'); $exists->execute([$id]); if ($exists->fetchColumn()) continue;
    $card=!str_starts_with($r['card_id'],'cash_') && in_array($r['source_type'],['credit','cashcard','cash','line'],true);
    $source=$card || $r['source_type'] ? $r['card_id'] : null;
    $stmt->execute([$id,'อื่น ๆ',$r['name'],$card?'card':($source?'system':'personal'),$source,$r['id'],$r['amount'],'holding',($r['notes'] ?? '')."\nนำเข้าจากรายการเดิม: ไม่ทราบวันที่ซื้อ/มูลค่าปัจจุบัน กรุณาตรวจสอบ; สถานะชำระหนี้เดิม ".$r['status'].' ไม่ใช่สถานะขายสินทรัพย์']);
 }
 $pdo->commit();
} catch(Throwable $e) { $pdo->rollBack(); throw $e; }
echo 'Investments imported: '.$pdo->query('SELECT COUNT(*) FROM investments')->fetchColumn()."\n";
