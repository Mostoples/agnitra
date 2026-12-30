// Grafik riwayat node (Chart.js dimuat global lewat <script>).
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function historyChart(canvas, rows, { title } = {}) {
  const labels = rows.map((r) => new Date(r.ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));
  const line = (label, key, color, axis = 'y', dash) => ({
    label, data: rows.map((r) => r[key]), borderColor: color, backgroundColor: color, yAxisID: axis,
    pointRadius: 0, borderWidth: 2, tension: 0.25, borderDash: dash,
  });
  const muted = css('--muted') || '#9aa69f';
  const grid = css('--line') || '#2c3631';
  return new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        line('Permukaan °C', 't_surface', '#4fa37c'),
        line('−30 cm °C', 't_30', '#e6b422'),
        line('−60 cm °C', 't_60', '#f07a1a'),
        line('−100 cm °C', 't_100', '#d62f2f'),
        line('CO ppm', 'co_ppm', '#8b8bff', 'y2', [5, 4]),
        line('Skor risiko', 'risk_score', '#cfcfcf', 'y2', [2, 3]),
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: muted, boxWidth: 12 } }, title: title ? { display: true, text: title, color: muted } : undefined },
      scales: {
        x: { ticks: { color: muted, maxTicksLimit: 8 }, grid: { color: grid } },
        y: { title: { display: true, text: '°C', color: muted }, ticks: { color: muted }, grid: { color: grid } },
        y2: { position: 'right', title: { display: true, text: 'ppm / skor', color: muted }, ticks: { color: muted }, grid: { display: false } },
      },
    },
  });
}
