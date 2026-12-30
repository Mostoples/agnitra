# Gambar 4 paper: lintasan kejadian bara simulasi AGN-0003 dan tetangganya (tiga panel, tanpa dual-axis).
import json, datetime as dt
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

d = json.load(open('data/firebase-seed.json', encoding='utf-8'))
seeded = dt.datetime.fromisoformat(d['config']['demo_seeded_at'].replace('Z', '+00:00')).timestamp() * 1000
fire = seeded - 40 * 3600e3

def series(node, key, t0=-8):
    xs, ys = [], []
    for k, r in sorted(d['readings'][node].items()):
        h = (int(k) - fire) / 3600e3
        if h >= t0:
            xs.append(h); ys.append(r[key])
    return xs, ys

INK, MUTED, GRID = '#1d1d1b', '#6b6a63', '#e4e2da'
plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 9, 'axes.edgecolor': GRID, 'axes.labelcolor': MUTED,
                     'xtick.color': MUTED, 'ytick.color': MUTED, 'axes.titlecolor': INK, 'axes.titlesize': 10, 'axes.titleweight': 'bold'})
fig, ax = plt.subplots(3, 1, figsize=(7.2, 7.6), sharex=True, gridspec_kw={'height_ratios': [1.15, 0.9, 1.15]})

depth = [('Surface', 't_surface', '#f6b08f'), ('−30 cm', 't_30', '#eb6834'), ('−60 cm', 't_60', '#b8481d'), ('−100 cm', 't_100', '#6e2a0f')]
for name, key, c in depth:
    x, y = series('AGN-0003', key)
    ax[0].plot(x, y, color=c, lw=2, label=name)
    ax[0].annotate(name, (x[-1], y[-1]), xytext=(4, 0), textcoords='offset points', va='center', fontsize=8, color=INK)
ax[0].set_ylabel('Temperature (°C)')
ax[0].set_title('A  AGN-0003 temperature by depth', loc='left')

x, y = series('AGN-0003', 'co_ppm')
ax[1].plot(x, y, color='#2a78d6', lw=2)
ax[1].set_ylabel('CO (ppm)')
ax[1].set_title('B  AGN-0003 carbon monoxide (optional gas sensor)', loc='left')

nodes = [('AGN-0003 (0 km)', 'AGN-0003', '#2a78d6'), ('AGN-0004 (2.7 km)', 'AGN-0004', '#eb6834'),
         ('AGN-0005 (3.0 km)', 'AGN-0005', '#1baf7a'), ('AGN-0001 (3.5 km)', 'AGN-0001', '#eda100')]
for th, lab in [(22, 'Waspada'), (45, 'Siaga'), (70, 'Awas')]:
    ax[2].axhline(th, color='#a8a69c', lw=1, ls=(0, (1, 2)), zorder=0)
    ax[2].text(45.8, th + 1.2, lab, fontsize=7.5, color=MUTED, ha='right')
for name, nid, c in nodes:
    x, y = series(nid, 'risk_score')
    ax[2].plot(x, y, color=c, lw=2, label=name)
ax[2].legend(loc='upper left', frameon=False, fontsize=8, bbox_to_anchor=(0.0, 1.0))
ax[2].set_ylabel('Risk score (0–100)')
ax[2].set_xlabel('Hours after simulated ignition at depth')
ax[2].set_title('C  Risk score of the event node and its neighbours', loc='left')
for t, lab in [(7.5, 'Waspada 7.5 h'), (13.0, 'Siaga 13.0 h'), (19.5, 'Awas 19.5 h')]:
    for a in ax: a.axvline(t, color='#c3c2b7', lw=1, ls=(0, (3, 3)), zorder=0)
    ax[0].text(t + 0.3, 92, lab, fontsize=7.5, color=MUTED, rotation=90, va='top')
for a in ax:
    if a is not ax[2]: a.grid(axis='y', color=GRID, lw=0.8)
    a.set_axisbelow(True)
    for s in ('top', 'right'): a.spines[s].set_visible(False)
ax[0].set_xlim(-8, 46)
fig.text(0.01, 0.005, 'Simulated scenario (synthetic data). Dashed lines: first Waspada, Siaga and Awas at AGN-0003.', fontsize=7.5, color=MUTED)
fig.tight_layout(rect=(0, 0.02, 1, 1))
fig.savefig('media/figures/fig4_timeline.png', dpi=220)
print('ok')
