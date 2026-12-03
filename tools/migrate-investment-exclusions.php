<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';
getDbConnection()->exec(file_get_contents(__DIR__.'/../db/migration-investment-exclusions.sql'));
echo "Deletion exclusion table ready\n";
