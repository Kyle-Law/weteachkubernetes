#!/usr/bin/env python3
"""Review the photos people send for the homepage wall. Nothing is public until you approve it.

    python3 scripts/wall_photos.py                 # list them; saves waiting ones to .wall-review/
    python3 scripts/wall_photos.py approve ID...   # show on the homepage
    python3 scripts/wall_photos.py remove ID...    # delete, whether waiting or shown

An ID can be shortened to its first few characters. .wall-review/ is gitignored and emptied on
each run.
"""
import json, sys

import kv

REVIEW = kv.ROOT / '.wall-review'


def main():
    action, wanted = (sys.argv[1], sys.argv[2:]) if len(sys.argv) > 1 else ('list', [])
    if action not in ('list', 'approve', 'remove') or (action != 'list' and not wanted):
        sys.exit(__doc__)
    photos = {k['name'][len('photo:'):]: k.get('metadata') or {} for k in kv.keys('photo:')}
    wall = json.loads(kv.get('wall') or b'[]')

    ids = []
    for w in wanted:
        hits = [i for i in photos if i.startswith(w)]
        if len(hits) != 1:
            sys.exit(f'{w} matches {len(hits)} photos. Nothing was changed.')
        ids += hits

    if action == 'approve':
        wall += [i for i in ids if i not in wall]
        kv.put('wall', json.dumps(wall).encode())
    elif action == 'remove':
        if set(ids) & set(wall):
            wall = [i for i in wall if i not in ids]
            kv.put('wall', json.dumps(wall).encode())
        for i in ids:
            kv.delete('photo:' + i)
            kv.delete('photo-of:' + photos.pop(i)['uid'])

    REVIEW.mkdir(exist_ok=True)
    for old in REVIEW.glob('*.img.*'):
        old.unlink()
    for i, meta in photos.items():
        shown = i in wall
        print(f"{'shown  ' if shown else 'WAITING'}  {i[:8]}  {meta.get('name')}  (agreed {meta.get('consented', '?')[:10]})")
        if not shown and (image := kv.get('photo:' + i)):
            kind = 'png' if image.startswith(b'\x89PNG') else 'jpg'
            (REVIEW / f'{i[:8]}.img.{kind}').write_bytes(image)
    waiting = len(set(photos) - set(wall))
    print(f'\n{len(photos) - waiting} shown, {waiting} waiting.' + (f' Look at them in {REVIEW}.' if waiting else ''))


if __name__ == '__main__':
    main()
