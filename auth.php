<?php
ini_set('session.use_strict_mode', '1');
session_name('compare_money_session');
session_set_cookie_params(['httponly'=>true, 'secure'=>!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off', 'samesite'=>'Lax', 'path'=>'/']);
session_start();
header('Cache-Control: no-store');
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
function requireLogin(bool $api = false): void {
    if (empty($_SESSION['user_id']) || time() - ($_SESSION['last_activity'] ?? 0) > 1800) {
        unset($_SESSION['user_id']);
        if ($api) { http_response_code(401); header('Content-Type: application/json'); echo json_encode(['success'=>false,'error'=>'กรุณาเข้าสู่ระบบ']); }
        else header('Location: '.(defined('LOGIN_URL') ? LOGIN_URL : 'login.php'));
        exit;
    }
    $_SESSION['last_activity'] = time();
}
function checkCsrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) {
        http_response_code(403); exit('Invalid CSRF token');
    }
}
