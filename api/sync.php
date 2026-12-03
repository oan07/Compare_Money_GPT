<?php
/**
 * Aun, Management - Unified Full State Sync API (SQLite / MySQL <-> Web App)
 * Default Engine: SQLite (Single-file database in db/database.sqlite)
 * Supports both SQLite & MySQL seamlessly
 * GET  : Fetch full application state from Database
 * POST : Save/Update entire state into Database atomically using transactions
 */

require_once __DIR__.'/../auth.php';
requireLogin(true);
if ($_SERVER['REQUEST_METHOD'] !== 'GET') checkCsrf();
header('Content-Type: application/json; charset=utf-8');
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/card-investments.php';

$pdo = getDbConnection();
$driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME); // 'sqlite' or 'mysql'
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    try {
        // 1. Fetch Cards
        $stmtCards = $pdo->query("SELECT id, name, type, bank, color, limit_amount AS `limit`, statement_day AS statementDay, due_day AS dueDay, notes FROM cards ORDER BY created_at ASC");
        $cards = $stmtCards->fetchAll();
        foreach ($cards as &$c) {
            $c['limit'] = (float)$c['limit'];
            if ($c['statementDay'] !== null) $c['statementDay'] = (int)$c['statementDay'];
            if ($c['dueDay'] !== null) $c['dueDay'] = (int)$c['dueDay'];
        }

        // 2. Fetch Items
        $stmtItems = $pdo->query("SELECT id, card_id AS cardId, name, amount, category, borrower, due_date AS dueDate, monthly_payment AS monthlyPayment, current_installment AS currentInstallment, total_installments AS totalInstallments, remaining_installments AS remainingInstallments, installment_info AS installmentInfo, status, notes FROM items ORDER BY created_at ASC");
        $items = $stmtItems->fetchAll();
        foreach ($items as &$it) {
            $it['amount'] = (float)$it['amount'];
            if ($it['monthlyPayment'] !== null) $it['monthlyPayment'] = (float)$it['monthlyPayment'];
            if ($it['currentInstallment'] !== null) $it['currentInstallment'] = (int)$it['currentInstallment'];
            if ($it['totalInstallments'] !== null) $it['totalInstallments'] = (int)$it['totalInstallments'];
            if ($it['remainingInstallments'] !== null) $it['remainingInstallments'] = (int)$it['remainingInstallments'];
        }

        // 3. Fetch Transactions
        $stmtTx = $pdo->query("SELECT id, type, date, title, amount, category, account, notes FROM transactions ORDER BY date DESC, created_at DESC");
        $transactions = $stmtTx->fetchAll();
        foreach ($transactions as &$t) {
            $t['amount'] = (float)$t['amount'];
        }

        // 4. Fetch Projects
        $stmtProj = $pdo->query("SELECT id, name, category, target_amount AS targetAmount, current_amount AS currentAmount, deadline, icon, notes FROM projects ORDER BY created_at ASC");
        $projects = $stmtProj->fetchAll();
        foreach ($projects as &$p) {
            $p['targetAmount'] = (float)$p['targetAmount'];
            $p['currentAmount'] = (float)$p['currentAmount'];
        }

        // 5. Fetch Keep Notes
        $stmtKeep = $pdo->query("SELECT id, title, body, tag, color, pinned, checklist, attachments, created_at AS createdAt, updated_at AS updatedAt FROM keep_notes ORDER BY pinned DESC, updated_at DESC");
        $keepNotes = $stmtKeep->fetchAll();
        foreach ($keepNotes as &$kn) {
            $kn['pinned'] = (bool)$kn['pinned'];
            if (!empty($kn['checklist'])) {
                $kn['checklist'] = is_array($kn['checklist']) ? $kn['checklist'] : (json_decode($kn['checklist'], true) ?: []);
            } else {
                $kn['checklist'] = [];
            }
            if (!empty($kn['attachments'])) {
                $kn['attachments'] = is_array($kn['attachments']) ? $kn['attachments'] : (json_decode($kn['attachments'], true) ?: []);
            } else {
                $kn['attachments'] = [];
            }
        }

        // 6. Fetch Monthly Summaries
        $stmtSum = $pdo->query("SELECT * FROM monthly_summaries ORDER BY month_key ASC");
        $summariesRows = $stmtSum->fetchAll();
        $monthlySummaries = [];
        foreach ($summariesRows as $sr) {
            $breakdown = [];
            if (!empty($sr['summary_breakdown'])) {
                $breakdown = is_array($sr['summary_breakdown']) ? $sr['summary_breakdown'] : (json_decode($sr['summary_breakdown'], true) ?: []);
            }

            $monthlySummaries[$sr['month_key']] = [
                'month'         => $sr['month_key'],
                'year'          => (int)$sr['year'],
                'monthNumber'   => (int)$sr['month_number'],
                'monthNameThai' => $sr['month_name_thai'],
                'yearThai'      => (int)$sr['year_thai'],
                'fullLabel'     => $sr['full_label'],
                'totalDue'      => (float)$sr['total_due'],
                'lentDue'       => (float)$sr['lent_due'],
                'personalDue'   => (float)$sr['personal_due'],
                'investDue'     => (float)$sr['invest_due'],
                'installmentDue'=> (float)$sr['installment_due'],
                'fixedDue'      => (float)$sr['fixed_due'],
                'notes'         => $sr['notes'],
                'summaryBreakdown' => $breakdown
            ];
        }

        // 7. Fetch System Configs
        $stmtConf = $pdo->query("SELECT config_key, config_value FROM system_configs");
        $confRows = $stmtConf->fetchAll();
        $config = [];
        foreach ($confRows as $cr) {
            $config[$cr['config_key']] = $cr['config_value'];
        }

        $projectDetails = json_decode($config['__projectDetails'] ?? '{}', true) ?: [];
        foreach ($projects as &$project) {
            $details = $projectDetails[$project['id']] ?? [];
            $project = array_merge($details, $project);
            $project['targetDate'] = $details['targetDate'] ?? $project['deadline'];
        }
        unset($project);
        unset($config['__projectDetails'], $config['__trelloBoards']);

        // 8. Fetch Bank Logos
        $stmtLogos = $pdo->query("SELECT bank_id, logo_base64 FROM bank_logos");
        $logosRows = $stmtLogos->fetchAll();
        $bankLogos = [];
        foreach ($logosRows as $lr) {
            $bankLogos[$lr['bank_id']] = $lr['logo_base64'];
        }

        sendJsonResponse([
            'success'     => true,
            'revision'    => (int)($pdo->query("SELECT config_value FROM system_configs WHERE config_key='app_data_revision'")->fetchColumn() ?: 0),
            'source'      => $driver,
            'app'         => 'Aun, Management',
            'version'     => 3.0,
            'exportDate'  => (new DateTime())->format(DateTime::ATOM),
            'config'      => (object)$config,
            'cards'       => $cards,
            'items'       => $items,
            'transactions'=> $transactions,
            'projects'    => $projects,

            'keepNotes'   => $keepNotes,
            'monthlySummaries' => (object)$monthlySummaries,
            'bankLogos'   => (object)$bankLogos
        ]);

    } catch (Throwable $e) {
        sendJsonResponse([
            'success' => false,
            'error'   => $e->getMessage()
        ], 500);
    }
}

if ($method === 'POST') {
    $data = getJsonInput();
    if (empty($data)) {
        sendJsonResponse(['success' => false, 'error' => 'No JSON data provided'], 400);
    }

    // Reject invalid collections before any replacement/deletion takes place.
    foreach (['cards', 'items', 'transactions', 'projects', 'keepNotes'] as $collection) {
        if (!array_key_exists($collection, $data)) continue;
        if (!is_array($data[$collection]) || !array_is_list($data[$collection])) {
            sendJsonResponse(['success' => false, 'error' => "Invalid $collection"], 400);
        }
        $ids = [];
        foreach ($data[$collection] as $record) {
            if (!is_array($record) || !isset($record['id']) || !is_string($record['id']) || $record['id'] === '' || isset($ids[$record['id']])) {
                sendJsonResponse(['success' => false, 'error' => "Invalid or duplicate id in $collection"], 400);
            }
            $ids[$record['id']] = true;
        }
    }
    foreach (['config', 'monthlySummaries', 'bankLogos'] as $field) {
        if (isset($data[$field]) && !is_array($data[$field])) {
            sendJsonResponse(['success' => false, 'error' => "Invalid $field"], 400);
        }
    }
    if (isset($data['projects'])) {
        $details = [];
        foreach ($data['projects'] as $project) {
            if (($project['investmentTag'] ?? '') !== '' && ($project['investmentTag'] ?? '') !== 'investment') sendJsonResponse(['success'=>false,'error'=>'แท็กลงทุนไม่ถูกต้อง'],422);
            if (isset($project['investmentProfit']) && (!is_numeric($project['investmentProfit']) || !is_finite((float)$project['investmentProfit']) || abs((float)$project['investmentProfit']) > 9999999999999999)) sendJsonResponse(['success'=>false,'error'=>'กำไรไม่ถูกต้อง'],422);
            $details[$project['id']] = array_intersect_key($project, array_flip(['status', 'monthlyPlan', 'targetDate', 'account', 'color', 'createdAt', 'investmentTag', 'investmentProfit', 'investmentSourceId']));
        }
        $data['config']['__projectDetails'] = $details;
    }


    try {
        $pdo->beginTransaction();
        $pdo->exec("INSERT IGNORE INTO system_configs(config_key,config_value) VALUES('app_data_revision','0')");
        $revision=(int)$pdo->query("SELECT config_value FROM system_configs WHERE config_key='app_data_revision' FOR UPDATE")->fetchColumn();
        if(!isset($data['baseRevision']) || (int)$data['baseRevision']!==$revision){
            $pdo->rollBack();sendJsonResponse(['success'=>false,'error'=>'ข้อมูลบนหน้าจอเก่ากว่าฐานข้อมูล กรุณาเปิดหน้าใหม่ก่อนบันทึก ข้อมูลที่กรอกยังอยู่ในเครื่อง'],409);
        }
        protectInvestmentCategory($data, $pdo);
        // Snapshot the database state before replacement removes any source records.
        syncCardInvestments($pdo);

        $isSqlite = ($driver === 'sqlite');

        // 1. Sync Cards
        if (isset($data['cards']) && is_array($data['cards'])) {
            if ($isSqlite) {
                $stmtCardUpsert = $pdo->prepare("INSERT INTO cards (id, name, type, bank, color, limit_amount, statement_day, due_day, notes, updated_at) 
                    VALUES (:id, :name, :type, :bank, :color, :limit_amount, :statement_day, :due_day, :notes, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET 
                    name = excluded.name, type = excluded.type, bank = excluded.bank, color = excluded.color,
                    limit_amount = excluded.limit_amount, statement_day = excluded.statement_day, due_day = excluded.due_day, notes = excluded.notes, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtCardUpsert = $pdo->prepare("INSERT INTO cards (id, name, type, bank, color, limit_amount, statement_day, due_day, notes) 
                    VALUES (:id, :name, :type, :bank, :color, :limit_amount, :statement_day, :due_day, :notes)
                    ON DUPLICATE KEY UPDATE 
                    name = VALUES(name), type = VALUES(type), bank = VALUES(bank), color = VALUES(color),
                    limit_amount = VALUES(limit_amount), statement_day = VALUES(statement_day), due_day = VALUES(due_day), notes = VALUES(notes)");
            }
            
            $existingCardIds = [];
            foreach ($data['cards'] as $c) {
                if (empty($c['id'])) continue;
                $existingCardIds[] = $c['id'];
                $stmtCardUpsert->execute([
                    ':id'            => $c['id'],
                    ':name'          => $c['name'] ?? '',
                    ':type'          => $c['type'] ?? 'credit',
                    ':bank'          => $c['bank'] ?? 'other',
                    ':color'         => $c['color'] ?? 'gradient-ktc',
                    ':limit_amount'  => (float)($c['limit'] ?? 0),
                    ':statement_day' => isset($c['statementDay']) ? (int)$c['statementDay'] : null,
                    ':due_day'       => isset($c['dueDay']) ? (int)$c['dueDay'] : null,
                    ':notes'         => $c['notes'] ?? ''
                ]);
            }
            if (!empty($existingCardIds)) {
                $inQuery = implode(',', array_fill(0, count($existingCardIds), '?'));
                $stmtDeleteOldCards = $pdo->prepare("DELETE FROM cards WHERE id NOT IN ($inQuery)");
                $stmtDeleteOldCards->execute($existingCardIds);
            } else {
                $pdo->exec("DELETE FROM cards");
            }
        }

        // 2. Sync Items
        if (isset($data['items']) && is_array($data['items'])) {
            if ($isSqlite) {
                $stmtItemUpsert = $pdo->prepare("INSERT INTO items (id, card_id, name, amount, category, borrower, due_date, monthly_payment, current_installment, total_installments, remaining_installments, installment_info, status, notes, updated_at)
                    VALUES (:id, :card_id, :name, :amount, :category, :borrower, :due_date, :monthly_payment, :current_installment, :total_installments, :remaining_installments, :installment_info, :status, :notes, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET
                    card_id = excluded.card_id, name = excluded.name, amount = excluded.amount, category = excluded.category, borrower = excluded.borrower,
                    due_date = excluded.due_date, monthly_payment = excluded.monthly_payment, current_installment = excluded.current_installment,
                    total_installments = excluded.total_installments, remaining_installments = excluded.remaining_installments,
                    installment_info = excluded.installment_info, status = excluded.status, notes = excluded.notes, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtItemUpsert = $pdo->prepare("INSERT INTO items (id, card_id, name, amount, category, borrower, due_date, monthly_payment, current_installment, total_installments, remaining_installments, installment_info, status, notes)
                    VALUES (:id, :card_id, :name, :amount, :category, :borrower, :due_date, :monthly_payment, :current_installment, :total_installments, :remaining_installments, :installment_info, :status, :notes)
                    ON DUPLICATE KEY UPDATE
                    card_id = VALUES(card_id), name = VALUES(name), amount = VALUES(amount), category = VALUES(category), borrower = VALUES(borrower),
                    due_date = VALUES(due_date), monthly_payment = VALUES(monthly_payment), current_installment = VALUES(current_installment),
                    total_installments = VALUES(total_installments), remaining_installments = VALUES(remaining_installments),
                    installment_info = VALUES(installment_info), status = VALUES(status), notes = VALUES(notes)");
            }

            $existingItemIds = [];
            foreach ($data['items'] as $it) {
                if (empty($it['id'])) continue;
                $existingItemIds[] = $it['id'];
                $stmtItemUpsert->execute([
                    ':id'                    => $it['id'],
                    ':card_id'               => $it['cardId'] ?? '',
                    ':name'                  => $it['name'] ?? '',
                    ':amount'                => (float)($it['amount'] ?? 0),
                    ':category'              => $it['category'] ?? 'personal',
                    ':borrower'              => $it['borrower'] ?? '',
                    ':due_date'              => $it['dueDate'] ?? '',
                    ':monthly_payment'       => isset($it['monthlyPayment']) && $it['monthlyPayment'] !== '' ? (float)$it['monthlyPayment'] : null,
                    ':current_installment'   => isset($it['currentInstallment']) && $it['currentInstallment'] !== '' ? (int)$it['currentInstallment'] : null,
                    ':total_installments'     => isset($it['totalInstallments']) && $it['totalInstallments'] !== '' ? (int)$it['totalInstallments'] : null,
                    ':remaining_installments' => isset($it['remainingInstallments']) && $it['remainingInstallments'] !== '' ? (int)$it['remainingInstallments'] : null,
                    ':installment_info'      => $it['installmentInfo'] ?? '',
                    ':status'                => $it['status'] ?? 'unpaid',
                    ':notes'                 => $it['notes'] ?? ''
                ]);
            }
            if (!empty($existingItemIds)) {
                $inQuery = implode(',', array_fill(0, count($existingItemIds), '?'));
                $stmtDeleteOldItems = $pdo->prepare("DELETE FROM items WHERE id NOT IN ($inQuery)");
                $stmtDeleteOldItems->execute($existingItemIds);
            } else {
                $pdo->exec("DELETE FROM items");
            }
        }

        // 3. Sync Transactions
        if (isset($data['transactions']) && is_array($data['transactions'])) {
            if ($isSqlite) {
                $stmtTxUpsert = $pdo->prepare("INSERT INTO transactions (id, type, date, title, amount, category, account, notes, updated_at)
                    VALUES (:id, :type, :date, :title, :amount, :category, :account, :notes, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET
                    type = excluded.type, date = excluded.date, title = excluded.title, amount = excluded.amount,
                    category = excluded.category, account = excluded.account, notes = excluded.notes, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtTxUpsert = $pdo->prepare("INSERT INTO transactions (id, type, date, title, amount, category, account, notes)
                    VALUES (:id, :type, :date, :title, :amount, :category, :account, :notes)
                    ON DUPLICATE KEY UPDATE
                    type = VALUES(type), date = VALUES(date), title = VALUES(title), amount = VALUES(amount),
                    category = VALUES(category), account = VALUES(account), notes = VALUES(notes)");
            }

            $existingTxIds = [];
            foreach ($data['transactions'] as $tx) {
                if (empty($tx['id'])) continue;
                $existingTxIds[] = $tx['id'];
                $stmtTxUpsert->execute([
                    ':id'       => $tx['id'],
                    ':type'     => $tx['type'] ?? 'expense',
                    ':date'     => $tx['date'] ?? date('Y-m-d'),
                    ':title'    => $tx['title'] ?? '',
                    ':amount'   => (float)($tx['amount'] ?? 0),
                    ':category' => $tx['category'] ?? 'other',
                    ':account'  => $tx['account'] ?? '',
                    ':notes'    => $tx['notes'] ?? ''
                ]);
            }
            if (!empty($existingTxIds)) {
                $inQuery = implode(',', array_fill(0, count($existingTxIds), '?'));
                $stmtDelTx = $pdo->prepare("DELETE FROM transactions WHERE id NOT IN ($inQuery)");
                $stmtDelTx->execute($existingTxIds);
            } else {
                $pdo->exec("DELETE FROM transactions");
            }
        }

        // 4. Sync Projects
        if (isset($data['projects']) && is_array($data['projects'])) {
            if ($isSqlite) {
                $stmtProjUpsert = $pdo->prepare("INSERT INTO projects (id, name, category, target_amount, current_amount, deadline, icon, notes, updated_at)
                    VALUES (:id, :name, :category, :target_amount, :current_amount, :deadline, :icon, :notes, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name, category = excluded.category, target_amount = excluded.target_amount,
                    current_amount = excluded.current_amount, deadline = excluded.deadline, icon = excluded.icon, notes = excluded.notes, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtProjUpsert = $pdo->prepare("INSERT INTO projects (id, name, category, target_amount, current_amount, deadline, icon, notes)
                    VALUES (:id, :name, :category, :target_amount, :current_amount, :deadline, :icon, :notes)
                    ON DUPLICATE KEY UPDATE
                    name = VALUES(name), category = VALUES(category), target_amount = VALUES(target_amount),
                    current_amount = VALUES(current_amount), deadline = VALUES(deadline), icon = VALUES(icon), notes = VALUES(notes)");
            }

            $existingProjIds = [];
            foreach ($data['projects'] as $p) {
                if (empty($p['id'])) continue;
                $existingProjIds[] = $p['id'];
                $stmtProjUpsert->execute([
                    ':id'            => $p['id'],
                    ':name'          => $p['name'] ?? '',
                    ':category'      => $p['category'] ?? 'savings',
                    ':target_amount' => (float)($p['targetAmount'] ?? 0),
                    ':current_amount'=> (float)($p['currentAmount'] ?? 0),
                    ':deadline'      => $p['targetDate'] ?? $p['deadline'] ?? null,
                    ':icon'          => $p['icon'] ?? '',
                    ':notes'         => $p['notes'] ?? ''
                ]);
            }
            if (!empty($existingProjIds)) {
                $inQuery = implode(',', array_fill(0, count($existingProjIds), '?'));
                $stmtDelProj = $pdo->prepare("DELETE FROM projects WHERE id NOT IN ($inQuery)");
                $stmtDelProj->execute($existingProjIds);
            } else {
                $pdo->exec("DELETE FROM projects");
            }
        }

        // 5. Sync Keep Notes
        if (isset($data['keepNotes']) && is_array($data['keepNotes'])) {
            if ($isSqlite) {
                $stmtKeepUpsert = $pdo->prepare("INSERT INTO keep_notes (id, title, body, tag, color, pinned, checklist, attachments, updated_at)
                    VALUES (:id, :title, :body, :tag, :color, :pinned, :checklist, :attachments, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title, body = excluded.body, tag = excluded.tag, color = excluded.color,
                    pinned = excluded.pinned, checklist = excluded.checklist, attachments = excluded.attachments, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtKeepUpsert = $pdo->prepare("INSERT INTO keep_notes (id, title, body, tag, color, pinned, checklist, attachments)
                    VALUES (:id, :title, :body, :tag, :color, :pinned, :checklist, :attachments)
                    ON DUPLICATE KEY UPDATE
                    title = VALUES(title), body = VALUES(body), tag = VALUES(tag), color = VALUES(color),
                    pinned = VALUES(pinned), checklist = VALUES(checklist), attachments = VALUES(attachments)");
            }

            $existingKeepIds = [];
            foreach ($data['keepNotes'] as $kn) {
                if (empty($kn['id'])) continue;
                $existingKeepIds[] = $kn['id'];
                $stmtKeepUpsert->execute([
                    ':id'         => $kn['id'],
                    ':title'      => $kn['title'] ?? '',
                    ':body'       => $kn['body'] ?? '',
                    ':tag'        => $kn['tag'] ?? 'general',
                    ':color'      => $kn['color'] ?? 'default',
                    ':pinned'     => !empty($kn['pinned']) ? 1 : 0,
                    ':checklist'  => json_encode($kn['checklist'] ?? [], JSON_UNESCAPED_UNICODE),
                    ':attachments'=> json_encode($kn['attachments'] ?? [], JSON_UNESCAPED_UNICODE)
                ]);
            }
            if (!empty($existingKeepIds)) {
                $inQuery = implode(',', array_fill(0, count($existingKeepIds), '?'));
                $stmtDelKeep = $pdo->prepare("DELETE FROM keep_notes WHERE id NOT IN ($inQuery)");
                $stmtDelKeep->execute($existingKeepIds);
            } else {
                $pdo->exec("DELETE FROM keep_notes");
            }
        }

        // 6. Sync Configs
        if (isset($data['config']) && is_array($data['config'])) {
            if ($isSqlite) {
                $stmtConfUpsert = $pdo->prepare("INSERT INTO system_configs (config_key, config_value, updated_at) 
                    VALUES (:key, :val, CURRENT_TIMESTAMP) 
                    ON CONFLICT(config_key) DO UPDATE SET config_value = excluded.config_value, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtConfUpsert = $pdo->prepare("INSERT INTO system_configs (config_key, config_value) 
                    VALUES (:key, :val) 
                    ON DUPLICATE KEY UPDATE config_value = VALUES(config_value)");
            }

            foreach ($data['config'] as $k => $v) {
                $stmtConfUpsert->execute([
                    ':key' => (string)$k,
                    ':val' => (is_array($v) || is_bool($v)) ? json_encode($v, JSON_UNESCAPED_UNICODE) : (string)$v
                ]);
            }
        }

        // 7. Sync Monthly Summaries
        if (isset($data['monthlySummaries']) && is_array($data['monthlySummaries'])) {
            if ($isSqlite) {
                $stmtSumUpsert = $pdo->prepare("INSERT INTO monthly_summaries 
                    (month_key, year, month_number, month_name_thai, year_thai, full_label, total_due, lent_due, personal_due, invest_due, installment_due, fixed_due, notes, summary_breakdown, updated_at)
                    VALUES (:month_key, :year, :month_number, :month_name_thai, :year_thai, :full_label, :total_due, :lent_due, :personal_due, :invest_due, :installment_due, :fixed_due, :notes, :summary_breakdown, CURRENT_TIMESTAMP)
                    ON CONFLICT(month_key) DO UPDATE SET
                    year = excluded.year, month_number = excluded.month_number, month_name_thai = excluded.month_name_thai, year_thai = excluded.year_thai,
                    full_label = excluded.full_label, total_due = excluded.total_due, lent_due = excluded.lent_due, personal_due = excluded.personal_due,
                    invest_due = excluded.invest_due, installment_due = excluded.installment_due, fixed_due = excluded.fixed_due, notes = excluded.notes,
                    summary_breakdown = excluded.summary_breakdown, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtSumUpsert = $pdo->prepare("INSERT INTO monthly_summaries 
                    (month_key, year, month_number, month_name_thai, year_thai, full_label, total_due, lent_due, personal_due, invest_due, installment_due, fixed_due, notes, summary_breakdown)
                    VALUES (:month_key, :year, :month_number, :month_name_thai, :year_thai, :full_label, :total_due, :lent_due, :personal_due, :invest_due, :installment_due, :fixed_due, :notes, :summary_breakdown)
                    ON DUPLICATE KEY UPDATE
                    year = VALUES(year), month_number = VALUES(month_number), month_name_thai = VALUES(month_name_thai), year_thai = VALUES(year_thai),
                    full_label = VALUES(full_label), total_due = VALUES(total_due), lent_due = VALUES(lent_due), personal_due = VALUES(personal_due),
                    invest_due = VALUES(invest_due), installment_due = VALUES(installment_due), fixed_due = VALUES(fixed_due), notes = VALUES(notes),
                    summary_breakdown = VALUES(summary_breakdown)");
            }

            foreach ($data['monthlySummaries'] as $mKey => $s) {
                if (empty($mKey)) continue;
                $stmtSumUpsert->execute([
                    ':month_key'        => $mKey,
                    ':year'             => (int)($s['year'] ?? 0),
                    ':month_number'     => (int)($s['monthNumber'] ?? 0),
                    ':month_name_thai'  => $s['monthNameThai'] ?? '',
                    ':year_thai'        => (int)($s['yearThai'] ?? 0),
                    ':full_label'       => $s['fullLabel'] ?? '',
                    ':total_due'        => (float)($s['totalDue'] ?? 0),
                    ':lent_due'         => (float)($s['lentDue'] ?? 0),
                    ':personal_due'     => (float)($s['personalDue'] ?? 0),
                    ':invest_due'       => (float)($s['investDue'] ?? 0),
                    ':installment_due'  => (float)($s['installmentDue'] ?? 0),
                    ':fixed_due'        => (float)($s['fixedDue'] ?? 0),
                    ':notes'            => $s['notes'] ?? '',
                    ':summary_breakdown'=> isset($s['summaryBreakdown']) ? json_encode($s['summaryBreakdown'], JSON_UNESCAPED_UNICODE) : null
                ]);
            }
        }

        // 8. Sync Bank Logos
        if (isset($data['bankLogos']) && is_array($data['bankLogos'])) {
            if ($isSqlite) {
                $stmtLogoUpsert = $pdo->prepare("INSERT INTO bank_logos (bank_id, logo_base64, updated_at) 
                    VALUES (:id, :logo, CURRENT_TIMESTAMP) 
                    ON CONFLICT(bank_id) DO UPDATE SET logo_base64 = excluded.logo_base64, updated_at = CURRENT_TIMESTAMP");
            } else {
                $stmtLogoUpsert = $pdo->prepare("INSERT INTO bank_logos (bank_id, logo_base64) 
                    VALUES (:id, :logo) 
                    ON DUPLICATE KEY UPDATE logo_base64 = VALUES(logo_base64)");
            }

            foreach ($data['bankLogos'] as $bId => $bLogo) {
                if (empty($bId) || empty($bLogo)) continue;
                $stmtLogoUpsert->execute([
                    ':id'   => (string)$bId,
                    ':logo' => (string)$bLogo
                ]);
            }
        }

        if (isset($data['bankLogos']) && is_array($data['bankLogos'])) {
            $logoIds = array_keys($data['bankLogos']);
            if ($logoIds) {
                $marks = implode(',', array_fill(0, count($logoIds), '?'));
                $pdo->prepare("DELETE FROM bank_logos WHERE bank_id NOT IN ($marks)")->execute($logoIds);
            } else {
                $pdo->exec('DELETE FROM bank_logos');
            }
        }
        syncCardInvestments($pdo);
        $pdo->exec("UPDATE investments v LEFT JOIN items i ON (i.id=v.linked_item_id OR CONCAT('legacy-',i.id)=v.id) SET v.archived=1,v.archive_reason='source_removed' WHERE (v.linked_item_id IS NOT NULL OR v.id LIKE 'legacy-%') AND (i.id IS NULL OR i.category<>'investment')");
        $pdo->prepare("UPDATE system_configs SET config_value=? WHERE config_key='app_data_revision'")->execute([(string)($revision+1)]);
        $pdo->commit();

        sendJsonResponse([
            'success'   => true,
            'revision'  => $revision+1,
            'source'    => $driver,
            'timestamp' => (new DateTime())->format(DateTime::ATOM),
            'message'   => "Data saved to $driver SQL database successfully"
        ]);

    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        sendJsonResponse([
            'success' => false,
            'error'   => $e->getMessage()
        ], 500);
    }
}

sendJsonResponse(['error' => 'Method not allowed'], 405);
