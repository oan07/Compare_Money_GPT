<?php
require dirname(__DIR__).'/api/investment-math.php';
$r=['funding_type'=>'card','status'=>'holding','cost'=>1000,'current_value'=>1200,'sale_value'=>null,'interest_fees'=>10,'linked_costs_enabled'=>1];
$linked=['monthly_payment'=>110,'total_installments'=>10,'amount'=>1000];
$result=investmentResult($r,$linked);
if($result['linked_fees']!==100.0 || $result['net_profit']!==90.0)throw new Exception('Linked installment fees failed');
$r['current_value']=null;
if(investmentResult($r,$linked)['net_profit']!==null)throw new Exception('Unknown value treated as zero');
$r['status']='sold';$r['sale_value']=900;
if(investmentResult($r,$linked)['net_profit']!==-210.0)throw new Exception('Realized card loss failed');
$r['linked_costs_enabled']=0;
if(investmentResult($r,$linked)['linked_fees']!==0)throw new Exception('Ambiguous repayments deducted as interest');
$r['linked_fees_snapshot']=100;
$linked['monthly_payment']=0;
if(investmentResult($r,$linked)['net_profit']!==-210.0)throw new Exception('Realized fee snapshot changed');
echo "PASS: linked installment costs, unknown valuation, realized card loss\n";
