$ErrorActionPreference='Stop'
$base='http://127.0.0.1:8767'
function Check($ok,$label){if(!$ok){throw "FAIL: $label"};Write-Output "PASS: $label"}
$page=Invoke-WebRequest "$base/login.php" -SessionVariable session -UseBasicParsing
$csrf=[regex]::Match($page.Content,'name="csrf" value="([^"]+)"').Groups[1].Value
$page=Invoke-WebRequest "$base/login.php" -WebSession $session -Method Post -Body @{username='repair-test';password='local-repair-test-only';csrf=$csrf} -UseBasicParsing
$csrf=[regex]::Match($page.Content,'APP_CSRF="([^"]+)"').Groups[1].Value
$headers=@{'X-CSRF-Token'=$csrf}
$state=Invoke-RestMethod "$base/api/sync.php" -WebSession $session
$data=@{baseRevision=$state.revision;projects=@(@{id='test-goal';name='Test';targetAmount=10000;currentAmount=0})}
Invoke-RestMethod "$base/api/sync.php" -Method Post -Headers $headers -WebSession $session -ContentType application/json -Body (ConvertTo-Json $data -Depth 10)|Out-Null
$comment=@{project_id='test-goal';body='<script>literal text</script>'}
$result=Invoke-RestMethod "$base/api/project-extras.php" -Method Post -Headers $headers -WebSession $session -ContentType application/json -Body (ConvertTo-Json $comment)
Check $result.success 'Comment saved'
$list=Invoke-RestMethod "$base/api/project-extras.php?project_id=test-goal" -WebSession $session
Check ($list.comments[0].body -eq $comment.body -and $list.comments[0].username -eq 'repair-test') 'Comment and author survive reload'
# Multipart binary PNG upload without changing real financial data.
$boundary='RepairBoundary123';$png=[Convert]::FromBase64String('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1sAAAAASUVORK5CYII=')
$prefix=[Text.Encoding]::UTF8.GetBytes("--$boundary`r`nContent-Disposition: form-data; name=`"project_id`"`r`n`r`ntest-goal`r`n--$boundary`r`nContent-Disposition: form-data; name=`"image`"; filename=`"test.png`"`r`nContent-Type: image/png`r`n`r`n")
$suffix=[Text.Encoding]::UTF8.GetBytes("`r`n--$boundary--`r`n")
$body=[byte[]]($prefix+$png+$suffix)
$uploaded=Invoke-RestMethod "$base/api/project-extras.php" -Method Post -Headers $headers -WebSession $session -ContentType "multipart/form-data; boundary=$boundary" -Body $body
Check $uploaded.success 'Photo upload'
$list=Invoke-RestMethod "$base/api/project-extras.php?project_id=test-goal" -WebSession $session
Check ($list.photos.Count -eq 1) 'Photo persists on reload'
$photo=Invoke-WebRequest "$base/api/project-extras.php?photo=$($list.photos[0].id)" -WebSession $session -UseBasicParsing
Check ($photo.Headers['Content-Type'] -match 'image/png') 'Authenticated image preview'
foreach($kind in @('photo','comment')){
 $key=if($kind -eq 'photo'){$list.photos[0].id}else{$list.comments[0].id}
 $payload=ConvertTo-Json @{project_id='test-goal';kind=$kind;id=$key}
 $removed=Invoke-RestMethod "$base/api/project-extras.php" -Method Delete -Headers $headers -WebSession $session -ContentType application/json -Body $payload
 Check $removed.success "$kind soft delete"
 $active=Invoke-RestMethod "$base/api/project-extras.php?project_id=test-goal" -WebSession $session
 $entries=if($kind -eq 'photo'){$active.photos}else{$active.comments}
 Check (@($entries|Where-Object id -eq $key).Count -eq 0) "$kind hidden after deletion"
 $trash=Invoke-RestMethod "$base/api/project-extras.php?project_id=test-goal&trash=1" -WebSession $session
 $entries=if($kind -eq 'photo'){$trash.photos}else{$trash.comments}
 Check (@($entries|Where-Object id -eq $key).Count -eq 1) "$kind kept in trash"
 $restored=Invoke-RestMethod "$base/api/project-extras.php" -Method Patch -Headers $headers -WebSession $session -ContentType application/json -Body $payload
 Check $restored.success "$kind restore"
}
try{Invoke-WebRequest "$base/api/project-extras.php?photo=$($list.photos[0].id)" -UseBasicParsing|Out-Null;throw 'Guest image access'}catch{Check ($_.Exception.Response.StatusCode.value__ -eq 401) 'Photo session guard'}
$comment.body=''
try{Invoke-WebRequest "$base/api/project-extras.php" -Method Post -Headers $headers -WebSession $session -ContentType application/json -Body (ConvertTo-Json $comment) -UseBasicParsing|Out-Null;throw 'Empty comment'}catch{Check ($_.Exception.Response.StatusCode.value__ -eq 422) 'Empty comment rejected'}
