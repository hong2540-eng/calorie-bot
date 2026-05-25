const Database = require('better-sqlite3');
const path = require('path');

// ใช้ /tmp สำหรับ Render.com (หรือเปลี่ยนเป็น path อื่นถ้ามี persistent storage)
const DB_PATH = process.env.DB_PATH || path.join('/tmp', 'calorie_bot.db');
const db = new Database(DB_PATH);

// สร้างตาราง
db.exec(`
  CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    calories INTEGER NOT NULL,
    detail TEXT,
    created_at DATETIME DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS goals (
    user_id TEXT PRIMARY KEY,
    daily_goal INTEGER DEFAULT 2000,
    updated_at DATETIME DEFAULT (datetime('now', 'localtime'))
  );
`);

// บันทึกมื้ออาหาร
function saveRecord(userId, calories, detail) {
  const stmt = db.prepare(
    'INSERT INTO records (user_id, calories, detail) VALUES (?, ?, ?)'
  );
  stmt.run(userId, calories, detail);
}

// ตั้งเป้าหมายแคลอรี่
function setGoal(userId, dailyGoal) {
  const stmt = db.prepare(`
    INSERT INTO goals (user_id, daily_goal) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET daily_goal = excluded.daily_goal, updated_at = datetime('now', 'localtime')
  `);
  stmt.run(userId, dailyGoal);
}

// ดึงเป้าหมาย
function getGoal(userId) {
  const row = db.prepare('SELECT daily_goal FROM goals WHERE user_id = ?').get(userId);
  return row ? row.daily_goal : 2000;
}

// สรุปแคลอรี่วันนี้
function getDailySummary(userId) {
  const rows = db.prepare(`
    SELECT calories, detail, created_at
    FROM records
    WHERE user_id = ? AND date(created_at) = date('now', 'localtime')
    ORDER BY created_at ASC
  `).all(userId);

  const goal = getGoal(userId);

  if (rows.length === 0) {
    return `📅 วันนี้ยังไม่มีข้อมูลอาหารครับ\n🎯 เป้าหมาย: ${goal.toLocaleString()} kcal\n\n📸 ส่งรูปอาหารมาเลย!`;
  }

  const total = rows.reduce((sum, r) => sum + r.calories, 0);
  const remaining = goal - total;
  const percent = Math.round((total / goal) * 100);

  const mealList = rows.map((r, i) => {
    const time = r.created_at.split(' ')[1].substring(0, 5);
    return `${i + 1}. [${time}] ${r.calories} kcal`;
  }).join('\n');

  const bar = buildProgressBar(percent);
  const statusEmoji = percent >= 100 ? '🔴' : percent >= 80 ? '🟡' : '🟢';

  return (
    `📅 สรุปแคลอรี่วันนี้\n` +
    `━━━━━━━━━━━━━━\n` +
    `${mealList}\n` +
    `━━━━━━━━━━━━━━\n` +
    `🔥 รวม: ${total.toLocaleString()} kcal\n` +
    `🎯 เป้าหมาย: ${goal.toLocaleString()} kcal\n` +
    `${statusEmoji} ${bar} ${percent}%\n` +
    (remaining > 0
      ? `✅ เหลืออีก ${remaining.toLocaleString()} kcal`
      : `⚠️ เกินเป้าหมาย ${Math.abs(remaining).toLocaleString()} kcal แล้ว!`)
  );
}

// สรุปแคลอรี่รายสัปดาห์
function getWeeklySummary(userId) {
  const rows = db.prepare(`
    SELECT date(created_at) as day, SUM(calories) as total, COUNT(*) as meals
    FROM records
    WHERE user_id = ?
      AND created_at >= datetime('now', '-6 days', 'localtime')
    GROUP BY date(created_at)
    ORDER BY day ASC
  `).all(userId);

  const goal = getGoal(userId);

  if (rows.length === 0) {
    return `📊 ยังไม่มีข้อมูล 7 วันที่ผ่านมาครับ\n📸 ส่งรูปอาหารเพื่อเริ่มบันทึก!`;
  }

  const dayNames = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
  const totalWeek = rows.reduce((sum, r) => sum + r.total, 0);
  const avgDaily = Math.round(totalWeek / rows.length);

  const dayList = rows.map(r => {
    const date = new Date(r.day);
    const dayName = dayNames[date.getDay()];
    const pct = Math.round((r.total / goal) * 100);
    const dot = pct >= 100 ? '🔴' : pct >= 80 ? '🟡' : '🟢';
    return `${dot} ${dayName} ${r.day.slice(5)}: ${r.total.toLocaleString()} kcal (${r.meals} มื้อ)`;
  }).join('\n');

  return (
    `📊 สรุปรายสัปดาห์\n` +
    `━━━━━━━━━━━━━━\n` +
    `${dayList}\n` +
    `━━━━━━━━━━━━━━\n` +
    `🔥 รวม 7 วัน: ${totalWeek.toLocaleString()} kcal\n` +
    `📈 เฉลี่ยต่อวัน: ${avgDaily.toLocaleString()} kcal\n` +
    `🎯 เป้าหมาย/วัน: ${goal.toLocaleString()} kcal\n` +
    `${avgDaily <= goal ? '✅ อยู่ในเกณฑ์ดีครับ!' : '⚠️ เกินเป้าหมายเฉลี่ยครับ'}`
  );
}

// ลบข้อมูลวันนี้
function deleteTodayRecords(userId) {
  db.prepare(`
    DELETE FROM records
    WHERE user_id = ? AND date(created_at) = date('now', 'localtime')
  `).run(userId);
}

// สร้าง progress bar
function buildProgressBar(percent) {
  const filled = Math.min(10, Math.round(percent / 10));
  return '█'.repeat(filled) + '░'.repeat(10 - filled);
}

module.exports = { saveRecord, setGoal, getGoal, getDailySummary, getWeeklySummary, deleteTodayRecords };
