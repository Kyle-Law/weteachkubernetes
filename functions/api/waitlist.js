import { json } from '../../lib/session.js';

/* The cohort waitlist. One KV key per email address, so signing up twice updates the entry
   instead of duplicating it. Uses the SESSIONS namespace under a "waitlist:" prefix so there is
   nothing new to provision. Export the list with:
     npx wrangler kv key list --binding SESSIONS --prefix waitlist: --remote
   and read one entry with `kv key get --binding SESSIONS "waitlist:<email>" --remote`. */

const TRACKS = new Set(['CKNE', 'CKIE', 'both']);
const LEVELS = new Set(['new', 'some', 'daily', 'certified']);
const EXAMS = ['CKNE', 'CKIE'];
const DAY = 86400000;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

/* A real calendar date from today up to two years out, or null. The day of slack is for people
   whose "today" is still yesterday in UTC. */
function examDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v) return null;
  return t >= Date.now() - 2 * DAY && t <= Date.now() + 731 * DAY ? v : null;
}

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }

  // Honeypot: real people never see this field. Pretend it worked.
  if (clean(body.website, 200)) return json({ ok: true });

  const email = clean(body.email, 254).toLowerCase();
  const name = clean(body.name, 80);
  const track = TRACKS.has(body.track) ? body.track : 'CKNE';
  const level = LEVELS.has(body.level) ? body.level : '';
  const tz = clean(body.tz, 64);
  const github = clean(body.github, 39).replace(/^@/, '').replace(/[^A-Za-z0-9-]/g, '');
  const goals = clean(body.goals, 600);

  if (name.length < 2) return json({ error: 'Tell us what to call you.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'That email address does not look right.' }, 400);
  if (body.consent !== true) return json({ error: 'Please agree to be emailed about the cohort.' }, 400);

  // Exam dates are optional, but matching is by date, so asking to be matched needs one.
  const dates = {};
  for (const exam of EXAMS) {
    const raw = clean(body.dates?.[exam], 10);
    if (!raw || (track !== 'both' && track !== exam)) continue;
    const date = examDate(raw);
    if (!date) return json({ error: `The ${exam} date needs to be in the next two years.` }, 400);
    dates[exam] = date;
  }
  const match = body.match === true;
  if (match && !Object.keys(dates).length) {
    return json({ error: 'Add an exam date so we can match you. A rough target is fine.' }, 400);
  }

  // A light per-IP limit: 10 signups an hour is plenty for a shared office.
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rlKey = `waitlist-rl:${ip}`;
  const hits = parseInt((await env.SESSIONS.get(rlKey)) || '0', 10);
  if (hits >= 10) return json({ error: 'Too many signups from here. Try again in an hour.' }, 429);
  await env.SESSIONS.put(rlKey, String(hits + 1), { expirationTtl: 3600 });

  const key = `waitlist:${email}`;
  const prev = await env.SESSIONS.get(key, 'json');
  const now = new Date().toISOString();
  const entry = {
    name, email, track, level, tz, github, goals, dates, match,
    cohort: '2027-01',
    joined: prev?.joined || now,
    updated: now,
  };
  await env.SESSIONS.put(key, JSON.stringify(entry), {
    metadata: { name, track, joined: entry.joined },
  });
  return json({ ok: true, duplicate: !!prev, matching: match });
}
