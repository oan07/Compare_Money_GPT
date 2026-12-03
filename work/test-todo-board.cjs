const fs=require('fs');let s=fs.readFileSync('tools/test-todos.ps1','utf8');s=s.replace(" $body.id=$id;",` Invoke-RestMethod "$baseUrl/api/todos.php" -Method Post -Headers $headers -WebSession $testSession -ContentType application/json -Body (ConvertTo-Json @{id=$id;board_status='doing'})|Out-Null
 $boardList=Invoke-RestMethod "$baseUrl/api/todos.php" -WebSession $testSession
 if(($boardList.tasks|Where-Object id -eq $id).board_status -ne 'doing'){throw 'Move failed'}
 $body.id=$id;`);fs.writeFileSync('tools/test-todo-board.ps1',s);
