<?php
if (PHP_SAPI !== 'cli') exit;
$root = dirname(__DIR__);
$cfg = require $root.'/config.php';
if (!preg_match('/^[a-zA-Z0-9_]+$/', $cfg['database'])) throw new Exception('Invalid database name');
$mysql = new PDO('mysql:host='.$cfg['host'].';port='.$cfg['port'].';charset=utf8mb4', $cfg['username'], $cfg['password'], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$mysql->exec('CREATE DATABASE IF NOT EXISTS `'.$cfg['database'].'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$mysql->exec('USE `'.$cfg['database'].'`');
if ($mysql->query('SHOW TABLES')->fetchColumn()) throw new Exception('Target is not empty. Migration refused; existing data unchanged.');
$sqlite = new PDO('sqlite:'.$root.'/db/legacy/database.sqlite', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$sqlite->exec('PRAGMA query_only = ON');
$sqlite->beginTransaction();
$tables = $sqlite->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN);
$schema = '';
foreach ($tables as $table) {
    if (!preg_match('/^\w+$/', $table)) throw new Exception('Invalid table');
    $cols = $sqlite->query("PRAGMA table_info('$table')")->fetchAll(); $defs = [];
    foreach ($cols as $c) {
        $type = strtoupper($c['type']);
        $sqlType = $c['pk'] ? 'VARCHAR(190)' : (str_contains($type,'INT') ? 'INT' : (str_contains($type,'REAL') ? 'DECIMAL(18,2)' : (str_contains($type,'DATETIME') ? 'DATETIME' : 'LONGTEXT')));
        $def = '`'.$c['name'].'` '.$sqlType.($c['notnull'] ? ' NOT NULL' : '');
        if ($c['dflt_value'] !== null) $def .= ' DEFAULT '.($sqlType==='LONGTEXT' && strtoupper($c['dflt_value'])!=='NULL' ? '('.$c['dflt_value'].')' : $c['dflt_value']);
        if ($c['pk']) $def .= ' PRIMARY KEY';
        $defs[] = $def;
    }
    $sql = "CREATE TABLE `$table` (".implode(',', $defs).") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";
    $schema .= $sql."\n"; $mysql->exec($sql);
}
file_put_contents($root.'/db/schema_mysql.sql', $schema);
$mysql->exec(file_get_contents($root.'/db/security.sql'));
$mysql->beginTransaction();
try {
    foreach ($tables as $table) {
        $rows = $sqlite->query("SELECT * FROM `$table`")->fetchAll();
        foreach ($rows as $row) {
            $names = array_map(fn($v)=>'`'.$v.'`', array_keys($row));
            $stmt = $mysql->prepare("INSERT INTO `$table` (".implode(',',$names).') VALUES ('.implode(',',array_fill(0,count($row),'?')).')');
            $stmt->execute(array_values($row));
        }
        $count = (int)$mysql->query("SELECT COUNT(*) FROM `$table`")->fetchColumn();
        if ($count !== count($rows)) throw new Exception('Count mismatch: '.$table);
        echo $table.': '.$count." rows verified\n";
    }
    $mysql->commit(); $sqlite->commit();
} catch (Throwable $e) { $mysql->rollBack(); throw $e; }
echo "Migration complete; original SQLite untouched.\n";
