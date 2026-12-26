import { getSession, json } from '../../lib/session.js';
import { providers } from '../../lib/auth.js';
import { photoStatus } from '../../lib/photos.js';

/* `handle` is a GitHub username, so it is null for people who signed in with LinkedIn; `provider`
   is what says whether anyone is signed in. */
export async function onRequestGet({ request, env }) {
  const s = await getSession(request, env);
  if (!s) return json({ handle: null, provider: null, providers: providers(env) });
  let done = [];
  try { done = JSON.parse(await env.SESSIONS.get(`progress:${s.uid}`)) || []; } catch { done = []; }
  return json({
    handle: s.handle, name: s.name, id: s.ghid, provider: s.provider, providers: providers(env),
    photo: await photoStatus(env, s.uid), done,
  });
}
