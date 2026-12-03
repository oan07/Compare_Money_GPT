<?php
require __DIR__.'/auth.php';
require __DIR__.'/api/db.php';
$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    checkCsrf();
    if (time() < ($_SESSION['retry_after'] ?? 0)) $error = 'กรุณารอสักครู่แล้วลองใหม่';
    else {
        $stmt = getDbConnection()->prepare('SELECT id, username, password_hash FROM users WHERE username = ?');
        $stmt->execute([trim($_POST['username'] ?? '')]);
        $user = $stmt->fetch();
        if ($user && password_verify($_POST['password'] ?? '', $user['password_hash'])) {
            session_regenerate_id(true);
            $_SESSION['user_id'] = $user['id']; $_SESSION['username'] = $user['username'];
            $_SESSION['last_activity'] = time(); $_SESSION['csrf'] = bin2hex(random_bytes(32));
            unset($_SESSION['attempts'], $_SESSION['retry_after']);
            header('Location: index.php'); exit;
        }
        $_SESSION['attempts'] = ($_SESSION['attempts'] ?? 0) + 1;
        if ($_SESSION['attempts'] >= 5) $_SESSION['retry_after'] = time() + 60;
        $error = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
    }
}
?><!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>เข้าสู่ระบบ | Compare Money</title><link rel="stylesheet" href="assets/css/styles.css"><link rel="stylesheet" href="assets/css/mobile.css"></head><body class="login-page"><main class="login-card"><h1>Compare Money</h1><p>เข้าสู่ระบบจัดการเงินของคุณ</p><form method="post"><input type="hidden" name="csrf" value="<?=htmlspecialchars($_SESSION['csrf'])?>"><label>ชื่อผู้ใช้<input class="form-input" name="username" required autocomplete="username" maxlength="190"></label><label>รหัสผ่าน<input class="form-input" type="password" name="password" required autocomplete="current-password"></label><p role="alert"><?=htmlspecialchars($error)?></p><button class="btn btn-primary" type="submit">เข้าสู่ระบบ</button></form></main></body></html>
