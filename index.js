require('dotenv').config();
const express = require('express');
const line = require('@line/bot-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const db = require('./db');

const app = express();

const lineConfig = {
  channelSecret: process.env.LINE_CHANNEL_SECRET,
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
};

const client = new line.messagingApi.MessagingApiClient({
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

// Health check endpoint for Render.com
app.get('/', (req, res) => res.send('Calorie Bot is running! 🍱'));

// Webhook endpoint
app.post('/webhook', line.middleware(lineConfig), async (req, res) => {
  res.json({ status: 'ok' });
  const events = req.body.events;
  await Promise.all(events.map(handleEvent));
});

async function handleEvent(event) {
  if (event.type !== 'message') return;

  const { replyToken, source } = event;
  const msg = event.message;
  const userId = source.userId;
  const targetId = source.groupId || source.roomId || source.userId;

  // ---- รูปภาพอาหาร ----
  if (msg.type === 'image') {
    await replyText(replyToken, '🔍 กำลังวิเคราะห์อาหาร รอสักครู่นะครับ...');
    try {
      const imageBuffer = await downloadLineImage(msg.id);
      const base64Image = imageBuffer.toString('base64');
      const result = await analyzeFood(base64Image);

      // บันทึกลง DB
      const calories = extractCalories(result);
      if (calories) {
        await db.saveRecord(userId, calories, result);
      }

      await pushText(targetId, result);

      // แนะนำ command
      await pushText(targetId,
        '💾 บันทึกแล้ว! พิมพ์คำสั่งได้เลยครับ:\n' +
        '📅 /วันนี้ → สรุปแคลอรี่วันนี้\n' +
        '📊 /สัปดาห์ → สรุปรายสัปดาห์\n' +
        '🎯 /เป้าหมาย [ตัวเลข] → ตั้งเป้าแคลอรี่\n' +
        '❓ /help → ดูคำสั่งทั้งหมด'
      );
    } catch (err) {
      console.error('Image error:', err);
      await pushText(targetId, '❌ วิเคราะห์ไม่ได้ครับ ลองส่งรูปใหม่อีกครั้งนะครับ');
    }
    return;
  }

  // ---- ข้อความ ----
  if (msg.type === 'text') {
    const text = msg.text.trim();

    if (text === '/วันนี้') {
      const summary = await db.getDailySummary(userId);
      await replyText(replyToken, summary);

    } else if (text === '/สัปดาห์') {
      const summary = await db.getWeeklySummary(userId);
      await replyText(replyToken, summary);

    } else if (text.startsWith('/เป้าหมาย')) {
      const cal = parseInt(text.split(' ')[1]);
      if (!cal || isNaN(cal)) {
        await replyText(replyToken, '❌ รูปแบบไม่ถูกต้องครับ\nตัวอย่าง: /เป้าหมาย 1800');
      } else {
        await db.setGoal(userId, cal);
        await replyText(replyToken, `✅ ตั้งเป้าหมายแล้วครับ: ${cal.toLocaleString()} kcal/วัน`);
      }

    } else if (text === '/ลบวันนี้') {
      await db.deleteTodayRecords(userId);
      await replyText(replyToken, '🗑️ ลบประวัติวันนี้แล้วครับ');

    } else if (text === '/help' || text === 'help') {
      await replyText(replyToken,
        '🍱 *Calorie Counter Bot*\n\n' +
        '📸 ส่งรูปอาหาร → วิเคราะห์สารอาหาร\n\n' +
        '📋 คำสั่งที่ใช้ได้:\n' +
        '📅 /วันนี้ → สรุปแคลอรี่วันนี้\n' +
        '📊 /สัปดาห์ → สรุปรายสัปดาห์\n' +
        '🎯 /เป้าหมาย [ตัวเลข] → ตั้งเป้าแคลอรี่\n' +
        '🗑️ /ลบวันนี้ → ลบประวัติวันนี้\n' +
        '❓ /help → ดูคำสั่งทั้งหมด'
      );

    } else if (text.startsWith('/')) {
      await replyText(replyToken, '❓ ไม่รู้จักคำสั่งนี้ครับ พิมพ์ /help เพื่อดูคำสั่งทั้งหมด');
    }
    // ไม่ตอบถ้าเป็นข้อความทั่วไปในกลุ่ม
  }
}

// ดาวน์โหลดรูปจาก LINE
async function downloadLineImage(messageId) {
  const response = await axios.get(
    `https://api-data.line.me/v2/bot/message/${messageId}/content`,
    {
      headers: { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
      responseType: 'arraybuffer',
    }
  );
  return Buffer.from(response.data);
}

// วิเคราะห์อาหารด้วย Gemini Vision (ฟรี)
async function analyzeFood(base64Image) {
  const prompt = `วิเคราะห์อาหารในรูปนี้ ตอบเป็นภาษาไทย ในรูปแบบนี้เท่านั้น:

🍽️ รายการอาหาร: [ชื่ออาหารทุกอย่างที่เห็น]
📏 ปริมาณโดยประมาณ: [กรัม หรือ จำนวนจาน/ชิ้น]

📊 สารอาหาร (โดยประมาณ):
🔥 แคลอรี่: XXX kcal
🥩 โปรตีน: XX g
🍚 คาร์โบไฮเดรต: XX g
🧈 ไขมัน: XX g
🌾 ใยอาหาร: XX g
🧂 โซเดียม: XXX mg

💡 คำแนะนำ: [1-2 ประโยค เกี่ยวกับโภชนาการ]

⚠️ ค่าที่แสดงเป็นการประมาณการ อาจมีความคลาดเคลื่อน

หากรูปไม่มีอาหาร ให้ตอบว่า: "ไม่พบอาหารในรูปครับ กรุณาส่งรูปอาหารที่ต้องการวิเคราะห์"`;

  const result = await model.generateContent([
    prompt,
    { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
  ]);
  return result.response.text();
}

// ดึงตัวเลขแคลอรี่จาก response
function extractCalories(text) {
  const match = text.match(/แคลอรี่[:\s]*(\d+)/);
  return match ? parseInt(match[1]) : null;
}

// Helper functions
async function replyText(replyToken, text) {
  return client.replyMessage({ replyToken, messages: [{ type: 'text', text }] });
}

async function pushText(to, text) {
  return client.pushMessage({ to, messages: [{ type: 'text', text }] });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🍱 Calorie Bot running on port ${PORT}`));
