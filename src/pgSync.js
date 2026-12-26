/**
 * Postgres هي الخزن الدائم. SQLite تبقى نسخة عمل محلية حتى يظل البوت مثل ما هو:
 *  - عند التشغيل: تتحمل البيانات من Postgres.
 *  - أي تغيير يتسجل بـ _dirty (بالـ triggers) وينرفع إلى Postgres كل 5 ثواني.
 *  - أول مرة وPostgres فارغة: تنرفع بيانات data.sqlite القديمة إليها.
 */
const { Pool, types } = require('pg');
const { db } = require('./database');

types.setTypeParser(20, Number); // BIGINT → رقم

const TYPE = { INTEGER: 'BIGINT', REAL: 'DOUBLE PRECISION', TEXT: 'TEXT' };
const q = (name) => `"${name}"`;

const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_dirty'`)
  .all()
  .map(({ name }) => {
    const cols = db.prepare(`PRAGMA table_info(${name})`).all();
    const pk = cols.filter((c) => c.pk).sort((a, b) => a.pk - b.pk).map((c) => c.name);
    return { name, cols, names: cols.map((c) => c.name), pk };
  });
const byName = new Map(tables.map((t) => [t.name, t]));

let pool;
let running = null;

function installTriggers() {
  db.exec('CREATE TABLE IF NOT EXISTS _dirty (id INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT, k TEXT)');
  for (const t of tables) {
    for (const [event, ref] of [['INSERT', 'NEW'], ['UPDATE', 'NEW'], ['DELETE', 'OLD']]) {
      const key = t.pk.map((c) => `${ref}.${c}`).join(', ');
      db.exec(`CREATE TRIGGER IF NOT EXISTS _d_${t.name}_${event} AFTER ${event} ON ${t.name}
        BEGIN INSERT INTO _dirty (tbl, k) VALUES ('${t.name}', json_array(${key})); END`);
    }
  }
}

async function createSchema() {
  for (const t of tables) {
    const defs = t.cols.map((c) => `${q(c.name)} ${TYPE[c.type] || 'TEXT'}`);
    await pool.query(`CREATE TABLE IF NOT EXISTS ${q(t.name)} (${defs.join(', ')}, PRIMARY KEY (${t.pk.map(q).join(', ')}))`);
    for (const def of defs) await pool.query(`ALTER TABLE ${q(t.name)} ADD COLUMN IF NOT EXISTS ${def}`);
  }
}

async function push(client, t, key) {
  const where = t.pk.map((c) => `${c} = ?`).join(' AND ');
  const row = db.prepare(`SELECT * FROM ${t.name} WHERE ${where}`).get(...key);
  if (!row) {
    await client.query(`DELETE FROM ${q(t.name)} WHERE ${t.pk.map((c, i) => `${q(c)} = $${i + 1}`).join(' AND ')}`, key);
    return;
  }
  const rest = t.names.filter((c) => !t.pk.includes(c));
  const action = rest.length ? `DO UPDATE SET ${rest.map((c) => `${q(c)} = EXCLUDED.${q(c)}`).join(', ')}` : 'DO NOTHING';
  await client.query(
    `INSERT INTO ${q(t.name)} (${t.names.map(q).join(', ')}) VALUES (${t.names.map((_, i) => `$${i + 1}`).join(', ')})
     ON CONFLICT (${t.pk.map(q).join(', ')}) ${action}`,
    t.names.map((c) => row[c])
  );
}

async function flushBatch() {
  const pending = db.prepare('SELECT * FROM _dirty ORDER BY id LIMIT 5000').all();
  if (!pending.length) return 0;
  const unique = new Map(pending.map((d) => [`${d.tbl}:${d.k}`, d]));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const d of unique.values()) await push(client, byName.get(d.tbl), JSON.parse(d.k));
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  db.prepare('DELETE FROM _dirty WHERE id <= ?').run(pending[pending.length - 1].id);
  return pending.length;
}

/** يرفع كل المعلق. استدعاء واحد بالوقت. */
function flush() {
  if (!running) {
    running = (async () => { while ((await flushBatch()) === 5000); })().finally(() => { running = null; });
  }
  return running;
}

async function load() {
  const data = [];
  for (const t of tables) data.push([t, (await pool.query(`SELECT * FROM ${q(t.name)}`)).rows]);

  if (data.every(([, rows]) => rows.length === 0)) {
    for (const t of tables) {
      db.prepare(`INSERT INTO _dirty (tbl, k) SELECT '${t.name}', json_array(${t.pk.join(', ')}) FROM ${t.name}`).run();
    }
    await flush();
    return;
  }

  db.transaction(() => {
    for (const [t, rows] of data) {
      db.prepare(`DELETE FROM ${t.name}`).run();
      const insert = db.prepare(`INSERT INTO ${t.name} (${t.names.join(', ')}) VALUES (${t.names.map(() => '?').join(', ')})`);
      for (const row of rows) insert.run(t.names.map((c) => row[c]));
    }
    db.prepare('DELETE FROM _dirty').run();
  })();
}

async function startPostgres(url = process.env.DATABASE_URL) {
  if (!url) {
    console.warn('⚠️ DATABASE_URL فارغ — الخزن محلي (SQLite) فقط.');
    return false;
  }
  pool = new Pool({ connectionString: url });
  pool.on('error', (err) => console.error('⚠️ Postgres:', err.message));
  installTriggers();
  await createSchema();
  await flush(); // معلق من تشغيل سابق
  await load();
  console.log('🐘 الخزن على Postgres شغال.');

  setInterval(() => flush().catch((err) => console.error('⚠️ فشل الرفع إلى Postgres (راح يعيد):', err.message)), 5000);
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => {
      setTimeout(() => process.exit(0), 8000).unref();
      Promise.resolve(running).catch(() => {}).then(flush).catch(() => {}).finally(() => process.exit(0));
    });
  }
  return true;
}

module.exports = { startPostgres, flush };
