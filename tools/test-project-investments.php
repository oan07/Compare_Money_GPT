<?php
require __DIR__.'/../api/investment-math.php';
require __DIR__.'/../api/project-investments.php';
function verify($condition,$label){if(!$condition)throw new Exception($label);echo "PASS $label\n";}
$old=['id'=>'legacy-gold','description'=>'Gold','funding_type'=>'personal','cost'=>6980,'net_profit'=>null,'archived'=>0];
$goal=['id'=>'g','name'=>'Gold','current_amount'=>7000,'notes'=>'original'];
$meta=['g'=>['investmentTag'=>'investment','account'=>'wallet']];
$rows=projectInvestmentRows([$old],[$goal],$meta);
verify(count($rows)===1 && $rows[0]['id']==='legacy-gold','existing investment counted once');
verify($rows[0]['cost']===7000.0 && $rows[0]['net_profit']===null,'savings cost and unknown profit');
$goal['current_amount']=8000;$meta['g']['investmentProfit']=300;
$rows=projectInvestmentRows([$old],[$goal],$meta);
verify($rows[0]['cost']===8000.0 && $rows[0]['effective_value']===8300.0,'deposit and profit update');
$meta['g']['investmentProfit']=-200;
$rows=projectInvestmentRows([],[$goal],$meta);
verify($rows[0]['net_profit']===-200.0 && $rows[0]['effective_value']===7800.0,'new goal and loss');
$meta['g']['investmentTag']='';
verify(projectInvestmentRows([$old],[$goal],$meta)===[$old],'untag preserves source record');
verify($old['cost']===6980 && $old['net_profit']===null,'source not modified');
