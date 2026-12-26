import { getSession, json } from '../../lib/session.js';
import { imageType, removePhoto } from '../../lib/photos.js';

const MAX_BYTES = 200 * 1024;
const PER_DAY = 10;

/* Offer a photo for the homepage wall. Body: { consent: true, image: <base64> } or, for people
   signed in with GitHub, { consent: true, from: 'github' }. It waits for an organiser either way. */
export async function onRequestPost({ request, env }) {
  const s = await getSession(request, env);
  if (!s) return json({ error: 'Sign in first.' }, 401);
  if (Number(request.headers.get('content-length')) > MAX_BYTES * 2) return json({ error: 'That photo is too large.' }, 413);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (body?.consent !== true) return json({ error: 'Please agree to your photo being shown publicly.' }, 400);

  const rlKey = `photo-rl:${s.uid}`;
  const tries = Number((await env.SESSIONS.get(rlKey)) || 0);
  if (tries >= PER_DAY) return json({ error: 'That is a lot of photos for one day. Try again tomorrow.' }, 429);
  await env.SESSIONS.put(rlKey, String(tries + 1), { expirationTtl: 86400 });

  let bytes;
  if (body.from === 'github') {
    if (!s.ghid) return json({ error: 'You are not signed in with GitHub.' }, 400);
    const r = await fetch(`https://avatars.githubusercontent.com/u/${s.ghid}?v=4&s=240`).catch(() => null);
    if (!r?.ok) return json({ error: 'GitHub did not send your photo. Try uploading one.' }, 502);
    bytes = new Uint8Array(await r.arrayBuffer());
  } else {
    try { bytes = Uint8Array.from(atob(String(body.image || '')), (c) => c.charCodeAt(0)); } catch { bytes = new Uint8Array(); }
  }
  if (!imageType(bytes)) return json({ error: 'That does not look like a photo.' }, 400);
  if (bytes.length > MAX_BYTES) return json({ error: 'That photo is too large.' }, 413);

  await removePhoto(env, s.uid);
  const id = crypto.randomUUID();
  await env.SESSIONS.put(`photo:${id}`, bytes, {
    metadata: { uid: s.uid, name: s.name.slice(0, 80), consented: new Date().toISOString() },
  });
  await env.SESSIONS.put(`photo-of:${s.uid}`, id);
  return json({ ok: true, photo: { id, status: 'waiting' } });
}

export async function onRequestDelete({ request, env }) {
  const s = await getSession(request, env);
  if (!s) return json({ error: 'Sign in first.' }, 401);
  await removePhoto(env, s.uid);
  return json({ ok: true });
}
