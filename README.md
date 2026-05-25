# 🍱 Calorie Counter LINE Bot

LINE Bot วิเคราะห์แคลอรี่และสารอาหารจากรูปภาพอาหาร ด้วย Claude AI

---

## ✨ Features

- 📸 ส่งรูปอาหาร → วิเคราะห์แคลอรี่ + สารอาหารทันที
- 💾 บันทึกประวัติทุกมื้ออัตโนมัติ
- 📅 สรุปแคลอรี่รายวัน
- 📊 สรุปรายสัปดาห์
- 🎯 ตั้งเป้าหมายแคลอรี่ส่วนตัว
- 👥 ใช้ในกลุ่ม LINE ได้

---

## 🚀 วิธี Deploy บน Render.com

### Step 1: เตรียม API Keys

**Anthropic API Key:**
1. ไปที่ https://console.anthropic.com
2. API Keys → Create Key → Copy

**LINE Credentials:**
1. ไปที่ https://developers.line.biz
2. Create Provider → Create Channel → Messaging API
3. Basic Settings → Copy `Channel Secret`
4. Messaging API → Issue → Copy `Channel Access Token`
5. เปิด "Allow bot to join group chats" = ON

### Step 2: Upload ขึ้น GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/calorie-bot.git
git push -u origin main
```

### Step 3: Deploy บน Render.com

1. ไปที่ https://render.com → Sign up/Login
2. กด **"New"** → **"Web Service"**
3. Connect GitHub repo ที่เพิ่ง push
4. ตั้งค่า:
   - Name: `calorie-bot`
   - Runtime: `Node`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Plan: `Free`
5. ไปที่ **"Environment"** → เพิ่ม:
   ```
   ANTHROPIC_API_KEY = sk-ant-...
   LINE_CHANNEL_SECRET = ...
   LINE_CHANNEL_ACCESS_TOKEN = ...
   DB_PATH = /tmp/calorie_bot.db
   ```
6. กด **"Create Web Service"** → รอ Deploy (2-3 นาที)
7. Copy URL เช่น `https://calorie-bot-xxxx.onrender.com`

### Step 4: ตั้งค่า Webhook ใน LINE

1. LINE Developers → Channel → Messaging API
2. Webhook URL: `https://calorie-bot-xxxx.onrender.com/webhook`
3. กด **Verify** → ต้องขึ้น Success ✅
4. เปิด **Use webhook** = ON

### Step 5: เพิ่ม Bot เข้ากลุ่ม

1. Messaging API → QR Code → เพิ่มเพื่อน
2. เชิญ Bot เข้ากลุ่มได้เลย!

---

## 📋 คำสั่งที่ใช้ได้

| คำสั่ง | ทำอะไร |
|--------|--------|
| ส่งรูปอาหาร | วิเคราะห์สารอาหาร + บันทึก |
| `/วันนี้` | สรุปแคลอรี่วันนี้ |
| `/สัปดาห์` | สรุปรายสัปดาห์ |
| `/เป้าหมาย 1800` | ตั้งเป้าหมาย 1800 kcal/วัน |
| `/ลบวันนี้` | ลบประวัติวันนี้ |
| `/help` | ดูคำสั่งทั้งหมด |

---

## ⚠️ หมายเหตุ

- Render.com Free Plan: server จะ sleep หลังไม่มีการใช้งาน 15 นาที (ครั้งแรกอาจช้า ~30 วินาที)
- ข้อมูลใน `/tmp` จะถูกล้างเมื่อ server restart (อัพเกรดเป็น Paid plan เพื่อ persistent storage)
- ค่าแคลอรี่เป็นการประมาณการเท่านั้น
