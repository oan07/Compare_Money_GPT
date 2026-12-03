<?php
require __DIR__.'/../auth.php';
requireLogin(true);
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/db.php';
require __DIR__.'/investment-math.php';
$pdo = getDbConnection();
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $rows = $pdo->query('SELECT * FROM investments ORDER BY created_at DESC, id')->fetchAll();
    $summary = ['count'=>count($rows),'cost'=>0,'value'=>0,'gross'=>0,'net'=>0,'realized'=>0,'unrealized'=>0,'unvalued'=>0,'card'=>['cost'=>0,'net'=>0],'personal'=>['cost'=>0,'net'=>0],'system'=>['cost'=>0,'net'=>0]];
    foreach ($rows as &$r) {
        $linked = null;
        if ($r['linked_item_id']) { $stmt=$pdo->prepare('SELECT * FROM items WHERE id=?'); $stmt->execute([$r['linked_item_id']]); $linked=$stmt->fetch() ?: null; }
        $r = investmentResult($r, $linked);
        $summary['cost'] += (float)$r['cost'];
        $summary[$r['funding_type']]['cost'] += (float)$r['cost'];
        if ($r['net_profit'] === null) { $summary['unvalued']++; continue; }
        $summary['value'] += $r['effective_value']; $summary['gross'] += $r['gross_profit']; $summary['net'] += $r['net_profit'];
        $summary[$r['status']==='sold'?'realized':'unrealized'] += $r['net_profit'];
        $summary[$r['funding_type']]['net'] += $r['net_profit'];
    }
    unset($r);
    sendJsonResponse(['success'=>true,'investments'=>$rows,'summary'=>$summary]);
}
checkCsrf();
$data=getJsonInput();
if ($method === 'DELETE') {
    $pdo->prepare('DELETE FROM investments WHERE id=?')->execute([$data['id'] ?? '']);
    sendJsonResponse(['success'=>true]);
}
if ($method !== 'POST') sendJsonResponse(['success'=>false,'error'=>'Method not allowed'],405);
function invalidInvestment($message) { sendJsonResponse(['success'=>false,'error'=>$message],422); }
if (array_key_exists('profit', $data)) {
    if (!is_numeric($data['profit']) || !is_finite((float)$data['profit']) || abs((float)$data['profit'])>9999999999999999) invalidInvestment('กำไรไม่ถูกต้อง');
    $data['entered_profit'] = $data['profit'];
    // The simplified form preserves legacy valuation and fee data when editing.
    if (!empty($data['id'])) {
        $s=$pdo->prepare('SELECT * FROM investments WHERE id=?'); $s->execute([$data['id']]); $old=$s->fetch();
        if ($old) foreach (['current_value','sale_value','interest_fees','linked_costs_enabled'] as $field) $data[$field]=$old[$field];
    }
    if ($data['status']==='sold' && ($data['sale_value'] ?? null)===null) $data['sale_value']=0;
}
foreach (['asset_type','description','funding_type','status','cost','purchase_date'] as $key) if (!isset($data[$key]) || $data[$key]==='') invalidInvestment('กรุณากรอกข้อมูลให้ครบ: '.$key);
if (!in_array($data['funding_type'],['card','personal','system'],true) || !in_array($data['status'],['holding','sold'],true)) invalidInvestment('สถานะหรือแหล่งเงินไม่ถูกต้อง');
foreach (['cost','current_value','sale_value','interest_fees'] as $key) {
    if (($data[$key] ?? '')==='') $data[$key]=null;
    if ($data[$key] !== null && (!is_numeric($data[$key]) || !is_finite((float)$data[$key]) || (float)$data[$key]<0 || (float)$data[$key]>9999999999999999)) invalidInvestment('จำนวนเงินไม่ถูกต้อง');
}
function validInvestmentDate($v) { if (!is_string($v)) return false; $d=DateTime::createFromFormat('!Y-m-d',$v); return $d && $d->format('Y-m-d')===$v; }
if (!validInvestmentDate($data['purchase_date'])) invalidInvestment('วันที่ซื้อไม่ถูกต้อง');
if ($data['status']==='sold' && ($data['sale_value']===null || !validInvestmentDate($data['sale_date'] ?? '') || $data['sale_date']<$data['purchase_date'])) invalidInvestment('กรุณากรอกยอดขายและวันที่ขายหลังวันที่ซื้อ');
if ($data['status']==='holding') { $data['sale_date']=null; $data['sale_value']=null; }
if ($data['funding_type']!=='personal') {
    $s=$pdo->prepare('SELECT type FROM cards WHERE id=?'); $s->execute([$data['source_id'] ?? '']); $type=$s->fetchColumn();
    if (!$type || ($data['funding_type']==='card' && !in_array($type,['credit','cashcard','cash','line'],true))) invalidInvestment('กรุณาเลือกแหล่งเงินที่ถูกต้อง');
} else $data['source_id']=null;
if (!empty($data['linked_item_id'])) {
    $s=$pdo->prepare('SELECT card_id FROM items WHERE id=?'); $s->execute([$data['linked_item_id']]);
    if ($s->fetchColumn()!==$data['source_id']) invalidInvestment('รายการที่เชื่อมโยงต้องใช้แหล่งเงินเดียวกัน');
}
$id=$data['id'] ?? bin2hex(random_bytes(16));
if (!is_string($id) || strlen($id)>190) invalidInvestment('รหัสไม่ถูกต้อง');
$data['linked_fees_snapshot']=null;
$data['linked_costs_enabled']=($data['linked_costs_enabled'] ?? 0)==1 ? 1 : 0;
if ($data['status']==='sold') {
    $linked=null;
    if (!empty($data['linked_item_id'])) { $s=$pdo->prepare('SELECT * FROM items WHERE id=?'); $s->execute([$data['linked_item_id']]); $linked=$s->fetch() ?: null; }
    $data['interest_fees']=$data['interest_fees'] ?? 0;
    $data['current_value']=$data['current_value'] ?? null;
    $data['linked_fees_snapshot']=investmentResult($data,$linked)['linked_fees'];
}
$fields=['asset_type','description','funding_type','source_id','linked_item_id','cost','current_value','sale_value','purchase_date','sale_date','status','interest_fees','linked_fees_snapshot','linked_costs_enabled','notes','entered_profit'];
$values=[$id]; foreach ($fields as $field) $values[]=$data[$field] ?? ($field==='interest_fees'?0:null);
$updates=implode(',',array_map(fn($f)=>"`$f`=VALUES(`$f`)",$fields));
try {
    $pdo->prepare('INSERT INTO investments (id,'.implode(',',$fields).') VALUES ('.implode(',',array_fill(0,count($values),'?')).') ON DUPLICATE KEY UPDATE '.$updates)->execute($values);
} catch (PDOException $e) { invalidInvestment('บันทึกไม่ได้: ตรวจว่ารายการบัตรนี้เชื่อมกับการลงทุนอื่นแล้วหรือไม่'); }
sendJsonResponse(['success'=>true,'id'=>$id]);
