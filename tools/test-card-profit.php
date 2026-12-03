<?php
require __DIR__.'/../api/investment-math.php';
$r=['cost'=>999,'status'=>'holding','sale_value'=>null,'current_value'=>100,'interest_fees'=>999,'entered_profit'=>-999,'funding_type'=>'card'];
$i=['id'=>'test','category'=>'investment','card_id'=>'cash-card','amount'=>40000,'name'=>'test','remaining_installments'=>12,'monthly_payment'=>3937.4733333333,'status'=>'unpaid','notes'=>'','due_date'=>''];
$out=investmentResult($r,$i);
if($out['net_profit']!==7249.68 || $out['cost']!==40000.0)throw new Exception('Incorrect card profit');
$i['remaining_installments']=0;$out=investmentResult($r,$i);if($out['net_profit']!==0.0)throw new Exception('Zero installments');
echo "PASS: source amount overrides stale portfolio, 7249.68 profit, no double fees, zero installments\n";
