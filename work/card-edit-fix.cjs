const fs=require('fs');let p='api/card-investments.php',s=fs.readFileSync(p,'utf8').replace("SELECT id FROM investments WHERE linked_item_id=? OR id=? LIMIT 1","SELECT * FROM investments WHERE linked_item_id=? OR id=? LIMIT 1").replace("        $find->execute([$r['id'],$id]);if ($find->fetchColumn()) continue;", "        $find->execute([$r['id'],$id]);$existing=$find->fetch();");s=s.replace("        $insert->execute(",`        if($existing){
            // Only untouched card imports follow card debt edits. Manual investment values stay independent.
            if($existing['purchase_date']===null && $existing['entered_profit']===null && $existing['current_value']===null && $existing['sale_value']===null){
                $pdo->prepare('UPDATE investments SET description=?,cost=?,funding_type=?,source_id=? WHERE id=?')->execute([$r['name'],$r['amount'],$isCard?'card':($source?'system':'personal'),$source,$existing['id']]);
            }
            continue;
        }
        $insert->execute(`);fs.writeFileSync(p,s);
p='assets/js/investments.js';s=fs.readFileSync(p,'utf8').replace("items.some(i=>i.id===r.id.slice(7))?r.id.slice(7):null", "items.some(i=>i.id===r.id.slice(7)&&i.cardId===payload.source_id)?r.id.slice(7):null");fs.writeFileSync(p,s);
p='tools/test-card-investments.php';s=fs.readFileSync(p,'utf8').replace(" $p->prepare('UPDATE investments SET",` $p->prepare('UPDATE items SET amount=4321,name=? WHERE id=?')->execute(['Changed card investment',$id]);
 syncCardInvestments($p);$q->execute([$id]);$r=$q->fetch();if((float)$r['cost']!==4321.0||$r['description']!=='Changed card investment')throw new Exception('Card edits not reflected');
 $p->prepare('UPDATE investments SET`);fs.writeFileSync(p,s);
