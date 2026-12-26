import { beginAuth } from '../../../../lib/auth.js';

/* No "email" scope: nothing here needs it. */
export const onRequestGet = (ctx) => beginAuth(ctx, 'linkedin', 'https://www.linkedin.com/oauth/v2/authorization', {
  response_type: 'code',
  client_id: ctx.env.LINKEDIN_CLIENT_ID,
  redirect_uri: new URL('/api/auth/linkedin/callback', ctx.request.url).toString(),
  scope: 'openid profile',
});
