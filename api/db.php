<?php
function getDbConnection() {
    static $pdo = null;
    if ($pdo) return $pdo;
    $config = require __DIR__.'/../config.php';
    $pdo = new PDO('mysql:host='.$config['host'].';port='.$config['port'].';dbname='.$config['database'].';charset=utf8mb4', $config['username'], $config['password'], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false]);
    return $pdo;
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
    foreach (['cards', 'items', 'transactions', 'projects', 'keepNotes'] as $key) {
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
