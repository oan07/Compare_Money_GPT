const fs=require('fs');let p='assets/js/app.js',s=fs.readFileSync(p,'utf8');s=s.replace("  document.getElementById('item-cash-capital').value=document.getElementById('item-amount').value;",`  document.querySelector('label[for="item-amount"]').innerHTML=cash?'เงินที่นำไปลงทุน (บาท) <span class="req">*</span>':'จำนวนเงิน (บาท) <span class="req">*</span>';
  document.getElementById('item-cash-capital').closest('.form-group').style.display='none';
  const status=document.getElementById('item-status');
  for(const option of status.options){
    if(!option.dataset.originalLabel)option.dataset.originalLabel=option.textContent;
    option.textContent=cash?({unpaid:'กำลังลงทุน / ยังไม่ได้รับเงินคืน',pending:'รอรับเงินคืน',paid:'จบการลงทุน / ได้รับเงินคืนแล้ว'}[option.value] || 'รอรับเงินคืน'):option.dataset.originalLabel;
  }
  document.querySelector('label[for="item-due-date"]').textContent=cash?'วันที่คาดว่าจะได้รับเงินคืน (ถ้ามี)':'วันที่กำหนดชำระ / สิ้นสุด';
  const profit=Number(document.getElementById('item-cash-profit').value || 0);
  const capital=Number(document.getElementById('item-amount').value || 0);
  document.getElementById('item-cash-explanation').textContent='ใส่เงินลงทุนที่ช่องด้านบน แล้วกรอกเฉพาะกำไรด้านล่าง เช่น ลงทุน 1,000 ได้เงินกลับ 1,200 ให้กรอกกำไร 200 • ถ้ายังไม่ทราบ ใส่ 0';
  document.getElementById('item-cash-total').textContent='เงินลงทุน '+formatMoney(capital)+' + กำไร '+formatMoney(profit)+' = เงินรวม '+formatMoney(capital+profit);
`);s=s.replace("  document.getElementById('item-cash-capital').addEventListener('input'", "  document.getElementById('item-cash-profit').addEventListener('input',()=>updateModalInstallmentPreview());\n  document.getElementById('item-cash-capital').addEventListener('input'");fs.writeFileSync(p,s);
p='views/app.html';s=fs.readFileSync(p,'utf8').replace('กำไร (บาท) — ขาดทุนใส่ติดลบ','กำไรที่ได้ / คาดว่าจะได้ (บาท)');s=s.replace('id="item-cash-investment-fields" class="form-row" hidden','id="item-cash-investment-fields" class="form-row" style="flex-wrap:wrap" hidden').replace('<div id="item-cash-investment-fields"', '<div id="item-cash-investment-fields"');s=s.replace('<div id="item-cash-investment-fields" class="form-row" style="flex-wrap:wrap" hidden>','<div id="item-cash-investment-fields" class="form-row" style="flex-wrap:wrap" hidden><p id="item-cash-explanation" style="width:100%;font-size:0.85rem;line-height:1.6"></p>');s=s.replace('value="0"></div></div>','value="0"><small>ขาดทุนใส่ติดลบ เช่น -200</small><p id="item-cash-total" role="status"></p></div></div>');fs.writeFileSync(p,s);
p='api/investments.php';s=fs.readFileSync(p,'utf8').replace("if($item['status']==='paid')continue;", "if($item['status']==='paid' && !str_starts_with($item['card_id'],'cash_') && $item['card_id']!=='cash')continue;");fs.writeFileSync(p,s);
