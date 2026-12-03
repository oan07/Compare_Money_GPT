const fs=require('fs');let p='assets/js/budget-planner.js',s=fs.readFileSync(p,'utf8');
s=s.replace('ยอดที่ต้องการในเดือนนี้ • แก้ไขได้ทุกช่อง','ยอดเก็บรายเดือนดึงจากเป้าหมายการเงิน • กดดูเป้าหมายเพื่อแก้ข้อมูล');
fs.writeFileSync(p,s);
p='assets/js/app.js';s=fs.readFileSync(p,'utf8').replace("budget: {title:'ช่วยแบ่งเงิน',sub:'กำหนดรายการของคุณเอง แล้วจัดสรรรายได้ตามลำดับความสำคัญ'}","budget: {title:'ช่วยแบ่งเงิน',sub:'แบ่งรายได้ตามยอดเก็บรายเดือนจากเป้าหมายการเงิน และรายการที่คุณเพิ่มเอง'}");fs.writeFileSync(p,s);
