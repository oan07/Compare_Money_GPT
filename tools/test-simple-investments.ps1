$ErrorActionPreference='Stop'
$baseUrl='http://localhost/Compare_Money_GPT'
$log=[System.Collections.Generic.List[string]]::new()
function Assert-Check($condition,$label) { if(!$condition){throw "FAIL: $label"}; $log.Add("PASS: $label") }
$noAuth=Invoke-WebRequest "$baseUrl/index.php" -UseBasicParsing
Assert-Check ($noAuth.Content -match 'เข้าสู่ระบบจัดการเงิน') 'Page session guard'
try { Invoke-WebRequest "$baseUrl/api/sync.php" -UseBasicParsing | Out-Null; throw 'Missing API guard' } catch { Assert-Check ($_.Exception.Response.StatusCode.value__ -eq 401) 'API session guard' }
$creds=Get-Content outputs/LOCAL-LOGIN.txt
$pass=($creds | Where-Object { $_ -like 'Password: *' }).Substring(10)
$login=Invoke-WebRequest "$baseUrl/login.php" -SessionVariable testSession -UseBasicParsing
$csrf=[regex]::Match($login.Content,'name="csrf" value="([^"]+)"').Groups[1].Value
$wrong=Invoke-WebRequest "$baseUrl/login.php" -WebSession $testSession -Method Post -Body @{username='admin';password='incorrect';csrf=$csrf} -UseBasicParsing
Assert-Check ($wrong.Content -match 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง') 'Invalid password rejected'
$page=Invoke-WebRequest "$baseUrl/login.php" -WebSession $testSession -Method Post -Body @{username='admin';password=$pass;csrf=$csrf} -UseBasicParsing
Assert-Check ($page.Content -match 'APP_CSRF') 'Login password_verify and session'
$csrf=[regex]::Match($page.Content,'APP_CSRF="([^"]+)"').Groups[1].Value
$headers=@{'X-CSRF-Token'=$csrf}
Assert-Check ($page.Content -notmatch 'tab-trello|trello-panel') 'Trello removed'
$settings=[regex]::Match($page.Content,'id="modal-settings"([\s\S]*?)id="modal-bank-logos"').Value
Assert-Check ($settings -match 'theme-toggle' -and $settings -match 'จัดการโลโก้' -and $settings -notmatch 'Factory|Dropdown ทุกจุด|ซิงค์ SQLite|ล้างแคชหน้าจอ') 'Settings Logo and Theme only'
$state=Invoke-RestMethod "$baseUrl/api/sync.php" -WebSession $testSession
Assert-Check ($state.source -eq 'mysql' -and $state.cards.Count -gt 0 -and $state.items.Count -gt 0) 'MySQL application state available'
try { Invoke-WebRequest "$baseUrl/api/investments.php" -Method Post -ContentType application/json -Body '{}' -WebSession $testSession -UseBasicParsing | Out-Null; throw 'Missing CSRF guard' } catch {Assert-Check ($_.Exception.Response.StatusCode.value__ -eq 403) 'CSRF mutation guard'}
$testIds=@()
try {
 $record=@{id='test-'+[guid]::NewGuid().ToString('N');asset_type='ทอง';description='Automated local test';funding_type='personal';cost=1000;current_value=1200;purchase_date='2026-01-01';status='holding';interest_fees=10;notes='Disposable test'}
 $testIds+=$record.id
 $saved=Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $record) -WebSession $testSession
 Assert-Check $saved.success 'Investment create'
 $result=Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession
 $r=$result.investments | Where-Object id -eq $record.id
 Assert-Check ($r.net_profit -eq 190 -and $r.status -eq 'holding') 'Unrealized personal profit'
 $record.status='sold';$record.sale_value=900;$record.sale_date='2026-02-01'
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $record) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $record.id
 Assert-Check ($r.net_profit -eq -110 -and $r.status -eq 'sold') 'Investment update and realized loss'
 $card=$state.cards | Where-Object type -eq 'credit' | Select-Object -First 1
 $record.id='test-'+[guid]::NewGuid().ToString('N');$testIds+=$record.id
 $record.funding_type='card';$record.source_id=$card.id;$record.status='holding';$record.current_value=1200
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $record) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $record.id
 Assert-Check ($r.net_profit -eq 190 -and $r.funding_type -eq 'card') 'Card funding profit'
 $record.sale_date='2025-01-01';$record.status='sold'
 try { Invoke-WebRequest "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $record) -WebSession $testSession -UseBasicParsing | Out-Null;throw 'Invalid date accepted' } catch {Assert-Check ($_.Exception.Response.StatusCode.value__ -eq 422) 'Sale date validation'}

 $simple=@{id='test-'+[guid]::NewGuid().ToString('N');asset_type='การลงทุน';description='Simple form test';funding_type='personal';cost=1000;profit=250;purchase_date='2026-01-01';sale_date='';status='holding';notes='Disposable test'}
 $testIds+=$simple.id
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $simple) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $simple.id
 Assert-Check ($r.net_profit -eq 250 -and [decimal]$r.cost -eq 1000 -and !$r.sale_date) 'Simple form direct profit and optional sale date'
 $cash=$state.cards | Where-Object { $_.type -in @('cash','cashcard','line') } | Select-Object -First 1
 if(!$cash){throw 'No cash card available for test'}
 $simple.funding_type='card';$simple.source_id=$cash.id;$simple.profit=-1500;$simple.sale_date='2026-02-01';$simple.status='sold'
 Invoke-RestMethod "$baseUrl/api/investments.php" -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $simple) -WebSession $testSession | Out-Null
 $r=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments | Where-Object id -eq $simple.id
 Assert-Check ($r.net_profit -eq -1500 -and $r.source_id -eq $cash.id -and $r.sale_date -eq '2026-02-01') 'Simple form cash card loss and sale date'
} finally {
 foreach($id in $testIds) {Invoke-RestMethod "$baseUrl/api/investments.php" -Method Delete -Headers $headers -ContentType application/json -Body (ConvertTo-Json @{id=$id}) -WebSession $testSession | Out-Null}
}
$remaining=(Invoke-RestMethod "$baseUrl/api/investments.php" -WebSession $testSession).investments
Assert-Check (@($remaining | Where-Object id -like 'test-*').Count -eq 0) 'Investment delete and test cleanup'
foreach($path in @('db/legacy/database.sqlite','work/backups/','tools/migrate.php','views/app.html','outputs/LOCAL-LOGIN.txt','config.php')) {
 try {Invoke-WebRequest "$baseUrl/$path" -UseBasicParsing | Out-Null;throw "Private file exposed: $path"} catch {Assert-Check ($_.Exception.Response.StatusCode.value__ -in @(403,404)) "Private path blocked: $path"}
}
$static=Invoke-WebRequest "$baseUrl/index.html" -UseBasicParsing
Assert-Check ($static.Content -match 'เข้าสู่ระบบจัดการเงิน') 'Direct index.html protected'
$simulator=Invoke-WebRequest "$baseUrl/credit-investment/index.html" -UseBasicParsing
Assert-Check ($simulator.Content -match 'เข้าสู่ระบบจัดการเงิน') 'Simulator session guard'
Invoke-WebRequest "$baseUrl/logout.php" -Method Post -Headers $headers -WebSession $testSession -UseBasicParsing | Out-Null
try { Invoke-WebRequest "$baseUrl/api/investments.php" -WebSession $testSession -UseBasicParsing | Out-Null;throw 'Logout did not invalidate session' } catch {Assert-Check ($_.Exception.Response.StatusCode.value__ -eq 401) 'Logout invalidates session'}
$log | Set-Content outputs/TEST-RESULTS.txt -Encoding utf8
$log
