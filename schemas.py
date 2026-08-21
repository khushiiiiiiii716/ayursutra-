from pydantic import BaseModel
from typing import List, Optional, Any, Dict
from datetime import datetime


class TherapyBase(BaseModel):
    name: str; duration: int; required_interval: int; equipment: str
    prerequisites: Optional[str] = ""
    contraindicated_with: Optional[str] = ""
    follow_up: Optional[str] = ""
    intensity: Optional[str] = "Medium"
    description: Optional[str] = None
    benefits: Optional[str] = None

class TherapyResponse(TherapyBase):
    id: int
    class Config: from_attributes = True

class PatientBase(BaseModel):
    name: str; age: int; gender: str; contact: str
    medical_history: Optional[str] = None
    symptoms: Optional[str] = None
    current_condition: Optional[str] = None
    doctor: str = "Dr. Anjali"
    priority: str = "Medium"
    vata_pct: float = 33.3; pitta_pct: float = 33.3; kapha_pct: float = 33.3
    appetite: Optional[str] = None; digestion: Optional[str] = None
    sleep: Optional[str] = None; stress: Optional[str] = None
    energy: Optional[str] = None; pain: Optional[str] = None
    mobility: Optional[str] = None; skin_condition: Optional[str] = None
    previous_therapies: Optional[str] = None; contraindications: Optional[str] = None
    risk_level: Optional[str] = "Medium"
    ai_priority_score: Optional[int] = 50

class PatientCreate(PatientBase): pass

class PatientResponse(PatientBase):
    id: int; created_at: datetime
    class Config: from_attributes = True

class TherapistBase(BaseModel):
    name: str; specialization: str; start_time: str; end_time: str
    is_available: bool = True
    max_sessions_per_day: int = 6
    current_workload: int = 0
    skill_tags: Optional[str] = ""

class TherapistResponse(TherapistBase):
    id: int
    class Config: from_attributes = True

class RoomBase(BaseModel):
    name: str; is_available: bool = True

class RoomResponse(RoomBase):
    id: int
    class Config: from_attributes = True

class EquipmentBase(BaseModel):
    name: str; is_available: bool = True

class EquipmentResponse(EquipmentBase):
    id: int
    class Config: from_attributes = True

class TherapyPlanItemCreate(BaseModel):
    therapy_id: int; sequence_order: int

class TherapyPlanItemResponse(BaseModel):
    id: int; plan_id: int; therapy_id: int; sequence_order: int; therapy: TherapyResponse
    class Config: from_attributes = True

class TherapyPlanCreate(BaseModel):
    patient_id: int; items: List[TherapyPlanItemCreate]

class TherapyPlanResponse(BaseModel):
    id: int; patient_id: int; doctor_id: str; status: str; created_at: datetime
    items: List[TherapyPlanItemResponse]
    class Config: from_attributes = True

class ScheduledTherapyResponse(BaseModel):
    id: int; patient_id: int
    patient_name: Optional[str] = None
    therapy_id: int; therapy_name: Optional[str] = None
    therapist_id: int; therapist_name: Optional[str] = None
    room_id: int; room_name: Optional[str] = None
    equipment_id: Optional[int] = None; equipment_name: Optional[str] = None
    start_time: datetime; end_time: datetime; status: str
    notes: Optional[str] = None
    ai_reason: Optional[str] = None
    ai_score: Optional[float] = None
    class Config: from_attributes = True

class TreatmentProgressCreate(BaseModel):
    pain_level: int; stress_level: int; sleep_quality: int; notes: Optional[str] = None

class TreatmentProgressResponse(BaseModel):
    id: int; patient_id: int; therapy_id: int
    therapy_name: Optional[str] = None
    pain_level: int; stress_level: int; sleep_quality: int
    notes: Optional[str] = None; date: datetime
    class Config: from_attributes = True

class ConflictSimulationRequest(BaseModel):
    room_id: int; start_hour: int; start_minute: int; end_hour: int; end_minute: int

class WhatIfRequest(BaseModel):
    scenario: str
    therapist_id: Optional[int] = None
    room_id: Optional[int] = None
    emergency_patient_name: Optional[str] = None
    emergency_priority: Optional[str] = "High"
    emergency_symptoms: Optional[str] = None

class RecoveryLogCreate(BaseModel):
    patient_id: int; day_number: int
    energy_level: int; sleep_quality: int; appetite: int
    digestion: int; pain_level: int
    therapy_adherence: int; diet_adherence: int
    symptoms_note: Optional[str] = None

class VoiceQueryRequest(BaseModel):
    transcript: str
    language: str = "en"
    patient_id: Optional[int] = None
