# AYURSUTRA (SIH25023)

### Smart Panchakarma Patient Management & AI-Driven Therapy Scheduling System

AYURSUTRA is a modern, demo-ready healthcare SaaS prototype built for the Smart India Hackathon. It digitizes the patient journey in an Ayurvedic hospital, replacing manual scheduling and paper-based tracking with an **AI/Optimization-based, constraint-aware scheduling engine**. It resolves therapist, room, and equipment conflicts in real-time, drastically reducing patient wait time and maximizing clinical resource utilization.

---

## 1. Core Product Idea

Traditional Panchakarma centers rely on manual scheduling, leading to:
- **Resource Overlaps**: Therapists, rooms, or equipment assigned to multiple sessions simultaneously.
- **Sequence Failures**: Patients undergoing therapies in the wrong order (e.g., Swedana before Abhyanga).
- **Ignored Rest Intervals**: Lack of buffers between successive treatments (which are clinically required).
- **Idle Time**: High gaps between patient sessions and low therapist/room utilization.

AYURSUTRA solves this with a **Constraint-Satisfaction Problem (CSP) solver** written in pure Python. It calculates conflict-free schedules and dynamically reroutes them during real-time operational conflicts (e.g., room breakdown).

---

## 2. System Architecture

```
                            +-------------------------------------+
                            |         React.js Frontend           |
                            |   (Dashboard, Gantt, Analytics)     |
                            +------------------+------------------+
                                               |
                                        REST APIs (HTTP)
                                               v
                            +------------------+------------------+
                            |         FastAPI Backend             |
                            |     (SQLite ORM, Controllers)       |
                            +------------------+------------------+
                                               |
                                  +------------+------------+
                                  |                         |
                                  v                         v
                       +----------+----------+   +----------+----------+
                       |   Custom CSP Solver |   |     SQLAlchemy      |
                       | (Conflict resolver) |   |  (SQLite Database)  |
                       +---------------------+   +---------------------+
```

---

## 3. Tech Stack

- **Frontend**: React.js, Vite, TypeScript, Lucide Icons, Recharts (Modern custom CSS identity: Forest Green + Gold).
- **Backend**: Python 3.8+, FastAPI, Pydantic, Uvicorn.
- **Database**: SQLite (managed with SQLAlchemy ORM).
- **Scheduling Engine**: Custom backtracking CSP solver with MRV (minimum remaining values) heuristics.

---

## 4. Database Schema

The SQLite schema consists of the following models:
- **Patient**: Demographic details, priority (High/Medium/Low), Prakriti analysis ratios, and clinical metrics.
- **Therapist**: Specialization, working hours shift, and real-time availability status.
- **Room**: Room name and active blockage timelines.
- **Equipment**: Machine/item name and availability status.
- **Therapy**: Master data specifying duration, required equipment, and post-therapy rest interval.
- **TherapyPlan / Items**: Doctor-approved therapy list with sequence orders.
- **ScheduledTherapy**: The computed timeline records mapping patients, therapists, rooms, start/end datetimes, and tracking status.
- **TreatmentProgress**: Clinical parameters (pain, stress, sleep) logged post-treatment.

---

## 5. AI Scheduling Methodology

The custom scheduling engine models the schedule generation as a **Constraint Satisfaction Problem (CSP)**:
- **Variables**: Each approved therapy item `T_{p,i}` for patient `p` in plan sequence `i`.
- **Domains**: All available start times in 15-minute increments within the operating window (09:00 AM - 05:00 PM) where resources are free.
- **Constraints**:
  1. **Therapist Shift Bounds**: `start(T) >= shift_start` and `end(T) <= shift_end`.
  2. **No Resource Double-Booking**: No therapist, room, or equipment overlaps: `max(start1, start2) >= min(end1, end2)`.
  3. **Therapy Sequencing**: For a patient, `start(T_i) >= end(T_{i-1}) + rest_interval(T_{i-1})`.
  4. **Dynamic Blockages**: Rooms/resources marked as blocked are bypassed.
- **Optimization Heuristics**:
  - Sorts patients by priority (High -> Medium -> Low) to schedule critical cases in their preferred timeframes.
  - Tries to align assignments with preferred time (Morning vs Afternoon).
  - Minimizes patient wait time by finding the earliest compatible slot after the mandatory rest interval.

---

## 6. API Documentation

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/patients` | Create a new patient profile |
| `GET` | `/patients` | Get all registered patient records |
| `POST` | `/therapy-plans` | Create a proposed therapy plan |
| `POST` | `/therapy-plans/{id}/approve` | Doctor approval toggle ("Approved", "Rejected") |
| `POST` | `/schedule/generate` | Run the constraint solver and build the schedule |
| `GET` | `/schedule/today` | Fetch today's schedule (filterable by therapist) |
| `POST` | `/schedule/simulate-conflict` | Block Room 1 from 9:00-10:30 and return affected items |
| `POST` | `/schedule/resolve-conflict` | Apply the alternative slot recommended by the AI solver |
| `GET` | `/patients/{id}/progress` | Fetch patient progress timeline data |
| `GET` | `/analytics/dashboard` | Fetch dashboard KPI cards and operational utilization metrics |
| `POST` | `/demo/reset` | Clear all blockages and re-seed the SQLite database |

---

## 7. Installation & Setup

### Prerequisites
- Node.js (v18+)
- Python (3.8+)
- pip

### Step 1: Backend Setup
1. Open a terminal in the project root:
   ```bash
   cd ayursutra/backend
   ```
2. Install Python packages:
   ```bash
   pip install -r ../requirements.txt
   ```
3. Start the FastAPI server using Uvicorn:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
   The backend server will run on `http://localhost:8000`. Database tables will automatically create and seed themselves on first launch.

### Step 2: Frontend Setup
1. Open another terminal in the project root:
   ```bash
   cd ayursutra/frontend
   ```
2. Install frontend dependencies:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` (or the URL printed in the terminal) in your browser.

---

## 8. Final Hackathon Demo Script (Under 5 Minutes)

### STEP 1: Open the Dashboard
- Review the modern Healthcare SaaS interface.
- Point out the KPI counters: **5 Patients**, **0 Today's Therapies**, **4 Active Therapists**, **4 Available Rooms**, **0 Conflicts**, **92% Resource Efficiency**.
- Highlight the **"Why AYURSUTRA?"** comparison grid.

### STEP 2: View Patient Profile
- Go to the **Patients** tab.
- Select patient **Raj Sharma**. Point out his dry skin, joint stiffness symptoms, and Vata-Pitta Prakriti breakdown (Vata: 45%, Pitta: 35%).

### STEP 3: Generate and Approve Therapy Plan
- Navigate to the **Therapy Plans** tab.
- Click **Propose Recommendation Plan**. The clinical decision system recommends:
  1. Abhyanga (60 mins, Massage Table)
  2. Swedana (30 mins, Steam Unit, 30 min rest after)
  3. Shirodhara (45 mins, Shirodhara Stand)
- Click **Approve Plan**. The status changes to **Approved**.

### STEP 4: Generate Optimal Schedule
- Navigate to the **AI Scheduler** tab.
- Click **Generate Optimal Schedule**.
- Review the Gantt chart/timeline which populates Room bookings. Show that:
  - Raj Sharma's Abhyanga starts at **09:00 - 10:00** in Room 1.
  - Swedana starts at **10:00 - 10:30** in Room 1.
  - There is a **30-minute rest buffer** from 10:30 to 11:00.
  - Shirodhara starts at **11:00 - 11:45** in Room 2 (satisfying room/equipment shifts).

### STEP 5: Simulate Resource Conflict
- Click **Simulate Resource Conflict**.
- Room 1 is blocked from 9:00 to 10:30.
- Point out the flashing red block on the Gantt chart.
- Point out the **"⚠ Scheduling Conflict Detected"** alert.
- Point out the **"AI Recommended Resolution"** panel recommending:
  - Move Abhyanga from 9:00 to 9:30.
  - Reallocate to Room 2.
  - Assign therapist Dr. Anjali.

### STEP 6: Apply AI Resolution
- Click **Apply AI Resolution**.
- Watch the Gantt timeline update instantly. The conflict clears.

### STEP 7: Therapist Action & Completion
- Go to the **Therapy Tracking** tab.
- Select the resolved therapy slot and click **Start Therapy**, then click **Complete Therapy**.
- In the completion modal, set pain to 4/10, stress to 5/10, sleep to 7/10, write a therapist note, and save.
- Go to the **Progress Analytics** tab to show the Recharts progress lines updating dynamically.
- Return to the **Dashboard** and show the Completed Sessions count increase from 0 to 1!
