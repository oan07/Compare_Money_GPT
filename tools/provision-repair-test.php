<?php
if(PHP_SAPI!=='cli')exit;
$config=require __DIR__.'/../config.php';
$p=new PDO('mysql:host='.$config['host'].';port='.$config['port'].';charset=utf8mb4',$config['username'],$config['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$database='compare_money_repair_test';
if(($argv[1]??'')==='cleanup'){$p->exec("DROP DATABASE IF EXISTS `$database`");echo "Removed disposable test database\n";exit;}
if($p->query("SHOW DATABASES LIKE '$database'")->fetchColumn())throw new Exception('Test database already exists; preserve it for inspection');
$p->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");$p->exec("USE `$database`");
foreach(['schema_mysql.sql','security.sql','todos.sql','budget-plans.sql','project-extras.sql'] as $file){$sql=ltrim(file_get_contents(__DIR__.'/../db/'.$file),"\xEF\xBB\xBF");$p->exec($sql);}
$p->prepare('INSERT INTO users(username,password_hash) VALUES(?,?)')->execute(['repair-test',password_hash('local-repair-test-only',PASSWORD_DEFAULT)]);
echo "Disposable test database ready\n";
