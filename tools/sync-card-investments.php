<?php
if (PHP_SAPI!=='cli') exit;
require __DIR__.'/../api/db.php';
require __DIR__.'/../api/card-investments.php';
$pdo=getDbConnection();$pdo->beginTransaction();
try {$count=syncCardInvestments($pdo);$pdo->commit();echo "Added missing card investments: $count\n";} catch(Throwable $e) {$pdo->rollBack();throw $e;}
