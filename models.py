import datetime
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
from sqlalchemy.orm import relationship
from .database import Base


class Patient(Base):
    __tablename__ = "patients"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    age = Column(Integer)
    gender = Column(String)
    contact = Column(String)
    medical_history = Column(Text, nullable=True)
    symptoms = Column(Text, nullable=True)
    current_condition = Column(Text, nullable=True)
    doctor = Column(String)
    priority = Column(String, default="Medium")
    vata_pct = Column(Float, default=33.3)
    pitta_pct = Column(Float, default=33.3)
    kapha_pct = Column(Float, default=33.3)
    appetite = Column(String, nullable=True)
    digestion = Column(String, nullable=True)
    sleep = Column(String, nullable=True)
    stress = Column(String, nullable=True)
    energy = Column(String, nullable=True)
    pain = Column(String, nullable=True)
    mobility = Column(String, nullable=True)
    skin_condition = Column(String, nullable=True)
    previous_therapies = Column(Text, nullable=True)
    contraindications = Column(Text, nullable=True)
    # Risk & AI score
    risk_level = Column(String, default="Medium")   # Low / Medium / High / Critical
    ai_priority_score = Column(Integer, default=50)  # 0-100
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    plans = relationship("TherapyPlan", back_populates="patient", cascade="all, delete-orphan")
    schedules = relationship("ScheduledTherapy", back_populates="patient", cascade="all, delete-orphan")
    progress = relationship("TreatmentProgress", back_populates="patient", cascade="all, delete-orphan")
    safety_flags = relationship("SafetyFlag", back_populates="patient", cascade="all, delete-orphan")
    recovery_logs = relationship("RecoveryLog", back_populates="patient", cascade="all, delete-orphan")


class Therapist(Base):
    __tablename__ = "therapists"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    specialization = Column(String)
    start_time = Column(String, default="09:00")
    end_time = Column(String, default="17:00")
    is_available = Column(Boolean, default=True)
    max_sessions_per_day = Column(Integer, default=6)
    current_workload = Column(Integer, default=0)   # sessions today
    skill_tags = Column(String, default="")          # comma-separated therapy names

    schedules = relationship("ScheduledTherapy", back_populates="therapist")


class Room(Base):
    __tablename__ = "rooms"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    is_available = Column(Boolean, default=True)
    schedules = relationship("ScheduledTherapy", back_populates="room")


class Equipment(Base):
    __tablename__ = "equipment"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    is_available = Column(Boolean, default=True)
    schedules = relationship("ScheduledTherapy", back_populates="equipment")


class Therapy(Base):
    __tablename__ = "therapies"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    duration = Column(Integer)
    required_interval = Column(Integer, default=0)
    equipment = Column(String)
    # Knowledge graph fields
    prerequisites = Column(String, default="")      # comma-separated therapy names
    contraindicated_with = Column(String, default="") # conditions
    follow_up = Column(String, default="")          # recommended follow-up therapy
    intensity = Column(String, default="Medium")    # Low / Medium / High
    description = Column(Text, nullable=True)
    benefits = Column(Text, nullable=True)


class TherapyPlan(Base):
    __tablename__ = "therapy_plans"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"))
    doctor_id = Column(String, default="Dr. Anjali")
    status = Column(String, default="Pending Approval")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    patient = relationship("Patient", back_populates="plans")
    items = relationship("TherapyPlanItem", back_populates="plan", cascade="all, delete-orphan")


class TherapyPlanItem(Base):
    __tablename__ = "therapy_plan_items"
    id = Column(Integer, primary_key=True, index=True)
    plan_id = Column(Integer, ForeignKey("therapy_plans.id"))
    therapy_id = Column(Integer, ForeignKey("therapies.id"))
    sequence_order = Column(Integer)
    plan = relationship("TherapyPlan", back_populates="items")
    therapy = relationship("Therapy")


class ScheduledTherapy(Base):
    __tablename__ = "scheduled_therapies"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"))
    therapy_id = Column(Integer, ForeignKey("therapies.id"))
    therapist_id = Column(Integer, ForeignKey("therapists.id"))
    room_id = Column(Integer, ForeignKey("rooms.id"))
    equipment_id = Column(Integer, ForeignKey("equipment.id"), nullable=True)
    start_time = Column(DateTime)
    end_time = Column(DateTime)
    status = Column(String, default="Upcoming")
    notes = Column(Text, nullable=True)
    # Explainable AI fields
    ai_reason = Column(Text, nullable=True)         # why this slot was chosen
    ai_score = Column(Float, default=0.0)           # slot quality score 0-100
    patient = relationship("Patient", back_populates="schedules")
    therapy = relationship("Therapy")
    therapist = relationship("Therapist", back_populates="schedules")
    room = relationship("Room", back_populates="schedules")
    equipment = relationship("Equipment", back_populates="schedules")


class TreatmentProgress(Base):
    __tablename__ = "treatment_progress"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"))
    therapy_id = Column(Integer, ForeignKey("therapies.id"))
    pain_level = Column(Integer)
    stress_level = Column(Integer)
    sleep_quality = Column(Integer)
    notes = Column(Text, nullable=True)
    date = Column(DateTime, default=datetime.datetime.utcnow)
    patient = relationship("Patient", back_populates="progress")
    therapy = relationship("Therapy")


class SafetyFlag(Base):
    __tablename__ = "safety_flags"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"))
    therapy_name = Column(String)
    rule_violated = Column(Text)
    severity = Column(String, default="High")
    requires_approval = Column(Boolean, default=True)
    resolved = Column(Boolean, default=False)
    suggested_action = Column(Text, nullable=True)
    alternative_therapy = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    patient = relationship("Patient", back_populates="safety_flags")


class RecoveryLog(Base):
    __tablename__ = "recovery_logs"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"))
    day_number = Column(Integer)
    energy_level = Column(Integer)      # 1-10
    sleep_quality = Column(Integer)     # 1-10
    appetite = Column(Integer)          # 1-10
    digestion = Column(Integer)         # 1-10
    pain_level = Column(Integer)        # 1-10 (lower = better)
    therapy_adherence = Column(Integer) # 1-10
    diet_adherence = Column(Integer)    # 1-10
    symptoms_note = Column(Text, nullable=True)
    overall_score = Column(Float, default=0.0)
    ai_alert = Column(Boolean, default=False)
    ai_alert_message = Column(Text, nullable=True)
    logged_at = Column(DateTime, default=datetime.datetime.utcnow)
    patient = relationship("Patient", back_populates="recovery_logs")


class WorkloadRecord(Base):
    __tablename__ = "workload_records"
    id = Column(Integer, primary_key=True, index=True)
    therapist_id = Column(Integer, ForeignKey("therapists.id"))
    date = Column(String)               # YYYY-MM-DD
    sessions_count = Column(Integer, default=0)
    total_minutes = Column(Integer, default=0)
    high_intensity_count = Column(Integer, default=0)
    breaks_taken = Column(Integer, default=0)
    fatigue_score = Column(Float, default=0.0)  # 0-100


class PredictiveAlert(Base):
    __tablename__ = "predictive_alerts"
    id = Column(Integer, primary_key=True, index=True)
    alert_type = Column(String)         # therapist_shortage / room_bottleneck / equipment_conflict / delay_risk
    resource_name = Column(String)
    predicted_time = Column(String)     # e.g. "Tomorrow 10:00-12:00"
    probability = Column(Float)         # 0-1
    impact_level = Column(String)       # Low / Medium / High / Critical
    suggested_action = Column(Text)
    resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class VoiceLog(Base):
    __tablename__ = "voice_logs"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=True)
    transcript = Column(Text)
    language = Column(String, default="en")
    intent = Column(String, nullable=True)  # schedule_query / symptom_log / general
    response = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
