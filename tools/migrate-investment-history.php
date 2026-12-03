<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';$p=getDbConnection();
foreach(['item_snapshot'=>'LONGTEXT NULL','archived'=>'TINYINT NOT NULL DEFAULT 0','archive_reason'=>'VARCHAR(40) NULL'] as $name=>$type){if(!$p->query("SHOW COLUMNS FROM investments LIKE '$name'")->fetch())$p->exec("ALTER TABLE investments ADD COLUMN `$name` $type");}
echo "Investment history columns ready\n";
