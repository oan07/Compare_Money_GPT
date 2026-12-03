<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';getDbConnection()->exec(file_get_contents(__DIR__.'/../db/todos.sql'));echo "To-do table ready\n";
