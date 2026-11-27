"""Flask web server for Maritime Ship Berthing Conflict Optimizer."""

import os
from flask import Flask, jsonify, render_template, request
from data import DEFAULT_BERTHS, SCENARIOS, SHIP_TYPE_COLORS, get_scenario_payload
from optimizer import optimize_port

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR, "templates"),
    static_folder=os.path.join(BASE_DIR, "static"),
)
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/scenarios")
def list_scenarios():
    items = [
        {
            "id": s["id"],
            "name": s["name"],
            "description": s["description"],
            "ship_count": len(s["ships"]),
        }
        for s in SCENARIOS.values()
    ]
    return jsonify({"scenarios": items, "ship_types": list(SHIP_TYPE_COLORS.keys())})


@app.route("/api/scenario/<scenario_id>")
def get_scenario(scenario_id):
    payload = get_scenario_payload(scenario_id)
    result = optimize_port(payload["ships"], payload["berths"])
    return jsonify({
        "scenario": payload["scenario"],
        "result": result,
    })


@app.route("/api/optimize", methods=["POST"])
def api_optimize():
    body = request.get_json(silent=True) or {}
    ships = body.get("ships")
    berths = body.get("berths")

    if not isinstance(ships, list) or not isinstance(berths, list):
        return jsonify({"error": "Both 'ships' and 'berths' lists are required."}), 400

    sanitized_ships = []
    for idx, s in enumerate(ships):
        stype = s.get("ship_type", "Container")
        if stype not in SHIP_TYPE_COLORS:
            stype = "General"
        sanitized_ships.append({
            "id": str(s.get("id") or f"S{idx + 1:02d}"),
            "name": str(s.get("name") or f"MV Vessel {idx + 1}"),
            "imo": str(s.get("imo") or f"990{1000 + idx}"),
            "ship_type": stype,
            "length_m": max(80, min(400, float(s.get("length_m", 220)))),
            "beam_m": max(16, min(65, float(s.get("beam_m", 34)))),
            "draft_m": max(5.0, min(18.0, float(s.get("draft_m", 11.5)))),
            "arrival_time_h": max(0.0, float(s.get("arrival_time_h", 0.0))),
            "service_hours": max(1.0, min(24.0, float(s.get("service_hours", 5.0)))),
            "cargo_tons": max(1000, int(s.get("cargo_tons", 25000))),
            "priority": max(1, min(3, int(s.get("priority", 2)))),
            "delay_penalty_per_hr": max(500, float(s.get("delay_penalty_per_hr", 2500))),
            "weather_delay_h": max(0.0, min(12.0, float(s.get("weather_delay_h", 0.0)))),
            "color": SHIP_TYPE_COLORS.get(stype, "#38bdf8"),
        })

    # Merge incoming berth states with DEFAULT_BERTHS coordinates/geometry
    default_map = {b["id"]: b for b in DEFAULT_BERTHS}
    sanitized_berths = []
    for b in berths:
        bid = b.get("id")
        base = dict(default_map.get(bid, {}))
        if not base:
            continue
        base["status"] = b.get("status", "operational")
        m_start = b.get("maintenance_start_h")
        m_end = b.get("maintenance_end_h")
        base["maintenance_start_h"] = float(m_start) if m_start not in (None, "") else None
        base["maintenance_end_h"] = float(m_end) if m_end not in (None, "") else None
        if "efficiency" in b:
            base["efficiency"] = max(0.5, min(2.0, float(b["efficiency"])))
        sanitized_berths.append(base)

    if not sanitized_berths:
        sanitized_berths = [dict(b) for b in DEFAULT_BERTHS]

    result = optimize_port(sanitized_ships, sanitized_berths)
    return jsonify({"result": result})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
