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
$id=$null
try {
 $body=@{title='Disposable To-do test';notes='test';priority='high';due_date='2026-10-06'}
 $r=Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $body);$id=$r.id
 if(!$id){throw 'Create failed'}
 Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id;board_status='doing'})|Out-Null
 $boardList=Invoke-RestMethod "$baseUrl/api/todos.php" -WebSession $testSession
 if(($boardList.tasks|Where-Object id -eq $id).board_status -ne 'doing'){throw 'Move failed'}
 $body.id=$id;$body.title='Updated To-do test'
 Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType 'application/json; charset=utf-8' -Body (ConvertTo-Json $body)|Out-Null
 Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id;completed=$true})|Out-Null
 $list=Invoke-RestMethod "$baseUrl/api/todos.php" -WebSession $testSession
 $task=$list.tasks|Where-Object id -eq $id
 if($task.title -ne 'Updated To-do test' -or $task.completed -ne 1){throw 'Update/complete failed'}
 Invoke-RestMethod "$baseUrl/api/todos.php" -Method Delete -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id})|Out-Null
 $list=Invoke-RestMethod "$baseUrl/api/todos.php" -WebSession $testSession
 if($list.tasks|Where-Object id -eq $id){throw 'Delete failed'}
 Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id;restore=$true})|Out-Null
 $list=Invoke-RestMethod "$baseUrl/api/todos.php" -WebSession $testSession
 if(!($list.tasks|Where-Object id -eq $id)){throw 'Restore failed'}
 'PASS: To-do create, edit, completion, soft-delete, restore'
} finally {if($id){Invoke-RestMethod "$baseUrl/api/todos.php" -Method Delete -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id})|Out-Null}}
