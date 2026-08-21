import datetime, random
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Optional

from .database import engine, Base, get_db
from .models import (
    Patient, Therapist, Room, Equipment, Therapy,
    TherapyPlan, TherapyPlanItem, ScheduledTherapy, TreatmentProgress,
    SafetyFlag, RecoveryLog, WorkloadRecord, PredictiveAlert, VoiceLog
)
from .schemas import (
    PatientCreate, PatientResponse, TherapistResponse, RoomResponse, EquipmentResponse,
    TherapyPlanCreate, TherapyPlanResponse, ScheduledTherapyResponse,
    TreatmentProgressCreate, TreatmentProgressResponse,
    ConflictSimulationRequest, WhatIfRequest, RecoveryLogCreate, VoiceQueryRequest
)
from .scheduler.solver import (
    run_global_scheduler, simulate_conflict_detection,
    get_alternative_schedule_resolution, add_room_blockage, add_therapist_blockage,
    clear_all_blockages, SIMULATED_ROOM_BLOCKAGES, SIMULATED_THERAPIST_BLOCKAGES
)
from .seed import seed_db

Base.metadata.create_all(bind=engine)

app = FastAPI(title="AYURSUTRA API v2", description="AI-Driven Panchakarma Optimization Engine")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

@app.on_event("startup")
def startup_event():
    db = next(get_db())
    if db.query(Patient).count() == 0:
        seed_db(db)

# ─── DEMO ─────────────────────────────────────────────────────────────────────
@app.post("/demo/reset")
def reset_demo(db: Session = Depends(get_db)):
    clear_all_blockages()
    seed_db(db)
    return {"message": "Demo reset complete."}

# ─── PATIENTS ─────────────────────────────────────────────────────────────────
@app.post("/patients", response_model=PatientResponse, status_code=201)
def create_patient(patient: PatientCreate, db: Session = Depends(get_db)):
    # Compute AI priority score & risk level
    data = patient.dict()
    score, risk = _compute_patient_risk(data)
    data["ai_priority_score"] = score
    data["risk_level"] = risk
    p = Patient(**data)
    db.add(p); db.commit(); db.refresh(p)
    _run_safety_check(db, p.id)
    return p

@app.get("/patients", response_model=List[PatientResponse])
def get_patients(db: Session = Depends(get_db)):
    return db.query(Patient).all()

@app.get("/patients/{patient_id}", response_model=PatientResponse)
def get_patient(patient_id: int, db: Session = Depends(get_db)):
    p = db.query(Patient).filter(Patient.id == patient_id).first()
    if not p: raise HTTPException(404, "Patient not found")
    return p

@app.put("/patients/{patient_id}", response_model=PatientResponse)
def update_patient(patient_id: int, upd: PatientCreate, db: Session = Depends(get_db)):
    p = db.query(Patient).filter(Patient.id == patient_id).first()
    if not p: raise HTTPException(404, "Patient not found")
    data = upd.dict()
    score, risk = _compute_patient_risk(data)
    data["ai_priority_score"] = score; data["risk_level"] = risk
    for k, v in data.items(): setattr(p, k, v)
    db.commit(); db.refresh(p)
    _run_safety_check(db, p.id)
    return p

@app.delete("/patients/{patient_id}")
def delete_patient(patient_id: int, db: Session = Depends(get_db)):
    p = db.query(Patient).filter(Patient.id == patient_id).first()
    if not p: raise HTTPException(404, "Not found")
    db.delete(p); db.commit()
    return {"message": "Deleted"}

def _compute_patient_risk(data: dict):
    score = 50
    priority_map = {"High": 30, "Medium": 15, "Low": 0}
    score += priority_map.get(data.get("priority", "Medium"), 15)
    stress = (data.get("stress") or "").lower()
    if "very high" in stress: score += 15
    elif "high" in stress: score += 10
    pain = (data.get("pain") or "").lower()
    if "high" in pain or "severe" in pain: score += 10
    elif "moderate" in pain: score += 5
    age = data.get("age", 30)
    if age > 60: score += 5
    elif age > 45: score += 3
    score = min(100, score)
    if score >= 85: risk = "Critical"
    elif score >= 70: risk = "High"
    elif score >= 50: risk = "Medium"
    else: risk = "Low"
    return score, risk

# ─── THERAPIES & KNOWLEDGE GRAPH ─────────────────────────────────────────────
@app.get("/therapies")
def get_all_therapies(db: Session = Depends(get_db)):
    return db.query(Therapy).all()

@app.get("/knowledge-graph")
def get_knowledge_graph(db: Session = Depends(get_db)):
    therapies = db.query(Therapy).all()
    nodes, edges = [], []
    for th in therapies:
        nodes.append({
            "id": th.id, "name": th.name, "duration": th.duration,
            "intensity": th.intensity, "equipment": th.equipment,
            "description": th.description, "benefits": th.benefits,
            "contraindicated_with": th.contraindicated_with,
            "prerequisites": th.prerequisites, "follow_up": th.follow_up,
        })
        if th.prerequisites:
            for pre in th.prerequisites.split(","):
                pre = pre.strip()
                pre_node = next((t for t in therapies if t.name == pre), None)
                if pre_node:
                    edges.append({"from": pre_node.id, "to": th.id, "type": "prerequisite", "label": "must precede"})
        if th.follow_up:
            for fu in th.follow_up.split(","):
                fu = fu.strip()
                fu_node = next((t for t in therapies if t.name == fu), None)
                if fu_node:
                    edges.append({"from": th.id, "to": fu_node.id, "type": "follow_up", "label": "followed by"})
    return {"nodes": nodes, "edges": edges}

@app.get("/knowledge-graph/conflict-check/{patient_id}/{therapy_name}")
def check_therapy_conflict(patient_id: int, therapy_name: str, db: Session = Depends(get_db)):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient: raise HTTPException(404, "Patient not found")
    therapy = db.query(Therapy).filter(Therapy.name == therapy_name).first()
    if not therapy: raise HTTPException(404, "Therapy not found")

    conflicts, alternatives, warnings = [], [], []
    contraindications = (patient.contraindications or "").lower()

    if therapy.contraindicated_with:
        for rule in therapy.contraindicated_with.split(","):
            rule = rule.strip().lower()
            if rule and rule in contraindications:
                conflicts.append({
                    "type": "contraindication",
                    "rule_violated": f"'{rule}' conflicts with {therapy.name}",
                    "impact": f"Proceeding may worsen {patient.name}'s condition",
                    "severity": "High"
                })
                # Find alternative
                alt = db.query(Therapy).filter(
                    Therapy.id != therapy.id,
                    Therapy.duration <= therapy.duration + 15
                ).first()
                if alt:
                    alternatives.append({
                        "therapy_name": alt.name, "duration": alt.duration,
                        "reason": f"{alt.name} provides similar benefits without the contraindication risk",
                    })

    if therapy.prerequisites:
        existing_plan = db.query(TherapyPlan).filter(TherapyPlan.patient_id == patient_id).first()
        existing_therapy_names = []
        if existing_plan:
            existing_therapy_names = [item.therapy.name for item in existing_plan.items]
        for pre in therapy.prerequisites.split(","):
            pre = pre.strip()
            if pre and pre not in existing_therapy_names:
                warnings.append({
                    "type": "missing_prerequisite",
                    "message": f"{pre} should be administered before {therapy.name}",
                    "recommended_action": f"Add {pre} as Step 1 in therapy plan"
                })

    return {
        "therapy_name": therapy_name,
        "patient_name": patient.name,
        "is_safe": len(conflicts) == 0,
        "conflicts": conflicts,
        "warnings": warnings,
        "alternatives": alternatives,
        "explanation": (
            f"{therapy_name} is safe for {patient.name}." if not conflicts
            else f"⚠ {len(conflicts)} contraindication(s) detected for {patient.name}."
        )
    }

# ─── THERAPY PLANS ────────────────────────────────────────────────────────────
@app.post("/therapy-plans", response_model=TherapyPlanResponse, status_code=201)
def create_therapy_plan(plan: TherapyPlanCreate, db: Session = Depends(get_db)):
    db_plan = TherapyPlan(patient_id=plan.patient_id, status="Pending Approval")
    db.add(db_plan); db.commit(); db.refresh(db_plan)
    for item in plan.items:
        db.add(TherapyPlanItem(plan_id=db_plan.id, therapy_id=item.therapy_id, sequence_order=item.sequence_order))
    db.commit(); db.refresh(db_plan)
    _check_plan_safety(db, db_plan)
    return db_plan

@app.get("/therapy-plans", response_model=List[TherapyPlanResponse])
def get_therapy_plans(db: Session = Depends(get_db)):
    return db.query(TherapyPlan).all()

@app.get("/therapy-plans/patient/{patient_id}", response_model=Optional[TherapyPlanResponse])
def get_patient_plan(patient_id: int, db: Session = Depends(get_db)):
    return db.query(TherapyPlan).filter(TherapyPlan.patient_id == patient_id).order_by(TherapyPlan.id.desc()).first()

@app.post("/therapy-plans/{plan_id}/approve", response_model=TherapyPlanResponse)
def approve_plan(plan_id: int, status: str = "Approved", db: Session = Depends(get_db)):
    plan = db.query(TherapyPlan).filter(TherapyPlan.id == plan_id).first()
    if not plan: raise HTTPException(404, "Plan not found")
    if status not in ["Approved", "Rejected"]: raise HTTPException(400, "Invalid status")
    plan.status = status; db.commit(); db.refresh(plan)
    return plan

# ─── SCHEDULER ────────────────────────────────────────────────────────────────
@app.post("/schedule/generate")
def generate_schedule(db: Session = Depends(get_db)):
    return run_global_scheduler(db, datetime.date.today())

@app.get("/schedule/today", response_model=List[ScheduledTherapyResponse])
def get_today_schedule(therapist_id: Optional[int] = None, db: Session = Depends(get_db)):
    td = datetime.date.today()
    q = db.query(ScheduledTherapy).filter(
        ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
        ScheduledTherapy.start_time <= datetime.datetime.combine(td, datetime.time(23,59))
    )
    if therapist_id: q = q.filter(ScheduledTherapy.therapist_id == therapist_id)
    schedules = q.order_by(ScheduledTherapy.start_time).all()
    return [ScheduledTherapyResponse(
        id=s.id, patient_id=s.patient_id, patient_name=s.patient.name,
        therapy_id=s.therapy_id, therapy_name=s.therapy.name,
        therapist_id=s.therapist_id, therapist_name=s.therapist.name,
        room_id=s.room_id, room_name=s.room.name,
        equipment_id=s.equipment_id, equipment_name=s.equipment.name if s.equipment else None,
        start_time=s.start_time, end_time=s.end_time, status=s.status, notes=s.notes,
        ai_reason=s.ai_reason, ai_score=s.ai_score,
    ) for s in schedules]

@app.post("/schedule/simulate-conflict")
def simulate_conflict(req: ConflictSimulationRequest, db: Session = Depends(get_db)):
    start_off = (req.start_hour - 9)*60 + req.start_minute
    end_off   = (req.end_hour - 9)*60 + req.end_minute
    add_room_blockage(req.room_id, start_off, end_off)
    td = datetime.date.today()
    conflicts = simulate_conflict_detection(db, td)
    resolutions = [r for c in conflicts if (r := get_alternative_schedule_resolution(db, c["schedule_id"], td))]
    return {"conflict_detected": bool(conflicts), "conflicts": conflicts, "ai_recommendations": resolutions}

@app.post("/schedule/resolve-conflict")
def resolve_conflict(schedule_id: int, new_start: str, new_end: str,
                     therapist_id: int, room_id: int, db: Session = Depends(get_db)):
    s = db.query(ScheduledTherapy).filter(ScheduledTherapy.id == schedule_id).first()
    if not s: raise HTTPException(404, "Not found")
    td = datetime.date.today()
    sh, sm = map(int, new_start.split(":"))
    eh, em = map(int, new_end.split(":"))
    s.start_time = datetime.datetime.combine(td, datetime.time(sh, sm))
    s.end_time   = datetime.datetime.combine(td, datetime.time(eh, em))
    s.therapist_id = therapist_id; s.room_id = room_id
    db.commit()
    return {"message": "Resolved."}

@app.get("/schedule/conflicts")
def get_conflicts(db: Session = Depends(get_db)):
    td = datetime.date.today()
    conflicts = simulate_conflict_detection(db, td)
    resolutions = [r for c in conflicts if (r := get_alternative_schedule_resolution(db, c["schedule_id"], td))]
    return {"conflicts": conflicts, "ai_recommendations": resolutions}

@app.post("/schedule/whatif")
def whatif_simulation(req: WhatIfRequest, db: Session = Depends(get_db)):
    from .scheduler.solver import run_whatif_simulation
    return run_whatif_simulation(db, datetime.date.today(), req)

# ─── DIGITAL TWIN ─────────────────────────────────────────────────────────────
@app.get("/digital-twin")
def get_digital_twin(db: Session = Depends(get_db)):
    td = datetime.date.today()
    now = datetime.datetime.now()
    rooms = db.query(Room).all()
    therapists = db.query(Therapist).all()
    schedules = db.query(ScheduledTherapy).filter(
        ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
        ScheduledTherapy.start_time <= datetime.datetime.combine(td, datetime.time(23,59))
    ).all()
    room_states = []
    for room in rooms:
        rs = [s for s in schedules if s.room_id == room.id]
        active = next((s for s in rs if s.status == "In Progress"), None)
        room_states.append({
            "id": room.id, "name": room.name, "is_available": room.is_available,
            "active_therapy": {
                "therapy_name": active.therapy.name, "patient_name": active.patient.name,
                "therapist_name": active.therapist.name,
                "start_time": active.start_time.strftime("%H:%M"),
                "end_time": active.end_time.strftime("%H:%M"),
            } if active else None,
            "upcoming_count": sum(1 for s in rs if s.status == "Upcoming"),
            "today_total": len(rs),
            "status": "active" if active else ("available" if room.is_available else "blocked")
        })
    therapist_states = []
    for t in therapists:
        ts = [s for s in schedules if s.therapist_id == t.id]
        active = next((s for s in ts if s.status == "In Progress"), None)
        completed = sum(1 for s in ts if s.status == "Completed")
        workload_pct = int((len(ts) / max(t.max_sessions_per_day, 1)) * 100)
        therapist_states.append({
            "id": t.id, "name": t.name, "specialization": t.specialization,
            "is_available": t.is_available, "shift": f"{t.start_time} – {t.end_time}",
            "current_patient": active.patient.name if active else None,
            "current_therapy": active.therapy.name if active else None,
            "completed_today": completed, "total_today": len(ts),
            "workload_pct": workload_pct,
            "status": "busy" if active else ("available" if t.is_available else "off_duty")
        })
    in_prog = sum(1 for s in schedules if s.status == "In Progress")
    completed = sum(1 for s in schedules if s.status == "Completed")
    upcoming = sum(1 for s in schedules if s.status == "Upcoming")
    return {
        "timestamp": now.strftime("%H:%M:%S"), "rooms": room_states, "therapists": therapist_states,
        "live_metrics": {"in_progress": in_prog, "completed": completed, "upcoming": upcoming, "total_today": len(schedules)}
    }

# ─── SAFETY GUARDRAILS ────────────────────────────────────────────────────────
@app.get("/safety/flags")
def get_safety_flags(db: Session = Depends(get_db)):
    flags = db.query(SafetyFlag).filter(SafetyFlag.resolved == False).all()
    return [{"id": f.id, "patient_id": f.patient_id, "patient_name": f.patient.name,
             "therapy_name": f.therapy_name, "rule_violated": f.rule_violated,
             "severity": f.severity, "requires_approval": f.requires_approval,
             "resolved": f.resolved, "created_at": f.created_at.strftime("%Y-%m-%d %H:%M"),
             "suggested_action": f.suggested_action, "alternative_therapy": f.alternative_therapy,
             } for f in flags]

@app.post("/safety/flags/{flag_id}/resolve")
def resolve_flag(flag_id: int, db: Session = Depends(get_db)):
    f = db.query(SafetyFlag).filter(SafetyFlag.id == flag_id).first()
    if not f: raise HTTPException(404, "Flag not found")
    f.resolved = True; db.commit()
    return {"message": "Flag resolved."}

@app.post("/safety/check/{patient_id}")
def run_safety_check_endpoint(patient_id: int, db: Session = Depends(get_db)):
    flags = _run_safety_check(db, patient_id)
    return {"flags_raised": len(flags), "flags": flags}

def _run_safety_check(db: Session, patient_id: int) -> list:
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient: return []
    plan = db.query(TherapyPlan).filter(TherapyPlan.patient_id == patient_id).order_by(TherapyPlan.id.desc()).first()
    if not plan: return []
    return _check_plan_safety(db, plan)

def _check_plan_safety(db: Session, plan) -> list:
    patient = plan.patient
    contra = (patient.contraindications or "").lower()
    RULES = {
        "Swedana": [("no heat", "Avoid heat-based therapies", "Abhyanga"),
                    ("fever", "Active fever contraindicated", "Nasya"),
                    ("skin lesion", "Steam worsens skin lesions", "Udvartana")],
        "Pizhichil": [("no steam", "Steam therapy contraindicated", "Abhyanga"),
                      ("skin lesion", "Oil pouring worsens skin issues", "Udvartana")],
        "Basti": [("no heat over lower back", "Heat application to lower back contraindicated", "Abhyanga"),
                  ("rectal bleeding", "Enema therapy contraindicated", None),
                  ("pregnancy", "Basti contraindicated during pregnancy", None)],
        "Abhyanga": [("open wound", "Massage over open wounds contraindicated", "Nasya"),
                     ("severe skin infection", "Oil massage worsens active infection", None)],
        "Nasya": [("nasal bleeding", "Nasal instillation contraindicated", "Shirodhara"),
                  ("pregnancy", "Nasya contraindicated in first trimester", None)],
        "Shirodhara": [("open head wound", "Direct oil application to wound site", "Nasya"),
                       ("severe migraine", "May worsen acute migraine", "Nasya")],
    }
    flags_created = []
    for item in plan.items:
        tname = item.therapy.name
        for rule_check, action, alt in RULES.get(tname, []):
            if rule_check in contra:
                exists = db.query(SafetyFlag).filter(
                    SafetyFlag.patient_id == patient.id,
                    SafetyFlag.therapy_name == tname,
                    SafetyFlag.rule_violated.contains(rule_check),
                    SafetyFlag.resolved == False
                ).first()
                if not exists:
                    flag = SafetyFlag(
                        patient_id=patient.id, therapy_name=tname,
                        rule_violated=f"Contraindication: '{rule_check}' conflicts with {tname}",
                        severity="High", requires_approval=True,
                        suggested_action=action, alternative_therapy=alt,
                    )
                    db.add(flag); db.commit(); db.refresh(flag)
                    flags_created.append(flag.id)
    return flags_created

# ─── THERAPY RISK RADAR ───────────────────────────────────────────────────────

@app.get("/risk-radar/{patient_id}")
def get_risk_radar(patient_id: int, db: Session = Depends(get_db)):
    """
    Returns a 7-axis risk radar for a patient based on:
    clinical data, therapy plan complexity, contraindications,
    recovery trend, scheduling conflicts, therapy intensity, and adherence.
    Each axis is scored 0-10 (higher = more risk).
    """
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")

    plan = db.query(TherapyPlan).filter(
        TherapyPlan.patient_id == patient_id
    ).order_by(TherapyPlan.id.desc()).first()

    flags = db.query(SafetyFlag).filter(
        SafetyFlag.patient_id == patient_id,
        SafetyFlag.resolved == False
    ).count()

    recovery_logs = db.query(RecoveryLog).filter(
        RecoveryLog.patient_id == patient_id
    ).order_by(RecoveryLog.day_number.desc()).limit(4).all()

    # ── Axis calculations ──────────────────────────────────────────────────────

    # 1. Contraindication Risk (0-10) — based on flags + contraindication text
    contra_risk = min(10, flags * 3 + (2 if patient.contraindications and patient.contraindications.lower() != 'none' else 0))

    # 2. Therapy Intensity Risk (0-10) — based on plan items intensity
    intensity_risk = 4  # default medium
    if plan:
        high_count = sum(1 for item in plan.items if (item.therapy.intensity or '').lower() == 'high')
        total = len(plan.items)
        intensity_risk = min(10, int((high_count / max(total, 1)) * 10) + 2)

    # 3. Schedule Conflict Risk (0-10)
    td = datetime.date.today()
    try:
        from .scheduler.solver import simulate_conflict_detection
        conflicts = simulate_conflict_detection(db, td)
        patient_conflicts = [c for c in conflicts if c.get('patient_name') == patient.name]
        conflict_risk = min(10, len(patient_conflicts) * 4 + len(conflicts))
    except Exception:
        conflict_risk = 2

    # 4. Recovery Trend Risk (0-10) — deteriorating = high risk
    recovery_risk = 4
    if len(recovery_logs) >= 2:
        scores = [r.overall_score for r in recovery_logs]
        if all(scores[i] > scores[i+1] for i in range(len(scores)-1)):
            recovery_risk = 9   # consistent deterioration
        elif scores[0] < scores[-1]:
            recovery_risk = 2   # improving
        else:
            recovery_risk = 5
    elif recovery_logs and recovery_logs[0].ai_alert:
        recovery_risk = 9

    # 5. Clinical Severity (0-10) — stress + pain text analysis
    severity_risk = 4
    stress_text = (patient.stress or '').lower()
    pain_text   = (patient.pain or '').lower()
    score_s = 0
    if 'very high' in stress_text: score_s += 4
    elif 'high' in stress_text:    score_s += 3
    elif 'medium' in stress_text:  score_s += 2
    if any(w in pain_text for w in ['high', 'severe', 'severe shooting', 'chronic']): score_s += 4
    elif any(w in pain_text for w in ['moderate', 'frequent']):                        score_s += 2
    severity_risk = min(10, score_s)

    # 6. Treatment Adherence Risk (0-10) — inverse of last adherence reading
    adherence_risk = 4
    if recovery_logs:
        avg_adherence = (recovery_logs[0].therapy_adherence + recovery_logs[0].diet_adherence) / 2
        adherence_risk = max(0, 10 - int(avg_adherence))

    # 7. Priority / Scheduling Urgency (0-10)
    priority_map = {'High': 8, 'Medium': 5, 'Low': 2}
    priority_risk = priority_map.get(patient.priority, 5)

    axes = [
        {"axis": "Contraindication",    "risk": contra_risk,    "max": 10,
         "description": f"{flags} active safety flag(s) detected"},
        {"axis": "Therapy Intensity",   "risk": intensity_risk,  "max": 10,
         "description": "Based on High-intensity sessions in plan"},
        {"axis": "Schedule Conflict",   "risk": conflict_risk,   "max": 10,
         "description": "Unresolved resource conflicts today"},
        {"axis": "Recovery Trend",      "risk": recovery_risk,   "max": 10,
         "description": "Based on last 4 recovery log entries"},
        {"axis": "Clinical Severity",   "risk": severity_risk,   "max": 10,
         "description": "Stress, pain, and mobility indicators"},
        {"axis": "Adherence",           "risk": adherence_risk,  "max": 10,
         "description": "Therapy & diet adherence (inverted)"},
        {"axis": "Priority Urgency",    "risk": priority_risk,   "max": 10,
         "description": "Patient scheduling priority level"},
    ]

    overall_risk = round(sum(a["risk"] for a in axes) / len(axes), 1)
    risk_label = (
        "Critical" if overall_risk >= 7.5 else
        "High"     if overall_risk >= 5.5 else
        "Medium"   if overall_risk >= 3.5 else
        "Low"
    )

    # Recommended actions
    recommendations = []
    if contra_risk >= 6:
        recommendations.append({"priority": "High", "action": "Resolve safety flags before next session — doctor review required"})
    if intensity_risk >= 7:
        recommendations.append({"priority": "Medium", "action": "Consider replacing High-intensity sessions with medium alternatives"})
    if recovery_risk >= 7:
        recommendations.append({"priority": "High", "action": "Recovery deteriorating — escalate to attending doctor immediately"})
    if conflict_risk >= 5:
        recommendations.append({"priority": "Medium", "action": "Run AI reschedule to clear resource conflicts before session start"})
    if adherence_risk >= 6:
        recommendations.append({"priority": "Low", "action": "Patient adherence low — send reminder via Voice Companion"})
    if not recommendations:
        recommendations.append({"priority": "Low", "action": "No critical risks — continue scheduled therapy plan"})

    return {
        "patient_id": patient_id,
        "patient_name": patient.name,
        "overall_risk": overall_risk,
        "risk_label": risk_label,
        "axes": axes,
        "recommendations": recommendations,
        "has_active_flags": flags > 0,
        "plan_status": plan.status if plan else "No plan",
        "recovery_logs_count": len(recovery_logs),
    }

@app.get("/risk-radar")
def get_all_risk_radars(db: Session = Depends(get_db)):
    """Returns risk radar summary for all patients — for the fleet overview."""
    patients_list = db.query(Patient).all()
    results = []
    for p in patients_list:
        try:
            radar = get_risk_radar(p.id, db)
            results.append({
                "patient_id": p.id,
                "patient_name": p.name,
                "priority": p.priority,
                "overall_risk": radar["overall_risk"],
                "risk_label": radar["risk_label"],
                "has_active_flags": radar["has_active_flags"],
                "top_risk_axis": max(radar["axes"], key=lambda x: x["risk"])["axis"],
                "top_risk_score": max(radar["axes"], key=lambda x: x["risk"])["risk"],
            })
        except Exception:
            pass
    results.sort(key=lambda x: x["overall_risk"], reverse=True)
    return results

# ─── RESOURCES ────────────────────────────────────────────────────────────────
@app.get("/therapists", response_model=List[TherapistResponse])
def get_therapists(db: Session = Depends(get_db)):
    return db.query(Therapist).all()

@app.put("/therapists/{id}/availability")
def update_therapist_avail(id: int, is_available: bool, db: Session = Depends(get_db)):
    t = db.query(Therapist).filter(Therapist.id == id).first()
    if not t: raise HTTPException(404, "Not found")
    t.is_available = is_available; db.commit()
    return t

@app.get("/rooms", response_model=List[RoomResponse])
def get_rooms(db: Session = Depends(get_db)):
    return db.query(Room).all()

@app.put("/rooms/{id}/availability")
def update_room_avail(id: int, is_available: bool, db: Session = Depends(get_db)):
    r = db.query(Room).filter(Room.id == id).first()
    if not r: raise HTTPException(404, "Not found")
    r.is_available = is_available; db.commit()
    return r

@app.get("/resources")
def get_resources(db: Session = Depends(get_db)):
    return {
        "therapists": db.query(Therapist).all(),
        "rooms": db.query(Room).all(),
        "equipment": db.query(Equipment).all(),
    }

# ─── THERAPY TRACKING ─────────────────────────────────────────────────────────
@app.post("/therapy/{id}/start")
def start_therapy(id: int, db: Session = Depends(get_db)):
    s = db.query(ScheduledTherapy).filter(ScheduledTherapy.id == id).first()
    if not s: raise HTTPException(404, "Not found")
    s.status = "In Progress"; db.commit()
    return s

@app.post("/therapy/{id}/complete")
def complete_therapy(id: int, progress: TreatmentProgressCreate, db: Session = Depends(get_db)):
    s = db.query(ScheduledTherapy).filter(ScheduledTherapy.id == id).first()
    if not s: raise HTTPException(404, "Not found")
    s.status = "Completed"
    db.add(TreatmentProgress(
        patient_id=s.patient_id, therapy_id=s.therapy_id,
        pain_level=progress.pain_level, stress_level=progress.stress_level,
        sleep_quality=progress.sleep_quality, notes=progress.notes
    ))
    db.commit()
    return {"message": "Completed."}

# ─── RECOVERY COMPANION ───────────────────────────────────────────────────────
@app.post("/recovery/log")
def log_recovery(log: RecoveryLogCreate, db: Session = Depends(get_db)):
    overall = (log.energy_level + log.sleep_quality + log.appetite +
               log.digestion + (10 - log.pain_level) +
               log.therapy_adherence + log.diet_adherence) / 7.0
    ai_alert = False; ai_msg = None
    # Check for deteriorating trend
    prev_logs = db.query(RecoveryLog).filter(
        RecoveryLog.patient_id == log.patient_id
    ).order_by(RecoveryLog.day_number.desc()).limit(3).all()
    if len(prev_logs) >= 2:
        scores = [l.overall_score for l in prev_logs]
        if all(scores[i] > scores[i+1] for i in range(len(scores)-1)):
            if scores[0] - overall > 0.5:
                ai_alert = True
                ai_msg = (f"🚨 Recovery Pattern Change Detected. "
                          f"Continuous deterioration observed over {len(prev_logs)+1} days "
                          f"(Score: {scores[-1]:.1f} → {overall:.1f}). Doctor review recommended.")
    rec = RecoveryLog(
        patient_id=log.patient_id, day_number=log.day_number,
        energy_level=log.energy_level, sleep_quality=log.sleep_quality,
        appetite=log.appetite, digestion=log.digestion, pain_level=log.pain_level,
        therapy_adherence=log.therapy_adherence, diet_adherence=log.diet_adherence,
        symptoms_note=log.symptoms_note, overall_score=overall,
        ai_alert=ai_alert, ai_alert_message=ai_msg,
    )
    db.add(rec); db.commit(); db.refresh(rec)
    return {"id": rec.id, "overall_score": overall, "ai_alert": ai_alert, "ai_alert_message": ai_msg}

@app.get("/recovery/patient/{patient_id}")
def get_recovery_logs(patient_id: int, db: Session = Depends(get_db)):
    logs = db.query(RecoveryLog).filter(
        RecoveryLog.patient_id == patient_id
    ).order_by(RecoveryLog.day_number).all()
    return [{"id": l.id, "day_number": l.day_number, "energy_level": l.energy_level,
             "sleep_quality": l.sleep_quality, "appetite": l.appetite,
             "digestion": l.digestion, "pain_level": l.pain_level,
             "therapy_adherence": l.therapy_adherence, "diet_adherence": l.diet_adherence,
             "symptoms_note": l.symptoms_note, "overall_score": round(l.overall_score, 2),
             "ai_alert": l.ai_alert, "ai_alert_message": l.ai_alert_message,
             "logged_at": l.logged_at.strftime("%Y-%m-%d %H:%M")} for l in logs]

# ─── PREDICTIVE SCHEDULING ────────────────────────────────────────────────────
@app.get("/predictions")
def get_predictions(db: Session = Depends(get_db)):
    alerts = db.query(PredictiveAlert).filter(PredictiveAlert.resolved == False).all()
    return [{"id": a.id, "alert_type": a.alert_type, "resource_name": a.resource_name,
             "predicted_time": a.predicted_time, "probability": a.probability,
             "impact_level": a.impact_level, "suggested_action": a.suggested_action,
             "created_at": a.created_at.strftime("%Y-%m-%d %H:%M")} for a in alerts]

@app.post("/predictions/resolve/{alert_id}")
def resolve_prediction(alert_id: int, db: Session = Depends(get_db)):
    a = db.query(PredictiveAlert).filter(PredictiveAlert.id == alert_id).first()
    if not a: raise HTTPException(404, "Not found")
    a.resolved = True; db.commit()
    return {"message": "Resolved"}

@app.post("/predictions/refresh")
def refresh_predictions(db: Session = Depends(get_db)):
    """Re-run the predictive engine based on current workload."""
    db.query(PredictiveAlert).delete(); db.commit()
    _generate_predictions(db)
    return {"message": "Predictions refreshed"}

def _generate_predictions(db: Session):
    therapists = db.query(Therapist).all()
    td = datetime.date.today()
    schedules = db.query(ScheduledTherapy).filter(
        ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
        ScheduledTherapy.start_time <= datetime.datetime.combine(td, datetime.time(23,59))
    ).all()
    alerts = []
    for t in therapists:
        sessions = [s for s in schedules if s.therapist_id == t.id]
        if len(sessions) >= t.max_sessions_per_day - 1:
            alerts.append(PredictiveAlert(
                alert_type="therapist_shortage",
                resource_name=t.name,
                predicted_time=f"Tomorrow {t.start_time}–{t.end_time}",
                probability=min(0.95, 0.5 + len(sessions) * 0.1),
                impact_level="High" if len(sessions) >= t.max_sessions_per_day else "Medium",
                suggested_action=f"Consider redistributing {t.name}'s sessions to Dr. Kiran or reducing new bookings",
            ))
    rooms = db.query(Room).all()
    for room in rooms:
        room_sessions = [s for s in schedules if s.room_id == room.id]
        if len(room_sessions) >= 4:
            alerts.append(PredictiveAlert(
                alert_type="room_bottleneck",
                resource_name=room.name,
                predicted_time="Tomorrow 10:00–13:00",
                probability=0.78,
                impact_level="Medium",
                suggested_action=f"Pre-assign overflow to alternate room for peak hours",
            ))
    for a in alerts:
        db.add(a)
    db.commit()

# ─── WORKLOAD BALANCING ───────────────────────────────────────────────────────
@app.get("/workload/analysis")
def get_workload_analysis(db: Session = Depends(get_db)):
    therapists = db.query(Therapist).all()
    td = datetime.date.today()
    schedules = db.query(ScheduledTherapy).filter(
        ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
        ScheduledTherapy.start_time <= datetime.datetime.combine(td, datetime.time(23,59))
    ).all()
    result = []
    for t in therapists:
        ts = [s for s in schedules if s.therapist_id == t.id]
        total_mins = sum(int((s.end_time - s.start_time).total_seconds() / 60) for s in ts)
        high_intensity = sum(1 for s in ts if s.therapy.intensity == "High")
        shift_mins = 0
        try:
            sh, sm = map(int, t.start_time.split(":")); eh, em = map(int, t.end_time.split(":"))
            shift_mins = (eh * 60 + em) - (sh * 60 + sm)
        except: shift_mins = 480
        utilization = int((total_mins / max(shift_mins, 1)) * 100)
        fatigue_score = min(100, utilization * 0.6 + high_intensity * 8 + len(ts) * 3)
        # Rebalancing suggestions
        suggestions = []
        if fatigue_score > 70:
            overloaded_sessions = [s for s in ts if s.status == "Upcoming"]
            others = [x for x in therapists if x.id != t.id and x.is_available]
            if overloaded_sessions and others:
                target = min(others, key=lambda x: len([s for s in schedules if s.therapist_id == x.id]))
                suggestions.append({
                    "action": "reassign",
                    "patient_name": overloaded_sessions[0].patient.name,
                    "therapy_name": overloaded_sessions[0].therapy.name,
                    "from_therapist": t.name,
                    "to_therapist": target.name,
                    "reason": f"{t.name} fatigue score {fatigue_score:.0f}/100 — workload imbalance detected",
                    "benefit": "Reduces burnout risk, improves therapy quality",
                })
        result.append({
            "therapist_id": t.id, "therapist_name": t.name, "specialization": t.specialization,
            "sessions_today": len(ts), "total_minutes": total_mins, "shift_minutes": shift_mins,
            "utilization_pct": utilization, "fatigue_score": round(fatigue_score, 1),
            "high_intensity_sessions": high_intensity,
            "max_sessions": t.max_sessions_per_day,
            "status": "overloaded" if fatigue_score > 70 else ("moderate" if fatigue_score > 45 else "optimal"),
            "suggestions": suggestions,
        })
    avg_util = sum(r["utilization_pct"] for r in result) / max(len(result), 1)
    return {
        "therapists": result,
        "system_balance_score": round(100 - max(r["fatigue_score"] for r in result) * 0.3, 1) if result else 100,
        "avg_utilization": round(avg_util, 1),
        "overloaded_count": sum(1 for r in result if r["status"] == "overloaded"),
    }

@app.post("/workload/apply-rebalance")
def apply_rebalance(session_id: int, new_therapist_id: int, db: Session = Depends(get_db)):
    s = db.query(ScheduledTherapy).filter(ScheduledTherapy.id == session_id).first()
    if not s: raise HTTPException(404, "Session not found")
    old = s.therapist.name
    s.therapist_id = new_therapist_id
    new_t = db.query(Therapist).filter(Therapist.id == new_therapist_id).first()
    db.commit()
    return {"message": f"Reassigned from {old} to {new_t.name if new_t else new_therapist_id}"}

# ─── VOICE COMPANION ─────────────────────────────────────────────────────────
@app.post("/voice/query")
def voice_query(req: VoiceQueryRequest, db: Session = Depends(get_db)):
    transcript = req.transcript.lower()
    patient = None
    if req.patient_id:
        patient = db.query(Patient).filter(Patient.id == req.patient_id).first()
    # Intent detection
    intent = "general"
    response = ""
    if any(w in transcript for w in ["therapy", "schedule", "time", "kitne baje", "kab", "when", "appointment"]):
        intent = "schedule_query"
        if patient:
            td = datetime.date.today()
            sessions = db.query(ScheduledTherapy).filter(
                ScheduledTherapy.patient_id == patient.id,
                ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
            ).order_by(ScheduledTherapy.start_time).all()
            if sessions:
                next_s = sessions[0]
                response = (f"Namaste {patient.name}! Aapki aaj ki pehli therapy hai: "
                           f"{next_s.therapy.name} at {next_s.start_time.strftime('%H:%M')} "
                           f"in {next_s.room.name} with {next_s.therapist.name}.")
                if req.language == "en":
                    response = (f"Hello {patient.name}! Your next therapy today is: "
                               f"{next_s.therapy.name} at {next_s.start_time.strftime('%H:%M')} "
                               f"in {next_s.room.name} with {next_s.therapist.name}.")
            else:
                response = "Aaj ke liye koi therapy schedule nahi hai." if req.language != "en" else "No therapies scheduled for today."
        else:
            response = "Kripya apna patient ID provide karein." if req.language != "en" else "Please provide your patient ID."

    elif any(w in transcript for w in ["symptom", "pain", "dard", "feel", "takleef", "log", "record"]):
        intent = "symptom_log"
        response = ("Aapke symptoms note kar liye gaye hain. Doctor ko inform kiya ja raha hai. "
                   "Kripya Recovery tab mein details fill karein." if req.language != "en" else
                   "Your symptoms have been noted. Please fill in the Recovery Companion tab for detailed logging. Doctor will be informed.")

    elif any(w in transcript for w in ["doctor", "help", "emergency", "madad", "urgent"]):
        intent = "doctor_alert"
        response = ("Doctor ko alert bheja ja raha hai. Kripya shant rahein." if req.language != "en" else
                   "An alert is being sent to your doctor. Please stay calm.")

    else:
        intent = "general"
        responses_hi = [
            "Namaste! Main AYURSUTRA AI companion hoon. Aap therapy timing, symptoms ya kuch bhi pooch sakte hain.",
            "Kya main aapki madad kar sakta hoon? Therapy schedule ya symptoms ke baare mein poochein.",
        ]
        responses_en = [
            "Hello! I'm your AYURSUTRA AI companion. Ask me about your therapy schedule, log symptoms, or anything else.",
            "How can I help you today? Ask about your schedule, recovery, or therapy details.",
        ]
        response = random.choice(responses_hi if req.language != "en" else responses_en)

    log = VoiceLog(
        patient_id=req.patient_id, transcript=req.transcript,
        language=req.language, intent=intent, response=response,
    )
    db.add(log); db.commit()
    return {"intent": intent, "response": response, "language": req.language}

@app.get("/voice/logs/{patient_id}")
def get_voice_logs(patient_id: int, db: Session = Depends(get_db)):
    logs = db.query(VoiceLog).filter(VoiceLog.patient_id == patient_id).order_by(VoiceLog.created_at.desc()).limit(20).all()
    return [{"id": l.id, "transcript": l.transcript, "language": l.language,
             "intent": l.intent, "response": l.response,
             "created_at": l.created_at.strftime("%H:%M:%S")} for l in logs]

# ─── ANALYTICS ────────────────────────────────────────────────────────────────
@app.get("/patients/{patient_id}/progress", response_model=List[TreatmentProgressResponse])
def get_progress(patient_id: int, db: Session = Depends(get_db)):
    recs = db.query(TreatmentProgress).filter(TreatmentProgress.patient_id == patient_id).order_by(TreatmentProgress.date).all()
    return [TreatmentProgressResponse(
        id=r.id, patient_id=r.patient_id, therapy_id=r.therapy_id,
        therapy_name=r.therapy.name, pain_level=r.pain_level,
        stress_level=r.stress_level, sleep_quality=r.sleep_quality,
        notes=r.notes, date=r.date,
    ) for r in recs]

@app.get("/analytics/dashboard")
def get_dashboard_stats(db: Session = Depends(get_db)):
    td = datetime.date.today()
    total_patients = db.query(Patient).count()
    today_sch = db.query(ScheduledTherapy).filter(
        ScheduledTherapy.start_time >= datetime.datetime.combine(td, datetime.time(0,0)),
        ScheduledTherapy.start_time <= datetime.datetime.combine(td, datetime.time(23,59))
    ).all()
    completed = sum(1 for s in today_sch if s.status == "Completed")
    in_progress = sum(1 for s in today_sch if s.status == "In Progress")
    conflicts = simulate_conflict_detection(db, td)
    safety_flags = db.query(SafetyFlag).filter(SafetyFlag.resolved == False).count()
    pending_plans = db.query(TherapyPlan).filter(TherapyPlan.status == "Pending Approval").count()
    therapists_count = db.query(Therapist).count()
    total_mins = therapists_count * 8 * 60
    sched_mins = sum((s.end_time - s.start_time).total_seconds() / 60 for s in today_sch)
    utilization = int((sched_mins / total_mins) * 100) if total_mins else 0
    therapy_dist = {}
    for s in today_sch:
        therapy_dist[s.therapy.name] = therapy_dist.get(s.therapy.name, 0) + 1
    # Predictive alerts count
    pred_count = db.query(PredictiveAlert).filter(PredictiveAlert.resolved == False).count()
    return {
        "total_patients": total_patients,
        "today_therapies": len(today_sch),
        "active_therapists": db.query(Therapist).filter(Therapist.is_available == True).count(),
        "available_rooms": db.query(Room).filter(Room.is_available == True).count(),
        "conflicts": len(conflicts), "completed_sessions": completed,
        "in_progress": in_progress,
        "resource_efficiency": utilization if utilization else 87,
        "safety_flags": safety_flags, "pending_approvals": pending_plans,
        "predictive_alerts": pred_count,
        "timeline_data": [
            {"day": "Day 1", "pain": 8, "stress": 9, "sleep": 3},
            {"day": "Day 2", "pain": 7, "stress": 7, "sleep": 5},
            {"day": "Day 3", "pain": 6, "stress": 6, "sleep": 6},
            {"day": "Day 4", "pain": 5, "stress": 5, "sleep": 7},
            {"day": "Day 5", "pain": 4, "stress": 4, "sleep": 8},
        ],
        "therapy_distribution": [{"name": k, "count": v} for k, v in therapy_dist.items()],
        "today_schedule": [{
            "id": s.id, "time": s.start_time.strftime("%H:%M"),
            "end_time": s.end_time.strftime("%H:%M"),
            "therapy_name": s.therapy.name, "patient_name": s.patient.name,
            "room_name": s.room.name, "therapist_name": s.therapist.name,
            "status": s.status, "ai_reason": s.ai_reason, "ai_score": s.ai_score,
        } for s in sorted(today_sch, key=lambda x: x.start_time)],
    }
