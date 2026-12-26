import { authFailed, openSession, readCallback } from '../../../lib/auth.js';

export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const { code, response } = readCallback(request);
  if (response) return response;

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,   // a Worker secret; never sent to a browser
      code,
    }),
  });
  const tok = await tokenRes.json().catch(() => ({}));
  if (!tok.access_token) return authFailed('failed');

  const who = await fetch('https://api.github.com/user', {
    headers: {
      authorization: `Bearer ${tok.access_token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'weteachkubernetes-site',
    },
  }).then((r) => (r.ok ? r.json() : null));
  if (!who?.login) return authFailed('failed');

  /* We needed the token for exactly one call. Keep the identity, drop the token. */
  return openSession(ctx, {
    uid: `gh-${who.id}`, provider: 'github', handle: who.login, ghid: who.id, name: who.name || who.login,
  });
}
