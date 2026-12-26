# weteachkubernetes.com

A free community study group for CKNE, with CKIE to follow. People join a waitlist, get matched with
others whose exam date is close to theirs, and study together.

- **Site:** <https://weteachkubernetes.com>
- **Articles:** <https://blog.weteachkubernetes.com>

**No exam content.** The Linux Foundation NDA covers what appears in CKA, CKAD, CKS, KCNA, KCSA and
CKNE. Teach the subject, never the questions.

The Kubernetes roadmap that used to be the homepage is in `archive/`. Its data is still in
`public/data/`, checked by CI, so it can come back. [CONTRIBUTING.md](CONTRIBUTING.md) is about the
roadmap and applies when it does.

## Layout

```
public/              the site, deployed to weteachkubernetes.com
  index.html         the study group: signup, webinars, questions, portrait wall
  account/           sign in with GitHub or LinkedIn, send a photo for the wall
  privacy/           what is stored, who sees it, how to delete it
  site.css           shared by all three
  data/webinars.json the webinar schedule and recordings
  data/              also the archived roadmap's data
archive/             the roadmap homepage and CKS mapping, not deployed
blog/                generated article pages, deployed to blog.weteachkubernetes.com
functions/           Cloudflare Pages Functions: waitlist, sign-in, photos; roadmap progress and contributions
lib/                 sessions, sign-in, photos and a small GitHub App client
scripts/
  match_cohort.py    suggests study groups from the waitlist
  wall_photos.py     approves photos for the homepage
  kv.py              Cloudflare KV access for those two
  blog_content.py    the prose for every article - edit here, not in blog/
  build_blog.py      renders blog/ from blog_content.py
  validate.mjs       the data check CI runs on every pull request
  build_cks.py       renders archive/cks/ from the curriculum mapping
  sync_contributors.py  pulls names and avatars from the GitHub API
  add-dns.sh         attaches the custom domains
k8s-ai-roadmap.json  an earlier, unused draft of a Kubernetes-for-AI graph, kept for reference
```

## Running it

```sh
npm install
npm run check          # validate the data files
npm run dev            # serve public/ with functions, at localhost:8788
python3 scripts/build_blog.py        # regenerate blog/ after editing article prose
python3 scripts/build_cks.py         # regenerate archive/cks/ after editing the mapping
python3 scripts/sync_contributors.py # refresh profiles and avatars from GitHub
```

## Deploying

See [DEPLOY.md](DEPLOY.md). Two Cloudflare Pages projects, no build step, no server. Secrets
live as Pages secrets and never in this repo.

## Licence

Code — everything in `functions/`, `lib/`, `scripts/` and the page templates — is
[MIT](LICENSE). The article prose and roadmap text are
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): reuse it, change it, credit the
author named on the piece.

Contributors keep authorship of what they write and are credited on the checkpoint and in the
contributors list. By opening a pull request you agree to those terms for your contribution.
