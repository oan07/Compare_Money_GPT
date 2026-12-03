<?php
/**
 * Aun, Management - Modern Financial Management Platform
 * Main PHP Entrypoint with MySQL Backend Integration
 */

// If requested with a direct API check or health
if (isset($_GET['api_check'])) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'status' => 'online',
        'server' => 'PHP ' . PHP_VERSION,
        'sqlite' => extension_loaded('pdo_sqlite') ? 'enabled' : 'missing_pdo_sqlite',
        'mysql'  => extension_loaded('pdo_mysql') ? 'enabled' : 'missing_pdo_mysql',
        'sqlite_db_exists' => file_exists(__DIR__ . '/db/database.sqlite')
    ]);
    exit();
}

// Serve the Single Page Application
require_once __DIR__ . '/index.html';
