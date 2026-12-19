/**
 * Cloudflare Pages Function: /api/leaderboard
 *
 * 绑定要求（在 Cloudflare Pages -> Settings -> Bindings 里添加）：
 *   类型：D1 database
 *   变量名 (Variable name)：DB
 *
 * 无需手动建表：首次请求时会自动创建 scores 表。
 */

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

const MAX_SCORE = 50000;
const LIMIT = 20;

async function ensureTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      score INTEGER NOT NULL,
      won INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
  ).run();
}

function formatRows(rows) {
  return (rows || []).map(r => ({
    id: r.id,
    name: r.name,
    score: r.score,
    won: Boolean(r.won),
    date: r.created_at ? r.created_at.slice(5, 16).replace(' ', ' ') : ''
  }));
}

export async function onRequestGet({ env }) {
  if (!env || !env.DB) {
    return new Response(
      JSON.stringify({ ok: false, error: 'DB_NOT_BOUND', rows: [] }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  try {
    await ensureTable(env.DB);
    const { results } = await env.DB.prepare(
      `SELECT id, name, score, won, created_at
       FROM scores
       ORDER BY score DESC, id ASC
       LIMIT ?`
    ).bind(LIMIT).all();

    return new Response(
      JSON.stringify({ ok: true, rows: formatRows(results) }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: String(err?.message || err) }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}

export async function onRequestPost({ request, env }) {
  if (!env || !env.DB) {
    return new Response(
      JSON.stringify({ ok: false, error: 'DB_NOT_BOUND' }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawName = typeof body.name === 'string' ? body.name.trim() : '';
    const name = (rawName || '匿名选手').slice(0, 14);
    const score = Math.floor(Number(body.score));
    const won = body.won ? 1 : 0;

    if (!Number.isFinite(score) || score <= 0 || score > MAX_SCORE) {
      return new Response(
        JSON.stringify({ ok: false, error: 'INVALID_SCORE' }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    await ensureTable(env.DB);
    await env.DB.prepare(
      `INSERT INTO scores (name, score, won) VALUES (?, ?, ?)`
    ).bind(name, score, won).run();

    const { results } = await env.DB.prepare(
      `SELECT id, name, score, won, created_at
       FROM scores
       ORDER BY score DESC, id ASC
       LIMIT ?`
    ).bind(LIMIT).all();

    return new Response(
      JSON.stringify({ ok: true, rows: formatRows(results) }),
      { status: 200, headers: JSON_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: String(err?.message || err) }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}
