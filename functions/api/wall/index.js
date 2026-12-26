import { json } from '../../../lib/session.js';
import { wallIds } from '../../../lib/photos.js';

export async function onRequestGet({ env }) {
  return json({ photos: await wallIds(env) }, 200, { 'cache-control': 'public, max-age=60' });
}
