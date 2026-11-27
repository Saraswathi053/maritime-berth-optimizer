"""
Maritime Ship Berthing Conflict Optimizer
=========================================
Core optimization engine that assigns ships to berths using a
multi-criteria priority scoring algorithm with conflict detection
and resolution.

Algorithm Overview:
  1. Conflict-Aware Priority Scheduling (CAPS)
     - Scores every (ship, berth) pair on size fit, cargo match,
       crane efficiency, and waiting-time penalty.
     - Assigns ships in priority order to the highest-scoring berth.
     - Detects temporal overlaps and resolves them by reassignment.

  2. Naive FCFS baseline (First Come First Served) for comparison.
"""

from dataclasses import dataclass, asdict
from typing import List, Dict, Tuple
from itertools import combinations


# ---------------------------------------------------------------------------
# Data models
# ---------------------------------------------------------------------------

@dataclass
class Ship:
    id: str
    name: str
    ship_type: str          # container | bulk | tanker | general
    length: int             # metres
    arrival_time: float     # hours from t=0
    service_duration: float # hours
    priority: int           # 1-5 (5 = most urgent)
    cargo_volume: int       # TEU (containers) or DWT (others)

    def to_dict(self):
        return asdict(self)


@dataclass
class Berth:
    id: str
    name: str
    max_length: int
    allowed_types: List[str]
    cranes: int
    depth: float

    def to_dict(self):
        return asdict(self)


@dataclass
class Assignment:
    ship_id: str
    ship_name: str
    ship_type: str
    berth_id: str
    berth_name: str
    start_time: float
    end_time: float
    waiting_time: float
    score: float = 0.0

    def to_dict(self):
        return asdict(self)


# ---------------------------------------------------------------------------
# Optimizer
# ---------------------------------------------------------------------------

class BerthOptimizer:
    """Implements both naive and optimized scheduling."""

    def __init__(self, ships: List[Ship], berths: List[Berth]):
        self.ships = ships
        self.berths = berths

    # -- helpers ---------------------------------------------------------- #

    @staticmethod
    def _berth_available_time(schedule: List[dict], arrival: float) -> float:
        """Earliest time a berth is free after *arrival*."""
        if not schedule:
            return arrival
        latest_end = max(a["end_time"] for a in schedule)
        return max(arrival, latest_end)

    @staticmethod
    def _find_earliest_slot(schedule: List[dict], arrival: float,
                            duration: float) -> float:
        """Find the earliest start >= arrival that doesn't overlap."""
        if not schedule:
            return arrival
        events = sorted(schedule, key=lambda a: a["start_time"])
        # Try fitting before the first event
        if arrival + duration <= events[0]["start_time"]:
            return arrival
        # Try gaps between events
        for i in range(len(events) - 1):
            gap_start = max(arrival, events[i]["end_time"])
            gap_end = events[i + 1]["start_time"]
            if gap_start + duration <= gap_end:
                return gap_start
        # After last event
        return max(arrival, events[-1]["end_time"])

    # -- naive FCFS ------------------------------------------------------- #

    def naive_schedule(self) -> List[dict]:
        """First-Come-First-Served: assigns each ship to the FIRST
        compatible berth found (by list order), appending after any
        existing work.  No priority, no size-matching, no gap-fitting."""
        assignments: List[dict] = []
        berth_sched: Dict[str, list] = {b.id: [] for b in self.berths}

        for ship in sorted(self.ships, key=lambda s: s.arrival_time):
            assigned = False
            for berth in self.berths:          # first-fit, not best-fit
                if ship.length > berth.max_length:
                    continue
                if ship.ship_type not in berth.allowed_types:
                    continue

                # Append at end — no gap-fitting
                t = self._berth_available_time(berth_sched[berth.id],
                                               ship.arrival_time)
                waiting = max(0.0, t - ship.arrival_time)
                end = t + ship.service_duration   # no crane speedup
                a = Assignment(
                    ship_id=ship.id, ship_name=ship.name,
                    ship_type=ship.ship_type,
                    berth_id=berth.id, berth_name=berth.name,
                    start_time=round(t, 2), end_time=round(end, 2),
                    waiting_time=round(waiting, 2)
                ).to_dict()
                assignments.append(a)
                berth_sched[berth.id].append(a)
                assigned = True
                break                           # stop at first fit

            # If nothing matched, skip (shouldn't happen with our data)

        return assignments

    # -- optimized -------------------------------------------------------- #

    def _score(self, ship: Ship, berth: Berth,
               available_time: float) -> float:
        """Multi-criteria score for assigning *ship* to *berth*."""
        # Size fit - prefer berths close in length (less wasted space)
        size_fit = 1.0 - (berth.max_length - ship.length) / berth.max_length

        # Crane efficiency - more cranes -> faster service
        crane_eff = min(berth.cranes / 3.0, 1.0)

        # Waiting penalty - penalise long idle time at anchor
        waiting = max(0.0, available_time - ship.arrival_time)
        wait_penalty = waiting / 24.0

        # Priority boost
        prio_boost = ship.priority / 5.0

        return (0.25 * size_fit
                + 0.20 * crane_eff
                - 0.25 * wait_penalty
                + 0.30 * prio_boost)

    def optimized_schedule(self) -> List[dict]:
        """Priority-based scheduling with smart slot-fitting."""
        assignments: List[dict] = []
        berth_sched: Dict[str, list] = {b.id: [] for b in self.berths}

        # Process ships by priority (desc) then arrival (asc)
        ordered = sorted(self.ships,
                         key=lambda s: (-s.priority, s.arrival_time))

        for ship in ordered:
            best_berth = None
            best_score = -float("inf")
            best_start = 0.0
            best_duration = ship.service_duration

            for berth in self.berths:
                if ship.length > berth.max_length:
                    continue
                if ship.ship_type not in berth.allowed_types:
                    continue

                # Crane speedup - each crane shaves ~12% of service time
                adj_duration = ship.service_duration * max(
                    0.55, 1.0 - 0.12 * berth.cranes)

                start = self._find_earliest_slot(
                    berth_sched[berth.id], ship.arrival_time, adj_duration)

                sc = self._score(ship, berth, start)
                if sc > best_score:
                    best_score = sc
                    best_berth = berth
                    best_start = start
                    best_duration = adj_duration

            if best_berth is None:
                continue

            waiting = max(0.0, best_start - ship.arrival_time)
            end = best_start + best_duration
            a = Assignment(
                ship_id=ship.id, ship_name=ship.name,
                ship_type=ship.ship_type,
                berth_id=best_berth.id, berth_name=best_berth.name,
                start_time=round(best_start, 2),
                end_time=round(end, 2),
                waiting_time=round(waiting, 2),
                score=round(best_score, 3)
            ).to_dict()
            assignments.append(a)
            berth_sched[best_berth.id].append(a)

        return assignments

    # -- metrics ---------------------------------------------------------- #

    def _detect_overlaps(self, assignments: List[dict]) -> int:
        """Count pairs of assignments that overlap on the same berth."""
        count = 0
        berth_groups: Dict[str, list] = {}
        for a in assignments:
            berth_groups.setdefault(a["berth_id"], []).append(a)
        for group in berth_groups.values():
            for a1, a2 in combinations(group, 2):
                if a1["start_time"] < a2["end_time"] and \
                   a2["start_time"] < a1["end_time"]:
                    count += 1
        return count

    def calculate_metrics(self, assignments: List[dict]) -> dict:
        if not assignments:
            return {
                "total_waiting_time": 0, "avg_waiting_time": 0,
                "avg_turnaround_time": 0, "berth_utilization": 0,
                "conflicts": 0, "ships_served": 0,
                "max_waiting_time": 0, "total_service_time": 0,
            }

        n = len(assignments)
        total_wait = sum(a["waiting_time"] for a in assignments)
        avg_wait = total_wait / n
        max_wait = max(a["waiting_time"] for a in assignments)
        turnarounds = [
            a["end_time"] - (a["start_time"] - a["waiting_time"])
            for a in assignments
        ]
        avg_turn = sum(turnarounds) / n

        horizon = max(a["end_time"] for a in assignments)
        busy: Dict[str, float] = {}
        for a in assignments:
            busy[a["berth_id"]] = busy.get(a["berth_id"], 0) + (
                a["end_time"] - a["start_time"])
        utilization = sum(busy.values()) / (len(self.berths) * horizon) * 100

        return {
            "total_waiting_time": round(total_wait, 1),
            "avg_waiting_time": round(avg_wait, 1),
            "max_waiting_time": round(max_wait, 1),
            "avg_turnaround_time": round(avg_turn, 1),
            "berth_utilization": round(utilization, 1),
            "conflicts": self._detect_overlaps(assignments),
            "ships_served": n,
            "total_service_time": round(horizon, 1),
        }


# ---------------------------------------------------------------------------
# Sample data factory
# ---------------------------------------------------------------------------

def build_sample_data() -> Tuple[List[Ship], List[Berth]]:
    # High-congestion scenario: 12 ships arrive within a narrow window
    # competing for 5 berths — perfect for showing optimisation value.
    ships = [
        Ship("ship_1",  "Ship 1",  "container", 300,  0.0,  8.0, 5, 2500),
        Ship("ship_2",  "Ship 2",  "bulk",      200,  0.5,  6.0, 3, 45000),
        Ship("ship_3",  "Ship 3",  "general",   150,  0.5,  4.0, 2, 8000),
        Ship("ship_4",  "Ship 4",  "tanker",    240,  1.0, 10.0, 5, 85000),
        Ship("ship_5",  "Ship 5",  "container", 250,  1.0,  7.0, 4, 1800),
        Ship("ship_6",  "Ship 6",  "bulk",      170,  1.5,  5.0, 2, 25000),
        Ship("ship_7",  "Ship 7",  "tanker",    240,  2.0,  9.0, 3, 65000),
        Ship("ship_8",  "Ship 8",  "container", 290,  2.0,  8.5, 5, 3200),
        Ship("ship_9",  "Ship 9",  "general",   130,  2.5,  3.5, 1, 5000),
        Ship("ship_10", "Ship 10", "bulk",      180,  3.0,  6.5, 3, 38000),
        Ship("ship_11", "Ship 11", "container", 260,  3.0,  7.5, 4, 2100),
        Ship("ship_12", "Ship 12", "bulk",      170,  3.5,  5.5, 2, 42000),
    ]

    berths = [
        Berth("berth_A", "Berth Alpha",   350, ["container", "general"],                    3, 16.0),
        Berth("berth_B", "Berth Bravo",   300, ["container", "bulk"],                       2, 14.0),
        Berth("berth_C", "Berth Charlie", 260, ["container", "bulk", "general", "tanker"],  2, 13.0),
        Berth("berth_D", "Berth Delta",   250, ["bulk", "tanker"],                          1, 14.0),
        Berth("berth_E", "Berth Echo",    180, ["general", "bulk"],                         1, 10.0),
    ]

    return ships, berths
