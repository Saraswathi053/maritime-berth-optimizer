"""
HarborFlow – Flask API server
==============================
Serves the front-end and exposes optimisation endpoints.
"""

import os
from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
from optimizer import Ship, Berth, BerthOptimizer, build_sample_data

app = Flask(__name__)
CORS(app)

# ── page ──────────────────────────────────────────────────────────────── #

@app.route("/")
def index():
    return render_template("index.html")

# ── API ───────────────────────────────────────────────────────────────── #

@app.route("/api/sample-data")
def sample_data():
    ships, berths = build_sample_data()
    return jsonify({
        "ships":  [s.to_dict() for s in ships],
        "berths": [b.to_dict() for b in berths],
    })


@app.route("/api/optimize", methods=["POST"])
def optimize():
    data = request.get_json(force=True)

    ships  = [Ship(**s) for s in data["ships"]]
    berths = [Berth(**b) for b in data["berths"]]

    opt = BerthOptimizer(ships, berths)

    naive      = opt.naive_schedule()
    optimized  = opt.optimized_schedule()
    m_naive    = opt.calculate_metrics(naive)
    m_opt      = opt.calculate_metrics(optimized)

    # Improvement percentages
    def pct(before, after):
        if before == 0:
            return 0.0
        return round((1 - after / before) * 100, 1)

    improvement = {
        "waiting_time_reduction":  pct(m_naive["avg_waiting_time"],
                                       m_opt["avg_waiting_time"]),
        "turnaround_improvement":  pct(m_naive["avg_turnaround_time"],
                                       m_opt["avg_turnaround_time"]),
        "utilization_gain":        round(m_opt["berth_utilization"]
                                         - m_naive["berth_utilization"], 1),
    }

    return jsonify({
        "naive":       {"assignments": naive,     "metrics": m_naive},
        "optimized":   {"assignments": optimized, "metrics": m_opt},
        "improvement": improvement,
    })


# ── entry point ───────────────────────────────────────────────────────── #

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    print(f"\n  ⚓  HarborFlow server running at  http://127.0.0.1:{port}\n")
    app.run(host="0.0.0.0", port=port, debug=debug)
