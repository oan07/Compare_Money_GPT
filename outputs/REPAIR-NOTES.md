# งานซ่อมและฟีเจอร์วันที่ 5 ตุลาคม 2569

เพิ่มเติม: เป้าหมายการเงินแนบรูป JPG/PNG/WebP ได้ 5 รูปต่อเป้าหมาย รูปละไม่เกิน 2 MB และบันทึกคอมเมนต์พร้อมชื่อและวันเวลา ใช้ api/project-extras.php, assets/js/project-extras.js และตาราง project_photos/project_comments ใน db/project-extras.sql สำหรับ hosting เดิมให้ใช้ tools/migrate-project-extras.php หรือนำเข้า schema ดังกล่าว รูปเก็บในฐานข้อมูลและเปิดดูผ่าน session guard การทดสอบอัปโหลด บันทึก โหลดกลับ และป้องกันการเปิดรูปโดยไม่ login ผ่านแล้ว

แก้คิวบันทึกให้ใช้ revision ล่าสุดหลังคำขอก่อนหน้าสำเร็จ แสดงบันทึกสำเร็จหลังฐานข้อมูลตอบรับ เก็บข้อมูลค้างและให้เลือกกู้เมื่อข้อมูลขัดกัน

เก็บ snapshot รายการลงทุนก่อนต้นทางเปลี่ยนหรือลบ แยกประวัติออกจากยอดปัจจุบัน เปิดฟอร์มกู้ต้นทาง และรักษากำไรที่ยังไม่ทราบเป็นค่าว่าง กู้รายการออมทองเป๋าตังค์เงินต้น 6,980 บาท และ Binance TH (BTC) เงินต้น 3,000 บาทจากข้อมูลที่ยังเหลือ โดยไม่ได้สร้างกำไรขึ้นมา

ปรับแท็กบัตรเป็นปุ่มขอบบางมุมโค้ง และแก้ขนาดกราฟรายรับรายจ่ายบนมือถือ ภาพรวมแสดงกราฟรายรับรายจ่าย ลงทุน กำไร บัตร ลูกหนี้ เป้าหมาย และงาน พร้อมกดดูต้นทาง ตารางรายละเอียดพับได้

เมนูช่วยแบ่งเงินอยู่ใต้รายรับรายจ่าย กำหนดรายการเองและลำดับความสำคัญ บันทึกแยกผู้ใช้และเดือน มีรายได้ เป้าหมาย เงินที่เก็บแล้ว และเดือนเป้าหมาย คำนวณเงินออมรายเดือนโดยนับเดือนแผนและเดือนเป้าหมายรวมด้วย ปัดขึ้นเป็นสตางค์ แจ้งยอดขาดเมื่อรายได้ไม่พอ

## ไฟล์หลัก

- assets/js/app.js — คิวบันทึก การกู้ข้อมูล ฟอร์มเงินสด และเมนู
- assets/js/investments.js — ยอดลงทุน ประวัติ กู้ต้นทาง และกำไรไม่ทราบ
- api/sync.php, api/card-investments.php, api/investments.php, api/investment-math.php — snapshot การลงทุนและคำนวณ
- assets/js/overview-details.js, assets/js/overview-refresh.js — กราฟภาพรวม
- assets/js/budget-planner.js, api/budget-plans.php — แผนแบ่งเงินและเป้าหมาย
- assets/css/mobile.css, assets/css/overview-details.css — ปุ่ม กราฟ และมือถือ
- views/app.html — โหลดเมนูใหม่
- db/security.sql, db/migration-investment-history.sql, db/budget-plans.sql — โครงสร้างฐานข้อมูล
- tools/migrate-investment-history.php, tools/restore-requested-investments.php — migration และกู้รายการที่ร้องขอ

## ฐานข้อมูล

investments เพิ่ม item_snapshot, archived, archive_reason แบบไม่ลบข้อมูลเดิม เพิ่ม budget_plans โดยใช้ user_id และ month_key เป็นคีย์ร่วม

สำรองไฟล์และข้อมูลที่กู้ไว้ใน work/backups/high-medium-repair

## การตรวจสอบ

คิวบันทึกส่ง revision 1 แล้ว 2 ตามลำดับ ผ่าน การซิงค์ด้วยฐานข้อมูลชั่วคราวผ่าน 12 ข้อ รวมกำไรเงินสด กำไรบัตร กำไรไม่ทราบ ประวัติไม่รวมยอด การกู้ไม่ซ้ำ และปฏิเสธ revision เก่า

แผนแบ่งเงินผ่านการคำนวณ priority เงินขาด สตางค์ รายได้ศูนย์ เป้าข้ามปี เป้าครบแล้ว และเป้าเลยกำหนด API ผ่านการบันทึก/โหลด แยกเดือน เก็บฟิลด์เป้าหมาย ปฏิเสธเงินติดลบ และ session guard ฐานข้อมูลทดสอบถูกลบหลังทดสอบ

ตรวจหน้าภาพรวมและแผนแบ่งเงินที่หน้าจอ 390px ไม่มีหน้าล้นแนวนอน

## เปิดระบบและย้าย hosting

เปิด Apache และ MySQL ใน XAMPP แล้วเข้า http://localhost/Compare_Money_GPT/index.php

ก่อนย้ายให้สำรองฐานข้อมูลปัจจุบันทั้งหมด ตั้งค่าการเชื่อมต่อฐานข้อมูลปลายทางใน config.php หรือ DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASS และนำเข้าข้อมูลที่ export รวมทั้ง budget_plans สำหรับฐานข้อมูลเดิมที่ยังไม่มีคอลัมน์ประวัติ ให้ใช้ migration-investment-history.php หลังสำรอง หรือ SQL migration เพียงครั้งเดียว สำหรับฐานข้อมูลใหม่ใช้ schema_mysql.sql, security.sql, todos.sql และ budget-plans.sql

ตรวจ PHP session, HTTPS, สิทธิ์ไฟล์ และกฎปิดการเข้าถึง config, db, tools, work, outputs บน hosting แล้วทดสอบ login การบันทึก และแผนแบ่งเงินอีกครั้ง
