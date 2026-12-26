"""The site's KV storage, for the organiser scripts. Uses the Cloudflare token from CF_API_TOKEN, or
CLOUDFLARE_API in .env. Reading needs "Workers KV Storage: Read"; approving photos needs "Edit"."""
import json, os, pathlib, re, sys, urllib.error, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = 'https://api.cloudflare.com/client/v4'


def _token():
    env = ROOT / '.env'
    saved = re.search(r'^CLOUDFLARE_API=["\']?([^"\'\s]+)', env.read_text(), re.M) if env.exists() else None
    return os.environ.get('CF_API_TOKEN') or (saved and saved.group(1)) or sys.exit(
        'No Cloudflare token: set CF_API_TOKEN, or CLOUDFLARE_API in .env.')


def _call(method, path, data=None):
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={'Authorization': f'Bearer {_token()}'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read()
    except urllib.error.HTTPError as err:
        if err.code == 404 and method == 'GET':
            return None
        sys.exit(f'Cloudflare refused to {method} ({err.code}). Does the token allow it?')


def _path(rest):
    account = os.environ.get('CF_ACCOUNT_ID') or json.loads(_call('GET', '/accounts'))['result'][0]['id']
    os.environ['CF_ACCOUNT_ID'] = account
    namespace = re.search(r'^id = "(\w+)"', (ROOT / 'wrangler.toml').read_text(), re.M).group(1)
    return f'/accounts/{account}/storage/kv/namespaces/{namespace}{rest}'


def _value(key):
    return _path('/values/' + urllib.parse.quote(key, safe=''))


def keys(prefix):
    """Every key under a prefix, as { name, metadata }."""
    found, cursor = [], ''
    while True:
        query = urllib.parse.urlencode({'prefix': prefix, 'cursor': cursor})
        page = json.loads(_call('GET', _path('/keys?' + query)))
        found += page['result']
        cursor = (page.get('result_info') or {}).get('cursor')
        if not cursor:
            return found


def get(key):
    return _call('GET', _value(key))


def put(key, value):
    _call('PUT', _value(key), value)


def delete(key):
    _call('DELETE', _value(key))
