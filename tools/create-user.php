<?php
if (PHP_SAPI !== 'cli') exit;
require dirname(__DIR__).'/api/db.php';
$username = $argv[1] ?? '';
$password = trim(stream_get_contents(STDIN));
if (!$username || strlen($password) < 12) throw new Exception('Username required; password must contain at least 12 characters on stdin.');
getDbConnection()->prepare('INSERT INTO users(username,password_hash) VALUES(?,?)')->execute([$username,password_hash($password,PASSWORD_DEFAULT)]);
echo "User created.\n";
