# ระบบ To-do
เพิ่มเมนู To-do / งานที่ต้องทำ รองรับเพิ่ม แก้ไข ติ๊กเสร็จ ตั้งวันครบกำหนด ความสำคัญ ค้นหา และกรองทั้งหมด/ยังไม่เสร็จ/เสร็จแล้ว/เลยกำหนด ลบแบบกู้คืนได้ พร้อมปุ่มคืนงานที่เพิ่งลบ
ข้อมูลแยกตามผู้ใช้ที่เข้าสู่ระบบ เก็บในตาราง todos ผ่าน api/todos.php และใช้ session/CSRF เดิม ไม่รวมกับการซิงค์ข้อมูลการเงิน
ไฟล์หลัก: assets/js/todos.js, api/todos.php, db/todos.sql, tools/migrate-todos.php, views/app.html, assets/js/app.js, assets/css/mobile.css
ติดตั้งบน hosting: รัน db/todos.sql ใน phpMyAdmin หรือ tools/migrate-todos.php ผ่าน CLI
ทดสอบเพิ่ม/แก้ไข/ติ๊กเสร็จ/ลบ/คืนงานผ่าน API จริง และตรวจหน้า To-do บนมือถือแล้ว
