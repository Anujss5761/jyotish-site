// Database layer: Postgres when DATABASE_URL is set (recommended for hosting),
// otherwise a local SQLite file (good for testing on your own computer).
// All SQL uses "?" placeholders; they are converted to $1, $2 ... for Postgres.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     email TEXT UNIQUE NOT NULL,
     name TEXT NOT NULL,
     pass TEXT NOT NULL,
     role TEXT NOT NULL,
     disabled INTEGER NOT NULL DEFAULT 0,
     tv INTEGER NOT NULL DEFAULT 0,
     created BIGINT NOT NULL,
     last_login BIGINT
   )`,
  `CREATE TABLE IF NOT EXISTS astrologers (
     user_id TEXT PRIMARY KEY,
     status TEXT NOT NULL,
     experience INTEGER NOT NULL DEFAULT 0,
     languages TEXT NOT NULL DEFAULT '',
     specialties TEXT NOT NULL DEFAULT '',
     price INTEGER NOT NULL DEFAULT 0,
     phone TEXT NOT NULL DEFAULT '',
     city TEXT NOT NULL DEFAULT '',
     bio TEXT NOT NULL DEFAULT '',
     updated BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS kv (
     user_id TEXT NOT NULL,
     k TEXT NOT NULL,
     v TEXT NOT NULL,
     updated BIGINT NOT NULL,
     PRIMARY KEY (user_id, k)
   )`,
  `CREATE TABLE IF NOT EXISTS requests (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     astrologer_id TEXT NOT NULL,
     status TEXT NOT NULL,
     preferred TEXT NOT NULL DEFAULT '',
     message TEXT NOT NULL DEFAULT '',
     phone TEXT NOT NULL DEFAULT '',
     note TEXT NOT NULL DEFAULT '',
     created BIGINT NOT NULL,
     updated BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ask_log (
     user_id TEXT NOT NULL,
     day TEXT NOT NULL,
     n INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (user_id, day)
   )`,
  `CREATE TABLE IF NOT EXISTS payments (
     id TEXT PRIMARY KEY,
     request_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     astrologer_id TEXT NOT NULL,
     amount INTEGER NOT NULL,
     fee INTEGER NOT NULL DEFAULT 0,
     currency TEXT NOT NULL DEFAULT 'INR',
     status TEXT NOT NULL,
     rz_order_id TEXT UNIQUE NOT NULL,
     rz_payment_id TEXT NOT NULL DEFAULT '',
     method TEXT NOT NULL DEFAULT '',
     refund_id TEXT NOT NULL DEFAULT '',
     payout_at BIGINT,
     created BIGINT NOT NULL,
     updated BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS wallet_tx (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     amount INTEGER NOT NULL,
     kind TEXT NOT NULL,
     ref TEXT NOT NULL DEFAULT '',
     note TEXT NOT NULL DEFAULT '',
     created BIGINT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS messages (
     id TEXT PRIMARY KEY,
     request_id TEXT NOT NULL,
     sender_id TEXT NOT NULL,
     body TEXT NOT NULL,
     created BIGINT NOT NULL
   )`,
  // Career & City Guidance: each user's confirmed details and saved results (one row per kundli profile)
  `CREATE TABLE IF NOT EXISTS guidance (
     user_id TEXT NOT NULL,
     pkey TEXT NOT NULL,
     inputs TEXT NOT NULL DEFAULT '{}',
     fp TEXT NOT NULL DEFAULT '',
     result TEXT,
     updated BIGINT NOT NULL,
     PRIMARY KEY (user_id, pkey)
   )`,
  // the admin's edited guidance rules (row id 1); without a row the defaults in guidance-config.json are used
  `CREATE TABLE IF NOT EXISTS guidance_config (
     id INTEGER PRIMARY KEY,
     body TEXT NOT NULL,
     version INTEGER NOT NULL,
     updated BIGINT NOT NULL,
     updated_by TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_user ON wallet_tx(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_msg_req ON messages(request_id, created)`,
  `CREATE INDEX IF NOT EXISTS idx_pay_user ON payments(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pay_astro ON payments(astrologer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pay_req ON payments(request_id)`,
  `CREATE INDEX IF NOT EXISTS idx_req_user ON requests(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_req_astro ON requests(astrologer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_users_created ON users(created)`
];

// Postgres returns BIGINT and COUNT as strings; turn numeric-looking fields back into numbers.
const NUMERIC = new Set(['created', 'last_login', 'updated', 'n', 'c', 'disabled', 'tv', 'experience', 'price', 'amount', 'fee', 'payout_at', 's',
  'rate', 'voice_rate', 'video_rate', 'online', 'seen', 'share_phone', 'minutes', 'started', 'ended', 'max_sec', 'used_sec', 'user_seen', 'astro_seen', 'bal', 'call_at', 'call_seq', 'version']);
// Columns added after the first release; each is tried once and ignored if it already exists.
const MIGRATIONS = [`ALTER TABLE requests ADD COLUMN amount INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE astrologers ADD COLUMN payout_upi TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE astrologers ADD COLUMN payout_name TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE astrologers ADD COLUMN payout_acct TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE astrologers ADD COLUMN payout_ifsc TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE payments ADD COLUMN payout_ref TEXT NOT NULL DEFAULT ''`,
  // per-minute rates, categories, privacy and live status
  `ALTER TABLE astrologers ADD COLUMN rate INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE astrologers ADD COLUMN cats TEXT NOT NULL DEFAULT '{}'`,
  `ALTER TABLE astrologers ADD COLUMN share_phone INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE astrologers ADD COLUMN online INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE astrologers ADD COLUMN seen BIGINT NOT NULL DEFAULT 0`,
  // session details: booked minutes or live per-minute chat
  `ALTER TABLE requests ADD COLUMN mode TEXT NOT NULL DEFAULT 'session'`,
  `ALTER TABLE requests ADD COLUMN cat TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN minutes INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN rate INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN started BIGINT`,
  `ALTER TABLE requests ADD COLUMN ended BIGINT`,
  `ALTER TABLE requests ADD COLUMN max_sec INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN used_sec INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN room TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN user_seen BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN astro_seen BIGINT NOT NULL DEFAULT 0`,
  // session = consultation paid by Razorpay, topup = money added to a wallet, chat = live chat paid from the wallet
  `ALTER TABLE payments ADD COLUMN kind TEXT NOT NULL DEFAULT 'session'`,
  // birth details the user shares with the astrologer before the consultation
  `ALTER TABLE requests ADD COLUMN birth TEXT NOT NULL DEFAULT ''`,
  // how a booked session happens: chat, voice call or video call, each with the astrologer's own price (0 = not offered)
  `ALTER TABLE astrologers ADD COLUMN voice_rate INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE astrologers ADD COLUMN video_rate INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN medium TEXT NOT NULL DEFAULT 'chat'`,
  // in-app voice/video call of a booked session: '' (no call), 'ringing' or 'active'; offer/answer are the WebRTC connection details
  `ALTER TABLE requests ADD COLUMN call_state TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN call_by TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN call_offer TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN call_answer TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE requests ADD COLUMN call_at BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE requests ADD COLUMN call_seq INTEGER NOT NULL DEFAULT 0`,
  // which saved guidance (profile key) the user shared with this astrologer; '' = not shared
  `ALTER TABLE requests ADD COLUMN share_guidance TEXT NOT NULL DEFAULT ''`];
const migrate = async db => { for (const m of MIGRATIONS) { try { await db.run(m); } catch (e) { } } };
const fixRow = r => {
  if (!r) return r;
  for (const k of Object.keys(r)) if (NUMERIC.has(k) && r[k] !== null && r[k] !== undefined) r[k] = Number(r[k]);
  return r;
};

async function connect() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false },
      max: 5
    });
    const conv = sql => { let i = 0; return sql.replace(/\?/g, () => '$' + (++i)); };
    const db = {
      kind: 'postgres',
      persistent: true,
      all: async (sql, p = []) => (await pool.query(conv(sql), p)).rows.map(fixRow),
      get: async (sql, p = []) => fixRow((await pool.query(conv(sql), p)).rows[0]),
      run: async (sql, p = []) => { const r = await pool.query(conv(sql), p); return { changes: r.rowCount }; }
    };
    for (const s of SCHEMA) await db.run(s);
    await migrate(db);
    return db;
  }
  let Database;
  // Render (and similar hosts) wipe local files on every restart, so a local database would lose all accounts and payments.
  if (process.env.RENDER && !process.env.ALLOW_LOCAL_DB) throw new Error('DATABASE_URL is not set. On Render, local files are wiped on every restart, so add your Neon connection string as DATABASE_URL in Environment.');
  try { Database = require('better-sqlite3'); }
  catch (e) { throw new Error('No DATABASE_URL is set and better-sqlite3 is not installed. Set DATABASE_URL to a Postgres connection string.'); }
  const file = process.env.SQLITE_FILE || require('path').join(__dirname, 'data.sqlite');
  const sq = new Database(file);
  sq.pragma('journal_mode = WAL');
  const db = {
    kind: 'sqlite',
    persistent: !process.env.RENDER, // hosted disks like Render's free tier are wiped on restart
    all: async (sql, p = []) => sq.prepare(sql).all(...p).map(fixRow),
    get: async (sql, p = []) => fixRow(sq.prepare(sql).get(...p)),
    run: async (sql, p = []) => { const r = sq.prepare(sql).run(...p); return { changes: r.changes }; }
  };
  for (const s of SCHEMA) await db.run(s);
  await migrate(db);
  return db;
}

module.exports = { connect };
