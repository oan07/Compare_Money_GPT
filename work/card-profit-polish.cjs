const fs=require('fs');let p='assets/js/investments.js',s=fs.readFileSync(p,'utf8').replace("{openItemOrigin(existing.linked_item_id);return;}","{editItem(existing.linked_item_id);return;}");fs.writeFileSync(p,s);
p='assets/js/app.js';s=fs.readFileSync(p,'utf8').replace('บันทึกชื่อการลงทุน แหล่งเงิน จำนวนเงินลงทุน และกำไร','รายการลงทุนจากบัตรและเงินส่วนตัว พร้อมกำไรจากยอดผ่อนจริง');fs.writeFileSync(p,s);
p='views/app.html';s=fs.readFileSync(p,'utf8').replaceAll('กำไรแยกตามวันขาย','กำไรแยกตามสถานะรายการ');fs.writeFileSync(p,s);
p='assets/js/portfolio-charts.js';s=fs.readFileSync(p,'utf8').replace("'มีวันขาย','ยังไม่มีวันขาย'","'สิ้นสุดแล้ว','กำลังดำเนินการ'");fs.writeFileSync(p,s);
