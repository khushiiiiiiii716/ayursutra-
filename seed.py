from sqlalchemy.orm import Session
from datetime import datetime, date, time
from .models import (
    Patient, Therapist, Room, Equipment, Therapy,
    TherapyPlan, TherapyPlanItem, ScheduledTherapy,
    TreatmentProgress, SafetyFlag, RecoveryLog,
    PredictiveAlert, WorkloadRecord
)
from .database import engine, Base


def seed_db(db: Session):
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    # ── 1. Therapies (with knowledge-graph fields) ────────────────────────────
    therapies = [
        Therapy(name="Abhyanga", duration=60, required_interval=0,
                equipment="Massage Table", intensity="Medium",
                prerequisites="", contraindicated_with="open wound,severe skin infection",
                follow_up="Swedana",
                description="Full-body warm oil massage that nourishes tissues and calms Vata.",
                benefits="Reduces stiffness, improves circulation, relieves stress"),
        Therapy(name="Swedana", duration=30, required_interval=30,
                equipment="Steam Unit", intensity="High",
                prerequisites="Abhyanga", contraindicated_with="fever,no heat,skin lesion,hypertension",
                follow_up="Basti",
                description="Herbal steam therapy that opens channels and removes toxins.",
                benefits="Reduces pain, improves flexibility, expels ama"),
        Therapy(name="Shirodhara", duration=45, required_interval=0,
                equipment="Shirodhara Stand", intensity="Low",
                prerequisites="", contraindicated_with="open head wound,severe migraine",
                follow_up="Nasya",
                description="Continuous oil stream on the forehead for deep nervous system calming.",
                benefits="Relieves anxiety, insomnia, migraines, mental fatigue"),
        Therapy(name="Basti", duration=45, required_interval=15,
                equipment="Massage Table", intensity="High",
                prerequisites="Abhyanga,Swedana",
                contraindicated_with="no heat over lower back,rectal bleeding,pregnancy",
                follow_up="",
                description="Medicated enema — the king of Vata treatments.",
                benefits="Relieves sciatica, constipation, joint disorders"),
        Therapy(name="Nasya", duration=30, required_interval=15,
                equipment="Massage Table", intensity="Low",
                prerequisites="", contraindicated_with="nasal bleeding,pregnancy",
                follow_up="",
                description="Nasal instillation of medicated oils/powders.",
                benefits="Clears sinuses, improves clarity, treats migraines"),
        Therapy(name="Pizhichil", duration=60, required_interval=30,
                equipment="Massage Table", intensity="High",
                prerequisites="Abhyanga",
                contraindicated_with="no steam over lesions,skin lesion,hypertension",
                follow_up="Swedana",
                description="Warm oil bath — a luxurious royal therapy for deep nourishment.",
                benefits="Arthritis, paralysis, nervous weakness"),
        Therapy(name="Patra Pinda Sweda", duration=45, required_interval=15,
                equipment="Massage Table", intensity="Medium",
                prerequisites="Abhyanga", contraindicated_with="open wound",
                follow_up="",
                description="Bolus massage with herbal leaves to reduce inflammation.",
                benefits="Joint pain, muscle stiffness, neuralgia"),
        Therapy(name="Udvartana", duration=60, required_interval=0,
                equipment="Massage Table", intensity="Medium",
                prerequisites="", contraindicated_with="open wound,pregnancy",
                follow_up="Swedana",
                description="Herbal powder scrub massage that breaks down fat and toxins.",
                benefits="Weight management, improves skin texture, Kapha reduction"),
    ]
    for th in therapies:
        db.add(th)
    db.commit()

    # ── 2. Therapists ──────────────────────────────────────────────────────────
    therapists = [
        Therapist(name="Dr. Anjali", specialization="Panchakarma Expert",
                  start_time="09:00", end_time="14:00",
                  max_sessions_per_day=5, current_workload=0,
                  skill_tags="Abhyanga,Shirodhara,Pizhichil"),
        Therapist(name="Dr. Meera", specialization="Internal Medicine",
                  start_time="10:00", end_time="17:00",
                  max_sessions_per_day=6, current_workload=0,
                  skill_tags="Nasya,Basti,Shirodhara"),
        Therapist(name="Dr. Rahul", specialization="Nadi Pariksha Expert",
                  start_time="09:00", end_time="13:00",
                  max_sessions_per_day=4, current_workload=0,
                  skill_tags="Abhyanga,Basti,Patra Pinda Sweda"),
        Therapist(name="Dr. Kiran", specialization="General Therapy",
                  start_time="13:00", end_time="17:00",
                  max_sessions_per_day=5, current_workload=0,
                  skill_tags="Udvartana,Nasya,Swedana"),
    ]
    for t in therapists:
        db.add(t)
    db.commit()

    # ── 3. Rooms ───────────────────────────────────────────────────────────────
    rooms = [
        Room(name="Therapy Room 1"), Room(name="Therapy Room 2"),
        Room(name="Therapy Room 3"), Room(name="Therapy Room 4"),
    ]
    for r in rooms:
        db.add(r)
    db.commit()

    # ── 4. Equipment ───────────────────────────────────────────────────────────
    equipments = [
        Equipment(name="Massage Table"), Equipment(name="Steam Unit"),
        Equipment(name="Shirodhara Stand"), Equipment(name="Vasti Yantra"),
    ]
    for e in equipments:
        db.add(e)
    db.commit()

    # ── 5. Patients (with risk scores) ────────────────────────────────────────
    patients = [
        Patient(
            name="Raj Sharma", age=42, gender="Male", contact="+91 98765 43210",
            medical_history="Chronic lower back pain, high stress job",
            symptoms="Stiffness in joints, poor sleep quality",
            current_condition="Joint stiffness & mild Vata imbalance",
            doctor="Dr. Anjali", priority="High",
            vata_pct=45.0, pitta_pct=35.0, kapha_pct=20.0,
            appetite="Variable", digestion="Prone to gas", sleep="Interrupted",
            stress="High", energy="Low in morning", pain="Moderate stiffness",
            mobility="Normal but painful", skin_condition="Dry",
            previous_therapies="None", contraindications="None",
            risk_level="High", ai_priority_score=85,
        ),
        Patient(
            name="Priya Patel", age=35, gender="Female", contact="+91 87654 32109",
            medical_history="Acid reflux, anxiety",
            symptoms="Indigestion, severe headaches, insomnia",
            current_condition="Pitta hyperacidity & stress-induced insomnia",
            doctor="Dr. Meera", priority="Medium",
            vata_pct=30.0, pitta_pct=50.0, kapha_pct=20.0,
            appetite="Strong", digestion="Acidic", sleep="Trouble falling asleep",
            stress="Very High", energy="High but burns out", pain="Frequent headaches",
            mobility="Excellent", skin_condition="Sensitive/Acne",
            previous_therapies="Shirodhara (1 year ago)", contraindications="None",
            risk_level="Medium", ai_priority_score=68,
        ),
        Patient(
            name="Amit Kumar", age=56, gender="Male", contact="+91 76543 21098",
            medical_history="Sciatica, weight gain",
            symptoms="Severe shooting pain down left leg, sluggishness",
            current_condition="Sciatica flare-up & Kapha accumulation",
            doctor="Dr. Rahul", priority="High",
            vata_pct=50.0, pitta_pct=20.0, kapha_pct=30.0,
            appetite="Low", digestion="Slow", sleep="Heavy but unrefreshing",
            stress="Medium", energy="Lethargic", pain="High sciatic pain",
            mobility="Restricted walking", skin_condition="Oily",
            previous_therapies="Basti (2 years ago)",
            contraindications="No heat over lower back",
            risk_level="Critical", ai_priority_score=92,
        ),
        Patient(
            name="Sunita Rao", age=29, gender="Female", contact="+91 65432 10987",
            medical_history="Allergic rhinitis, depression",
            symptoms="Nasal congestion, heaviness in chest",
            current_condition="Kapha congestion & seasonal allergies",
            doctor="Dr. Kiran", priority="Low",
            vata_pct=20.0, pitta_pct=30.0, kapha_pct=50.0,
            appetite="Normal", digestion="Regular", sleep="Excessive sleep",
            stress="Medium", energy="Low", pain="None",
            mobility="Normal", skin_condition="Normal",
            previous_therapies="Nasya (6 months ago)", contraindications="None",
            risk_level="Low", ai_priority_score=38,
        ),
        Patient(
            name="Vikram Singh", age=48, gender="Male", contact="+91 99999 88888",
            medical_history="Hypertension, skin eczema",
            symptoms="Red itchy patches on arms, mild headaches",
            current_condition="Pitta eczema & stress-induced hypertension",
            doctor="Dr. Anjali", priority="Medium",
            vata_pct=25.0, pitta_pct=55.0, kapha_pct=20.0,
            appetite="Intense", digestion="Fast", sleep="Good but sweaty",
            stress="High", energy="Good", pain="Itching",
            mobility="Normal", skin_condition="Highly inflamed eczema",
            previous_therapies="Pizhichil (3 months ago)",
            contraindications="No steam over lesions",
            risk_level="High", ai_priority_score=72,
        ),
    ]
    for p in patients:
        db.add(p)
    db.commit()

    # ── 6. Therapy Plans ──────────────────────────────────────────────────────
    plan_raj = TherapyPlan(patient_id=patients[0].id, status="Approved")
    db.add(plan_raj); db.commit()
    db.add(TherapyPlanItem(plan_id=plan_raj.id, therapy_id=therapies[0].id, sequence_order=1))
    db.add(TherapyPlanItem(plan_id=plan_raj.id, therapy_id=therapies[1].id, sequence_order=2))
    db.add(TherapyPlanItem(plan_id=plan_raj.id, therapy_id=therapies[2].id, sequence_order=3))
    db.commit()

    plan_priya = TherapyPlan(patient_id=patients[1].id, status="Approved")
    db.add(plan_priya); db.commit()
    db.add(TherapyPlanItem(plan_id=plan_priya.id, therapy_id=therapies[2].id, sequence_order=1))
    db.add(TherapyPlanItem(plan_id=plan_priya.id, therapy_id=therapies[4].id, sequence_order=2))
    db.commit()

    plan_amit = TherapyPlan(patient_id=patients[2].id, status="Approved")
    db.add(plan_amit); db.commit()
    db.add(TherapyPlanItem(plan_id=plan_amit.id, therapy_id=therapies[0].id, sequence_order=1))
    db.add(TherapyPlanItem(plan_id=plan_amit.id, therapy_id=therapies[3].id, sequence_order=2))
    db.commit()

    plan_sunita = TherapyPlan(patient_id=patients[3].id, status="Pending Approval")
    db.add(plan_sunita); db.commit()
    db.add(TherapyPlanItem(plan_id=plan_sunita.id, therapy_id=therapies[7].id, sequence_order=1))
    db.add(TherapyPlanItem(plan_id=plan_sunita.id, therapy_id=therapies[4].id, sequence_order=2))
    db.commit()

    plan_vikram = TherapyPlan(patient_id=patients[4].id, status="Pending Approval")
    db.add(plan_vikram); db.commit()
    db.add(TherapyPlanItem(plan_id=plan_vikram.id, therapy_id=therapies[5].id, sequence_order=1))
    db.add(TherapyPlanItem(plan_id=plan_vikram.id, therapy_id=therapies[4].id, sequence_order=2))
    db.commit()

    # ── 7. Safety Flags ────────────────────────────────────────────────────────
    db.add(SafetyFlag(
        patient_id=patients[2].id, therapy_name="Basti",
        rule_violated="Contraindication: 'no heat over lower back' conflicts with Basti",
        severity="High", requires_approval=True,
        suggested_action="Avoid heat application to lower back area",
        alternative_therapy="Abhyanga",
    ))
    db.add(SafetyFlag(
        patient_id=patients[4].id, therapy_name="Pizhichil",
        rule_violated="Contraindication: 'no steam over lesions' conflicts with Pizhichil",
        severity="High", requires_approval=True,
        suggested_action="Steam therapy worsens active skin lesions — avoid direct steam",
        alternative_therapy="Abhyanga",
    ))
    db.commit()

    # ── 8. Treatment Progress ─────────────────────────────────────────────────
    t_date = date.today()
    progress_data = [
        (patients[0].id, therapies[0].id, 8, 9, 3, "Severe lower back pain. Sleep very disturbed."),
        (patients[0].id, therapies[1].id, 6, 7, 5, "Post Abhyanga mobility improved. Tension reducing."),
        (patients[0].id, therapies[2].id, 4, 5, 7, "Shirodhara produced deep calm. Sleep improved."),
        (patients[1].id, therapies[2].id, 7, 8, 4, "Patient anxious. Headaches frequent."),
        (patients[1].id, therapies[4].id, 5, 6, 6, "Nasya provided nasal relief. Headaches reduced."),
    ]
    for hour, (pid, tid, pain, stress, sleep, note) in enumerate(progress_data, start=9):
        db.add(TreatmentProgress(
            patient_id=pid, therapy_id=tid,
            pain_level=pain, stress_level=stress, sleep_quality=sleep, notes=note,
            date=datetime.combine(t_date, time(hour, 0)),
        ))
    db.commit()

    # ── 9. Recovery Logs (for Raj Sharma — showing improvement trend) ─────────
    recovery_data = [
        (1, 4, 3, 4, 3, 8, 7, 6, "First day — very stiff and tired"),
        (2, 5, 4, 5, 4, 7, 8, 7, "Abhyanga helped. Slight improvement."),
        (3, 6, 5, 6, 5, 6, 9, 7, "Sleep improved after Shirodhara."),
        (4, 7, 6, 7, 6, 5, 9, 8, "Much better energy. Pain reducing."),
        (5, 8, 7, 8, 7, 4, 10, 9, "Excellent recovery. Very positive."),
    ]
    for day, energy, slp, apt, dig, pain, th_adh, diet_adh, note in recovery_data:
        overall = (energy + slp + apt + dig + (10 - pain) + th_adh + diet_adh) / 7.0
        db.add(RecoveryLog(
            patient_id=patients[0].id, day_number=day,
            energy_level=energy, sleep_quality=slp, appetite=apt,
            digestion=dig, pain_level=pain,
            therapy_adherence=th_adh, diet_adherence=diet_adh,
            symptoms_note=note, overall_score=overall,
            ai_alert=False,
            logged_at=datetime.combine(t_date, time(18 + day, 0)),
        ))
    # Deteriorating trend for Priya Patel (will trigger AI alert)
    deteriorating = [
        (1, 7, 6, 7, 6, 5, 8, 7, "Feeling okay"),
        (2, 6, 5, 6, 5, 6, 7, 6, "Slight fatigue"),
        (3, 5, 4, 5, 4, 7, 6, 5, "Headaches back"),
        (4, 4, 3, 4, 3, 8, 5, 4, "Worse than before — doctor check needed"),
    ]
    for day, energy, slp, apt, dig, pain, th_adh, diet_adh, note in deteriorating:
        overall = (energy + slp + apt + dig + (10 - pain) + th_adh + diet_adh) / 7.0
        ai_alert = day == 4
        ai_msg = ("🚨 Recovery Pattern Change Detected. Continuous deterioration observed over 4 days. "
                  "Doctor review recommended.") if ai_alert else None
        db.add(RecoveryLog(
            patient_id=patients[1].id, day_number=day,
            energy_level=energy, sleep_quality=slp, appetite=apt,
            digestion=dig, pain_level=pain,
            therapy_adherence=th_adh, diet_adherence=diet_adh,
            symptoms_note=note, overall_score=overall,
            ai_alert=ai_alert, ai_alert_message=ai_msg,
            logged_at=datetime.combine(t_date, time(17 + day, 30)),
        ))
    db.commit()

    # ── 10. Predictive Alerts ─────────────────────────────────────────────────
    predictive_alerts = [
        PredictiveAlert(
            alert_type="therapist_shortage",
            resource_name="Dr. Anjali",
            predicted_time="Tomorrow 09:00–14:00",
            probability=0.87,
            impact_level="High",
            suggested_action="Dr. Anjali is approaching max capacity (5 sessions). "
                             "Pre-assign 1 session to Dr. Meera to prevent bottleneck.",
        ),
        PredictiveAlert(
            alert_type="room_bottleneck",
            resource_name="Therapy Room 1",
            predicted_time="Tomorrow 10:00–12:00",
            probability=0.73,
            impact_level="Medium",
            suggested_action="Room 1 expected peak demand 10–12 AM. "
                             "Redirect overflow to Room 3 (currently underutilized).",
        ),
        PredictiveAlert(
            alert_type="equipment_conflict",
            resource_name="Massage Table",
            predicted_time="Tomorrow 09:00–11:00",
            probability=0.65,
            impact_level="Medium",
            suggested_action="4 simultaneous Massage Table requests predicted. "
                             "Consider staggering Abhyanga sessions by 15 minutes.",
        ),
        PredictiveAlert(
            alert_type="delay_risk",
            resource_name="Dr. Rahul",
            predicted_time="Tomorrow 09:00–13:00",
            probability=0.58,
            impact_level="Low",
            suggested_action="Dr. Rahul has 4 sessions in a 4-hour window. "
                             "Schedule 15-min buffer after Basti to prevent cascading delays.",
        ),
    ]
    for a in predictive_alerts:
        db.add(a)
    db.commit()

    # ── 11. Workload Records (historical) ─────────────────────────────────────
    workload_hist = [
        (therapists[0].id, 4, 240, 2, 1, 42.0),
        (therapists[1].id, 5, 300, 1, 2, 38.0),
        (therapists[2].id, 3, 165, 1, 1, 28.0),
        (therapists[3].id, 4, 225, 0, 2, 31.0),
    ]
    today_str = t_date.strftime("%Y-%m-%d")
    for tid, sessions, mins, high_int, breaks, fatigue in workload_hist:
        db.add(WorkloadRecord(
            therapist_id=tid, date=today_str,
            sessions_count=sessions, total_minutes=mins,
            high_intensity_count=high_int, breaks_taken=breaks, fatigue_score=fatigue,
        ))
    db.commit()
