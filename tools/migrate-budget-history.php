<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';$p=getDbConnection();
$p->exec(file_get_contents(__DIR__.'/../db/budget-plans.sql'));
$column=$p->query("SHOW COLUMNS FROM budget_plan_history LIKE 'deleted'")->fetch();
if(!$column)$p->exec('ALTER TABLE budget_plan_history ADD COLUMN deleted TINYINT NOT NULL DEFAULT 0');
// Keep the latest pre-existing plan as the starting point of each history.
$p->exec('INSERT INTO budget_plan_history(user_id,month_key,plan_json,saved_at) SELECT b.user_id,b.month_key,b.plan_json,b.updated_at FROM budget_plans b WHERE NOT EXISTS(SELECT 1 FROM budget_plan_history h WHERE h.user_id=b.user_id AND h.month_key=b.month_key)');
echo "Budget history migration complete\n";
