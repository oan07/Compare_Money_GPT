<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';$p=getDbConnection();$p->exec(file_get_contents(__DIR__.'/../db/project-extras.sql'));
foreach(['project_photos','project_comments'] as $table){if(!$p->query("SHOW COLUMNS FROM $table LIKE 'deleted'")->fetch())$p->exec("ALTER TABLE $table ADD COLUMN deleted TINYINT NOT NULL DEFAULT 0");}
echo "Project photos and comments ready\n";
