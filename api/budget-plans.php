<?php
require __DIR__.'/../auth.php';requireLogin(true);
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/db.php';$p=getDbConnection();$user=$_SESSION['user_id'];
if($_SERVER['REQUEST_METHOD']==='GET'){
 if(isset($_GET['history_id'])){
  $q=$p->prepare('SELECT id,month_key,plan_json,UNIX_TIMESTAMP(saved_at) saved_time FROM budget_plan_history WHERE user_id=? AND id=? AND deleted=0');$q->execute([$user,$_GET['history_id']]);$r=$q->fetch();
  if(!$r)sendJsonResponse(['error'=>'ไม่พบประวัติ'],404);
  $r['plan']=json_decode($r['plan_json'],true);unset($r['plan_json']);sendJsonResponse(['success'=>true,'entry'=>$r]);
 }
 if(isset($_GET['history'])){
  $where='user_id=? AND deleted=?';$params=[$user,($_GET['deleted']??'')==='1'?1:0];
  if(!empty($_GET['month'])){if(!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',$_GET['month']))sendJsonResponse(['error'=>'เดือนผิดรูปแบบ'],422);$where.=' AND month_key=?';$params[]=$_GET['month'];}
  if(!empty($_GET['before'])){$where.=' AND id<?';$params[]=(int)$_GET['before'];}
  $q=$p->prepare("SELECT id,month_key,plan_json,UNIX_TIMESTAMP(saved_at) saved_time FROM budget_plan_history WHERE $where ORDER BY id DESC LIMIT 21");$q->execute($params);$entries=$q->fetchAll();$more=count($entries)>20;$entries=array_slice($entries,0,20);
  foreach($entries as &$r){$plan=json_decode($r['plan_json'],true);$r['income']=$plan['income'];$r['row_count']=count($plan['rows']);unset($r['plan_json']);}unset($r);
  sendJsonResponse(['success'=>true,'entries'=>$entries,'more'=>$more]);
 }
 $month=$_GET['month']??'';
 if(!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',$month))sendJsonResponse(['error'=>'เดือนผิดรูปแบบ'],422);
 $q=$p->prepare('SELECT plan_json FROM budget_plans WHERE user_id=? AND month_key=?');$q->execute([$user,$month]);
 sendJsonResponse(['success'=>true,'plan'=>($value=$q->fetchColumn())?json_decode($value,true):null]);
}
if(in_array($_SERVER['REQUEST_METHOD'],['DELETE','PATCH'],true)){
 checkCsrf();$d=getJsonInput();$id=$d['history_id']??null;
 if(!is_numeric($id)||(int)$id<=0)sendJsonResponse(['error'=>'รหัสประวัติไม่ถูกต้อง'],422);
 $q=$p->prepare('SELECT id FROM budget_plan_history WHERE id=? AND user_id=?');$q->execute([$id,$user]);if(!$q->fetchColumn())sendJsonResponse(['error'=>'ไม่พบประวัติ'],404);
 $p->prepare('UPDATE budget_plan_history SET deleted=? WHERE id=? AND user_id=?')->execute([$_SERVER['REQUEST_METHOD']==='DELETE'?1:0,$id,$user]);sendJsonResponse(['success'=>true]);
}
if($_SERVER['REQUEST_METHOD']!=='POST')sendJsonResponse(['error'=>'Method not allowed'],405);
checkCsrf();$d=getJsonInput();
if(!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',$d['month']??'')||!is_numeric($d['income']??null)||!is_finite((float)$d['income'])||$d['income']<0||$d['income']>999999999||!is_array($d['rows']??null)||count($d['rows'])>100)sendJsonResponse(['error'=>'ข้อมูลแผนไม่ถูกต้อง'],422);
foreach($d['rows'] as $r)if(!is_string($r['name']??null)||!trim($r['name'])||mb_strlen($r['name'])>255||!is_numeric($r['amount']??null)||!is_finite((float)$r['amount'])||$r['amount']<0||$r['amount']>999999999||!in_array($r['priority']??'', ['high','normal','low'],true))sendJsonResponse(['error'=>'ตรวจชื่อรายการและจำนวนเงิน'],422);
foreach($d['rows'] as $r){
 foreach(['target','saved'] as $field)if(isset($r[$field])&&(!is_numeric($r[$field])||!is_finite((float)$r[$field])||$r[$field]<0||$r[$field]>999999999))sendJsonResponse(['error'=>'ยอดเป้าหมายหรือเงินที่เก็บแล้วไม่ถูกต้อง'],422);
 if(!empty($r['targetMonth'])&&!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/',$r['targetMonth']))sendJsonResponse(['error'=>'เดือนเป้าหมายไม่ถูกต้อง'],422);
 if(($r['target']??0)>0&&empty($r['targetMonth'])&&empty($r['projectId']))sendJsonResponse(['error'=>'กรุณาระบุเดือนที่อยากถึงเป้าหมาย'],422);
}
$json=json_encode(['income'=>(float)$d['income'],'rows'=>$d['rows']],JSON_UNESCAPED_UNICODE);
$p->beginTransaction();
try{
 $p->prepare('INSERT INTO budget_plans(user_id,month_key,plan_json) VALUES(?,?,?) ON DUPLICATE KEY UPDATE plan_json=VALUES(plan_json)')->execute([$user,$d['month'],$json]);
 $p->prepare('INSERT INTO budget_plan_history(user_id,month_key,plan_json) VALUES(?,?,?)')->execute([$user,$d['month'],$json]);$id=$p->lastInsertId();
 $p->commit();
}catch(Throwable $e){$p->rollBack();sendJsonResponse(['error'=>'บันทึกแผนไม่สำเร็จ'],500);}
sendJsonResponse(['success'=>true,'history_id'=>$id]);
