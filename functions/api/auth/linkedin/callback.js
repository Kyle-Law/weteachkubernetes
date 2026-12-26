import { authFailed, openSession, readCallback } from '../../../../lib/auth.js';

export async function onRequestGet(ctx) {
  const { request, env } = ctx;
  const { code, response } = readCallback(request);
  if (response) return response;

  const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: env.LINKEDIN_CLIENT_ID,
      client_secret: env.LINKEDIN_CLIENT_SECRET,
      redirect_uri: new URL('/api/auth/linkedin/callback', request.url).toString(),
    }).toString(),
  });
  const tok = await tokenRes.json().catch(() => ({}));
  if (!tok.access_token) return authFailed('failed');

  const who = await fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { authorization: `Bearer ${tok.access_token}` },
  }).then((r) => (r.ok ? r.json() : null));
  if (!who?.sub) return authFailed('failed');

  /* The reply also carries a profile photo. It is dropped along with the token: LinkedIn's API
     terms do not clearly allow showing it on a public page, so wall photos are uploaded instead. */
  return openSession(ctx, {
    uid: `li-${who.sub}`, provider: 'linkedin', handle: null, name: who.name || 'LinkedIn member',
  });
}
