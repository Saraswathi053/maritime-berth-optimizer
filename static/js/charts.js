/**
 * charts.js — Dashboard charts and Gantt timeline
 * =================================================
 * Uses Chart.js for bar / doughnut / radar charts and
 * builds a pure-HTML Gantt chart for the berth timeline.
 */

const COLORS = {
  container: "rgba(56,189,248,0.85)",
  bulk:      "rgba(167,139,250,0.85)",
  tanker:    "rgba(251,146,60,0.85)",
  general:   "rgba(74,222,128,0.85)",
  accent:    "rgba(0,212,170,0.85)",
  coral:     "rgba(255,107,107,0.85)",
  gold:      "rgba(251,191,36,0.85)",
};

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { labels: { color: "#94a3b8", font: { family: "Inter" } } },
  },
  scales: {
    x: { ticks: { color: "#64748b" }, grid: { color: "rgba(255,255,255,0.04)" } },
    y: { ticks: { color: "#64748b" }, grid: { color: "rgba(255,255,255,0.04)" } },
  },
};

/* ================================================================ */
/* Chart Manager                                                     */
/* ================================================================ */
export class ChartManager {
  constructor() {
    this.charts = {};
  }

  destroyAll() {
    Object.values(this.charts).forEach((c) => c.destroy());
    this.charts = {};
  }

  /* ── waiting time comparison (grouped bar) ─────────── */
  createWaitingChart(canvasId, naiveAssign, optAssign) {
    if (this.charts[canvasId]) this.charts[canvasId].destroy();

    const labels = optAssign.map((a) => a.ship_name.replace(/^(MV |SS )/, ""));
    const naiveMap = Object.fromEntries(naiveAssign.map((a) => [a.ship_id, a.waiting_time]));

    this.charts[canvasId] = new Chart(document.getElementById(canvasId), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Before (FCFS)",
            data: optAssign.map((a) => naiveMap[a.ship_id] || 0),
            backgroundColor: COLORS.coral,
            borderRadius: 4,
          },
          {
            label: "After (Optimised)",
            data: optAssign.map((a) => a.waiting_time),
            backgroundColor: COLORS.accent,
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: {
          ...CHART_DEFAULTS.plugins,
          title: { display: false },
        },
        scales: {
          ...CHART_DEFAULTS.scales,
          y: { ...CHART_DEFAULTS.scales.y, title: { display: true, text: "Hours", color: "#64748b" } },
        },
      },
    });
  }

  /* ── utilisation doughnut ──────────────────────────── */
  createUtilChart(canvasId, naiveMetrics, optMetrics) {
    if (this.charts[canvasId]) this.charts[canvasId].destroy();

    this.charts[canvasId] = new Chart(document.getElementById(canvasId), {
      type: "doughnut",
      data: {
        labels: ["Before — Used", "Before — Idle", "After — Used", "After — Idle"],
        datasets: [
          {
            label: "Before (FCFS)",
            data: [naiveMetrics.berth_utilization, 100 - naiveMetrics.berth_utilization],
            backgroundColor: [COLORS.coral, "rgba(255,255,255,0.05)"],
            borderWidth: 0,
            circumference: 180,
            rotation: 270,
          },
          {
            label: "After (Optimised)",
            data: [optMetrics.berth_utilization, 100 - optMetrics.berth_utilization],
            backgroundColor: [COLORS.accent, "rgba(255,255,255,0.05)"],
            borderWidth: 0,
            circumference: 180,
            rotation: 270,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "55%",
        plugins: {
          legend: { labels: { color: "#94a3b8", font: { family: "Inter" } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${ctx.raw.toFixed(1)}%`,
            },
          },
        },
      },
    });
  }

  /* ── turnaround time (horizontal bar) ──────────────── */
  createTurnaroundChart(canvasId, naiveAssign, optAssign) {
    if (this.charts[canvasId]) this.charts[canvasId].destroy();

    const labels = optAssign.map((a) => a.ship_name.replace(/^(MV |SS )/, ""));
    const naiveMap = Object.fromEntries(
      naiveAssign.map((a) => [a.ship_id, a.end_time - (a.start_time - a.waiting_time)])
    );

    this.charts[canvasId] = new Chart(document.getElementById(canvasId), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Before (FCFS)",
            data: optAssign.map((a) => naiveMap[a.ship_id] || 0),
            backgroundColor: COLORS.coral,
            borderRadius: 4,
          },
          {
            label: "After (Optimised)",
            data: optAssign.map((a) => a.end_time - (a.start_time - a.waiting_time)),
            backgroundColor: COLORS.accent,
            borderRadius: 4,
          },
        ],
      },
      options: {
        ...CHART_DEFAULTS,
        indexAxis: "y",
        scales: {
          ...CHART_DEFAULTS.scales,
          x: { ...CHART_DEFAULTS.scales.x, title: { display: true, text: "Hours", color: "#64748b" } },
        },
      },
    });
  }

  /* ── summary radar ─────────────────────────────────── */
  createSummaryChart(canvasId, naiveMetrics, optMetrics) {
    if (this.charts[canvasId]) this.charts[canvasId].destroy();

    const maxWait = Math.max(naiveMetrics.avg_waiting_time, optMetrics.avg_waiting_time, 1);
    const maxTurn = Math.max(naiveMetrics.avg_turnaround_time, optMetrics.avg_turnaround_time, 1);

    this.charts[canvasId] = new Chart(document.getElementById(canvasId), {
      type: "radar",
      data: {
        labels: [
          "Low Wait Time",
          "High Utilisation",
          "Fast Turnaround",
          "Ships Served",
          "No Conflicts",
        ],
        datasets: [
          {
            label: "Before (FCFS)",
            data: [
              100 - (naiveMetrics.avg_waiting_time / maxWait) * 100,
              naiveMetrics.berth_utilization,
              100 - (naiveMetrics.avg_turnaround_time / maxTurn) * 100,
              (naiveMetrics.ships_served / 12) * 100,
              naiveMetrics.conflicts === 0 ? 100 : 50,
            ],
            borderColor: COLORS.coral,
            backgroundColor: "rgba(255,107,107,0.12)",
            pointBackgroundColor: COLORS.coral,
          },
          {
            label: "After (Optimised)",
            data: [
              100 - (optMetrics.avg_waiting_time / maxWait) * 100,
              optMetrics.berth_utilization,
              100 - (optMetrics.avg_turnaround_time / maxTurn) * 100,
              (optMetrics.ships_served / 12) * 100,
              optMetrics.conflicts === 0 ? 100 : 50,
            ],
            borderColor: COLORS.accent,
            backgroundColor: "rgba(0,212,170,0.12)",
            pointBackgroundColor: COLORS.accent,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          r: {
            angleLines: { color: "rgba(255,255,255,0.06)" },
            grid: { color: "rgba(255,255,255,0.06)" },
            pointLabels: { color: "#94a3b8", font: { family: "Inter", size: 11 } },
            ticks: { display: false },
            suggestedMin: 0,
            suggestedMax: 100,
          },
        },
        plugins: {
          legend: { labels: { color: "#94a3b8", font: { family: "Inter" } } },
        },
      },
    });
  }

  /* ── Gantt timeline (pure HTML) ────────────────────── */
  createGantt(containerId, assignments, berths) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!assignments.length) {
      el.innerHTML = '<p class="placeholder">No assignments yet.</p>';
      return;
    }

    const horizon = Math.ceil(Math.max(...assignments.map((a) => a.end_time)));
    const hourW = 100 / (horizon + 1); // % per hour

    let html = '<table class="gantt-table"><thead><tr><th style="width:110px">Berth</th><th>Timeline (hours)</th></tr></thead><tbody>';

    berths.forEach((b) => {
      const bars = assignments
        .filter((a) => a.berth_id === b.id)
        .map((a) => {
          const left = (a.start_time / (horizon + 1)) * 100;
          const width = ((a.end_time - a.start_time) / (horizon + 1)) * 100;
          const name = a.ship_name.replace(/^(MV |SS )/, "");
          return `<div class="gantt-bar type-${a.ship_type}" style="left:${left}%;width:${width}%" title="${a.ship_name}: ${a.start_time}h – ${a.end_time}h">${name}</div>`;
        })
        .join("");
      html += `<tr><td>${b.name}</td><td><div class="gantt-row" style="position:relative;height:36px">${bars}</div></td></tr>`;
    });
    html += "</tbody></table>";

    /* time axis */
    html += '<div class="gantt-time-axis">';
    for (let h = 0; h <= horizon; h++) {
      html += `<div class="gantt-tick">${h}h</div>`;
    }
    html += "</div>";

    el.innerHTML = html;
  }
}
