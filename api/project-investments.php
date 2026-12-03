<?php
// Project savings are the source of cost; targets are never investment value.
function projectInvestmentRows(array $rows, array $projects, array $details): array {
    $claimed=[];
    foreach($projects as $project) {
        $meta=$details[$project['id']] ?? [];
        if(($meta['investmentTag'] ?? '')!=='investment') continue;
        $matches=[];
        foreach($rows as $index=>$row) {
            $sameSource=!empty($meta['investmentSourceId']) ? $row['id']===$meta['investmentSourceId'] : trim($row['description'])===trim($project['name']);
            if(empty($row['archived']) && $row['funding_type']!=='card' && empty($row['project_id']) && $sameSource) $matches[]=$index;
        }
        // Only an unambiguous personal investment can be represented by its goal.
        $index=count($matches)===1?$matches[0]:null;
        if($index!==null && isset($claimed[$index])) $index=null;
        $old=$index!==null?$rows[$index]:null;
        $profit=array_key_exists('investmentProfit',$meta)?$meta['investmentProfit']:($old['net_profit'] ?? null);
        $row=['id'=>$old['id'] ?? 'goal-'.$project['id'],'asset_type'=>'การลงทุน','description'=>$project['name'],
            'funding_type'=>'personal','source_id'=>null,'linked_item_id'=>null,'cost'=>(float)$project['current_amount'],
            'current_value'=>null,'sale_value'=>null,'purchase_date'=>null,'sale_date'=>null,'status'=>'holding',
            'interest_fees'=>0,'notes'=>$project['notes'],'entered_profit'=>$profit,'archived'=>0];
        $row=investmentResult($row);
        $row['project_id']=$project['id'];$row['project_account']=$meta['account'] ?? '';
        $row['calculation_mode']='project_savings';
        if($index!==null){$rows[$index]=$row;$claimed[$index]=true;}else{$rows[]=$row;}
    }
    return $rows;
}
