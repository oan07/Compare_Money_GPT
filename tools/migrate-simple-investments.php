<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__.'/../api/db.php';
$pdo=getDbConnection();
if (!$pdo->query("SHOW COLUMNS FROM investments LIKE 'entered_profit'")->fetch()) {
    $pdo->exec('ALTER TABLE investments ADD COLUMN entered_profit DECIMAL(18,2) NULL AFTER cost');
}
echo "Simple investment profit field ready. Existing records retained.\n";
