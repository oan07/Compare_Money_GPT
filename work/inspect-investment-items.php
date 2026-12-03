<?php
require __DIR__.'/../api/db.php';$p=getDbConnection();echo json_encode($p->query("SELECT id,name,amount,card_id,status,category,installment_info FROM items WHERE category='investment' OR card_id LIKE 'cash%' ORDER BY id DESC")->fetchAll(),JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT);
