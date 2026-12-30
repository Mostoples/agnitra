# Unduh model Sketchfab (GLB) + catat kredit lisensi. Pakai: python scripts/fetch_sketchfab.py
# Token dari env SKETCHFAB_API_TOKEN (atau argumen pertama).
import json, os, sys, urllib.request

TOKEN = os.environ.get('SKETCHFAB_API_TOKEN') or (sys.argv[1] if len(sys.argv) > 1 else '')
OUT = os.path.join('video', '3d', 'sketchfab')
MODELS = {
    'b760147faadf41eabb2bb6cb85274d8a': 'jungle_tree_a',
    '46f83ec5f6c04abf9d509c1070f67d1e': 'jungle_tree_b',
    'd05c8ffb6ec64a7184c4b673e21f7224': 'palm_tree',
    '2f093afb792742438f0f7ba7eaab90f0': 'tropical_plants',
    '41f9d44a8d8b45549dd6a0c947ca4eba': 'dead_trees',
    '82f510d9e012414d9aa980bf944efc93': 'burned_trunk',
    'eba432d4e6084ba8b5f1b2ce66d64f23': 'burnt_stump',
    '362fb413957242ea99537119f02c2bd9': 'stilt_house',
}

def api(path):
    req = urllib.request.Request('https://api.sketchfab.com/v3/' + path, headers={'Authorization': 'Token ' + TOKEN})
    return json.load(urllib.request.urlopen(req, timeout=60))

os.makedirs(OUT, exist_ok=True)
credits = []
for uid, name in MODELS.items():
    meta = api(f'models/{uid}')
    dest = os.path.join(OUT, name + '.glb')
    if not os.path.exists(dest):
        url = api(f'models/{uid}/download')['glb']['url']
        urllib.request.urlretrieve(url, dest)
    credits.append({'file': name + '.glb', 'title': meta['name'], 'author': meta['user']['displayName'],
                    'username': meta['user']['username'], 'license': meta['license']['label'], 'url': meta['viewerUrl']})
    print(f"{name:16s} {os.path.getsize(dest)/1e6:6.1f} MB  {meta['license']['label']}  — {meta['name']} by {meta['user']['displayName']}")

with open(os.path.join(OUT, 'CREDITS.json'), 'w', encoding='utf-8') as f:
    json.dump(credits, f, indent=2, ensure_ascii=False)
with open(os.path.join(OUT, 'CREDITS.md'), 'w', encoding='utf-8') as f:
    f.write('# 3D model credits (Sketchfab)\n\n')
    for c in credits:
        f.write(f"- \"{c['title']}\" by {c['author']} ({c['url']}), licensed {c['license']}.\n")
