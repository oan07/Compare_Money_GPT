<?php
require __DIR__.'/../auth.php';requireLogin(true);
require __DIR__.'/db.php';$p=getDbConnection();$user=$_SESSION['user_id'];
if($_SERVER['REQUEST_METHOD']==='GET'&&isset($_GET['photo'])){
 $q=$p->prepare('SELECT mime,image_data FROM project_photos WHERE id=? AND user_id=?');$q->execute([$_GET['photo'],$user]);$photo=$q->fetch();
 if(!$photo){http_response_code(404);exit;}
 header('Content-Type: '.$photo['mime']);header('X-Content-Type-Options: nosniff');header('Cache-Control: private, max-age=3600');echo $photo['image_data'];exit;
}
header('Content-Type: application/json; charset=utf-8');
$method=$_SERVER['REQUEST_METHOD'];
if(in_array($method,['POST','DELETE','PATCH'],true)){checkCsrf();$data=isset($_FILES['image'])?$_POST:getJsonInput();}elseif($method==='GET')$data=$_GET;else sendJsonResponse(['error'=>'Method not allowed'],405);
$project=$data['project_id']??'';
if(!is_string($project)||strlen($project)>190)sendJsonResponse(['error'=>'เป้าหมายไม่ถูกต้อง'],422);
$q=$p->prepare('SELECT id FROM projects WHERE id=?');$q->execute([$project]);if(!$q->fetchColumn())sendJsonResponse(['error'=>'ไม่พบเป้าหมาย กรุณาบันทึกเป้าหมายก่อน'],404);
if($method==='GET'){
 $deleted=($data['trash']??'')==='1'?1:0;
 $q=$p->prepare('SELECT id FROM project_photos WHERE user_id=? AND project_id=? AND deleted=? ORDER BY id DESC');$q->execute([$user,$project,$deleted]);$photos=$q->fetchAll();
 $q=$p->prepare('SELECT c.id,c.body,UNIX_TIMESTAMP(c.created_at) created_time,u.username FROM project_comments c JOIN users u ON u.id=c.user_id WHERE c.user_id=? AND c.project_id=? AND c.deleted=? ORDER BY c.id DESC LIMIT 100');$q->execute([$user,$project,$deleted]);
 sendJsonResponse(['success'=>true,'photos'=>$photos,'comments'=>$q->fetchAll()]);
}
if(in_array($method,['DELETE','PATCH'],true)){
 $table=($data['kind']??'')==='photo'?'project_photos':(($data['kind']??'')==='comment'?'project_comments':null);
 if(!$table||!is_numeric($data['id']??null))sendJsonResponse(['error'=>'รายการไม่ถูกต้อง'],422);
 $p->beginTransaction();
 try{
  $p->prepare('SELECT id FROM projects WHERE id=? FOR UPDATE')->execute([$project]);
  $q=$p->prepare("SELECT id FROM $table WHERE id=? AND user_id=? AND project_id=?");$q->execute([$data['id'],$user,$project]);if(!$q->fetchColumn()){$p->rollBack();sendJsonResponse(['error'=>'ไม่พบรายการ'],404);}
  if($method==='PATCH'&&$table==='project_photos'){$q=$p->prepare('SELECT COUNT(*) FROM project_photos WHERE user_id=? AND project_id=? AND deleted=0 AND id<>?');$q->execute([$user,$project,$data['id']]);if($q->fetchColumn()>=5){$p->rollBack();sendJsonResponse(['error'=>'แนบได้สูงสุด 5 รูป ลบรูปที่ไม่ใช้ก่อนกู้คืน'],422);}}
  $p->prepare("UPDATE $table SET deleted=? WHERE id=? AND user_id=? AND project_id=?")->execute([$method==='DELETE'?1:0,$data['id'],$user,$project]);$p->commit();
 }catch(Throwable $e){$p->rollBack();sendJsonResponse(['error'=>'เปลี่ยนรายการไม่สำเร็จ'],500);}
 sendJsonResponse(['success'=>true]);
}
if(isset($_FILES['image'])){
 $file=$_FILES['image'];if($file['error']!==UPLOAD_ERR_OK||$file['size']>2*1024*1024)sendJsonResponse(['error'=>'รูปต้องมีขนาดไม่เกิน 2 MB และอัปโหลดสำเร็จ'],422);
 $mime=(new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);$size=@getimagesize($file['tmp_name']);
 if(!in_array($mime,['image/jpeg','image/png','image/webp'],true)||!$size||$size[0]*$size[1]>20000000)sendJsonResponse(['error'=>'รองรับ JPG, PNG, WebP เท่านั้น และรูปต้องไม่ใหญ่เกิน 20 ล้านพิกเซล'],422);
 $p->beginTransaction();
 try{
  $p->prepare('SELECT id FROM projects WHERE id=? FOR UPDATE')->execute([$project]);
  $q=$p->prepare('SELECT COUNT(*) FROM project_photos WHERE user_id=? AND project_id=? AND deleted=0');$q->execute([$user,$project]);if($q->fetchColumn()>=5){$p->rollBack();sendJsonResponse(['error'=>'แนบได้สูงสุด 5 รูปต่อเป้าหมาย'],422);}
  $p->prepare('INSERT INTO project_photos(user_id,project_id,mime,image_data) VALUES(?,?,?,?)')->execute([$user,$project,$mime,file_get_contents($file['tmp_name'])]);$p->commit();
 }catch(Throwable $e){$p->rollBack();sendJsonResponse(['error'=>'บันทึกรูปไม่สำเร็จ'],500);}
}else{
 if(!is_string($data['body']??null))sendJsonResponse(['error'=>'ใส่คอมเมนต์เป็นข้อความ'],422);
 $body=trim($data['body']);if(!$body||mb_strlen($body)>2000)sendJsonResponse(['error'=>'ใส่คอมเมนต์ 1–2,000 ตัวอักษร'],422);
 $p->prepare('INSERT INTO project_comments(user_id,project_id,body) VALUES(?,?,?)')->execute([$user,$project,$body]);
}
sendJsonResponse(['success'=>true]);
