import datetime
from backend.database import SessionLocal, Base, engine
from backend.seed import seed_db
from backend.scheduler.solver import run_global_scheduler, simulate_conflict_detection, add_room_blockage, get_room_blockages, clear_room_blockages
from backend.models import Patient, TherapyPlan, ScheduledTherapy

def test_flow():
    print("Initializing Database...")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        print("Seeding database...")
        seed_db(db)
        
        # Verify patients and plans are seeded
        patient_count = db.query(Patient).count()
        plan_count = db.query(TherapyPlan).count()
        print(f"Seeded {patient_count} Patients and {plan_count} Therapy Plans.")
        assert patient_count == 5, f"Expected 5 patients, got {patient_count}"
        
        # Verify scheduler execution
        print("Generating schedule...")
        target_date = datetime.date.today()
        result = run_global_scheduler(db, target_date)
        print(f"Scheduler run result: {result}")
        
        schedule_count = db.query(ScheduledTherapy).count()
        print(f"Scheduled {schedule_count} therapies in database.")
        assert schedule_count > 0, "Expected scheduled therapies to be generated"
        
        # Verify conflict simulation
        print("Simulating conflict: blocking Room 1 (9:00 - 10:30)...")
        # 9:00 is 0 offset, 10:30 is 90 offset
        add_room_blockage(1, 0, 90)
        
        conflicts = simulate_conflict_detection(db, target_date)
        print(f"Detected {len(conflicts)} conflicts.")
        for c in conflicts:
            print(f"Conflict: Patient {c['patient_name']} on Room {c['room_name']} at {c['start_time']}")
            
        assert len(conflicts) > 0, "Expected at least one conflict since Raj Sharma's Abhyanga starts at 9:00 in Room 1"
        
        print("All backend checks passed successfully!")
    finally:
        db.close()

if __name__ == "__main__":
    test_flow()
