<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';
$pdo=getDbConnection();$pdo->beginTransaction();
try {
 $pdo->query("SELECT config_value FROM system_configs WHERE config_key='app_data_revision' FOR UPDATE")->fetchColumn();
 $raw=$pdo->query("SELECT config_value FROM system_configs WHERE config_key='__projectDetails' FOR UPDATE")->fetchColumn();
 $details=json_decode($raw ?: '{}',true) ?: [];
 file_put_contents(__DIR__.'/../work/backups/high-medium-repair/project-investment-details-'.date('Ymd-His').'.json',$raw ?: '{}');
 $names=['Binance TH (BTC)','ออมทองเป๋าตังค์'];$count=0;
 foreach($names as $name){$q=$pdo->prepare('SELECT id FROM projects WHERE name=?');$q->execute([$name]);$ids=$q->fetchAll(PDO::FETCH_COLUMN);if(count($ids)!==1)continue;$details[$ids[0]]['investmentTag']='investment';$q=$pdo->prepare("SELECT id FROM investments WHERE description=? AND funding_type<>'card'");$q->execute([$name]);$sources=$q->fetchAll(PDO::FETCH_COLUMN);if(count($sources)===1)$details[$ids[0]]['investmentSourceId']=$sources[0];$count++;}
 $pdo->prepare("INSERT INTO system_configs(config_key,config_value) VALUES('__projectDetails',?) ON DUPLICATE KEY UPDATE config_value=VALUES(config_value)")->execute([json_encode($details,JSON_UNESCAPED_UNICODE)]);
 $pdo->exec("UPDATE system_configs SET config_value=CAST(config_value AS UNSIGNED)+1 WHERE config_key='app_data_revision'");
 $pdo->commit();echo "Linked $count requested goals; original investments unchanged\n";
}catch(Throwable $e){$pdo->rollBack();throw $e;}
