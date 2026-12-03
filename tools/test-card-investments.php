<?php
if(PHP_SAPI!=='cli')exit;
require __DIR__.'/../api/db.php';require __DIR__.'/../api/card-investments.php';
$p=getDbConnection();$p->beginTransaction();
try {
 $card=$p->query("SELECT id FROM cards WHERE type IN ('cash','cashcard','line') LIMIT 1")->fetchColumn();
 $id='link-test-'.bin2hex(random_bytes(8));
 $p->prepare("INSERT INTO items(id,card_id,name,amount,category,status) VALUES(?,?,?,?,?,?)")->execute([$id,$card,'Card link test',1234,'investment','unpaid']);
 syncCardInvestments($p);
 $q=$p->prepare('SELECT * FROM investments WHERE linked_item_id=?');$q->execute([$id]);$r=$q->fetch();
 if(!$r || (float)$r['cost']!==1234.0 || $r['source_id']!==$card || $r['funding_type']!=='card')throw new Exception('Missing linked record');
 $p->prepare('UPDATE items SET amount=4321,name=? WHERE id=?')->execute(['Changed card investment',$id]);
 syncCardInvestments($p);$q->execute([$id]);$r=$q->fetch();if((float)$r['cost']!==4321.0||$r['description']!=='Changed card investment')throw new Exception('Card edits not reflected');
 $p->prepare('UPDATE investments SET entered_profit=321,cost=2345 WHERE id=?')->execute([$r['id']]);
 syncCardInvestments($p);$q->execute([$id]);$r=$q->fetch();
 if((float)$r['cost']!==2345.0 || (float)$r['entered_profit']!==321.0 || $q->fetch())throw new Exception('Duplicate or overwritten record');
 $p->prepare('INSERT INTO investment_card_exclusions(item_id) VALUES(?)')->execute([$id]);
 $p->prepare('DELETE FROM investments WHERE id=?')->execute([$r['id']]);
 syncCardInvestments($p);$q->execute([$id]);if($q->fetch())throw new Exception('Deleted investment resurrected');
 echo "PASS: card investment amount, cash-card source, no duplicates, manual edits preserved, deleted investments stay deleted\n";
} finally {$p->rollBack();}
