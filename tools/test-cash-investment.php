<?php
require __DIR__.'/../api/investment-math.php';
$r=['cost'=>0,'status'=>'holding','sale_value'=>null,'current_value'=>null,'interest_fees'=>0,'funding_type'=>'personal'];
$i=['id'=>'test','category'=>'investment','card_id'=>'cash_bank','amount'=>1000,'name'=>'test','remaining_installments'=>null,'monthly_payment'=>null,'status'=>'unpaid','notes'=>'','due_date'=>'','installment_info'=>'เงินลงทุน: 1000 | กำไร: -250'];
$o=investmentResult($r,$i);if($o['net_profit']!==-250.0||$o['effective_value']!==750.0)throw new Exception('Cash profit failed');
$i['installment_info']='เงินลงทุน: 1000 | กำไร: 0';$o=investmentResult($r,$i);if($o['net_profit']!==0.0)throw new Exception('Zero profit failed');
echo "PASS: cash investment signed profit and zero profit retained independently of installments\n";
