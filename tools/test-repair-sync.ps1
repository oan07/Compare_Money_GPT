$ErrorActionPreference='Stop'
$base='http://127.0.0.1:8766'
function Check($ok,$label){if(!$ok){throw "FAIL: $label"};Write-Output "PASS: $label"}
$page=Invoke-WebRequest "$base/login.php" -SessionVariable session -UseBasicParsing
$csrf=[regex]::Match($page.Content,'name="csrf" value="([^"]+)"').Groups[1].Value
$page=Invoke-WebRequest "$base/login.php" -WebSession $session -Method Post -Body @{username='repair-test';password='local-repair-test-only';csrf=$csrf} -UseBasicParsing
$csrf=[regex]::Match($page.Content,'APP_CSRF="([^"]+)"').Groups[1].Value
$headers=@{'X-CSRF-Token'=$csrf}
function State {Invoke-RestMethod "$base/api/sync.php" -WebSession $session}
function Portfolio {Invoke-RestMethod "$base/api/investments.php" -WebSession $session}
function Save($data){Invoke-RestMethod "$base/api/sync.php" -WebSession $session -Method Post -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes((ConvertTo-Json $data -Depth 20)))}
$cash=@{id='repair-cash';cardId='cash_bank';name='Cash';amount=1000;category='investment';installmentInfo='เงินลงทุน: 1000 | กำไร: ยังไม่ทราบ';status='pending';notes='Initial'}
$card=@{id='repair-card-item';cardId='repair-card';name='Card';amount=40000;category='investment';monthlyPayment=23624.84;remainingInstallments=2;status='pending'}
$data=@{baseRevision=(State).revision;cards=@(@{id='repair-card';name='Card';type='cashcard';bank='test'});items=@($cash,$card);transactions=@();projects=@();keepNotes=@()}
Check (Save $data).success 'Initial sync'
$p=Portfolio
Check (($p.investments | Where-Object description -eq Cash).net_profit -eq $null -and $p.summary.unvalued -eq 1) 'Blank profit remains unknown'
Check ([math]::Abs(($p.investments | Where-Object description -eq Card).net_profit-7249.68) -lt .01) 'Card installment profit'
$cash.installmentInfo='เงินลงทุน: 1000 | กำไร: 300';$cash.notes='Latest';$cash.dueDate='2026-10-10';$data.baseRevision=(State).revision
Check (Save $data).success 'Update cash source'
Check (($p=Portfolio).summary.net -gt 7549.67) 'Cash profit updates total'
$data.items=@($card);$data.baseRevision=(State).revision
Check (Save $data).success 'Remove source in disposable database'
$p=Portfolio;$history=$p.investments | Where-Object description -eq Cash
Check ($history.archived -eq 1 -and $history.net_profit -eq 300 -and $history.source_snapshot.notes -eq 'Latest') 'Archived source retains latest profit and notes'
Check ($p.summary.count -eq 1 -and [math]::Abs($p.summary.net-7249.68) -lt .01) 'Archived source excluded from totals'
$revision=(State).revision;$data.baseRevision=0
try {Save $data|Out-Null;throw 'Stale request accepted'}catch{Check ($_.Exception.Response.StatusCode.value__ -eq 409) 'Stale sync rejected'}
Check ((State).revision -eq $revision) 'Conflict leaves database unchanged'
$data.items=@($cash,$card);$data.baseRevision=$revision
Check (Save $data).success 'Restore source'
$p=Portfolio
Check ($p.summary.count -eq 2 -and @($p.investments | Where-Object description -eq Cash).Count -eq 1) 'Restored investment appears once'
