import { beginAuth } from '../../../lib/auth.js';

/* The authorize URL carries an EMPTY scope on purpose: GitHub's consent screen then asks
   for public profile data and nothing else. No repository access, no write access. */
export const onRequestGet = (ctx) => beginAuth(ctx, 'github', 'https://github.com/login/oauth/authorize', {
  client_id: ctx.env.GITHUB_CLIENT_ID,
  redirect_uri: new URL('/api/auth/callback', ctx.request.url).toString(),
  scope: '',
});
