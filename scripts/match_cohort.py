#!/usr/bin/env python3
"""Suggest study groups from the cohort waitlist: same exam, close dates, nearby time zones.

    python3 scripts/match_cohort.py            # suggest groups; changes nothing
    python3 scripts/match_cohort.py --save     # the same, and remember the groups as introduced

Only people who ticked "match me" are considered. Saved groups live in .matches.json (gitignored,
it holds email addresses). Later runs keep them as they are, add newcomers where there is room,
and form new groups from everyone else. Nothing is emailed: you send the introductions.

Reads the waitlist through the Cloudflare API, so it needs CF_ACCOUNT_ID and a CF_API_TOKEN with
"Workers KV Storage: Read". --file reads a JSON array of entries instead.
"""
import argparse, datetime as dt, json, os, pathlib, re, sys, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
STATE = ROOT / '.matches.json'
EXAMS = ('CKNE', 'CKIE')


def fetch_waitlist():
    account, token = os.environ.get('CF_ACCOUNT_ID'), os.environ.get('CF_API_TOKEN')
    if not account or not token:
        sys.exit('Set CF_ACCOUNT_ID and CF_API_TOKEN, or pass --file.')
    namespace = re.search(r'^id = "(\w+)"', (ROOT / 'wrangler.toml').read_text(), re.M).group(1)
    base = f'https://api.cloudflare.com/client/v4/accounts/{account}/storage/kv/namespaces/{namespace}'

    def get(path):
        req = urllib.request.Request(base + path, headers={'Authorization': f'Bearer {token}'})
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)

    keys, cursor = [], ''
    while True:
        page = get('/keys?' + urllib.parse.urlencode({'prefix': 'waitlist:', 'cursor': cursor}))
        keys += [k['name'] for k in page['result']]
        cursor = (page.get('result_info') or {}).get('cursor')
        if not cursor:
            break
    return [get('/values/' + urllib.parse.quote(k, safe='')) for k in keys]


def utc_offset(tz):
    """'UTC+8', 'GMT-3:30' or 'UTC+5.5' as hours; None if it is something else."""
    m = re.fullmatch(r'(?:UTC|GMT)\s*(?:([+-])\s*(\d{1,2})(?:(\.\d+)|:(\d{2}))?)?', (tz or '').strip(), re.I)
    if not m:
        return None
    sign, hours, frac, mins = m.groups()
    value = int(hours or 0) + float(frac or 0) + int(mins or 0) / 60
    return -value if sign == '-' else value


def tz_gap(a, b):
    """Hours apart around the clock, so UTC+12 and UTC-11 are one hour apart."""
    d = abs(a['offset'] - b['offset']) % 24
    return min(d, 24 - d)


def day_gap(a, b):
    return abs((a['date'] - b['date']).days)


def fits(person, group, opt):
    return len(group) < opt.size and all(
        day_gap(person, m) <= opt.days and tz_gap(person, m) <= opt.hours for m in group)


def distance(person, group):
    # One hour of time zone counts like two days of exam date.
    return sum(day_gap(person, m) + 2 * tz_gap(person, m) for m in group) / len(group)


def make_groups(people, opt):
    """Earliest exam first: each person pulls in the closest people who fit, up to the size limit."""
    waiting = sorted(people, key=lambda p: (p['date'], p['email']))
    groups, alone = [], []
    while waiting:
        group = [waiting.pop(0)]
        while True:
            options = [p for p in waiting if fits(p, group, opt)]
            if not options:
                break
            best = min(options, key=lambda p: distance(p, group))
            group.append(best)
            waiting.remove(best)
        if len(group) > 1:
            groups.append(group)
        else:
            alone += group
    # Someone left over may still fit a group that formed after they were passed over.
    for p in list(alone):
        room = [g for g in groups if fits(p, g, opt)]
        if room:
            min(room, key=lambda g: distance(p, g)).append(p)
            alone.remove(p)
    return groups, alone


def candidates(entries, exam, today):
    people, problems = [], []
    for e in entries:
        date = (e.get('dates') or {}).get(exam)
        if not e.get('match') or not date:
            continue
        person = {**e, 'date': dt.date.fromisoformat(date), 'offset': utc_offset(e.get('tz'))}
        if person['date'] < today:
            continue
        if person['offset'] is None:
            problems.append(f"{e['name']} <{e['email']}>: cannot read time zone {e.get('tz')!r}")
        else:
            people.append(person)
    return people, problems


def show(p):
    return f"    {p['date']}  {p['tz']:<9} {p['name']} <{p['email']}>"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--days', type=int, default=21, help='widest gap between exam dates in a group (21)')
    ap.add_argument('--hours', type=float, default=4, help='widest gap between time zones in a group (4)')
    ap.add_argument('--size', type=int, default=5, choices=range(2, 6),
                    help='largest group (5, the most the signup form promises)')
    ap.add_argument('--file', type=pathlib.Path, help='read entries from a JSON file, not Cloudflare')
    ap.add_argument('--state', type=pathlib.Path, default=STATE, help='where saved groups are kept')
    ap.add_argument('--save', action='store_true', help='remember these groups as introduced')
    opt = ap.parse_args()

    entries = json.loads(opt.file.read_text()) if opt.file else fetch_waitlist()
    saved = json.loads(opt.state.read_text()) if opt.state.exists() else {}
    opted_in = {e['email'] for e in entries if e.get('match')}
    today, state = dt.date.today(), {}

    for exam in EXAMS:
        people, problems = candidates(entries, exam, today)
        by_email = {p['email']: p for p in people}
        # People who left the waitlist or withdrew from matching are dropped from saved groups.
        state[exam] = [[m for m in g if m in opted_in] for g in saved.get(exam, [])]
        taken = {m for g in state[exam] for m in g}
        new = [p for p in people if p['email'] not in taken]

        print(f'\n{exam}: {len(people)} to match, {len(people) - len(new)} already in a group')
        for p in sorted(new, key=lambda p: p['date']):
            for n, emails in enumerate(state[exam], 1):
                members = [by_email[m] for m in emails if m in by_email]
                # Skip groups where someone has sat the exam: the newcomer cannot be compared to them.
                if members and len(members) == len(emails) and fits(p, members, opt):
                    emails.append(p['email'])
                    new = [q for q in new if q is not p]
                    print(f'\n  Add to group {n} ({", ".join(m["name"] for m in members)}):\n{show(p)}')
                    break

        groups, alone = make_groups(new, opt)
        for g in groups:
            state[exam].append([p['email'] for p in g])
            print(f'\n  New group {len(state[exam])}:')
            print('\n'.join(show(p) for p in sorted(g, key=lambda p: p['date'])))
        if alone:
            print('\n  No match yet:\n' + '\n'.join(show(p) for p in alone))
        if problems:
            print('\n  Fix by hand:\n' + '\n'.join('    ' + x for x in problems))

    if opt.save:
        opt.state.write_text(json.dumps(state, indent=2) + '\n')
        print(f'\nSaved to {opt.state}.')
    else:
        print('\nNothing saved. Run again with --save once you have sent the introductions.')


if __name__ == '__main__':
    main()
