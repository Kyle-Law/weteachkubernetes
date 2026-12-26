import { getSession, json } from '../../../lib/session.js';
import { imageType, photoStatus, wallIds } from '../../../lib/photos.js';

/* An approved photo is public. One still waiting is visible to the person who sent it. */
export async function onRequestGet({ request, env, params }) {
  const { id } = params;
  const shown = (await wallIds(env)).includes(id);
  if (!shown) {
    const s = await getSession(request, env);
    if (!s || (await photoStatus(env, s.uid))?.id !== id) return json({ error: 'not found' }, 404);
  }
  const buf = await env.SESSIONS.get(`photo:${id}`, 'arrayBuffer');
  if (!buf) return json({ error: 'not found' }, 404);
  return new Response(buf, {
    headers: {
      'content-type': imageType(new Uint8Array(buf)) || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      // Short, so that a removed photo is gone from caches within minutes too.
      'cache-control': shown ? 'public, max-age=300' : 'private, no-store',
    },
  });
}
