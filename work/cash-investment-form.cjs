const fs=require('fs');let p='views/app.html',s=fs.readFileSync(p,'utf8').replace('<span><i class="fa-solid fa-clock-rotate-left"></i> ข้อมูลการผ่อนชำระ & จำนวนงวดคงเหลือ</span>','<span id="item-finance-heading"><i class="fa-solid fa-clock-rotate-left"></i> ข้อมูลการผ่อนชำระ & จำนวนงวดคงเหลือ</span>');s=s.replace('<div class="form-row" style="margin-top: 8px;">','<div class="form-row" id="item-installment-fields" style="margin-top: 8px;">');s=s.replace('            <div id="installment-live-calc-box"',`            <div id="item-cash-investment-fields" class="form-row" hidden><div class="form-group col"><label for="item-cash-capital">เงินลงทุน (บาท)</label><input id="item-cash-capital" class="form-input" type="number" min="0" step="0.01"></div><div class="form-group col"><label for="item-cash-profit">กำไร (บาท) — ขาดทุนใส่ติดลบ</label><input id="item-cash-profit" class="form-input" type="number" step="0.01" value="0"></div></div>
            <div id="installment-live-calc-box"`);fs.writeFileSync(p,s);
p='assets/js/app.js';s=fs.readFileSync(p,'utf8');s=s.replace('function getItemInstallmentDiff(item) {',`function cashInvestmentProfit(item) {
  if(!isCashSource(item.cardId)||item.category!=='investment')return null;
  const match=(item.installmentInfo||'').match(/^เงินลงทุน: [\\d.]+ \\| กำไร: (-?[\\d.]+)$/);
  return match ? Number(match[1]) : null;
}
function isCashInvestmentForm(){return isCashSource(document.getElementById('item-card-id').value)&&document.getElementById('item-category').value==='investment';}
function updateCashInvestmentFields(){
  const cash=isCashInvestmentForm();
  document.getElementById('item-finance-heading').textContent=cash?'เงินลงทุน & กำไร':'ข้อมูลการผ่อนชำระ & จำนวนงวดคงเหลือ';
  document.getElementById('item-installment-fields').style.display=cash?'none':'';
  document.getElementById('item-cash-investment-fields').hidden=!cash;
  document.getElementById('item-cash-investment-fields').style.display=cash?'flex':'none';
  document.getElementById('item-cash-capital').value=document.getElementById('item-amount').value;
  document.getElementById('item-cash-profit').required=cash;
  if(cash){document.getElementById('remaining-installments-preview').style.display='none';document.getElementById('installment-live-calc-box').style.display='none';}
  return cash;
}
function getItemInstallmentDiff(item) {
  const cashProfit=cashInvestmentProfit(item);
  if(cashProfit!==null)return {hasDiff:Math.abs(cashProfit)>=0.5,diff:cashProfit,totalActual:Number(item.amount)+cashProfit,remaining:0,monthly:0};`);
s=s.replace("function updateModalInstallmentPreview(triggerField = null) {","function updateModalInstallmentPreview(triggerField = null) {\n  if(updateCashInvestmentFields())return;");s=s.replace("  form.reset();\n  document.getElementById('item-id')", "  form.reset();\n  document.getElementById('item-cash-profit').value='0';\n  document.getElementById('item-id')");s=s.replace("  document.getElementById('item-id').value = item.id;", "  document.getElementById('item-cash-profit').value=cashInvestmentProfit(item) ?? getItemInstallmentDiff(item).diff;\n  document.getElementById('item-id').value = item.id;");s=s.replace("    const monthlyPayment = parseFloat(document.getElementById('item-monthly-payment').value) || null;", "    const cashInvestment=isCashInvestmentForm();\n    const monthlyPayment = cashInvestment?null:(parseFloat(document.getElementById('item-monthly-payment').value) || null);");s=s.replace("    const currentInstallment = parseInt(document.getElementById('item-current-installment')?.value, 10) || null;", "    const currentInstallment = cashInvestment?null:(parseInt(document.getElementById('item-current-installment')?.value, 10) || null);");s=s.replace("    const rawRemaining = document.getElementById('item-remaining-installments').value;", "    const rawRemaining = cashInvestment?'':document.getElementById('item-remaining-installments').value;");s=s.replace("    if (itemId) {\n      // Edit", "    if(cashInvestment)installmentInfo='เงินลงทุน: '+amount+' | กำไร: '+Number(document.getElementById('item-cash-profit').value);\n\n    if (itemId) {\n      // Edit");
s+=`\ndocument.addEventListener('DOMContentLoaded',()=>{
  for(const id of ['item-card-id','item-category'])document.getElementById(id).addEventListener('change',()=>updateModalInstallmentPreview());
  document.getElementById('item-cash-capital').addEventListener('input',()=>{document.getElementById('item-amount').value=document.getElementById('item-cash-capital').value;});
});\n`;fs.writeFileSync(p,s);
p='api/investment-math.php';s=fs.readFileSync(p,'utf8').replace("        $r['due_date']=$linked['due_date'];",`        if ((str_starts_with($linked['card_id'],'cash_') || $linked['card_id']==='cash') && preg_match('/^เงินลงทุน: [0-9.]+ \\| กำไร: (-?[0-9.]+)$/u',$linked['installment_info'] ?? '',$match)) {
            $r['net_profit']=(float)$match[1];$r['gross_profit']=$r['net_profit'];$r['effective_value']=$r['cost']+$r['net_profit'];
            $r['cash_profit']=true;
        }
        $r['due_date']=$linked['due_date'];`);fs.writeFileSync(p,s);
p='assets/js/investments.js';s=fs.readFileSync(p,'utf8').replace("details.textContent='ยอดผ่อน '","details.textContent=r.cash_profit ? 'เงินลงทุน '+formatMoney(r.cost)+' • กำไร '+formatMoney(r.net_profit) : 'ยอดผ่อน '");fs.writeFileSync(p,s);
