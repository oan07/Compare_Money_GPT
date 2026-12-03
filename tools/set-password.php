<?php
if (PHP_SAPI!=='cli') exit;
require dirname(__DIR__).'/api/db.php';
$password=trim(stream_get_contents(STDIN));
if (strlen($password)<12) throw new Exception('Password must contain at least 12 characters');
$s=getDbConnection()->prepare('UPDATE users SET password_hash=? WHERE username=?');
$s->execute([password_hash($password,PASSWORD_DEFAULT),$argv[1] ?? '']);
if (!$s->rowCount()) throw new Exception('User not found');
echo "Password updated.\n";
