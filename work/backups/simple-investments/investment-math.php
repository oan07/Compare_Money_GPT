<?php
function investmentResult(array $r, ?array $linked = null): array {
    $r['effective_value'] = $r['status']==='sold' ? $r['sale_value'] : $r['current_value'];
    $fees = (float)$r['interest_fees'];
    // Manual fees are additional fees. Installment principal is never deducted twice.
    $linkedFees = 0;
    $remaining = $linked ? ($linked['remaining_installments'] ?? max(0,(int)($linked['total_installments'] ?? 0)-(int)($linked['current_installment'] ?? 1)+1)) : 0;
    if ($r['funding_type']==='card' && !empty($r['linked_costs_enabled']) && $linked && (float)$linked['monthly_payment']>0 && (int)$remaining>0) {
        $linkedFees = max(0,round((float)$linked['monthly_payment']*(int)$remaining-(float)$linked['amount'],2));
    }
    if ($r['status']==='sold' && isset($r['linked_fees_snapshot'])) $linkedFees=(float)$r['linked_fees_snapshot'];
    $r['linked_fees']=$linkedFees;
    $r['total_fees']=round($fees+$linkedFees,2);
    $r['gross_profit']=$r['effective_value']===null ? null : round((float)$r['effective_value']-(float)$r['cost'],2);
    $r['net_profit']=$r['gross_profit']===null ? null : round($r['gross_profit']-$r['total_fees'],2);
    if ($r['effective_value']!==null) $r['effective_value']=(float)$r['effective_value'];
    return $r;
}
