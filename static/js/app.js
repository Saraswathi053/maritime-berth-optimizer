/**
 * app.js — Main application controller  (v2 — full simulation)
 * ==============================================================
 * Runs a live simulation: ships arrive, anchor, dock, load/unload
 * with animated cranes and progress bars, then depart.
 * Event log and live metrics update throughout.
 */

import { PortScene } from "./scene3d.js";
import { ChartManager } from "./charts.js";

/* ═══════════════════════════════════════════════════════ */
/*  STATE                                                  */
/* ═══════════════════════════════════════════════════════ */
let scene = null;
let charts = null;
let portData = null;
let results = null;
let sim = null;         // current Simulation instance

/* ═══════════════════════════════════════════════════════ */
/*  DOM                                                    */
/* ═══════════════════════════════════════════════════════ */
const $ = (id) => document.getElementById(id);
const btnOpt     = $("btn-optimize");
const btnBefore  = $("btn-before");
const btnAfter   = $("btn-after");
const btnPause   = $("btn-pause");
const btnReset   = $("btn-reset");
const heroHint   = $("hero-hint");
const viewLoad   = $("viewport-loading");
const speedSlider = $("speed-slider");
const simClock   = $("sim-clock");
const eventLog   = $("event-log");

/* ═══════════════════════════════════════════════════════ */
/*  BOOT                                                   */
/* ═══════════════════════════════════════════════════════ */
document.addEventListener("DOMContentLoaded", async () => {
  scene = new PortScene($("port-3d"));
  scene.init();
  charts = new ChartManager();

  try {
    const r = await fetch("/api/sample-data");
    portData = await r.json();
    scene.createBerths(portData.berths);
    scene.createShips(portData.ships);
    btnOpt.disabled = false;
    btnOpt.classList.add("pulse");
    heroHint.textContent =
      portData.ships.length + " ships and " +
      portData.berths.length + " berths loaded — ready to optimise.";
  } catch (e) {
    heroHint.textContent = "Could not connect to server.";
    console.error(e);
  }

  viewLoad.classList.add("fade-out");
  setTimeout(() => viewLoad.classList.add("hidden"), 500);

  /* scroll-reveal */
  const obs = new IntersectionObserver(
    es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add("visible"); }),
    { threshold: 0.12 });
  document.querySelectorAll(".metric-card,.step-card,.panel,.chart-panel")
    .forEach(el => { el.classList.add("fade-in"); obs.observe(el); });
});

/* ═══════════════════════════════════════════════════════ */
/*  OPTIMISE                                               */
/* ═══════════════════════════════════════════════════════ */
btnOpt.addEventListener("click", async () => {
  if (!portData) return;
  btnOpt.disabled = true;
  btnOpt.classList.remove("pulse");
  btnOpt.innerHTML = '<span class="btn-icon">⏳</span> Optimising…';

  try {
    const r = await fetch("/api/optimize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(portData),
    });
    results = await r.json();
    btnOpt.innerHTML = '<span class="btn-icon">✅</span> Done — Choose Mode Below';
    btnBefore.disabled = false;
    btnAfter.disabled = false;
    btnReset.disabled = false;

    renderMetrics(results);
    renderShipList(results.optimized.assignments);
    charts.createGantt("gantt-chart", results.optimized.assignments, portData.berths);
    charts.createWaitingChart("chart-waiting", results.naive.assignments, results.optimized.assignments);
    charts.createUtilChart("chart-util", results.naive.metrics, results.optimized.metrics);
    charts.createTurnaroundChart("chart-turnaround", results.naive.assignments, results.optimized.assignments);
    charts.createSummaryChart("chart-summary", results.naive.metrics, results.optimized.metrics);

    $("port-section").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    btnOpt.innerHTML = '<span class="btn-icon">❌</span> Error';
    console.error(e);
  }
});

/* ═══════════════════════════════════════════════════════ */
/*  SIMULATION ENGINE                                      */
/* ═══════════════════════════════════════════════════════ */

class Simulation {
  constructor(assignments, mode) {
    this.mode = mode;    // "before" | "after"
    this.assignments = assignments;
    this.events = this._buildEvents();
    this.eventIdx = 0;
    this.simTime = 0;
    this.running = false;
    this.loadTimers = {};  // shipId → { start, duration }
    this._raf = null;
    this._lastT = null;
  }

  _buildEvents() {
    const evts = [];
    this.assignments.forEach((a, i) => {
      const arrivalT = Math.max(0, a.start_time - a.waiting_time);
      evts.push({ t: arrivalT,          type: "arrive",  ship: a.ship_id, berth: a.berth_id, a, idx: i });
      evts.push({ t: a.start_time,      type: "dock",    ship: a.ship_id, berth: a.berth_id, a });
      evts.push({ t: a.start_time + 0.1,type: "loading", ship: a.ship_id, berth: a.berth_id, a });
      evts.push({ t: a.end_time,        type: "loaded",  ship: a.ship_id, berth: a.berth_id, a });
      evts.push({ t: a.end_time + 0.3,  type: "depart",  ship: a.ship_id, berth: a.berth_id, a });
    });
    return evts.sort((a, b) => a.t - b.t || (a.type === "arrive" ? -1 : 1));
  }

  start() {
    this.running = true;
    this._lastT = performance.now();
    this._loop();
  }

  pause()  { this.running = false; cancelAnimationFrame(this._raf); }
  resume() { this.running = true; this._lastT = performance.now(); this._loop(); }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
  }

  _loop() {
    if (!this.running) return;
    this._raf = requestAnimationFrame(() => this._loop());

    const now = performance.now();
    const dtReal = (now - this._lastT) / 1000;
    this._lastT = now;

    // sim hours per real second (adjustable)
    const speed = Number(speedSlider.value);
    const dtSim = dtReal * speed * 0.5;   // 0.5 base rate
    this.simTime += dtSim;

    // fire events
    while (this.eventIdx < this.events.length && this.events[this.eventIdx].t <= this.simTime) {
      this._fire(this.events[this.eventIdx]);
      this.eventIdx++;
    }

    // update loading progress bars
    for (const [sid, lt] of Object.entries(this.loadTimers)) {
      const pct = Math.min(1, (this.simTime - lt.start) / lt.duration);
      scene.updateProgress(sid, pct);
    }

    // update clock display
    const hh = Math.floor(this.simTime);
    const mm = Math.floor((this.simTime - hh) * 60);
    simClock.textContent = "T+" + String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0");

    // check if done
    if (this.eventIdx >= this.events.length && Object.keys(this.loadTimers).length === 0) {
      this.stop();
      logEvent("sim-done", "🏁 Simulation complete!");
      btnPause.disabled = true;
    }
  }

  _fire(ev) {
    const name = ev.a.ship_name;
    const berth = ev.a.berth_name;
    switch (ev.type) {
      case "arrive":
        scene.spawnShip(ev.ship, ev.idx);
        logEvent("arrive", "🚢 " + name + " arriving at port");
        if (ev.a.waiting_time > 0) {
          logEvent("anchor", "⚓ " + name + " anchoring — waiting " +
            ev.a.waiting_time.toFixed(1) + "h for " + berth);
        }
        break;
      case "dock":
        scene.dockShip(ev.ship, ev.berth);
        logEvent("dock", "🔵 " + name + " → docking at " + berth);
        break;
      case "loading":
        scene.startCrane(ev.berth);
        scene.showProgress(ev.ship);
        this.loadTimers[ev.ship] = {
          start: ev.t,
          duration: ev.a.end_time - ev.a.start_time,
        };
        logEvent("loading", "⚙️ " + name + " — loading/unloading started");
        break;
      case "loaded":
        scene.stopCrane(ev.berth);
        scene.hideProgress(ev.ship);
        delete this.loadTimers[ev.ship];
        logEvent("loaded", "✅ " + name + " — operations complete");
        break;
      case "depart":
        scene.departShip(ev.ship);
        logEvent("depart", "🚀 " + name + " departing " + berth);
        break;
    }
  }
}

/* ═══════════════════════════════════════════════════════ */
/*  CONTROLS                                               */
/* ═══════════════════════════════════════════════════════ */

btnBefore.addEventListener("click", () => startSim("before"));
btnAfter.addEventListener("click",  () => startSim("after"));

btnPause.addEventListener("click", () => {
  if (!sim) return;
  if (sim.running) {
    sim.pause(); scene.paused = true;
    btnPause.textContent = "▶ Resume";
  } else {
    sim.resume(); scene.paused = false;
    btnPause.textContent = "⏸ Pause";
  }
});

btnReset.addEventListener("click", () => {
  if (sim) sim.stop();
  sim = null;
  scene.resetAll();
  scene.paused = false;
  simClock.textContent = "T+00:00";
  clearLog();
  btnPause.disabled = true;
  btnPause.textContent = "⏸ Pause";
  btnBefore.disabled = false;
  btnAfter.disabled = false;
});

speedSlider.addEventListener("input", () => {
  scene.speed = Number(speedSlider.value);
});

function startSim(mode) {
  if (sim) sim.stop();
  scene.resetAll();
  scene.paused = false;
  clearLog();

  const assignments = mode === "before"
    ? results.naive.assignments
    : results.optimized.assignments;

  const label = mode === "before" ? "WITHOUT Optimization (FCFS)" : "WITH Optimization (CAPS)";
  logEvent("sim-start", "🎬 Starting simulation: " + label);

  sim = new Simulation(assignments, mode);
  sim.start();

  btnPause.disabled = false;
  btnPause.textContent = "⏸ Pause";
  btnBefore.disabled = (mode === "before");
  btnAfter.disabled  = (mode === "after");
}

/* ═══════════════════════════════════════════════════════ */
/*  EVENT LOG                                              */
/* ═══════════════════════════════════════════════════════ */

function logEvent(type, message) {
  const div = document.createElement("div");
  div.className = "log-entry log-" + type;

  const time = simClock.textContent;
  div.innerHTML = '<span class="log-time">[' + time + ']</span> ' + message;

  eventLog.appendChild(div);
  eventLog.scrollTop = eventLog.scrollHeight;
}

function clearLog() {
  eventLog.innerHTML = "";
}

/* ═══════════════════════════════════════════════════════ */
/*  METRICS + SHIP LIST + helpers                          */
/* ═══════════════════════════════════════════════════════ */

function renderMetrics(r) {
  animateMetric("m-wait",     r.optimized.metrics.avg_waiting_time + " h");
  animateMetric("m-conflict", r.naive.metrics.ships_served + " → " + r.optimized.metrics.ships_served);
  animateMetric("m-util",     r.optimized.metrics.berth_utilization + "%");
  animateMetric("m-turn",     r.optimized.metrics.avg_turnaround_time + " h");

  $("m-wait-pct").textContent = "↓ " + r.improvement.waiting_time_reduction + "%";
  $("m-conflict-pct").textContent = "✓ All optimised";
  $("m-util-pct").textContent = "↑ +" + r.improvement.utilization_gain + "%";
  $("m-turn-pct").textContent = "↓ " + r.improvement.turnaround_improvement + "%";
}

function animateMetric(id, text) {
  const el = $(id);
  el.style.opacity = "0"; el.style.transform = "translateY(10px)";
  setTimeout(() => {
    el.textContent = text;
    el.style.transition = "opacity .5s, transform .5s";
    el.style.opacity = "1"; el.style.transform = "translateY(0)";
  }, 200);
}

function renderShipList(assignments) {
  const el = $("ship-list");
  const icons = { container: "🚢", bulk: "🛳️", tanker: "⛽", general: "🚤" };
  el.innerHTML = assignments.map(a => {
    const sc = a.waiting_time > 0 ? "status-waiting" : "status-docked";
    const st = a.waiting_time > 0 ? "waited " + a.waiting_time.toFixed(1) + "h" : "direct dock";
    return '<div class="ship-card" data-ship="' + a.ship_id + '" data-berth="' + a.berth_id + '">' +
      '<div class="sc-icon">' + (icons[a.ship_type] || "🚢") + '</div>' +
      '<div class="sc-info">' +
        '<div class="sc-name">' + a.ship_name + '</div>' +
        '<div class="sc-meta">' + a.berth_name + ' · ' + a.start_time + 'h – ' + a.end_time + 'h</div>' +
      '</div>' +
      '<span class="sc-status ' + sc + '">' + st + '</span>' +
    '</div>';
  }).join("");

  el.querySelectorAll(".ship-card").forEach(card => {
    card.addEventListener("mouseenter", () => scene.highlightBerth(card.dataset.berth));
    card.addEventListener("mouseleave", () => scene.clearBerthHighlights());
  });
}
