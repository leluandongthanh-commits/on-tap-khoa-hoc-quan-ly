const QUIZ_ORIGIN = 'https://leluandongthanh-commits.github.io';
const ACTIVE_MS = 90_000;
const MAX_BODY_BYTES = 1024;
const MAX_NICKNAME_LENGTH = 32;
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MODES = ['practice', 'exam'];
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const PRESENCE_CORS = {
  ...NO_STORE,
  'Access-Control-Allow-Origin': QUIZ_ORIGIN,
  Vary: 'Origin',
};

const DELETE_EXPIRED = 'DELETE FROM presence WHERE last_seen <= ?';
const REGISTER = `
  INSERT INTO presence (id, nickname, mode, last_seen)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    nickname = excluded.nickname, mode = excluded.mode, last_seen = excluded.last_seen
  WHERE presence.nickname IS NOT NULL AND presence.last_seen <= excluded.last_seen
`;
const LEAVE = `
  INSERT INTO presence (id, nickname, mode, last_seen)
  VALUES (?, NULL, NULL, ?)
  ON CONFLICT(id) DO UPDATE SET
    nickname = NULL, mode = NULL, last_seen = max(presence.last_seen, excluded.last_seen)
`;
const SELECT_ACTIVE = `
  SELECT nickname, mode, last_seen AS lastSeen
  FROM presence WHERE last_seen > ? AND nickname IS NOT NULL
  ORDER BY last_seen DESC, id
`;

function reply(status, headers = NO_STORE) {
  return new Response(null, { status, headers });
}

async function readBody(request) {
  const size = Number(request.headers.get('Content-Length'));
  if (size > MAX_BODY_BYTES || !request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function getPresence(body) {
  if (typeof body?.id !== 'string' || !SESSION_ID.test(body.id)) return null;

  const id = body.id.toLowerCase();
  if (body.action === 'leave') return { id, isLeaving: true };

  if (body.action !== undefined || typeof body.nickname !== 'string' || !MODES.includes(body.mode)) {
    return null;
  }

  const nickname = body.nickname.trim().normalize('NFC');
  if (!nickname || Array.from(nickname).length > MAX_NICKNAME_LENGTH || /[\p{Cc}\p{Bidi_Control}]/u.test(nickname)) {
    return null;
  }
  return { id, nickname, mode: body.mode };
}

async function registerPresence(request, env) {
  if (request.headers.get('Origin') !== QUIZ_ORIGIN) return reply(403);
  if (request.method === 'OPTIONS') {
    return reply(204, {
      ...PRESENCE_CORS,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '3600',
    });
  }
  if (request.method !== 'POST') return reply(405, { ...PRESENCE_CORS, Allow: 'POST, OPTIONS' });

  const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'text/plain' && contentType !== 'application/json') return reply(415, PRESENCE_CORS);

  const presence = getPresence(await readBody(request));
  if (!presence) return reply(400, PRESENCE_CORS);

  const now = Date.now();
  try {
    await env.DB.batch([
      env.DB.prepare(DELETE_EXPIRED).bind(now - ACTIVE_MS),
      presence.isLeaving
        ? env.DB.prepare(LEAVE).bind(presence.id, now)
        : env.DB.prepare(REGISTER).bind(presence.id, presence.nickname, presence.mode, now),
    ]);
    return reply(204, PRESENCE_CORS);
  } catch {
    return reply(503, PRESENCE_CORS);
  }
}

async function secretMatches(candidate, secret) {
  if (typeof secret !== 'string' || !secret || !candidate || candidate.length > 256) return false;

  const encoder = new TextEncoder();
  const [actual, expected] = await Promise.all([candidate, secret].map(value =>
    crypto.subtle.digest('SHA-256', encoder.encode(value))
  ));
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(actual, expected);
  }
  const actualBytes = new Uint8Array(actual);
  const expectedBytes = new Uint8Array(expected);
  let difference = 0;
  for (let index = 0; index < expectedBytes.length; index++) {
    difference |= actualBytes[index] ^ expectedBytes[index];
  }
  return difference === 0;
}

async function ownerStatus(request, env) {
  const id = request.headers.get('oai-authenticated-user-id')?.trim();
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const ownerEmail = env.PRESENCE_OWNER_EMAIL?.trim().toLowerCase();
  if (id && email && ownerEmail && email === ownerEmail) return 200;

  const token = /^Bearer (\S+)$/i.exec(request.headers.get('Authorization') || '')?.[1];
  if (await secretMatches(token, env.PRESENCE_ADMIN_KEY)) return 200;

  return id ? 403 : 401;
}

async function getActive(request, env) {
  if (request.method !== 'GET') return reply(405, { ...NO_STORE, Allow: 'GET' });

  const status = await ownerStatus(request, env);
  if (status !== 200) return reply(status);

  const cutoff = Date.now() - ACTIVE_MS;
  try {
    const [, active] = await env.DB.batch([
      env.DB.prepare(DELETE_EXPIRED).bind(cutoff),
      env.DB.prepare(SELECT_ACTIVE).bind(cutoff),
    ]);
    const sessions = active.results;
    const practice = sessions.filter(session => session.mode === 'practice').length;
    return Response.json({
      sessions,
      total: sessions.length,
      practice,
      exam: sessions.length - practice,
    }, { headers: NO_STORE });
  } catch {
    return reply(503);
  }
}

export default {
  fetch(request, env) {
    switch (new URL(request.url).pathname) {
      case '/api/presence':
        return registerPresence(request, env);
      case '/api/active':
        return getActive(request, env);
      default:
        return reply(404);
    }
  },
};
