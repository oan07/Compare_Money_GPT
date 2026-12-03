<?php
if(PHP_SAPI!=='cli')exit;
require dirname(__DIR__).'/api/db.php';
$pdo=getDbConnection();
$check=$pdo->prepare('SELECT id FROM users WHERE username=?');$check->execute(['admin']);
if(!$check->fetchColumn()) {
 $password=bin2hex(random_bytes(10));
 $pdo->prepare('INSERT INTO users(username,password_hash) VALUES(?,?)')->execute(['admin',password_hash($password,PASSWORD_DEFAULT)]);
 file_put_contents(dirname(__DIR__).'/outputs/LOCAL-LOGIN.txt',"Local URL: http://localhost/Compare_Money_GPT/\nUsername: admin\nPassword: ".$password."\nKeep this file private. Do not upload outputs/ or work/ to hosting.\n");
}
file_put_contents(dirname(__DIR__).'/outputs/.htaccess','Require all denied');
echo "Local admin ready; credentials saved in outputs/LOCAL-LOGIN.txt\n";
