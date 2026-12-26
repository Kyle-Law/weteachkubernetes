import { COOKIE, getSession, json, setCookie } from '../../lib/session.js';
import { removePhoto } from '../../lib/photos.js';

/* Everything tied to the account, gone without emailing anyone. The waitlist is separate: it is
   keyed by email address, which signing in never tells us. */
export async function onRequestDelete({ request, env }) {
  const s = await getSession(request, env);
  if (!s) return json({ error: 'Sign in first.' }, 401);
  await removePhoto(env, s.uid);
  await env.SESSIONS.delete(`progress:${s.uid}`);
  await env.SESSIONS.delete(`session:${s.id}`);
  return json({ ok: true }, 200, { 'set-cookie': setCookie(COOKIE, '', { clear: true }) });
}
