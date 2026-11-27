# Maritime Ship Berthing Conflict Optimizer (Port Aurelia Digital Twin)

A full-stack 3D maritime berth allocation & scheduling optimization web application built with **Python (Flask)**, **Three.js**, and **Chart.js**.

## Key Features
- **Conflict-Free Berth Allocation Engine (`optimizer.py`)**: Combines priority-weighted constructive heuristics with simulated annealing local search while enforcing vessel length, draft, cargo-type compatibility, berth crane efficiency, 30-min tug clearance buffers, and maintenance outage windows.
- **FCFS Baseline Comparison**: Compares unoptimized First-Come-First-Served allocation against the optimized schedule across waiting time, turnaround time, berth utilization, demurrage cost savings, and raw overlap conflicts.
- **Interactive 3D Seaport Digital Twin (`port3d.js`)**: Animated ocean waves, harbor breakwaters, rotating entrance lighthouses, navigation channel buoys, outer anchorage waiting zone, container yard, grain silos, oil storage tanks, VTS radar tower, animated gantry cranes, escort tugboats, and multi-type 3D vessels.
- **Analytics & Live Controls (`app.js`)**: Play/pause/scrub simulation timeline, interactive berth-time Gantt chart, 3 live Chart.js dashboards, dynamic vessel injection, and berth outage simulation.

## Run Locally
```bash
python app.py
```
Then open `http://127.0.0.1:5050` in your browser.
