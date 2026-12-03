<?php
/**
 * Aun, Management - Database Connection & Helper (SQLite / MySQL)
 * Default Engine: SQLite (Fully Portable Single-File Database)
 * File Location: db/database.sqlite
 * Zero setup: Automatically initializes database and tables if missing
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// Database Driver ('sqlite' by default for portability, or 'mysql')
define('DB_DRIVER', getenv('DB_DRIVER') ?: 'sqlite');

// SQLite Path (db/database.sqlite - ย้ายโฟลเดอร์ไปเครื่องไหนก็ทำงานได้ทันที 100%)
define('SQLITE_FILE', __DIR__ . '/../db/database.sqlite');

// MySQL Credentials (กรณีต้องการสลับไปใช้ MySQL ในอนาคต)
define('DB_HOST', getenv('DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'compare_money');
define('DB_USER', getenv('DB_USER') ?: 'root');
define('DB_PASS', getenv('DB_PASS') ?: '');

function getDbConnection() {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    try {
        if (DB_DRIVER === 'sqlite') {
            $dbDir = dirname(SQLITE_FILE);
            if (!is_dir($dbDir)) {
                mkdir($dbDir, 0777, true);
            }

            $isNew = !file_exists(SQLITE_FILE) || filesize(SQLITE_FILE) === 0;

            $pdo = new PDO("sqlite:" . SQLITE_FILE, null, null, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
            ]);

            // SQLite performance and integrity settings
            $pdo->exec('PRAGMA foreign_keys = ON;');
            $pdo->exec('PRAGMA journal_mode = WAL;');

            if ($isNew) {
                initSqliteDatabase($pdo);
            } else {
                // Verify tables exist
                $stmt = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='cards'");
                if (!$stmt->fetch()) {
                    initSqliteDatabase($pdo);
                }
            }

            return $pdo;
        } else {
            // MySQL Connection
            $dsn = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=utf8mb4";
            $options = [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
            ];
            $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
            return $pdo;
        }
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'driver'  => DB_DRIVER,
            'error'   => 'Database connection failed: ' . $e->getMessage(),
            'hint'    => DB_DRIVER === 'sqlite' 
                ? 'โปรดตรวจสอบว่า PHP เปิดใช้งานส่วนขยาย pdo_sqlite แล้วหรือยัง' 
                : 'โปรดตรวจสอบการเชื่อมต่อ MySQL ใน api/db.php'
        ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit();
    }
}

/**
 * Automatically create tables and seed initial data if database is fresh
 */
function initSqliteDatabase($pdo) {
    $schemaFile = __DIR__ . '/../db/schema_sqlite.sql';
    if (file_exists($schemaFile)) {
        $sql = file_get_contents($schemaFile);
        $pdo->exec($sql);
    }

    $seedFile = __DIR__ . '/../db/seed_sqlite.sql';
    if (file_exists($seedFile)) {
        $seedSql = file_get_contents($seedFile);
        $pdo->exec($seedSql);
    }
}

function sendJsonResponse($data, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit();
}

function getJsonInput() {
    $raw = file_get_contents('php://input');
    if (empty($raw)) return [];
    $object = json_decode($raw);
    if (json_last_error() !== JSON_ERROR_NONE || !is_object($object)) {
        sendJsonResponse(['success' => false, 'error' => 'Expected a JSON object'], 400);
    }
    foreach (['cards', 'items', 'transactions', 'projects', 'keepNotes', 'trelloBoards'] as $key) {
        if (property_exists($object, $key) && !is_array($object->$key)) {
            sendJsonResponse(['success' => false, 'error' => "Expected an array for $key"], 400);
        }
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function protectInvestmentCategory(&$data, $pdo) {
    $stored = $pdo->query("SELECT config_value FROM system_configs WHERE config_key = 'customDropdowns'")->fetchColumn();
    $old = json_decode($stored ?: '{}', true) ?: [];
    $incoming = $data['config']['customDropdowns'] ?? $old;
    $options = is_string($incoming) ? (json_decode($incoming, true) ?: []) : $incoming;
    if (!is_array($options)) $options = $old;
    $aliases = array_merge($old['investmentAliases'] ?? [], $options['investmentAliases'] ?? []);
    foreach (array_merge($old['item_categories'] ?? [], $options['item_categories'] ?? []) as $option) {
        foreach (['name', 'shortName'] as $field) {
            $label = preg_replace('/[^\p{L}\p{M}\p{N}]/u', '', mb_strtolower((string)($option[$field] ?? '')));
            if (in_array($label, ['ลงทุน', 'investment'], true) && ($option['id'] ?? '') !== 'investment') $aliases[] = $option['id'];
        }
    }
    $aliases = array_values(array_unique(array_filter($aliases, 'is_string')));
    $locked = ['id'=>'investment', 'name'=>'📈 ลงทุน (เช่น กองทุน/หุ้น/ทอง/คริปโต)', 'shortName'=>'ลงทุน'];
    $list = $options['item_categories'] ?? $old['item_categories'] ?? [];
    if ($list) {
        $options['item_categories'] = array_merge([$locked], array_values(array_filter($list, function($o) use ($aliases) {
            return ($o['id'] ?? '') !== 'investment' && !in_array($o['id'] ?? '', $aliases, true);
        })));
    }
    $options['investmentAliases'] = $aliases;
    if (isset($data['items'])) {
        foreach ($data['items'] as &$item) if (in_array($item['category'] ?? '', $aliases, true)) $item['category'] = 'investment';
        unset($item);
    }
    if (isset($data['config']['customDropdowns'])) $data['config']['customDropdowns'] = $options;
}
