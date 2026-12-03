<?php
if(PHP_SAPI!=='cli')exit;
require dirname(__DIR__).'/api/db.php';
$old=new PDO('sqlite:'.dirname(__DIR__).'/db/legacy/database.sqlite',null,null,[PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$old->exec('PRAGMA query_only=ON');
$new=getDbConnection();$log=[];
foreach(['cards','items','transactions','projects','keep_notes','monthly_summaries','system_configs','bank_logos'] as $table) {
 $cols=$old->query("PRAGMA table_info('$table')")->fetchAll();$pk=array_values(array_filter($cols,fn($c)=>$c['pk']))[0]['name'];
 $before=$old->query("SELECT * FROM `$table` ORDER BY `$pk`")->fetchAll();
 $after=$new->query("SELECT * FROM `$table` ORDER BY `$pk`")->fetchAll();
 if(count($before)!==count($after))throw new Exception('Count changed: '.$table);
 foreach($before as $i=>$row)foreach($cols as $c) {
   $a=$row[$c['name']];$b=$after[$i][$c['name']];
   $numeric=in_array(strtoupper($c['type']),['REAL','INTEGER','INT'],true);
   if($a===null ? $b!==null : ($numeric ? abs((float)$a-(float)$b)>0.005 : (string)$a!==(string)$b))throw new Exception('Data mismatch: '.$table.'.'.$c['name']);
 }
 $log[]='PASS: '.$table.' '.count($before).' rows; all original values matched';
}
file_put_contents(dirname(__DIR__).'/outputs/MIGRATION-VERIFICATION.txt',implode("\n",$log)."\n");
echo implode("\n",$log)."\n";
