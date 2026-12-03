<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';$p=getDbConnection();
if(!$p->query("SHOW COLUMNS FROM todos LIKE 'board_status'")->fetch()){
 $p->exec("ALTER TABLE todos ADD COLUMN board_status VARCHAR(20) NOT NULL DEFAULT 'todo'");
 $p->exec("UPDATE todos SET board_status='done' WHERE completed=1");
}
echo "Board status ready\n";
