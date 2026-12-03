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
    if (isset($r['entered_profit'])) {
        $r['net_profit']=(float)$r['entered_profit'];
        $r['gross_profit']=$r['net_profit']+$r['total_fees'];
        $r['effective_value']=(float)$r['cost']+$r['gross_profit'];
    }
    if ($linked && ($linked['category'] ?? '')==='investment') {
        $remaining=$linked['remaining_installments'] ?? (!empty($linked['total_installments']) ? max(0,(int)$linked['total_installments']-(int)($linked['current_installment'] ?: 1)+1) : 0);
        $monthly=(float)($linked['monthly_payment'] ?? 0);
        $r['cost']=(float)$linked['amount'];
        $r['description']=$linked['name'];$r['source_id']=$linked['card_id'];$r['linked_item_id']=$linked['id'];
        $r['notes']=$linked['notes'];$r['purchase_date']=null;$r['sale_date']=null;
        $r['status']=$linked['status']==='paid'?'sold':'holding';
        $r['effective_value']=$remaining>0 && $monthly>0 ? round($remaining*$monthly,2) : $r['cost'];
        $r['net_profit']=round($r['effective_value']-$r['cost'],2);$r['gross_profit']=$r['net_profit'];
        $r['linked_fees']=0;$r['total_fees']=0;
        $r['remaining_installments']=(int)$remaining;$r['monthly_payment']=$monthly;$r['card_status']=$linked['status'];
        $r['cash_profit']=str_starts_with($linked['card_id'],'cash_') || $linked['card_id']==='cash';
        if ((str_starts_with($linked['card_id'],'cash_') || $linked['card_id']==='cash') && preg_match('/^เงินลงทุน: [0-9.]+ \| กำไร: (-?[0-9.]+)$/u',$linked['installment_info'] ?? '',$match)) {
            $r['net_profit']=(float)$match[1];$r['gross_profit']=$r['net_profit'];$r['effective_value']=$r['cost']+$r['net_profit'];
            $r['cash_profit']=true;
        }
        if ($r['cash_profit'] && preg_match('/^เงินลงทุน: [0-9.]+ \| กำไร: ยังไม่ทราบ$/u',$linked['installment_info'] ?? '')) {
            $r['net_profit']=null;$r['gross_profit']=null;$r['effective_value']=null;
        }
        $r['due_date']=$linked['due_date'];$r['calculation_mode']='card_installments';
    }
    return $r;
}
