<?php
require __DIR__.'/../auth.php';requireLogin(true);
header('Content-Type: application/json; charset=utf-8');
require __DIR__.'/db.php';$p=getDbConnection();$user=$_SESSION['user_id'];
if($_SERVER['REQUEST_METHOD']==='GET'){
 $q=$p->prepare('SELECT * FROM todos WHERE user_id=? AND deleted=0 ORDER BY completed, priority="high" DESC, due_date IS NULL, due_date, id DESC');$q->execute([$user]);sendJsonResponse(['success'=>true,'tasks'=>$q->fetchAll()]);
}
checkCsrf();$d=getJsonInput();$id=$d['id']??null;
if($id){$q=$p->prepare('SELECT id FROM todos WHERE id=? AND user_id=?');$q->execute([$id,$user]);if(!$q->fetchColumn())sendJsonResponse(['success'=>false,'error'=>'ไม่พบงาน'],404);}
if($_SERVER['REQUEST_METHOD']==='DELETE' && $id){$p->prepare('UPDATE todos SET deleted=1 WHERE id=? AND user_id=?')->execute([$id,$user]);sendJsonResponse(['success'=>true]);}
if($_SERVER['REQUEST_METHOD']!=='POST')sendJsonResponse(['success'=>false],405);
if($id && isset($d['restore'])){$p->prepare('UPDATE todos SET deleted=0 WHERE id=? AND user_id=?')->execute([$id,$user]);sendJsonResponse(['success'=>true]);}
if($id && isset($d['board_status']) && !isset($d['title'])){
 if(!in_array($d['board_status'],['todo','doing','done'],true))sendJsonResponse(['success'=>false,'error'=>'สถานะไม่ถูกต้อง'],422);
 $p->prepare('UPDATE todos SET board_status=?,completed=? WHERE id=? AND user_id=?')->execute([$d['board_status'],$d['board_status']==='done'?1:0,$id,$user]);sendJsonResponse(['success'=>true]);
}
if($id && isset($d['completed']) && !isset($d['title'])){$p->prepare("UPDATE todos SET completed=?,board_status=IF(?=1,'done','todo') WHERE id=? AND user_id=?")->execute([!empty($d['completed'])?1:0,!empty($d['completed'])?1:0,$id,$user]);sendJsonResponse(['success'=>true]);}
$stage=$d['board_status']??'todo';if(!in_array($stage,['todo','doing','done'],true))sendJsonResponse(['success'=>false,'error'=>'สถานะไม่ถูกต้อง'],422);
$title=trim($d['title']??'');$due=$d['due_date']??null;$due=$due?:null;$priority=$d['priority']??'normal';
if(!$title || mb_strlen($title)>255 || !in_array($priority,['normal','high'],true))sendJsonResponse(['success'=>false,'error'=>'กรอกชื่องานไม่เกิน 255 ตัวอักษร'],422);
if($due){$date=DateTime::createFromFormat('!Y-m-d',$due);if(!$date || $date->format('Y-m-d')!==$due)sendJsonResponse(['success'=>false,'error'=>'วันที่ไม่ถูกต้อง'],422);}
if($id)$p->prepare('UPDATE todos SET title=?,notes=?,due_date=?,priority=?,board_status=?,completed=? WHERE id=? AND user_id=?')->execute([$title,$d['notes']??'',$due,$priority,$stage,$stage==='done'?1:0,$id,$user]);
else{$p->prepare('INSERT INTO todos(user_id,title,notes,due_date,priority,board_status,completed) VALUES(?,?,?,?,?,?,?)')->execute([$user,$title,$d['notes']??'',$due,$priority,$stage,$stage==='done'?1:0]);$id=$p->lastInsertId();}
sendJsonResponse(['success'=>true,'id'=>$id]);
