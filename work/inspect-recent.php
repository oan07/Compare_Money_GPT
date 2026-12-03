<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';$p=getDbConnection();
echo json_encode(['items'=>$p->query("SELECT id,name,amount,card_id,category,status,installment_info,updated_at FROM items ORDER BY updated_at DESC LIMIT 12")->fetchAll(),'investments'=>$p->query('SELECT id,description,cost,source_id,linked_item_id,updated_at FROM investments ORDER BY updated_at DESC LIMIT 12')->fetchAll()],JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
