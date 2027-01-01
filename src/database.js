const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');

// مكان القاعدة: DATA_DIR أو مسار Volume (بـ Railway يتحدد وحده)، وإلا مجلد المشروع
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..');
require('fs').mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'data.sqlite');
console.log(`💾 قاعدة البيانات: ${DB_FILE}`);
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS guild_config (
  guild_id TEXT PRIMARY KEY,
  leaderboard_channel_id TEXT,
  leaderboard_message_id TEXT,
  extra_afk_channel_id TEXT,
  text_board_channel_id TEXT,
  text_board_message_id TEXT
);

CREATE TABLE IF NOT EXISTS guild_stats (
  guild_id TEXT NOT NULL,
  month TEXT NOT NULL,
  person_minutes REAL NOT NULL DEFAULT 0,
  active_minutes INTEGER NOT NULL DEFAULT 0,
  peak_concurrent INTEGER NOT NULL DEFAULT 0,
  bot_minutes REAL NOT NULL DEFAULT 0,
  idle_minutes REAL NOT NULL DEFAULT 0,
  before_screening_minutes REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, month)
);

CREATE TABLE IF NOT EXISTS guild_peaks (
  guild_id TEXT PRIMARY KEY,
  peak_before INTEGER NOT NULL DEFAULT 0,
  peak_bots INTEGER NOT NULL DEFAULT 0,
  peak_idle INTEGER NOT NULL DEFAULT 0,
  peak_real INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS region_servers (
  guild_id TEXT PRIMARY KEY,
  added_by TEXT,
  added_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS member_stats (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  month TEXT NOT NULL,
  minutes REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, month)
);

-- ═══════════ جداول الكتابي ═══════════

CREATE TABLE IF NOT EXISTS text_stats (
  guild_id TEXT NOT NULL,
  month TEXT NOT NULL,
  messages_month INTEGER NOT NULL DEFAULT 0,
  messages_today INTEGER NOT NULL DEFAULT 0,
  messages_week INTEGER NOT NULL DEFAULT 0,
  unique_talkers INTEGER NOT NULL DEFAULT 0,
  today_date TEXT,
  week_start TEXT,
  PRIMARY KEY (guild_id, month)
);

CREATE TABLE IF NOT EXISTS text_talkers (
  guild_id TEXT NOT NULL,
  month TEXT NOT NULL,
  user_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, month, user_id)
);

-- عدد رسائل كل عضو بكل سيرفر (لقوائم أعلى الأعضاء بلوحات الريجن الكتابية)
CREATE TABLE IF NOT EXISTS text_member_stats (
  guild_id TEXT NOT NULL,
  month TEXT NOT NULL,
  user_id TEXT NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, month, user_id)
);

CREATE TABLE IF NOT EXISTS blocked_users (
  user_id TEXT PRIMARY KEY,
  blocked_by TEXT,
  blocked_at INTEGER NOT NULL
);

-- إعدادات عامة للبوت (key/value) — مثل روم لوق السبام
CREATE TABLE IF NOT EXISTS bot_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- رسائل البوتات لكل سيرفر
CREATE TABLE IF NOT EXISTS text_bot_stats (
  guild_id TEXT NOT NULL,
  month TEXT NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, month)
);

-- رابط دعوة اختياري لكل سيرفر (للزر تحت تفاصيل السيرفر)
CREATE TABLE IF NOT EXISTS server_links (
  guild_id TEXT PRIMARY KEY,
  url TEXT
);

-- إضافة يدوية على متفاعلين الفويس (تنعرض دائمًا كـ «يدوي»)
CREATE TABLE IF NOT EXISTS server_bonus (
  guild_id TEXT PRIMARY KEY,
  amount INTEGER
);

-- ═══════════ الريجنات (خليجي / عراقي) ═══════════

-- كل سيرفر ينتمي لريجن واحد: gulf أو iraq
CREATE TABLE IF NOT EXISTS server_regions (
  guild_id TEXT PRIMARY KEY,
  region TEXT NOT NULL,
  set_by TEXT,
  set_at INTEGER NOT NULL
);

-- لوحات الريجنات: لكل سيرفر حد أقصى 4 لوحات (voice_gulf, text_gulf, voice_iraq, text_iraq)
CREATE TABLE IF NOT EXISTS region_panels (
  guild_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  channel_id TEXT,
  message_id TEXT,
  PRIMARY KEY (guild_id, kind)
);
`);

// ترحيلات آمنة للنسخ القديمة (إضافة أعمدة إذا مو موجودة)
function addColumnIfMissing(table, column, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  }
}
addColumnIfMissing('guild_config', 'text_board_channel_id', 'TEXT');
addColumnIfMissing('guild_config', 'text_board_message_id', 'TEXT');
addColumnIfMissing('text_stats', 'week_start', 'TEXT');

db.exec(`
  INSERT OR IGNORE INTO guild_peaks (guild_id, peak_before, peak_real)
  SELECT guild_id, MAX(peak_concurrent), MAX(peak_concurrent) FROM guild_stats GROUP BY guild_id
`);

function localDate() {
  const offsetMs = Number(config.timezoneOffsetHours || 0) * 60 * 60 * 1000;
  return new Date(Date.now() + offsetMs);
}

function dateKey(d) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function currentMonth() {
  const d = localDate();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function currentDay() {
  return dateKey(localDate());
}

function currentWeekStart() {
  const d = localDate();
  const day = d.getUTCDay(); // Sunday=0
  const diff = (day + 6) % 7; // Monday as start of week
  d.setUTCDate(d.getUTCDate() - diff);
  return dateKey(d);
}

const stmts = {
  upsertGuildConfig: db.prepare(`
    INSERT INTO guild_config (guild_id, leaderboard_channel_id, leaderboard_message_id, extra_afk_channel_id, text_board_channel_id, text_board_message_id)
    VALUES (@guild_id, @leaderboard_channel_id, @leaderboard_message_id, @extra_afk_channel_id, @text_board_channel_id, @text_board_message_id)
    ON CONFLICT(guild_id) DO UPDATE SET
      leaderboard_channel_id = COALESCE(excluded.leaderboard_channel_id, guild_config.leaderboard_channel_id),
      leaderboard_message_id = COALESCE(excluded.leaderboard_message_id, guild_config.leaderboard_message_id),
      extra_afk_channel_id = COALESCE(excluded.extra_afk_channel_id, guild_config.extra_afk_channel_id),
      text_board_channel_id = COALESCE(excluded.text_board_channel_id, guild_config.text_board_channel_id),
      text_board_message_id = COALESCE(excluded.text_board_message_id, guild_config.text_board_message_id)
  `),
  getGuildConfig: db.prepare(`SELECT * FROM guild_config WHERE guild_id = ?`),

  bumpGuildStats: db.prepare(`
    INSERT INTO guild_stats (guild_id, month, person_minutes, active_minutes, peak_concurrent, bot_minutes, idle_minutes, before_screening_minutes)
    VALUES (@guild_id, @month, @person_minutes, @active_minutes, @peak_concurrent, @bot_minutes, @idle_minutes, @before_screening_minutes)
    ON CONFLICT(guild_id, month) DO UPDATE SET
      person_minutes = person_minutes + excluded.person_minutes,
      active_minutes = active_minutes + excluded.active_minutes,
      peak_concurrent = MAX(peak_concurrent, excluded.peak_concurrent),
      bot_minutes = bot_minutes + excluded.bot_minutes,
      idle_minutes = idle_minutes + excluded.idle_minutes,
      before_screening_minutes = before_screening_minutes + excluded.before_screening_minutes
  `),
  bumpGuildPeaks: db.prepare(`
    INSERT INTO guild_peaks (guild_id, peak_before, peak_bots, peak_idle, peak_real)
    VALUES (@guild_id, @before, @bots, @idle, @real)
    ON CONFLICT(guild_id) DO UPDATE SET
      peak_before = excluded.peak_before,
      peak_bots = excluded.peak_bots,
      peak_idle = excluded.peak_idle,
      peak_real = excluded.peak_real
  `),
  getGuildPeaks: db.prepare(`SELECT * FROM guild_peaks WHERE guild_id = ?`),
  getGuildStats: db.prepare(`SELECT * FROM guild_stats WHERE guild_id = ? AND month = ?`),
  topGuildsForMonth: db.prepare(`SELECT * FROM guild_stats WHERE month = ? ORDER BY person_minutes DESC LIMIT ?`),

  addRegionServer: db.prepare(`INSERT OR IGNORE INTO region_servers (guild_id, added_by, added_at) VALUES (?, ?, ?)`),
  // «المضافة» = المعيّنة لريجن (من /panel) + المضافة بأمر add
  listRegionServers: db.prepare(`
    SELECT guild_id, MIN(added_at) AS added_at FROM (
      SELECT guild_id, added_at FROM region_servers
      UNION ALL
      SELECT guild_id, set_at AS added_at FROM server_regions
    ) AS t GROUP BY guild_id ORDER BY added_at ASC
  `),
  isTracked: db.prepare(`
    SELECT 1 FROM region_servers WHERE guild_id = ?
    UNION ALL SELECT 1 FROM server_regions WHERE guild_id = ?
  `),

  bumpBotMessages: db.prepare(`
    INSERT INTO text_bot_stats (guild_id, month, messages) VALUES (?, ?, 1)
    ON CONFLICT(guild_id, month) DO UPDATE SET messages = messages + 1
  `),
  getBotMessages: db.prepare(`SELECT messages FROM text_bot_stats WHERE guild_id = ? AND month = ?`),
  getServerBonus: db.prepare(`SELECT amount FROM server_bonus WHERE guild_id = ?`),
  setServerBonus: db.prepare(`
    INSERT INTO server_bonus (guild_id, amount) VALUES (?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET amount = excluded.amount
  `),
  getServerLink: db.prepare(`SELECT url FROM server_links WHERE guild_id = ?`),
  setServerLink: db.prepare(`
    INSERT INTO server_links (guild_id, url) VALUES (?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET url = excluded.url
  `),
  topRegionGuildsForMonth: db.prepare(`
    SELECT gs.* FROM guild_stats gs
    JOIN region_servers rs ON rs.guild_id = gs.guild_id
    WHERE gs.month = ?
    ORDER BY gs.person_minutes DESC
    LIMIT ?
  `),

  bumpMemberMinutes: db.prepare(`
    INSERT INTO member_stats (guild_id, user_id, month, minutes)
    VALUES (@guild_id, @user_id, @month, @minutes)
    ON CONFLICT(guild_id, user_id, month) DO UPDATE SET
      minutes = minutes + excluded.minutes
  `),
  topMembersForGuild: db.prepare(`
    SELECT * FROM member_stats WHERE guild_id = ? AND month = ? ORDER BY minutes DESC LIMIT ?
  `),
  getMember: db.prepare(`SELECT * FROM member_stats WHERE guild_id = ? AND user_id = ? AND month = ?`),

  // ═══════════ الكتابي ═══════════
  bumpTextStats: db.prepare(`
    INSERT INTO text_stats (guild_id, month, messages_month, messages_today, messages_week, unique_talkers, today_date, week_start)
    VALUES (@guild_id, @month, 1, 1, 1, 0, @today_date, @week_start)
    ON CONFLICT(guild_id, month) DO UPDATE SET
      messages_month = messages_month + 1,
      messages_today = CASE WHEN today_date = @today_date THEN messages_today + 1 ELSE 1 END,
      messages_week  = CASE WHEN week_start = @week_start THEN messages_week + 1 ELSE 1 END,
      today_date     = @today_date,
      week_start     = @week_start
  `),
  addTextTalker: db.prepare(`
    INSERT OR IGNORE INTO text_talkers (guild_id, month, user_id) VALUES (@guild_id, @month, @user_id)
  `),
  removeTextTalker: db.prepare(`
    DELETE FROM text_talkers WHERE guild_id = ? AND month = ? AND user_id = ?
  `),
  removeTextTalkerEverywhere: db.prepare(`
    DELETE FROM text_talkers WHERE user_id = ? AND month = ?
  `),
  recountAllTextTalkers: db.prepare(`
    UPDATE text_stats
    SET unique_talkers = (
      SELECT COUNT(*) FROM text_talkers t
      WHERE t.guild_id = text_stats.guild_id AND t.month = text_stats.month
    )
    WHERE month = ?
  `),
  updateTextTalkerCount: db.prepare(`
    UPDATE text_stats
    SET unique_talkers = (SELECT COUNT(*) FROM text_talkers WHERE guild_id = ? AND month = ?)
    WHERE guild_id = ? AND month = ?
  `),
  getTextStats: db.prepare(`SELECT * FROM text_stats WHERE guild_id = ? AND month = ?`),
  topTextGuilds: db.prepare(`SELECT * FROM text_stats WHERE month = ? ORDER BY messages_month DESC LIMIT ?`),
  getRegionTextTotal: db.prepare(`
    SELECT COALESCE(SUM(ts.messages_month), 0) AS total
    FROM region_servers rs
    LEFT JOIN text_stats ts ON ts.guild_id = rs.guild_id AND ts.month = ?
  `),

  bumpTextMember: db.prepare(`
    INSERT INTO text_member_stats (guild_id, month, user_id, messages) VALUES (@guild_id, @month, @user_id, 1)
    ON CONFLICT(guild_id, month, user_id) DO UPDATE SET messages = messages + 1
  `),

  // ═══════════ الحجب ═══════════
  addBlockedUser: db.prepare(`INSERT OR IGNORE INTO blocked_users (user_id, blocked_by, blocked_at) VALUES (?, ?, ?)`),
  removeBlockedUser: db.prepare(`DELETE FROM blocked_users WHERE user_id = ?`),
  isBlocked: db.prepare(`SELECT 1 FROM blocked_users WHERE user_id = ?`),
  listBlocked: db.prepare(`SELECT * FROM blocked_users ORDER BY blocked_at DESC`),

  // ═══════════ الريجنات (خليجي / عراقي) ═══════════
  setServerRegion: db.prepare(`
    INSERT INTO server_regions (guild_id, region, set_by, set_at) VALUES (@guild_id, @region, @set_by, @set_at)
    ON CONFLICT(guild_id) DO UPDATE SET region = excluded.region, set_by = excluded.set_by, set_at = excluded.set_at
  `),
  getServerRegion: db.prepare(`SELECT * FROM server_regions WHERE guild_id = ?`),
  listServersByRegion: db.prepare(`SELECT * FROM server_regions WHERE region = ? ORDER BY set_at ASC`),
  getRegionPanel: db.prepare(`SELECT * FROM region_panels WHERE guild_id = ? AND kind = ?`),
  saveRegionPanel: db.prepare(`
    INSERT INTO region_panels (guild_id, kind, channel_id, message_id) VALUES (@guild_id, @kind, @channel_id, @message_id)
    ON CONFLICT(guild_id, kind) DO UPDATE SET channel_id = excluded.channel_id, message_id = excluded.message_id
  `),

  deleteRegionPanel: db.prepare(`DELETE FROM region_panels WHERE guild_id = ? AND kind = ?`),

  // ═══════════ إعدادات عامة (key/value) ═══════════
  getSetting: db.prepare(`SELECT value FROM bot_settings WHERE key = ?`),
  setSetting: db.prepare(`
    INSERT INTO bot_settings (key, value) VALUES (@key, @value)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `),
};

// الإزالة تشيل السيرفر من كل القوائم (بياناته القديمة تبقى محفوظة)
const deletions = ['region_servers', 'server_regions', 'server_links', 'server_bonus']
  .map((t) => db.prepare(`DELETE FROM ${t} WHERE guild_id = ?`));
stmts.removeRegionServer = {
  run: db.transaction((guildId) => {
    const [a, b] = deletions.map((d) => d.run(guildId).changes);
    return { changes: a || b ? 1 : 0 };
  }),
};

const isTracked = (guildId) => Boolean(stmts.isTracked.get(guildId, guildId));
const trackedIds = () => stmts.listRegionServers.all().map((r) => r.guild_id);

/**
 * عدّادات الكتابي للعرض:
 *  - اليوم والأسبوع يرجعون صفر إذا آخر رسالة كانت بيوم/أسبوع قديم.
 *  - الأسبوع اللي يبدأ بشهر وينتهي بالثاني ينجمع من الشهرين.
 */
function getTextView(guildId) {
  const month = currentMonth();
  const today = currentDay();
  const weekStart = currentWeekStart();
  const row = stmts.getTextStats.get(guildId, month);

  let week = row?.week_start === weekStart ? row.messages_week : 0;
  const startMonth = weekStart.slice(0, 7);
  if (startMonth !== month) {
    const prev = stmts.getTextStats.get(guildId, startMonth);
    if (prev?.week_start === weekStart) week += prev.messages_week;
  }

  return {
    messages_month: row?.messages_month || 0,
    messages_today: row?.today_date === today ? row.messages_today : 0,
    messages_week: week,
    unique_talkers: row?.unique_talkers || 0,
  };
}

module.exports = { db, stmts, currentMonth, currentDay, currentWeekStart, getTextView, isTracked, trackedIds };
