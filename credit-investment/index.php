<?php
define('LOGIN_URL','../login.php');
require dirname(__DIR__).'/auth.php';
requireLogin();
readfile(__DIR__.'/index.html');
