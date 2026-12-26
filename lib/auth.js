/* The parts of signing in that GitHub and LinkedIn share. Each provider has its own start and
   callback; both end in the same session. A provider is on once its id and secret are set. */
import { COOKIE, cookies, setCookie } from './session.js';

const SESSION_DAYS = 30;

export const providers = (env) => [
  env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && 'github',
  env.LINKEDIN_CLIENT_ID && env.LINKEDIN_CLIENT_SECRET && 'linkedin',
].filter(Boolean);

/* A path on this site, or the account page. "//evil.com" and "/\evil.com" also start with a
   slash but browsers read them as another host. */
export const localPath = (p) => (/^\/(?![/\\])/.test(p || '') ? p : '/account/');

const redirect = (location, setCookies = []) => {
  const headers = new Headers({ Location: location, 'cache-control': 'no-store' });
  setCookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers });
};

export const authFailed = (why) => redirect(`/account/?error=${why}`, [
  setCookie('wtk_state', '', { clear: true }), setCookie('wtk_next', '', { clear: true })]);

export function beginAuth({ request, env }, provider, authorize, params) {
  if (!providers(env).includes(provider)) return authFailed('unavailable');
  const state = crypto.randomUUID();
  const url = new URL(authorize);
  Object.entries({ ...params, state }).forEach(([k, v]) => url.searchParams.set(k, v));
  return redirect(url.toString(), [
    setCookie('wtk_state', state, { maxAge: 600 }),
    setCookie('wtk_next', localPath(new URL(request.url).searchParams.get('next')), { maxAge: 600 }),
  ]);
}

/* Returns { code } or { response }. Without the state check, any site could walk a visitor
   through our sign-in. */
export function readCallback(request) {
  const q = new URL(request.url).searchParams;
  const state = q.get('state');
  if (!state || state !== cookies(request).wtk_state) return { response: authFailed('expired') };
  if (!q.get('code')) return { response: authFailed('cancelled') };
  return { code: q.get('code') };
}

export async function openSession({ request, env }, who) {
  const sid = crypto.randomUUID();
  await env.SESSIONS.put(`session:${sid}`, JSON.stringify(who), { expirationTtl: SESSION_DAYS * 86400 });
  return redirect(localPath(cookies(request).wtk_next), [
    setCookie(COOKIE, sid, { maxAge: SESSION_DAYS * 86400 }),
    setCookie('wtk_state', '', { clear: true }),
    setCookie('wtk_next', '', { clear: true }),
  ]);
}
