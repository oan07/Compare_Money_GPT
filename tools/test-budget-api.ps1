$ErrorActionPreference='Stop'
$base='http://127.0.0.1:8767'
function Check($ok,$label){if(!$ok){throw "FAIL: $label"};Write-Output "PASS: $label"}
$page=Invoke-WebRequest "$base/login.php" -SessionVariable session -UseBasicParsing
$csrf=[regex]::Match($page.Content,'name="csrf" value="([^"]+)"').Groups[1].Value
$page=Invoke-WebRequest "$base/login.php" -WebSession $session -Method Post -Body @{username='repair-test';password='local-repair-test-only';csrf=$csrf} -UseBasicParsing
$csrf=[regex]::Match($page.Content,'APP_CSRF="([^"]+)"').Groups[1].Value
$headers=@{'X-CSRF-Token'=$csrf}
$data=@{month='2026-10';income=1000;rows=@(@{name='Rent';amount=700;priority='high'})}
function Save {Invoke-RestMethod "$base/api/budget-plans.php" -Method Post -Headers $headers -WebSession $session -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $data -Depth 10)))}
Check (Save).success 'Budget save'
$loaded=Invoke-RestMethod "$base/api/budget-plans.php?month=2026-10" -WebSession $session
Check ($loaded.plan.income -eq 1000 -and $loaded.plan.rows[0].amount -eq 700) 'Budget survives reload'
$empty=Invoke-RestMethod "$base/api/budget-plans.php?month=2026-11" -WebSession $session
Check ($empty.plan -eq $null) 'Monthly plans isolated'
$data.rows[0].target=12000;$data.rows[0].saved=3000;$data.rows[0].targetMonth='2027-03'
Check (Save).success 'Goal plan save'
$goal=(Invoke-RestMethod "$base/api/budget-plans.php?month=2026-10" -WebSession $session).plan.rows[0]
Check ($goal.target -eq 12000 -and $goal.saved -eq 3000 -and $goal.targetMonth -eq '2027-03') 'Goal fields survive reload'
$history=Invoke-RestMethod "$base/api/budget-plans.php?history=1" -WebSession $session
Check ($history.entries.Count -eq 2) 'Every save creates separate history'
$oldId=$history.entries[-1].id
$data.rows[0].amount=123
Check (Save).success 'Changed plan saved'
$old=Invoke-RestMethod "$base/api/budget-plans.php?history_id=$oldId" -WebSession $session
Check ($old.entry.plan.rows[0].amount -eq 700) 'Older snapshot retains original amount'
$current=Invoke-RestMethod "$base/api/budget-plans.php?month=2026-10" -WebSession $session
Check ($current.plan.rows[0].amount -eq 123) 'Current plan and historical plan remain separate'
$body=ConvertTo-Json @{history_id=$oldId}
$deleted=Invoke-RestMethod "$base/api/budget-plans.php" -Method Delete -Headers $headers -WebSession $session -ContentType application/json -Body $body
Check $deleted.success 'History soft delete'
$visible=Invoke-RestMethod "$base/api/budget-plans.php?history=1" -WebSession $session
Check (@($visible.entries|Where-Object id -eq $oldId).Count -eq 0) 'Deleted history hidden'
$trash=Invoke-RestMethod "$base/api/budget-plans.php?history=1&deleted=1" -WebSession $session
Check (@($trash.entries|Where-Object id -eq $oldId).Count -eq 1) 'Deleted history remains recoverable'
$restored=Invoke-RestMethod "$base/api/budget-plans.php" -Method Patch -Headers $headers -WebSession $session -ContentType application/json -Body $body
Check $restored.success 'History restore'
$old=Invoke-RestMethod "$base/api/budget-plans.php?history_id=$oldId" -WebSession $session
Check ($old.entry.plan.rows[0].amount -eq 700) 'Restored snapshot unchanged'
$data.rows[0].amount=-1
try {Save|Out-Null;throw 'Negative accepted'}catch{Check ($_.Exception.Response.StatusCode.value__ -eq 422) 'Invalid amount rejected'}
try {Invoke-WebRequest "$base/api/budget-plans.php?month=2026-10" -UseBasicParsing|Out-Null;throw 'Guest accepted'}catch{Check ($_.Exception.Response.StatusCode.value__ -eq 401) 'Session guard'}
