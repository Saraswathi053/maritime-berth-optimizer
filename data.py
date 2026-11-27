"""Default seaport configuration, berth specifications, and traffic scenarios."""

from copy import deepcopy

DEFAULT_BERTHS = [
    {
        "id": "B1",
        "name": "North Mega-Container Quay",
        "short_name": "Berth B1",
        "berth_type": "Container",
        "allowed_types": ["Container", "General"],
        "max_length_m": 360,
        "max_draft_m": 15.5,
        "crane_count": 4,
        "efficiency": 1.35,
        "color": "#38bdf8",
        "x": -85,
        "z": -48,
        "rotation_y": 0.0,
        "status": "operational",
        "maintenance_start_h": None,
        "maintenance_end_h": None,
    },
    {
        "id": "B2",
        "name": "East Express Container Berth",
        "short_name": "Berth B2",
        "berth_type": "Container",
        "allowed_types": ["Container", "Ro-Ro", "General"],
        "max_length_m": 295,
        "max_draft_m": 13.8,
        "crane_count": 3,
        "efficiency": 1.15,
        "color": "#22d3ee",
        "x": 0,
        "z": -48,
        "rotation_y": 0.0,
        "status": "operational",
        "maintenance_start_h": None,
        "maintenance_end_h": None,
    },
    {
        "id": "B3",
        "name": "Central Multi-Purpose Pier",
        "short_name": "Berth B3",
        "berth_type": "General",
        "allowed_types": ["General", "Ro-Ro", "Bulk Carrier", "Container"],
        "max_length_m": 245,
        "max_draft_m": 12.2,
        "crane_count": 2,
        "efficiency": 1.0,
        "color": "#a78bfa",
        "x": 85,
        "z": -48,
        "rotation_y": 0.0,
        "status": "operational",
        "maintenance_start_h": None,
        "maintenance_end_h": None,
    },
    {
        "id": "B4",
        "name": "West Deep-Water Bulk Terminal",
        "short_name": "Berth B4",
        "berth_type": "Bulk Carrier",
        "allowed_types": ["Bulk Carrier", "General"],
        "max_length_m": 285,
        "max_draft_m": 14.5,
        "crane_count": 2,
        "efficiency": 1.12,
        "color": "#f59e0b",
        "x": -128,
        "z": 18,
        "rotation_y": 1.5708,
        "status": "operational",
        "maintenance_start_h": None,
        "maintenance_end_h": None,
    },
    {
        "id": "B5",
        "name": "South Liquid & Tanker Jetty",
        "short_name": "Berth B5",
        "berth_type": "Oil Tanker",
        "allowed_types": ["Oil Tanker"],
        "max_length_m": 275,
        "max_draft_m": 14.2,
        "crane_count": 2,
        "efficiency": 1.22,
        "color": "#fb7185",
        "x": 128,
        "z": 18,
        "rotation_y": -1.5708,
        "status": "operational",
        "maintenance_start_h": None,
        "maintenance_end_h": None,
    },
]

SHIP_TYPE_COLORS = {
    "Container": "#0ea5e9",
    "Bulk Carrier": "#f59e0b",
    "Oil Tanker": "#ef4444",
    "Ro-Ro": "#10b981",
    "General": "#8b5cf6",
}

SCENARIOS = {
    "peak_congestion": {
        "id": "peak_congestion",
        "name": "Peak Monsoon Traffic Surge",
        "description": "14 vessels converging in tight arrival clusters with mega-ships, priority cargo, and weather delays.",
        "berth_overrides": {},
        "ships": [
            {"id": "S01", "name": "MV Aurelia Horizon", "imo": "9812401", "ship_type": "Container", "length_m": 335, "beam_m": 48, "draft_m": 14.6, "arrival_time_h": 0.5, "service_hours": 7.5, "cargo_tons": 42000, "priority": 2, "delay_penalty_per_hr": 3200, "weather_delay_h": 0.5},
            {"id": "S02", "name": "MS Nordic Sprinter", "imo": "9745112", "ship_type": "Container", "length_m": 210, "beam_m": 32, "draft_m": 11.2, "arrival_time_h": 0.8, "service_hours": 5.0, "cargo_tons": 18500, "priority": 3, "delay_penalty_per_hr": 4500, "weather_delay_h": 0.0},
            {"id": "S03", "name": "MV Titan Bulk", "imo": "9623880", "ship_type": "Bulk Carrier", "length_m": 265, "beam_m": 42, "draft_m": 13.8, "arrival_time_h": 1.2, "service_hours": 8.0, "cargo_tons": 68000, "priority": 1, "delay_penalty_per_hr": 1800, "weather_delay_h": 0.4},
            {"id": "S04", "name": "MT Caspian Star", "imo": "9550194", "ship_type": "Oil Tanker", "length_m": 250, "beam_m": 40, "draft_m": 13.4, "arrival_time_h": 1.5, "service_hours": 6.5, "cargo_tons": 54000, "priority": 2, "delay_penalty_per_hr": 2900, "weather_delay_h": 0.0},
            {"id": "S05", "name": "MV Pacific Jade", "imo": "9890321", "ship_type": "Container", "length_m": 275, "beam_m": 40, "draft_m": 13.1, "arrival_time_h": 2.0, "service_hours": 6.0, "cargo_tons": 31000, "priority": 3, "delay_penalty_per_hr": 4200, "weather_delay_h": 0.5},
            {"id": "S06", "name": "MV Atlas Carrier", "imo": "9411209", "ship_type": "Ro-Ro", "length_m": 195, "beam_m": 30, "draft_m": 9.8, "arrival_time_h": 2.4, "service_hours": 4.5, "cargo_tons": 14000, "priority": 2, "delay_penalty_per_hr": 2600, "weather_delay_h": 0.0},
            {"id": "S07", "name": "MV Sovereign Ocean", "imo": "9904412", "ship_type": "Container", "length_m": 348, "beam_m": 50, "draft_m": 15.0, "arrival_time_h": 3.5, "service_hours": 8.5, "cargo_tons": 49000, "priority": 3, "delay_penalty_per_hr": 5200, "weather_delay_h": 0.8},
            {"id": "S08", "name": "MV Emerald Ore", "imo": "9388410", "ship_type": "Bulk Carrier", "length_m": 230, "beam_m": 36, "draft_m": 11.9, "arrival_time_h": 4.0, "service_hours": 6.5, "cargo_tons": 45000, "priority": 1, "delay_penalty_per_hr": 1600, "weather_delay_h": 0.0},
            {"id": "S09", "name": "MT Arabian Dawn", "imo": "9711043", "ship_type": "Oil Tanker", "length_m": 240, "beam_m": 38, "draft_m": 13.0, "arrival_time_h": 4.8, "service_hours": 6.0, "cargo_tons": 48000, "priority": 1, "delay_penalty_per_hr": 2400, "weather_delay_h": 0.5},
            {"id": "S10", "name": "MV Coral Express", "imo": "9822901", "ship_type": "General", "length_m": 185, "beam_m": 28, "draft_m": 9.5, "arrival_time_h": 5.5, "service_hours": 4.0, "cargo_tons": 12500, "priority": 2, "delay_penalty_per_hr": 2100, "weather_delay_h": 0.0},
            {"id": "S11", "name": "MV Zenith Maersk", "imo": "9931020", "ship_type": "Container", "length_m": 290, "beam_m": 42, "draft_m": 13.5, "arrival_time_h": 6.8, "service_hours": 6.5, "cargo_tons": 34000, "priority": 3, "delay_penalty_per_hr": 4400, "weather_delay_h": 0.3},
            {"id": "S12", "name": "MV Borealis Bulk", "imo": "9510082", "ship_type": "Bulk Carrier", "length_m": 255, "beam_m": 40, "draft_m": 13.5, "arrival_time_h": 8.0, "service_hours": 7.0, "cargo_tons": 61000, "priority": 2, "delay_penalty_per_hr": 2200, "weather_delay_h": 0.0},
            {"id": "S13", "name": "MV Vega Reefer", "imo": "9877612", "ship_type": "Container", "length_m": 225, "beam_m": 34, "draft_m": 11.5, "arrival_time_h": 9.5, "service_hours": 4.5, "cargo_tons": 19000, "priority": 3, "delay_penalty_per_hr": 4800, "weather_delay_h": 0.0},
            {"id": "S14", "name": "MT Solis Energy", "imo": "9698821", "ship_type": "Oil Tanker", "length_m": 260, "beam_m": 41, "draft_m": 13.7, "arrival_time_h": 11.0, "service_hours": 5.5, "cargo_tons": 57000, "priority": 2, "delay_penalty_per_hr": 3100, "weather_delay_h": 0.2},
        ],
    },
    "standard_ops": {
        "id": "standard_ops",
        "name": "Balanced Daily Port Schedule",
        "description": "10 mixed commercial vessels across container, bulk, tanker, and Ro-Ro terminals.",
        "berth_overrides": {},
        "ships": [
            {"id": "S01", "name": "MV Blue Meridian", "imo": "9811001", "ship_type": "Container", "length_m": 315, "beam_m": 45, "draft_m": 14.0, "arrival_time_h": 0.5, "service_hours": 6.5, "cargo_tons": 36000, "priority": 2, "delay_penalty_per_hr": 3100, "weather_delay_h": 0.0},
            {"id": "S02", "name": "MV Amber Grain", "imo": "9604512", "ship_type": "Bulk Carrier", "length_m": 240, "beam_m": 38, "draft_m": 12.8, "arrival_time_h": 1.4, "service_hours": 6.0, "cargo_tons": 51000, "priority": 1, "delay_penalty_per_hr": 1700, "weather_delay_h": 0.0},
            {"id": "S03", "name": "MS Liberty Ferry", "imo": "9522180", "ship_type": "Ro-Ro", "length_m": 190, "beam_m": 29, "draft_m": 9.2, "arrival_time_h": 2.0, "service_hours": 4.0, "cargo_tons": 13000, "priority": 3, "delay_penalty_per_hr": 3800, "weather_delay_h": 0.0},
            {"id": "S04", "name": "MT Red Horizon", "imo": "9744901", "ship_type": "Oil Tanker", "length_m": 245, "beam_m": 39, "draft_m": 13.2, "arrival_time_h": 2.8, "service_hours": 5.5, "cargo_tons": 49000, "priority": 2, "delay_penalty_per_hr": 2800, "weather_delay_h": 0.3},
            {"id": "S05", "name": "MV Starlight Box", "imo": "9888231", "ship_type": "Container", "length_m": 260, "beam_m": 38, "draft_m": 12.6, "arrival_time_h": 3.2, "service_hours": 5.5, "cargo_tons": 27000, "priority": 2, "delay_penalty_per_hr": 2900, "weather_delay_h": 0.0},
            {"id": "S06", "name": "MV Triton Cargo", "imo": "9433102", "ship_type": "General", "length_m": 175, "beam_m": 26, "draft_m": 9.0, "arrival_time_h": 4.5, "service_hours": 4.5, "cargo_tons": 11000, "priority": 1, "delay_penalty_per_hr": 1500, "weather_delay_h": 0.0},
            {"id": "S07", "name": "MV Neptune Giant", "imo": "9912345", "ship_type": "Container", "length_m": 340, "beam_m": 49, "draft_m": 14.8, "arrival_time_h": 6.0, "service_hours": 7.0, "cargo_tons": 44000, "priority": 3, "delay_penalty_per_hr": 4900, "weather_delay_h": 0.2},
            {"id": "S08", "name": "MV Iron Duke", "imo": "9509811", "ship_type": "Bulk Carrier", "length_m": 260, "beam_m": 41, "draft_m": 13.9, "arrival_time_h": 7.5, "service_hours": 6.5, "cargo_tons": 62000, "priority": 1, "delay_penalty_per_hr": 1900, "weather_delay_h": 0.0},
            {"id": "S09", "name": "MT Emerald Gulf", "imo": "9661204", "ship_type": "Oil Tanker", "length_m": 230, "beam_m": 37, "draft_m": 12.7, "arrival_time_h": 9.0, "service_hours": 5.0, "cargo_tons": 45000, "priority": 2, "delay_penalty_per_hr": 2600, "weather_delay_h": 0.0},
            {"id": "S10", "name": "MV Aurora Feeder", "imo": "9799412", "ship_type": "Container", "length_m": 205, "beam_m": 31, "draft_m": 10.8, "arrival_time_h": 10.2, "service_hours": 4.2, "cargo_tons": 16500, "priority": 3, "delay_penalty_per_hr": 3700, "weather_delay_h": 0.0},
        ],
    },
    "berth_outage": {
        "id": "berth_outage",
        "name": "Emergency Berth B2 Crane Outage",
        "description": "Berth B2 undergoes emergency crane repair from 3h to 18h while container traffic surges.",
        "berth_overrides": {
            "B2": {"status": "maintenance", "maintenance_start_h": 3.0, "maintenance_end_h": 18.0}
        },
        "ships": [
            {"id": "S01", "name": "MV Kronos Line", "imo": "9801122", "ship_type": "Container", "length_m": 270, "beam_m": 39, "draft_m": 13.0, "arrival_time_h": 0.5, "service_hours": 6.0, "cargo_tons": 29000, "priority": 2, "delay_penalty_per_hr": 3000, "weather_delay_h": 0.0},
            {"id": "S02", "name": "MV Artemis Reefer", "imo": "9892234", "ship_type": "Container", "length_m": 215, "beam_m": 32, "draft_m": 11.4, "arrival_time_h": 2.0, "service_hours": 4.8, "cargo_tons": 17500, "priority": 3, "delay_penalty_per_hr": 4700, "weather_delay_h": 0.0},
            {"id": "S03", "name": "MV Olympus Mega", "imo": "9921098", "ship_type": "Container", "length_m": 345, "beam_m": 50, "draft_m": 15.1, "arrival_time_h": 3.2, "service_hours": 8.0, "cargo_tons": 47000, "priority": 3, "delay_penalty_per_hr": 5300, "weather_delay_h": 0.5},
            {"id": "S04", "name": "MV Poseidon RoRo", "imo": "9651109", "ship_type": "Ro-Ro", "length_m": 200, "beam_m": 31, "draft_m": 9.9, "arrival_time_h": 4.0, "service_hours": 4.5, "cargo_tons": 15000, "priority": 2, "delay_penalty_per_hr": 2700, "weather_delay_h": 0.0},
            {"id": "S05", "name": "MV Helios Bulk", "imo": "9541200", "ship_type": "Bulk Carrier", "length_m": 250, "beam_m": 39, "draft_m": 13.3, "arrival_time_h": 4.5, "service_hours": 6.5, "cargo_tons": 58000, "priority": 1, "delay_penalty_per_hr": 1800, "weather_delay_h": 0.0},
            {"id": "S06", "name": "MT Aegis Crude", "imo": "9731298", "ship_type": "Oil Tanker", "length_m": 255, "beam_m": 40, "draft_m": 13.6, "arrival_time_h": 5.5, "service_hours": 6.0, "cargo_tons": 52000, "priority": 2, "delay_penalty_per_hr": 2900, "weather_delay_h": 0.4},
            {"id": "S07", "name": "MV Hermes Feeder", "imo": "9840911", "ship_type": "General", "length_m": 180, "beam_m": 27, "draft_m": 9.4, "arrival_time_h": 6.5, "service_hours": 4.2, "cargo_tons": 12000, "priority": 2, "delay_penalty_per_hr": 2300, "weather_delay_h": 0.0},
            {"id": "S08", "name": "MV Atlas Express", "imo": "9908871", "ship_type": "Container", "length_m": 240, "beam_m": 35, "draft_m": 12.0, "arrival_time_h": 8.0, "service_hours": 5.2, "cargo_tons": 24000, "priority": 3, "delay_penalty_per_hr": 4100, "weather_delay_h": 0.0},
            {"id": "S09", "name": "MV Orion Steel", "imo": "9588700", "ship_type": "Bulk Carrier", "length_m": 265, "beam_m": 42, "draft_m": 14.0, "arrival_time_h": 10.0, "service_hours": 7.0, "cargo_tons": 65000, "priority": 1, "delay_penalty_per_hr": 2000, "weather_delay_h": 0.0},
            {"id": "S10", "name": "MV Zephyr Box", "imo": "9866432", "ship_type": "Container", "length_m": 285, "beam_m": 41, "draft_m": 13.4, "arrival_time_h": 12.0, "service_hours": 6.0, "cargo_tons": 32000, "priority": 2, "delay_penalty_per_hr": 3400, "weather_delay_h": 0.0},
        ],
    },
}


def get_scenario_payload(scenario_id="peak_congestion"):
    scenario = SCENARIOS.get(scenario_id, SCENARIOS["peak_congestion"])
    berths = deepcopy(DEFAULT_BERTHS)
    for berth in berths:
        override = scenario.get("berth_overrides", {}).get(berth["id"])
        if override:
            berth.update(override)
        berth["allowed_types"] = list(berth["allowed_types"])

    ships = deepcopy(scenario["ships"])
    for ship in ships:
        ship["color"] = SHIP_TYPE_COLORS.get(ship["ship_type"], "#38bdf8")

    return {
        "scenario": {
            "id": scenario["id"],
            "name": scenario["name"],
            "description": scenario["description"],
        },
        "berths": berths,
        "ships": ships,
    }
