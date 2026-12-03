<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';require __DIR__.'/../api/card-investments.php';
$p=getDbConnection();
$ids=['legacy-item-1791185661429','legacy-item-1791185867006'];
$q=$p->prepare('SELECT * FROM investments WHERE id IN (?,?)');$q->execute($ids);$records=$q->fetchAll();
file_put_contents(__DIR__.'/../work/backups/high-medium-repair/recovered-investments.json',json_encode($records,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT));
$p->beginTransaction();
try {
 foreach($records as $r){
  if($r['funding_type']!=='personal'||!$r['archived'])continue;
  $id=substr($r['id'],7);$find=$p->prepare('SELECT id FROM items WHERE id=?');$find->execute([$id]);if($find->fetchColumn())continue;
  $info='เงินลงทุน: '.(float)$r['cost'].' | กำไร: '.($r['entered_profit']===null?'ยังไม่ทราบ':(float)$r['entered_profit']);
  $p->prepare('INSERT INTO items(id,card_id,name,amount,category,installment_info,status,notes) VALUES(?,?,?,?,?,?,?,?)')->execute([$id,'cash_bank',$r['description'],$r['cost'],'investment',$info,'unpaid',$r['notes']]);
 }
 syncCardInvestments($p);
 $p->exec("UPDATE system_configs SET config_value=CAST(config_value AS UNSIGNED)+1 WHERE config_key='app_data_revision'");
 $p->commit();echo "Restored requested cash investments; unknown profit preserved\n";
}catch(Throwable $e){$p->rollBack();throw $e;}
