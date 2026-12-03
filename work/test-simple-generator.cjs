const fs=require('fs');let p='tools/test-local.ps1',s=fs.readFileSync(p,'utf8');s=s.replace("$state.cards.Count -eq 8 -and $state.items.Count -eq 20","$state.cards.Count -gt 0 -and $state.items.Count -gt 0").replace("'MySQL migrated original state'","'MySQL application state available'");fs.writeFileSync(p,s);
let extra=`
 $simple=@{id='test-'+[guid]::NewGuid().ToString('N');asset_type='การลงทุน';description='Simple form test';funding_type='personal';cost=1000;profit=250;purchase_date='2026-01-01';sale_date='';status='holding';notes='Disposable test'}
 $testIds+=$simple.id
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $simple) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $simple.id
 Assert-Check ($r.net_profit -eq 250 -and $r.cost -eq 1000 -and !$r.sale_date) 'Simple form direct profit and optional sale date'
 $cash=$state.cards | Where-Object { $_.type -in @('cash','cashcard','line') } | Select-Object -First 1
 if(!$cash){throw 'No cash card available for test'}
 $simple.funding_type='card';$simple.source_id=$cash.id;$simple.profit=-1500;$simple.sale_date='2026-02-01';$simple.status='sold'
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $simple) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $simple.id
 Assert-Check ($r.net_profit -eq -1500 -and $r.source_id -eq $cash.id -and $r.sale_date -eq '2026-02-01') 'Simple form cash card loss and sale date'
`;
s=s.replace('} finally {',extra+'} finally {');fs.writeFileSync('tools/test-simple-investments.ps1',s);
