/* Photos for the homepage wall. Three kinds of KV key:
     photo:<id>       the image, with { uid, name, consented } as metadata
     photo-of:<uid>   which id belongs to an account; one photo each
     wall             JSON array of the ids an organiser approved, and so the only public ones
   They live in KV rather than the repo so that removing one really removes it. */
export const wallIds = async (env) => (await env.SESSIONS.get('wall', 'json')) || [];

/** 'shown', 'waiting', or null. */
export async function photoStatus(env, uid) {
  const id = await env.SESSIONS.get(`photo-of:${uid}`);
  if (!id) return null;
  return { id, status: (await wallIds(env)).includes(id) ? 'shown' : 'waiting' };
}

export async function removePhoto(env, uid) {
  const id = await env.SESSIONS.get(`photo-of:${uid}`);
  if (!id) return;
  const wall = await wallIds(env);
  if (wall.includes(id)) await env.SESSIONS.put('wall', JSON.stringify(wall.filter((x) => x !== id)));
  await env.SESSIONS.delete(`photo:${id}`);
  await env.SESSIONS.delete(`photo-of:${uid}`);
}

/** Go by the bytes, not by what the sender says they are. */
export function imageType(bytes) {
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  return null;
}
