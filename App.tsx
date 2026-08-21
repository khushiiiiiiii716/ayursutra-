import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  LayoutDashboard, Users, ClipboardCheck, Calendar, Activity,
  ShieldCheck, RefreshCw, AlertTriangle, Sparkles, Check,
  CheckCircle2, Clock, MapPin, CheckCircle, Flame, ShieldAlert,
  Award, Zap, Eye, GitBranch, TrendingDown, UserX, DoorClosed,
  Siren, Play, XCircle, BarChart2, Brain, HeartPulse, Mic,
  MicOff, Network, TrendingUp, Scale, Bell, Wifi, Database,
  ChevronRight, ArrowRight, Target, Cpu, AlertOctagon, Star
} from 'lucide-react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, BarChart, Bar, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, PieChart, Pie, Cell,
  AreaChart, Area
} from 'recharts';

const API = 'http://localhost:8000';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Patient { id:number; name:string; age:number; gender:string; contact:string; medical_history:string; symptoms:string; current_condition:string; doctor:string; priority:string; vata_pct:number; pitta_pct:number; kapha_pct:number; appetite:string; digestion:string; sleep:string; stress:string; energy:string; pain:string; mobility:string; skin_condition:string; previous_therapies:string; contraindications:string; risk_level:string; ai_priority_score:number; }
interface Therapy { id:number; name:string; duration:number; required_interval:number; equipment:string; intensity:string; description:string; benefits:string; prerequisites:string; follow_up:string; contraindicated_with:string; }
interface TherapyPlanItem { id:number; plan_id:number; therapy_id:number; sequence_order:number; therapy:Therapy; }
interface TherapyPlan { id:number; patient_id:number; doctor_id:string; status:string; items:TherapyPlanItem[]; }
interface ScheduledTherapy { id:number; patient_id:number; patient_name:string; therapy_id:number; therapy_name:string; therapist_id:number; therapist_name:string; room_id:number; room_name:string; equipment_id:number|null; equipment_name:string|null; start_time:string; end_time:string; status:string; notes:string|null; ai_reason:string|null; ai_score:number|null; }
interface Therapist { id:number; name:string; specialization:string; start_time:string; end_time:string; is_available:boolean; max_sessions_per_day:number; current_workload:number; skill_tags:string; }
interface Room { id:number; name:string; is_available:boolean; }
interface Equipment { id:number; name:string; is_available:boolean; }
interface DashboardStats { total_patients:number; today_therapies:number; active_therapists:number; available_rooms:number; conflicts:number; completed_sessions:number; in_progress:number; resource_efficiency:number; safety_flags:number; pending_approvals:number; predictive_alerts:number; timeline_data:any[]; therapy_distribution:any[]; today_schedule:any[]; }
interface SafetyFlag { id:number; patient_id:number; patient_name:string; therapy_name:string; rule_violated:string; severity:string; requires_approval:boolean; resolved:boolean; created_at:string; suggested_action:string|null; alternative_therapy:string|null; }
interface DigitalTwin { timestamp:string; rooms:any[]; therapists:any[]; live_metrics:{in_progress:number;completed:number;upcoming:number;total_today:number}; }
interface WhatIfResult { scenario:string; scenario_description:string; affected_resource:string; solutions:any[]; preview_schedule:any[]; rescheduled_patients:any[]; failed_patients:string[]; success_count:number; fail_count:number; optimization_score:number; resource_efficiency:number; impact_summary:string; }
interface RecoveryLog { id:number; day_number:number; energy_level:number; sleep_quality:number; appetite:number; digestion:number; pain_level:number; therapy_adherence:number; diet_adherence:number; symptoms_note:string; overall_score:number; ai_alert:boolean; ai_alert_message:string|null; logged_at:string; }
interface PredictiveAlert { id:number; alert_type:string; resource_name:string; predicted_time:string; probability:number; impact_level:string; suggested_action:string; created_at:string; }
interface WorkloadData { therapists:any[]; system_balance_score:number; avg_utilization:number; overloaded_count:number; }

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (s:string) => new Date(s).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
const getOff = (s:string) => { const d=new Date(s); return ((d.getHours()-9)*60+d.getMinutes())/480*100; };
const getWid = (s:string,e:string) => ((new Date(e).getTime()-new Date(s).getTime())/60000)/480*100;
const PIE_COLORS = ['#7c2d12','#c47c2b','#2d6a4f','#c0392b','#1a5276','#6c3483','#b5540e'];
const RISK_COLOR:Record<string,string> = {Critical:'#c0392b',High:'#b5540e',Medium:'#1a5276',Low:'#2d6a4f'};
const IMPACT_COLOR:Record<string,string> = {Critical:'#c0392b',High:'#b5540e',Medium:'#1a5276',Low:'#2d6a4f'};
const ALERT_ICON:Record<string,React.ReactNode> = {
  therapist_shortage:<UserX size={15}/>, room_bottleneck:<DoorClosed size={15}/>,
  equipment_conflict:<AlertOctagon size={15}/>, delay_risk:<Clock size={15}/>,
};

export default function App() {
  const [tab, setTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string|null>(null);
  const [toast, setToast] = useState<{msg:string;type:'success'|'error'|'info'}|null>(null);
  const [scheduleResult, setScheduleResult] = useState<any>(null);

  // Core data
  const [patients, setPatients] = useState<Patient[]>([]);
  const [therapies, setTherapies] = useState<Therapy[]>([]);
  const [schedules, setSchedules] = useState<ScheduledTherapy[]>([]);
  const [therapists, setTherapists] = useState<Therapist[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    total_patients:0,today_therapies:0,active_therapists:0,available_rooms:0,
    conflicts:0,completed_sessions:0,in_progress:0,resource_efficiency:87,
    safety_flags:0,pending_approvals:0,predictive_alerts:0,
    timeline_data:[],therapy_distribution:[],today_schedule:[]
  });
  const [safetyFlags, setSafetyFlags] = useState<SafetyFlag[]>([]);
  const [digitalTwin, setDigitalTwin] = useState<DigitalTwin|null>(null);
  const [conflictResp, setConflictResp] = useState<any>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [predictions, setPredictions] = useState<PredictiveAlert[]>([]);
  const [workload, setWorkload] = useState<WorkloadData|null>(null);
  const [knowledgeGraph, setKnowledgeGraph] = useState<{nodes:any[];edges:any[]}>({nodes:[],edges:[]});
  const [graphConflict, setGraphConflict] = useState<any>(null);
  const [graphPatientId, setGraphPatientId] = useState<number|null>(null);
  const [graphTherapy, setGraphTherapy] = useState('');

  // Selected patient context
  const [selPatientId, setSelPatientId] = useState<number|null>(null);
  const [selPatient, setSelPatient] = useState<Patient|null>(null);
  const [activePlan, setActivePlan] = useState<TherapyPlan|null>(null);
  const [progressRecs, setProgressRecs] = useState<any[]>([]);
  const [recoveryLogs, setRecoveryLogs] = useState<RecoveryLog[]>([]);

  // Assessment fields
  const [appetite, setAppetite] = useState('Normal');
  const [digestion, setDigestion] = useState('Good');
  const [sleep, setSleep_] = useState('Uninterrupted');
  const [stress, setStress] = useState('Low');
  const [energy, setEnergy] = useState('High');
  const [pain, setPain] = useState('None');
  const [mobility, setMobility] = useState('Normal');
  const [skin, setSkin] = useState('Normal');
  const [prevTh, setPrevTh] = useState('');
  const [contra, setContra] = useState('None');

  // New patient form
  const emptyP = {name:'',age:30,gender:'Male',contact:'',medical_history:'',symptoms:'',current_condition:'',doctor:'Dr. Anjali',priority:'Medium',vata_pct:33.3,pitta_pct:33.3,kapha_pct:33.3};
  const [newP, setNewP] = useState(emptyP);

  // Plan builder
  const [planSels, setPlanSels] = useState<number[]>([]);

  // Complete modal
  const [showModal, setShowModal] = useState(false);
  const [completingId, setCompletingId] = useState<number|null>(null);
  const [mPain, setMPain] = useState(5); const [mStress, setMStress] = useState(5);
  const [mSleep, setMSleep] = useState(5); const [mNotes, setMNotes] = useState('');

  // What-if
  const [wiScenario, setWiScenario] = useState('therapist_absent');
  const [wiTherapistId, setWiTherapistId] = useState<number|null>(null);
  const [wiRoomId, setWiRoomId] = useState<number|null>(null);
  const [wiName, setWiName] = useState('Emergency Patient');
  const [wiResult, setWiResult] = useState<WhatIfResult|null>(null);
  const [wiLoading, setWiLoading] = useState(false);
  const [wiActiveSol, setWiActiveSol] = useState(0);

  // Recovery companion
  const [rcDay, setRcDay] = useState(1);
  const [rcEnergy, setRcEnergy] = useState(7); const [rcSleep, setRcSleep] = useState(7);
  const [rcAppetite, setRcAppetite] = useState(7); const [rcDigestion, setRcDigestion] = useState(7);
  const [rcPain, setRcPain] = useState(3); const [rcTh, setRcTh] = useState(8);
  const [rcDiet, setRcDiet] = useState(7); const [rcNote, setRcNote] = useState('');
  const [rcResult, setRcResult] = useState<any>(null);

  // Voice companion
  const [voiceLang, setVoiceLang] = useState('en');
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceResponse, setVoiceResponse] = useState('');
  const [voiceIntent, setVoiceIntent] = useState('');
  const [voiceLogs, setVoiceLogs] = useState<any[]>([]);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Risk Radar state
  const [riskRadarData, setRiskRadarData]         = useState<any>(null);
  const [fleetRiskData, setFleetRiskData]         = useState<any[]>([]);
  const [riskRadarLoading, setRiskRadarLoading]   = useState(false);

  const showToast = (msg:string, type:'success'|'error'|'info'='success') => {
    setToast({msg,type}); setTimeout(()=>setToast(null),3500);
  };

  // ── Load all data ────────────────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rP,rSch,rRes,rSt,rConf,rTh,rFlags,rTwin,rPred,rWl,rKg] = await Promise.all([
        fetch(`${API}/patients`), fetch(`${API}/schedule/today`),
        fetch(`${API}/resources`), fetch(`${API}/analytics/dashboard`),
        fetch(`${API}/schedule/conflicts`), fetch(`${API}/therapies`),
        fetch(`${API}/safety/flags`), fetch(`${API}/digital-twin`),
        fetch(`${API}/predictions`), fetch(`${API}/workload/analysis`),
        fetch(`${API}/knowledge-graph`),
      ]);
      const dP=await rP.json(), dSch=await rSch.json(), dRes=await rRes.json(),
            dSt=await rSt.json(), dConf=await rConf.json(), dTh=await rTh.json(),
            dFlags=await rFlags.json(), dTwin=await rTwin.json(),
            dPred=await rPred.json(), dWl=await rWl.json(), dKg=await rKg.json();
      setPatients(dP); setSchedules(dSch);
      setTherapists(dRes.therapists||[]); setRooms(dRes.rooms||[]); setEquipment(dRes.equipment||[]);
      setStats(dSt); setTherapies(dTh); setSafetyFlags(dFlags); setDigitalTwin(dTwin);
      setPredictions(dPred); setWorkload(dWl); setKnowledgeGraph(dKg);
      // Fleet risk radar (non-blocking)
      fetch(`${API}/risk-radar`).then(r=>r.json()).then(setFleetRiskData).catch(()=>{});
      if(!wiTherapistId && dRes.therapists?.length) setWiTherapistId(dRes.therapists[0].id);
      if(!wiRoomId && dRes.rooms?.length) setWiRoomId(dRes.rooms[0].id);
      if(dConf.conflicts?.length){ setConflictResp(dConf); setHasConflict(true); }
      else { setConflictResp(null); setHasConflict(false); }
      if(!selPatientId && dP.length) setSelPatientId(dP[0].id);
      setApiError(null);
    } catch(e){ setApiError('Backend offline — run: uvicorn backend.main:app --reload --port 8000'); }
    finally { setLoading(false); }
  },[]);

  useEffect(()=>{ loadAll(); },[loadAll]);

  useEffect(()=>{
    if(!selPatientId) return;
    const p = patients.find(x=>x.id===selPatientId);
    if(!p) return;
    setSelPatient(p); setAppetite(p.appetite||'Normal'); setDigestion(p.digestion||'Good');
    setSleep_(p.sleep||'Uninterrupted'); setStress(p.stress||'Low'); setEnergy(p.energy||'High');
    setPain(p.pain||'None'); setMobility(p.mobility||'Normal'); setSkin(p.skin_condition||'Normal');
    setPrevTh(p.previous_therapies||''); setContra(p.contraindications||'None');
    fetch(`${API}/therapy-plans/patient/${p.id}`).then(r=>r.json()).then(d=>setActivePlan(d?.items?d:null)).catch(()=>setActivePlan(null));
    fetch(`${API}/patients/${p.id}/progress`).then(r=>r.json()).then(setProgressRecs).catch(()=>setProgressRecs([]));
    fetch(`${API}/recovery/patient/${p.id}`).then(r=>r.json()).then(setRecoveryLogs).catch(()=>setRecoveryLogs([]));
    if(voiceLogs.length===0) fetch(`${API}/voice/logs/${p.id}`).then(r=>r.json()).then(setVoiceLogs).catch(()=>{});
  },[selPatientId,patients]);

  // ── Actions ──────────────────────────────────────────────────────────────────
  const handleReset = async()=>{ setLoading(true); await fetch(`${API}/demo/reset`,{method:'POST'}).catch(()=>{}); setHasConflict(false); setConflictResp(null); setWiResult(null); setScheduleResult(null); await loadAll(); setLoading(false); showToast('Demo reset.','info'); };
  const handleGenerate = async()=>{
    setLoading(true);
    try{
      const r=await fetch(`${API}/schedule/generate`,{method:'POST'});
      const d=await r.json(); setScheduleResult(d); await loadAll();
      showToast(`Optimised! Score:${d.optimization_score}/100 · ${d.elapsed_seconds}s · ${d.therapies_scheduled} sessions`);
    }catch{ showToast('Failed.','error'); } finally{ setLoading(false); }
  };
  const handleSimConflict = async()=>{ setLoading(true); try{ const r=await fetch(`${API}/schedule/simulate-conflict`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room_id:1,start_hour:9,start_minute:0,end_hour:10,end_minute:30})}); const d=await r.json(); setConflictResp(d); setHasConflict(true); await loadAll(); }catch{ showToast('Failed.','error'); } finally{ setLoading(false); } };
  const handleApplyRes = async(rec:any)=>{ setLoading(true); try{ await fetch(`${API}/schedule/resolve-conflict?schedule_id=${rec.schedule_id}&new_start=${rec.new_start}&new_end=${rec.new_end}&therapist_id=${rec.therapist_id}&room_id=${rec.room_id}`,{method:'POST'}); await loadAll(); setHasConflict(false); setConflictResp(null); showToast('AI resolution applied!'); }catch{ showToast('Failed.','error'); } finally{ setLoading(false); } };
  const handleApprovePlan = async(st:string)=>{ if(!activePlan) return; await fetch(`${API}/therapy-plans/${activePlan.id}/approve?status=${st}`,{method:'POST'}); showToast(`Plan ${st}!`,st==='Approved'?'success':'info'); loadAll(); };
  const handleCreatePlan = async()=>{ if(!selPatientId||planSels.length===0){showToast('Select therapies.','error');return;} await fetch(`${API}/therapy-plans`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({patient_id:selPatientId,items:planSels.map((tid,i)=>({therapy_id:tid,sequence_order:i+1}))})}); showToast('Plan proposed.'); setPlanSels([]); loadAll(); };
  const handleSaveAssessment = async()=>{ if(!selPatient) return; await fetch(`${API}/patients/${selPatientId}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...selPatient,appetite,digestion,sleep,stress,energy,pain,mobility,skin_condition:skin,previous_therapies:prevTh,contraindications:contra})}); showToast('Assessment saved. Safety rules re-evaluated.'); loadAll(); };
  const handleCreatePatient = async(e:React.FormEvent)=>{ e.preventDefault(); const r=await fetch(`${API}/patients`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(newP)}); const d=await r.json(); setSelPatientId(d.id); setNewP(emptyP); showToast(`Patient ${d.name} registered.`); loadAll(); };
  const handleStartTherapy = async(sid:number)=>{ await fetch(`${API}/therapy/${sid}/start`,{method:'POST'}); loadAll(); };
  const handleCompleteTherapy = async()=>{ if(!completingId) return; await fetch(`${API}/therapy/${completingId}/complete`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pain_level:mPain,stress_level:mStress,sleep_quality:mSleep,notes:mNotes})}); setShowModal(false); showToast('Session completed!'); loadAll(); };
  const toggleResource = async(type:'therapist'|'room',id:number,cur:boolean)=>{ await fetch(`${API}/${type}s/${id}/availability?is_available=${!cur}`,{method:'PUT'}); loadAll(); };
  const handleResolveFlag = async(fid:number)=>{ await fetch(`${API}/safety/flags/${fid}/resolve`,{method:'POST'}); showToast('Flag resolved.'); loadAll(); };
  const handleWhatIf = async()=>{ setWiLoading(true); try{ const body:any={scenario:wiScenario}; if(wiScenario==='therapist_absent') body.therapist_id=wiTherapistId; if(wiScenario==='room_closed') body.room_id=wiRoomId; if(wiScenario==='emergency_patient'){body.emergency_patient_name=wiName;body.emergency_priority='High';} const r=await fetch(`${API}/schedule/whatif`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); const d=await r.json(); setWiResult(d); setWiActiveSol(0); }catch{ showToast('Simulation failed.','error'); } finally{ setWiLoading(false); } };
  const handleLogRecovery = async()=>{ if(!selPatientId){showToast('Select patient first.','error');return;} const r=await fetch(`${API}/recovery/log`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({patient_id:selPatientId,day_number:rcDay,energy_level:rcEnergy,sleep_quality:rcSleep,appetite:rcAppetite,digestion:rcDigestion,pain_level:rcPain,therapy_adherence:rcTh,diet_adherence:rcDiet,symptoms_note:rcNote})}); const d=await r.json(); setRcResult(d); if(d.ai_alert) showToast(d.ai_alert_message||'AI Alert!','error'); else showToast('Recovery logged!'); loadAll(); };
  const handleVoiceQuery = async()=>{ if(!voiceInput.trim()) return; const r=await fetch(`${API}/voice/query`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript:voiceInput,language:voiceLang,patient_id:selPatientId})}); const d=await r.json(); setVoiceResponse(d.response); setVoiceIntent(d.intent); setVoiceInput(''); fetch(`${API}/voice/logs/${selPatientId||1}`).then(r=>r.json()).then(setVoiceLogs).catch(()=>{}); };
  const handleResolvePrediction = async(id:number)=>{ await fetch(`${API}/predictions/resolve/${id}`,{method:'POST'}); showToast('Alert resolved.'); loadAll(); };
  const handleKgCheck = async()=>{ if(!graphPatientId||!graphTherapy){showToast('Select patient and therapy.','error');return;} const r=await fetch(`${API}/knowledge-graph/conflict-check/${graphPatientId}/${encodeURIComponent(graphTherapy)}`); const d=await r.json(); setGraphConflict(d); };

  const startVoice = () => {
    const SR = (window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if(!SR){showToast('Speech recognition not supported in this browser.','error');return;}
    const rec = new SR(); rec.lang = voiceLang==='hi'?'hi-IN':'en-US'; rec.continuous=false;
    rec.onresult=(e:any)=>{ setVoiceInput(e.results[0][0].transcript); setIsListening(false); };
    rec.onerror=()=>setIsListening(false);
    rec.onend=()=>setIsListening(false);
    recognitionRef.current=rec; rec.start(); setIsListening(true);
  };

  // ── Shared UI helpers ─────────────────────────────────────────────────────
  const riskBadge = (r:string) => <span className="risk-badge" style={{background:RISK_COLOR[r]+'22',color:RISK_COLOR[r],border:`1px solid ${RISK_COLOR[r]}44`}}>{r}</span>;
  const statusBadge = (s:string) => { const cls:Record<string,string>={'Upcoming':'badge-upcoming','In Progress':'badge-in_progress','Completed':'badge-completed','Delayed':'badge-delayed','Approved':'badge-completed','Rejected':'badge-delayed','Pending Approval':'badge-upcoming'}; return <span className={`badge ${cls[s]||'badge-upcoming'}`}>{s}</span>; };

  // ── DASHBOARD ─────────────────────────────────────────────────────────────
  const renderDashboard = () => (
    <div className="dashboard-layout">
      {/* Row 1: AI Engine Banner */}
      <div className="ai-engine-banner">
        <div className="ai-engine-left">
          <div className="ai-engine-title"><Cpu size={20}/> AI Panchakarma Optimization Engine</div>
          {scheduleResult ? (
            <div className="ai-engine-steps">
              {(scheduleResult.ai_steps||[]).slice(0,6).map((s:string,i:number)=>(
                <div key={i} className={`ai-step ${s.includes('✓')?'ok':s.includes('✗')?'fail':'processing'}`}>
                  {s.includes('✓')?<Check size={11}/>:s.includes('✗')?<XCircle size={11}/>:<ChevronRight size={11}/>} {s}
                </div>
              ))}
            </div>
          ) : (
            <div className="ai-engine-idle">
              <div className="ai-engine-idle-text">Optimizing across Patient Priority → Therapist Availability → Room → Rest Interval → Final Slot</div>
              <div className="ai-engine-constraints">
                {['Patient Priority','Therapist Shift','Room Capacity','Rest Intervals','Equipment','Safety Rules'].map(c=>(
                  <span key={c} className="ai-constraint-chip"><Check size={10}/> {c}</span>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="ai-engine-right">
          {scheduleResult ? (
            <div className="ai-engine-result">
              <div className="ai-result-score">{scheduleResult.optimization_score}<span>/100</span></div>
              <div className="ai-result-label">Optimization Score</div>
              <div className="ai-result-meta">🟢 Completed in {scheduleResult.elapsed_seconds}s</div>
              <div className="ai-result-meta">{scheduleResult.therapies_scheduled} sessions · {scheduleResult.rooms_used} rooms · {scheduleResult.therapists_used} therapists</div>
            </div>
          ) : (
            <button className="btn btn-gold" onClick={handleGenerate} disabled={loading}><RefreshCw size={14}/> Generate Schedule</button>
          )}
        </div>
      </div>

      {/* Row 2: KPI cards */}
      <div className="kpi-grid">
        {[
          {icon:<Users size={18}/>,val:stats.total_patients,label:'Total Patients',v:''},
          {icon:<Calendar size={18}/>,val:stats.today_therapies,label:"Today's Sessions",v:'gold'},
          {icon:<CheckCircle2 size={18}/>,val:stats.completed_sessions,label:'Completed',v:'success'},
          {icon:<Activity size={18}/>,val:stats.in_progress,label:'In Progress',v:'gold'},
          {icon:<AlertTriangle size={18}/>,val:stats.conflicts,label:'Conflicts',v:stats.conflicts>0?'danger':'success'},
          {icon:<ShieldAlert size={18}/>,val:stats.safety_flags,label:'Safety Flags',v:stats.safety_flags>0?'danger':'success'},
          {icon:<Bell size={18}/>,val:stats.predictive_alerts,label:'AI Predictions',v:stats.predictive_alerts>0?'gold':'success'},
          {icon:<ClipboardCheck size={18}/>,val:stats.pending_approvals,label:'Pending Approvals',v:stats.pending_approvals>0?'gold':''},
        ].map((k,i)=>(
          <div key={i} className={`kpi-card ${k.v}`}>
            <div className="kpi-icon-wrapper">{k.icon}</div>
            <div className="kpi-content"><span className="kpi-value">{k.val}</span><span className="kpi-label">{k.label}</span></div>
          </div>
        ))}
      </div>

      {/* Row 3: AI Recommendation + Safety Flags side by side */}
      <div className="two-col-grid">
        {/* AI Recommendation Card */}
        <div className="card ai-rec-card">
          <div className="card-title"><Sparkles size={16}/> AI Top Recommendation</div>
          {scheduleResult?.top_recommendation ? (
            <div>
              <div className="ai-rec-main">
                <div className="ai-rec-patient">{scheduleResult.top_recommendation.patient_name}</div>
                <div className="ai-rec-therapy">{scheduleResult.top_recommendation.therapy_name}</div>
                <div className="ai-rec-slot">
                  <Clock size={13}/> {scheduleResult.top_recommendation.start_time} – {scheduleResult.top_recommendation.end_time}
                  &nbsp;·&nbsp;<MapPin size={13}/> {scheduleResult.top_recommendation.room_name}
                  &nbsp;·&nbsp;<Users size={13}/> {scheduleResult.top_recommendation.therapist_name}
                </div>
              </div>
              <div className="ai-rec-reasons">
                <div className="ai-rec-reasons-title">Why this slot?</div>
                {(scheduleResult.top_recommendation.reasons||[]).slice(0,4).map((r:string,i:number)=>(
                  <div key={i} className="ai-rec-reason-item"><Check size={11}/> {r}</div>
                ))}
              </div>
              <div className="ai-rec-score">AI Quality Score: <strong>{Math.round(scheduleResult.top_recommendation.ai_score)}/100</strong></div>
              <div style={{display:'flex',gap:8,marginTop:10}}>
                <button className="btn btn-primary btn-small" onClick={()=>setTab('scheduler')}><CheckCircle size={12}/> View Full Schedule</button>
                <button className="btn btn-outline btn-small" onClick={()=>setTab('scheduler')}>View Reasoning</button>
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{padding:24}}>
              <Sparkles size={28}/>
              <p>Generate a schedule to see AI recommendations</p>
              <button className="btn btn-primary btn-small" style={{marginTop:8}} onClick={handleGenerate}>Generate Now</button>
            </div>
          )}
        </div>

        {/* Safety flags summary */}
        <div className="card">
          <div className="card-title"><ShieldAlert size={16}/> Active Safety Flags <span className="badge badge-high" style={{marginLeft:'auto'}}>{safetyFlags.filter(f=>!f.resolved).length} Open</span></div>
          {safetyFlags.filter(f=>!f.resolved).length===0 ? (
            <div className="empty-state" style={{padding:20}}><CheckCircle size={24} style={{color:'var(--success)'}}/><p>All clear — no safety flags</p></div>
          ) : safetyFlags.filter(f=>!f.resolved).slice(0,3).map(flag=>(
            <div key={flag.id} className="safety-flag-row">
              <div className="safety-flag-row-info">
                <strong>{flag.patient_name}</strong> — {flag.therapy_name}
                <div style={{fontSize:11,color:'var(--text-muted)',marginTop:2}}>{flag.rule_violated.slice(0,60)}...</div>
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:6,alignItems:'flex-end'}}>
                {riskBadge(flag.severity)}
                <button className="btn btn-outline btn-small" onClick={()=>{setTab('safety');}}>Review</button>
              </div>
            </div>
          ))}
          {safetyFlags.filter(f=>!f.resolved).length>3 && <button className="btn btn-outline btn-small" style={{marginTop:8}} onClick={()=>setTab('safety')}>View all {safetyFlags.filter(f=>!f.resolved).length} flags →</button>}
        </div>
      </div>

      {/* Row 4: Today's Therapy Timeline + Mini Digital Twin */}
      <div className="two-col-grid">
        {/* Timeline */}
        <div className="card">
          <div className="card-title"><Calendar size={16}/> Today's Therapy Timeline</div>
          {stats.today_schedule.length===0 ? (
            <div className="empty-state" style={{padding:20}}><Calendar size={28}/><p>No sessions scheduled yet</p><button className="btn btn-primary btn-small" style={{marginTop:8}} onClick={handleGenerate}>Generate Schedule</button></div>
          ) : (
            <div className="timeline-list">
              {stats.today_schedule.slice(0,8).map((s:any)=>(
                <div key={s.id} className={`timeline-item status-${s.status.toLowerCase().replace(' ','_')}`}>
                  <div className="timeline-time">{s.time}</div>
                  <div className="timeline-dot"/>
                  <div className="timeline-content">
                    <div className="timeline-therapy">{s.therapy_name}</div>
                    <div className="timeline-meta">{s.room_name} · {s.patient_name}</div>
                    {s.ai_score && <div className="timeline-ai-score">AI:{Math.round(s.ai_score)}</div>}
                  </div>
                  <div className="timeline-status">{statusBadge(s.status)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Mini Digital Twin */}
        <div className="card">
          <div className="card-title"><Eye size={16}/> Digital Twin — Live View <button className="btn btn-outline btn-small" style={{marginLeft:'auto'}} onClick={()=>setTab('digital-twin')}>Full View →</button></div>
          {digitalTwin ? (
            <div>
              <div className="mini-twin-metrics">
                {[
                  {label:'In Progress',val:digitalTwin.live_metrics.in_progress,color:'var(--warning)'},
                  {label:'Completed',val:digitalTwin.live_metrics.completed,color:'var(--success)'},
                  {label:'Upcoming',val:digitalTwin.live_metrics.upcoming,color:'var(--info)'},
                ].map(m=>(
                  <div key={m.label} className="mini-twin-metric">
                    <span style={{fontSize:20,fontWeight:800,color:m.color}}>{m.val}</span>
                    <span style={{fontSize:10,color:'var(--text-muted)'}}>{m.label}</span>
                  </div>
                ))}
              </div>
              <div className="mini-twin-rooms">
                {digitalTwin.rooms.map((r:any)=>(
                  <div key={r.id} className={`mini-room-card ${r.status}`}>
                    <div className="mini-room-name">{r.name}</div>
                    {r.active_therapy ? (
                      <div className="mini-room-active"><div className="mini-room-therapy">{r.active_therapy.therapy_name}</div><div className="mini-room-patient">{r.active_therapy.patient_name}</div></div>
                    ) : <div className="mini-room-idle">{r.upcoming_count>0?`${r.upcoming_count} upcoming`:'Free'}</div>}
                    <div className={`mini-room-dot ${r.status}`}/>
                  </div>
                ))}
              </div>
              <div className="mini-twin-therapists">
                {digitalTwin.therapists.map((t:any)=>(
                  <div key={t.id} className="mini-therapist-row">
                    <div className={`mini-therapist-dot ${t.status}`}/>
                    <span style={{fontSize:12,fontWeight:600}}>{t.name}</span>
                    <span style={{fontSize:11,color:'var(--text-muted)',marginLeft:'auto'}}>{t.current_therapy||'Available'}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <div className="empty-state" style={{padding:20}}><Eye size={28}/><p>Loading twin...</p></div>}
        </div>
      </div>

      {/* Row 5: Predictive Alerts + System Status */}
      <div className="two-col-grid">
        <div className="card">
          <div className="card-title"><TrendingUp size={16}/> Predictive Scheduling Alerts</div>
          {predictions.length===0 ? (
            <div className="empty-state" style={{padding:16}}><TrendingUp size={24}/><p>No active predictions</p></div>
          ) : predictions.slice(0,3).map(a=>(
            <div key={a.id} className="prediction-row">
              <div className="prediction-icon" style={{color:IMPACT_COLOR[a.impact_level]}}>{ALERT_ICON[a.alert_type]||<Bell size={15}/>}</div>
              <div className="prediction-content">
                <div className="prediction-resource">{a.resource_name} <span style={{fontSize:10,color:'var(--text-muted)'}}>{a.predicted_time}</span></div>
                <div className="prediction-action">{a.suggested_action.slice(0,70)}...</div>
              </div>
              <div className="prediction-prob" style={{color:IMPACT_COLOR[a.impact_level]}}>{Math.round(a.probability*100)}%</div>
            </div>
          ))}
          <button className="btn btn-outline btn-small" style={{marginTop:8}} onClick={()=>setTab('predictions')}>View All Predictions →</button>
        </div>

        <div className="card">
          <div className="card-title"><Wifi size={16}/> System Status</div>
          <div className="system-status-grid">
            {[
              {label:'AI Engine',status:'Online',icon:<Cpu size={14}/>},
              {label:'Database',status:'Connected',icon:<Database size={14}/>},
              {label:'Scheduler',status:'Ready',icon:<Calendar size={14}/>},
              {label:'Safety Engine',status:'Active',icon:<ShieldCheck size={14}/>},
              {label:`${stats.available_rooms} Rooms Available`,status:'Available',icon:<MapPin size={14}/>},
              {label:`${stats.active_therapists} Therapists On Duty`,status:'Active',icon:<Users size={14}/>},
            ].map(s=>(
              <div key={s.label} className="system-status-row">
                <div style={{color:'var(--primary)'}}>{s.icon}</div>
                <span>{s.label}</span>
                <span className="system-status-dot">🟢 {s.status}</span>
              </div>
            ))}
          </div>
          <div className="efficiency-bar-wrap">
            <div style={{display:'flex',justifyContent:'space-between',fontSize:12,marginBottom:4}}>
              <span>Resource Efficiency</span><strong>{stats.resource_efficiency}% vs Manual</strong>
            </div>
            <div className="efficiency-bar"><div style={{width:`${stats.resource_efficiency}%`}}/></div>
            <div style={{fontSize:11,color:'var(--text-muted)',marginTop:4}}>Manual baseline: 65% · AI system: {stats.resource_efficiency}% · +{Math.max(0,stats.resource_efficiency-65)}% improvement</div>
          </div>
        </div>
      </div>
    </div>
  );

  // ── PATIENTS (enhanced with risk score) ───────────────────────────────────
  const renderPatients = () => (
    <div>
      <div className="card">
        <div className="card-title">Patient Directory</div>
        <div className="table-container">
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>Age/Gender</th><th>Condition</th><th>Prakriti</th><th>Priority</th><th>Risk</th><th>AI Score</th><th>Action</th></tr></thead>
            <tbody>{patients.map(p=>(
              <tr key={p.id} className={selPatientId===p.id?'active-row':''}>
                <td className="text-muted">PAT-00{p.id}</td>
                <td><strong>{p.name}</strong><div style={{fontSize:11,color:'var(--text-muted)'}}>{p.doctor}</div></td>
                <td>{p.age}y / {p.gender}</td>
                <td style={{maxWidth:160,fontSize:12}}>{p.current_condition||'—'}</td>
                <td><div className="prakriti-mini"><div style={{width:`${p.vata_pct}%`,background:'#5aa1bf'}}/><div style={{width:`${p.pitta_pct}%`,background:'#d16f30'}}/><div style={{width:`${p.kapha_pct}%`,background:'#8fa646'}}/></div></td>
                <td><span className={`badge badge-${p.priority.toLowerCase()}`}>{p.priority}</span></td>
                <td>{riskBadge(p.risk_level||'Medium')}</td>
                <td>
                  <div className="ai-score-bar-wrap">
                    <div className="ai-score-bar"><div style={{width:`${p.ai_priority_score||50}%`,background:RISK_COLOR[p.risk_level||'Medium']}}/></div>
                    <span style={{fontSize:11,fontWeight:700}}>{p.ai_priority_score||50}</span>
                  </div>
                </td>
                <td><button className="btn btn-outline btn-small" onClick={()=>setSelPatientId(p.id)}>View</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
      {selPatient && (
        <div className="card">
          <div className="card-title">{selPatient.name} — Full Profile
            <div style={{display:'flex',gap:8,alignItems:'center'}}>{riskBadge(selPatient.risk_level||'Medium')}<span className="badge badge-upcoming">AI Score: {selPatient.ai_priority_score}/100</span></div>
          </div>
          <div className="profile-grid">
            <div className="profile-section">{[['Age / Gender',`${selPatient.age} yrs / ${selPatient.gender}`],['Contact',selPatient.contact],['Doctor',selPatient.doctor],['Medical History',selPatient.medical_history||'None'],['Symptoms',selPatient.symptoms||'None'],['Contraindications',selPatient.contraindications||'None']].map(([l,v])=>(
              <div key={l as string} className="profile-field"><div className="profile-label">{l}</div><div className="profile-value">{v}</div></div>
            ))}</div>
            <div className="profile-section">
              <div className="prakriti-display-full">
                <div className="prakriti-title">Prakriti Analysis</div>
                <div className="prakriti-bar"><div className="vata-bar-segment" style={{width:`${selPatient.vata_pct}%`}}>Vata {selPatient.vata_pct}%</div><div className="pitta-bar-segment" style={{width:`${selPatient.pitta_pct}%`}}>Pitta {selPatient.pitta_pct}%</div><div className="kapha-bar-segment" style={{width:`${selPatient.kapha_pct}%`}}>Kapha {selPatient.kapha_pct}%</div></div>
                <ResponsiveContainer width="100%" height={160} style={{marginTop:12}}>
                  <RadarChart data={[{s:'Vata',v:selPatient.vata_pct},{s:'Pitta',v:selPatient.pitta_pct},{s:'Kapha',v:selPatient.kapha_pct}]}>
                    <PolarGrid/><PolarAngleAxis dataKey="s"/><PolarRadiusAxis domain={[0,100]} tick={false}/>
                    <Radar dataKey="v" stroke="#0b4f42" fill="#0b4f42" fillOpacity={0.3}/>
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="card">
        <div className="card-title">Register New Patient</div>
        <form onSubmit={handleCreatePatient}>
          <div className="form-row"><div className="form-group"><label>Full Name</label><input required value={newP.name} onChange={e=>setNewP({...newP,name:e.target.value})} placeholder="e.g. Raj Sharma"/></div><div className="form-group"><label>Age</label><input type="number" required value={newP.age} onChange={e=>setNewP({...newP,age:+e.target.value})}/></div></div>
          <div className="form-row-3"><div className="form-group"><label>Gender</label><select value={newP.gender} onChange={e=>setNewP({...newP,gender:e.target.value})}><option>Male</option><option>Female</option><option>Other</option></select></div><div className="form-group"><label>Contact</label><input value={newP.contact} onChange={e=>setNewP({...newP,contact:e.target.value})} placeholder="+91"/></div><div className="form-group"><label>Priority</label><select value={newP.priority} onChange={e=>setNewP({...newP,priority:e.target.value})}><option>High</option><option>Medium</option><option>Low</option></select></div></div>
          <div className="form-group"><label>Symptoms</label><textarea value={newP.symptoms} onChange={e=>setNewP({...newP,symptoms:e.target.value})} placeholder="Describe..."/></div>
          <button type="submit" className="btn btn-primary">Save Patient Profile</button>
        </form>
      </div>
    </div>
  );

  // ── ASSESSMENTS ───────────────────────────────────────────────────────────
  const renderAssessments = () => (
    <div>
      {selPatient ? (
        <div className="card">
          <div className="card-title">Clinical Assessment — {selPatient.name}</div>
          <div className="clinical-support-alert"><ShieldAlert size={14}/> Changes trigger automated safety rule evaluation and AI risk score recalculation.</div>
          <div className="form-section-title" style={{marginTop:16}}>Prakriti (read-only)</div>
          <div className="form-row-3">{[['Vata',selPatient.vata_pct,'#5aa1bf'],['Pitta',selPatient.pitta_pct,'#d16f30'],['Kapha',selPatient.kapha_pct,'#8fa646']].map(([d,v,c])=>(<div key={d as string} className="prakriti-stat-card"><div className="prakriti-stat-label">{d}</div><div className="prakriti-stat-bar"><div style={{width:`${v}%`,background:c as string}}/></div><div className="prakriti-stat-val">{v}%</div></div>))}</div>
          <div className="form-section-title" style={{marginTop:20}}>Clinical Indicators</div>
          <div className="form-row"><div className="form-group"><label>Appetite</label><select value={appetite} onChange={e=>setAppetite(e.target.value)}><option>Variable</option><option>Strong</option><option>Low</option><option>Normal</option></select></div><div className="form-group"><label>Digestion</label><select value={digestion} onChange={e=>setDigestion(e.target.value)}><option>Slow</option><option>Acidic</option><option>Irregular</option><option>Good</option></select></div></div>
          <div className="form-row"><div className="form-group"><label>Sleep</label><select value={sleep} onChange={e=>setSleep_(e.target.value)}><option>Interrupted</option><option>Trouble falling asleep</option><option>Excessive sleep</option><option>Uninterrupted</option></select></div><div className="form-group"><label>Stress</label><select value={stress} onChange={e=>setStress(e.target.value)}><option>Very High</option><option>High</option><option>Medium</option><option>Low</option></select></div></div>
          <div className="form-row"><div className="form-group"><label>Pain / Stiffness</label><input value={pain} onChange={e=>setPain(e.target.value)}/></div><div className="form-group"><label>Mobility</label><input value={mobility} onChange={e=>setMobility(e.target.value)}/></div></div>
          <div className="form-group"><label>Contraindications <span className="label-hint">(triggers safety flags)</span></label><input value={contra} onChange={e=>setContra(e.target.value)} placeholder="e.g. no heat over lower back"/></div>
          <button className="btn btn-primary" onClick={handleSaveAssessment}>Save & Re-evaluate Safety</button>
        </div>
      ) : <div className="card empty-state"><Users size={32}/><p>Select a patient first.</p></div>}
    </div>
  );

  // ── THERAPY PLANS ─────────────────────────────────────────────────────────
  const renderPlans = () => (
    <div>
      {selPatient ? (
        <div className="card">
          <div className="card-title">AI Therapy Plan — {selPatient.name}</div>
          {activePlan ? (
            <>
              <div className="plan-status-bar"><span>Plan #{activePlan.id}</span>{statusBadge(activePlan.status)}<span style={{fontSize:12,color:'var(--text-muted)'}}>by {activePlan.doctor_id}</span></div>
              <div className="table-container" style={{marginTop:12}}>
                <table><thead><tr><th>Step</th><th>Therapy</th><th>Duration</th><th>Rest After</th><th>Intensity</th><th>Equipment</th></tr></thead>
                <tbody>{activePlan.items.map(item=>(
                  <tr key={item.id}><td><span className="step-badge">{item.sequence_order}</span></td><td><strong>{item.therapy.name}</strong></td><td><Clock size={11} style={{marginRight:4}}/>{item.therapy.duration}min</td><td>{item.therapy.required_interval>0?`${item.therapy.required_interval}min`:'—'}</td><td><span className={`badge badge-${item.therapy.intensity?.toLowerCase()==='high'?'high':item.therapy.intensity?.toLowerCase()==='low'?'low':'medium'}`}>{item.therapy.intensity||'Medium'}</span></td><td>{item.therapy.equipment}</td></tr>
                ))}</tbody></table>
              </div>
              <div className="explain-panel" style={{marginTop:16}}>
                <div className="explain-title"><Sparkles size={14}/> AI Rule-based Justification</div>
                <div className="explain-list">{['Matches patient Prakriti profile','Therapy sequence order preserved','Rest intervals identified','Safety contraindications checked','Knowledge graph prerequisites verified'].map(r=>(<div key={r} className="explain-item check"><Check size={12}/> {r}</div>))}</div>
              </div>
              {activePlan.status==='Pending Approval' && (
                <div style={{display:'flex',gap:12,marginTop:16}}>
                  <button className="btn btn-primary" onClick={()=>handleApprovePlan('Approved')}><CheckCircle size={14}/> Approve</button>
                  <button className="btn btn-danger" onClick={()=>handleApprovePlan('Rejected')}><XCircle size={14}/> Reject</button>
                </div>
              )}
            </>
          ) : (
            <div>
              <div className="clinical-support-alert"><Sparkles size={14}/> Select therapies in sequence order to build a plan.</div>
              <div className="therapy-picker-grid" style={{marginTop:12}}>
                {therapies.map(th=>{ const idx=planSels.indexOf(th.id); const sel=idx>=0; return (
                  <div key={th.id} className={`therapy-picker-card ${sel?'selected':''}`} onClick={()=>{ if(sel) setPlanSels(prev=>prev.filter(x=>x!==th.id)); else setPlanSels(prev=>[...prev,th.id]); }}>
                    {sel && <span className="step-badge-small">{idx+1}</span>}
                    <div className="therapy-picker-name">{th.name}</div>
                    <div className="therapy-picker-meta"><Clock size={10}/> {th.duration}min · {th.equipment}</div>
                    <div style={{fontSize:10,marginTop:4}}><span className={`badge badge-${th.intensity?.toLowerCase()==='high'?'high':th.intensity?.toLowerCase()==='low'?'low':'medium'}`}>{th.intensity}</span></div>
                  </div>
                );})}
              </div>
              <button className="btn btn-primary" style={{marginTop:16}} onClick={handleCreatePlan}><Flame size={14}/> Propose Plan</button>
            </div>
          )}
        </div>
      ) : <div className="card empty-state"><ClipboardCheck size={32}/><p>Select a patient first.</p></div>}
    </div>
  );

  // ── SCHEDULER (Explainable AI — enhanced) ────────────────────────────────
  const renderScheduler = () => (
    <div>
      {/* Hero CSP engine strip */}
      <div className="scheduler-hero-strip">
        <div className="shs-left">
          <div className="shs-title"><Cpu size={18}/> AI Optimization Engine — Constraint Satisfaction Problem Solver</div>
          <div className="shs-pipeline">
            {['Patient Priority','Therapist Shift','Room Availability','Rest Intervals','Equipment Check','Safety Rules','Workload Balance'].map((step,i)=>(
              <React.Fragment key={step}>
                <div className={`shs-step ${scheduleResult?'done':''}`}><Check size={10}/> {step}</div>
                {i<6&&<div className="shs-arrow">→</div>}
              </React.Fragment>
            ))}
          </div>
        </div>
        <div className="shs-right">
          <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'flex-end',marginBottom:10}}>
            <button className="btn btn-gold btn-small" onClick={handleGenerate} disabled={loading}><RefreshCw size={13}/> {loading?'Optimizing…':'Generate Optimal Schedule'}</button>
            <button className="btn btn-danger btn-small" onClick={handleSimConflict} disabled={loading}><AlertTriangle size={13}/> Simulate Conflict</button>
          </div>
          {scheduleResult&&(
            <div className="shs-result-row">
              <div className="shs-metric"><span>{scheduleResult.optimization_score}</span><label>Score /100</label></div>
              <div className="shs-metric"><span>{scheduleResult.elapsed_seconds}s</span><label>Solve Time</label></div>
              <div className="shs-metric"><span>{scheduleResult.therapies_scheduled||0}</span><label>Sessions</label></div>
              <div className="shs-metric"><span>{scheduleResult.resource_efficiency||0}%</span><label>Efficiency</label></div>
            </div>
          )}
          {!scheduleResult&&<div style={{fontSize:12,color:'rgba(255,255,255,0.5)',textAlign:'right'}}>Click Generate to run the solver →</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <div style={{display:'flex',alignItems:'center',gap:8}}><Cpu size={16}/><strong>AI Decision Trace</strong>{scheduleResult&&<span className="badge badge-completed">🟢 Optimized in {scheduleResult.elapsed_seconds}s</span>}</div>
        </div>

        {scheduleResult ? (
          <div className="ai-trace-grid">
            <div className="ai-trace-steps">
              <div className="ai-trace-header">Step-by-step solver execution log</div>
              <div className="ai-steps-list">{(scheduleResult.ai_steps||[]).map((s:string,i:number)=>(
                <div key={i} className={`ai-step-row ${s.includes('✓')?'ok':s.includes('✗')?'fail':s.trim().startsWith('Processing')?'processing':''}`}>
                  <span className="ai-step-num">{i+1}</span>
                  <span className="ai-step-text">{s}</span>
                </div>
              ))}</div>
            </div>
            <div className="ai-trace-reason">
              <div className="ai-trace-header">Top Recommendation — Why this slot?</div>
              {scheduleResult.top_recommendation&&(
                <div className="ai-rec-detail-card">
                  <div className="ai-rec-detail-patient">{scheduleResult.top_recommendation.patient_name}</div>
                  <div className="ai-rec-detail-therapy">{scheduleResult.top_recommendation.therapy_name}</div>
                  <div className="ai-rec-detail-slot"><Clock size={12}/> {scheduleResult.top_recommendation.start_time}–{scheduleResult.top_recommendation.end_time} · <MapPin size={12}/> {scheduleResult.top_recommendation.room_name} · <Users size={12}/> {scheduleResult.top_recommendation.therapist_name}</div>
                  <div className="ai-rec-detail-score">
                    <div style={{fontSize:11,color:'var(--text-muted)',marginBottom:4}}>AI Slot Quality Score</div>
                    <div style={{display:'flex',alignItems:'center',gap:8}}>
                      <div style={{flex:1,height:8,background:'var(--border)',borderRadius:4,overflow:'hidden'}}><div style={{height:'100%',width:`${scheduleResult.top_recommendation.ai_score}%`,background:'linear-gradient(90deg,var(--primary),var(--success))',borderRadius:4}}/></div>
                      <strong style={{fontSize:16,color:'var(--primary)'}}>{Math.round(scheduleResult.top_recommendation.ai_score)}/100</strong>
                    </div>
                  </div>
                  <div style={{marginTop:10}}>
                    {(scheduleResult.top_recommendation.reasons||[]).map((r:string,i:number)=>(
                      <div key={i} style={{fontSize:12,color:'var(--success)',display:'flex',alignItems:'flex-start',gap:5,marginBottom:4}}><Check size={11} style={{marginTop:2,flexShrink:0}}/>{r}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="ai-trace-empty">
            <Cpu size={36}/>
            <div>Click <strong>"Generate Optimal Schedule"</strong> above to watch the AI solver run in real time</div>
            <div style={{fontSize:12,color:'var(--text-muted)',marginTop:4}}>Decision trace, constraint checks, and slot quality scores will appear here</div>
          </div>
        )}

        {hasConflict && conflictResp && (
          <div className="resolution-panel" style={{marginTop:16}}>
            <div className="resolution-panel-header"><AlertTriangle size={16}/> Conflict Detected — Room 1 blocked 09:00–10:30</div>
            <div className="resolution-cards-container">
              <div className="resolution-side-card">
                <div className="resolution-card-title">Affected Session</div>
                {conflictResp.conflicts?.slice(0,1).map((c:any,i:number)=>(
                  <div key={i} className="resolution-details"><div>Patient: <strong>{c.patient_name}</strong></div><div>Therapy: <strong>{c.therapy_name}</strong></div><div>Time: <strong>{c.start_time}–{c.end_time}</strong></div></div>
                ))}
              </div>
              {conflictResp.ai_recommendations?.length>0 ? (
                <div className="resolution-side-card ai-recommendation">
                  <div className="resolution-card-title"><Sparkles size={11}/> AI Resolution — Workload-Balanced</div>
                  <div className="resolution-details">
                    <div>Reschedule to: <strong>{conflictResp.ai_recommendations[0].new_start}–{conflictResp.ai_recommendations[0].new_end}</strong></div>
                    <div>New Room: <strong>{conflictResp.ai_recommendations[0].room_name}</strong></div>
                    <div>Therapist: <strong>{conflictResp.ai_recommendations[0].therapist_name}</strong></div>
                    <div style={{fontSize:11,color:'var(--text-muted)',marginTop:6,fontStyle:'italic'}}>{conflictResp.ai_recommendations[0].ai_reason}</div>
                  </div>
                  <button className="btn btn-gold btn-small" style={{marginTop:10,width:'100%'}} onClick={()=>handleApplyRes(conflictResp.ai_recommendations[0])}><Check size={12}/> Apply AI Resolution</button>
                </div>
              ) : (
                <div className="resolution-side-card" style={{borderColor:'var(--danger)'}}><div className="resolution-card-title">No Feasible Resolution</div><p style={{fontSize:12}}>No free slot found. Add therapist coverage or extend room hours.</p></div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Gantt Timeline — separate card */}
      <div className="card">
        <div className="card-title"><Calendar size={16}/> Today's Optimised Schedule — Gantt View
          <div style={{display:'flex',gap:8,fontSize:12}}>
            <span className="gantt-legend completed">Completed</span>
            <span className="gantt-legend in_progress">In Progress</span>
            <span className="gantt-legend upcoming">Scheduled</span>
            <span className="gantt-legend conflicted">Conflict</span>
          </div>
        </div>
        <div className="scheduler-grid">
          <div className="scheduler-resource-column">
            <div className="scheduler-resource-header">Room</div>
            {rooms.map(r=>(
              <div className="scheduler-resource-row" key={r.id}>
                <span className="scheduler-resource-name">{r.name}</span>
                <span className={`scheduler-resource-subtext ${r.is_available?'avail':'locked'}`}>{r.is_available?'● Free':'● Locked'}</span>
              </div>
            ))}
          </div>
          <div className="scheduler-timeline-column">
            <div className="scheduler-time-header">{['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00'].map(t=><div key={t} className="scheduler-time-slot">{t}</div>)}</div>
            <div className="scheduler-events-grid">
              {rooms.map(room=>(
                <div className="scheduler-events-row" key={room.id}>
                  {schedules.filter(s=>s.room_id===room.id).map(ev=>{
                    const off=getOff(ev.start_time), wid=getWid(ev.start_time,ev.end_time);
                    const isConf=hasConflict&&ev.room_id===1&&new Date(ev.start_time).getHours()<11;
                    return (
                      <div key={ev.id} className={`scheduler-event-card ${ev.status.toLowerCase().replace(' ','_')} ${isConf?'conflicted':''}`} style={{left:`${off}%`,width:`${Math.max(wid,5)}%`}} title={ev.ai_reason||''}>
                        <span className="scheduler-event-title">{ev.therapy_name}</span>
                        <span className="scheduler-event-desc">{ev.patient_name} · {ev.therapist_name}</span>
                        <span className="scheduler-event-time">{fmt(ev.start_time)}–{fmt(ev.end_time)}{ev.ai_score?` ·${Math.round(ev.ai_score)}`:''}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Constraint satisfaction proof */}
        <div className="explain-panel" style={{marginTop:18}}>
          <div className="explain-title"><ShieldCheck size={15}/> Constraint Satisfaction Proof — Why is this schedule optimal?</div>
          <div className="explain-list">{[
            'High-priority patients scheduled first (heuristic CSP ordering)',
            'Therapist workload balanced — least-loaded assigned first',
            'No room double-booking across any 15-min time slot',
            'Therapy sequence order preserved (knowledge graph prerequisites)',
            'Post-therapy rest intervals strictly respected',
            'Equipment availability confirmed per assignment',
            'Safety contraindications cross-checked before each slot',
          ].map(r=>(<div key={r} className="explain-item check"><Check size={12}/> {r}</div>))}</div>
        </div>
      </div>
    </div>
  );

  // ── TRACKING ──────────────────────────────────────────────────────────────
  const renderTracking = () => (
    <div className="card">
      <div className="card-title">Therapist Live Worklist</div>
      {schedules.length===0 ? <div className="empty-state"><Calendar size={32}/><p>Generate a schedule first.</p></div> : (
        <div className="table-container">
          <table><thead><tr><th>Time</th><th>Patient</th><th>Therapy</th><th>Room</th><th>Therapist</th><th>Status</th><th>AI Score</th><th>Action</th></tr></thead>
          <tbody>{schedules.map(s=>(
            <tr key={s.id}>
              <td><Clock size={11} style={{marginRight:4}}/>{fmt(s.start_time)}–{fmt(s.end_time)}</td>
              <td><strong>{s.patient_name}</strong></td><td>{s.therapy_name}</td>
              <td>{s.room_name}</td><td>{s.therapist_name}</td>
              <td>{statusBadge(s.status)}</td>
              <td>{s.ai_score?<div className="ai-mini-score"><div style={{width:`${s.ai_score}%`}}/><span>{Math.round(s.ai_score)}</span></div>:'—'}</td>
              <td>
                {s.status==='Upcoming'&&<button className="btn btn-primary btn-small" onClick={()=>handleStartTherapy(s.id)}><Play size={11}/> Start</button>}
                {s.status==='In Progress'&&<button className="btn btn-gold btn-small" onClick={()=>{setCompletingId(s.id);setShowModal(true);}}><CheckCircle size={11}/> Complete</button>}
                {s.status==='Completed'&&<span style={{color:'var(--success)',fontSize:11,fontWeight:700}}>✓ Done</span>}
              </td>
            </tr>
          ))}</tbody></table>
        </div>
      )}
    </div>
  );

  // ── DIGITAL TWIN ─────────────────────────────────────────────────────────
  const renderDigitalTwin = () => {
    if(!digitalTwin) return <div className="card empty-state"><Eye size={32}/><p>Loading...</p></div>;
    const {rooms:tRooms,therapists:tTh,live_metrics:lm,timestamp} = digitalTwin;
    const SC:Record<string,string> = {active:'#c4821a',available:'#1070a8',blocked:'#c94a4a',busy:'#c4821a',off_duty:'#6e7e7c'};
    const SL:Record<string,string> = {active:'In Use',available:'Available',blocked:'Blocked',busy:'Busy',off_duty:'Off Duty'};
    return (
      <div>
        {/* NADI launch banner */}
        <div className="nadi-launch-banner">
          <div className="nadi-launch-left">
            <div className="nadi-launch-title">
              <span className="nadi-launch-orb"/>
              NADI — Panchakarma Digital Twin (Full View)
            </div>
            <div className="nadi-launch-desc">
              Immersive dark-theme view · Animated therapy journey river · Live workload bars · Contraindication knowledge graph · What-If simulation with 3 solutions
            </div>
          </div>
          <button className="nadi-launch-btn" onClick={()=>{ window.location.hash='#/nadi'; }}>
            ◎ Open NADI Twin →
          </button>
        </div>
        <div className="twin-header-bar"><div className="twin-title"><Eye size={18}/> Digital Twin — Live Facility View</div><div className="twin-timestamp">Updated: {timestamp}</div><button className="btn btn-outline btn-small" onClick={loadAll}><RefreshCw size={12}/> Refresh</button></div>
        <div className="twin-metrics-row">
          {[{label:'In Progress',val:lm.in_progress,c:'#c4821a'},{label:'Completed',val:lm.completed,c:'#2b8c56'},{label:'Upcoming',val:lm.upcoming,c:'#1070a8'},{label:'Total Today',val:lm.total_today,c:'#0b4f42'}].map(m=>(
            <div key={m.label} className="twin-metric-card"><span className="twin-metric-val" style={{color:m.c}}>{m.val}</span><span className="twin-metric-label">{m.label}</span></div>
          ))}
        </div>
        <div className="twin-section-title">Therapy Rooms</div>
        <div className="twin-rooms-grid">
          {tRooms.map((r:any)=>(
            <div key={r.id} className={`twin-room-card ${r.status}`}>
              <div className="twin-room-header"><div className="twin-room-name">{r.name}</div><div className="twin-room-status" style={{color:SC[r.status]}}><span className="twin-pulse" style={{background:SC[r.status]}}/>{SL[r.status]||r.status}</div></div>
              {r.active_therapy?(<div className="twin-room-active"><div className="twin-therapy-name">{r.active_therapy.therapy_name}</div><div className="twin-therapy-meta">{r.active_therapy.patient_name} · {r.active_therapy.therapist_name}</div><div className="twin-therapy-time">{r.active_therapy.start_time}–{r.active_therapy.end_time}</div><div className="twin-session-progress"><div className="twin-session-bar" style={{width:'45%'}}/></div></div>):(<div className="twin-room-idle">{r.upcoming_count>0?`${r.upcoming_count} session${r.upcoming_count>1?'s':''} upcoming`:'No sessions'}</div>)}
              <div className="twin-room-footer">Today: {r.today_total} sessions</div>
            </div>
          ))}
        </div>
        <div className="twin-section-title">Therapist Status Board</div>
        <div className="twin-therapist-grid">
          {tTh.map((t:any)=>(
            <div key={t.id} className={`twin-therapist-card ${t.status}`}>
              <div className="twin-therapist-avatar">{t.name.split(' ').map((w:string)=>w[0]).join('').slice(0,2)}</div>
              <div className="twin-therapist-info">
                <div className="twin-therapist-name">{t.name}</div>
                <div className="twin-therapist-spec">{t.specialization}</div>
                <div className="twin-therapist-shift"><Clock size={10}/> {t.shift}</div>
                {t.current_patient&&<div className="twin-therapist-current"><span className="twin-busy-dot"/>With {t.current_patient} — {t.current_therapy}</div>}
                {t.workload_pct!==undefined&&<div style={{marginTop:4}}><div style={{fontSize:10,color:'var(--text-muted)',marginBottom:2}}>Workload: {t.workload_pct}%</div><div style={{height:4,background:'var(--border)',borderRadius:2}}><div style={{height:'100%',width:`${t.workload_pct}%`,background:t.workload_pct>80?'var(--danger)':t.workload_pct>50?'var(--warning)':'var(--success)',borderRadius:2}}/></div></div>}
              </div>
              <div className="twin-therapist-stats"><div className="twin-stat">{t.completed_today}<span>Done</span></div><div className="twin-stat">{t.total_today}<span>Total</span></div><div className="twin-status-pill" style={{background:SC[t.status]+'22',color:SC[t.status],border:`1px solid ${SC[t.status]}`}}>{SL[t.status]||t.status}</div></div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── WHAT-IF (3 solutions) ─────────────────────────────────────────────────
  const renderWhatIf = () => (
    <div>
      <div className="card">
        <div className="card-title"><GitBranch size={16}/> What-If Scenario Simulator</div>
        <p style={{fontSize:13,color:'var(--text-muted)',marginBottom:18}}>Test disruptions safely. AI generates 3 alternative schedule solutions with impact scores. No live data is modified.</p>
        <div className="whatif-scenario-selector">
          {[{key:'therapist_absent',icon:<UserX size={18}/>,label:'Therapist Absent',desc:'Full-day absence'},{key:'room_closed',icon:<DoorClosed size={18}/>,label:'Room Closed',desc:'Room unavailable all day'},{key:'emergency_patient',icon:<Siren size={18}/>,label:'Emergency Patient',desc:'High-priority walk-in'}].map(s=>(
            <div key={s.key} className={`whatif-scenario-card ${wiScenario===s.key?'selected':''}`} onClick={()=>setWiScenario(s.key)}>
              <div className="whatif-scenario-icon">{s.icon}</div><div className="whatif-scenario-label">{s.label}</div><div className="whatif-scenario-desc">{s.desc}</div>
            </div>
          ))}
        </div>
        <div className="whatif-params">
          {wiScenario==='therapist_absent'&&<div className="form-group"><label>Select Therapist</label><select value={wiTherapistId||''} onChange={e=>setWiTherapistId(+e.target.value)}>{therapists.map(t=><option key={t.id} value={t.id}>{t.name} — {t.specialization}</option>)}</select></div>}
          {wiScenario==='room_closed'&&<div className="form-group"><label>Select Room</label><select value={wiRoomId||''} onChange={e=>setWiRoomId(+e.target.value)}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></div>}
          {wiScenario==='emergency_patient'&&<div className="form-group"><label>Patient Name</label><input value={wiName} onChange={e=>setWiName(e.target.value)}/></div>}
        </div>
        <button className="btn btn-primary" onClick={handleWhatIf} disabled={wiLoading}>{wiLoading?<><RefreshCw size={13} className="spin"/> Running...</>:<><Zap size={13}/> Run What-If Simulation</>}</button>
      </div>

      {wiResult&&(
        <div className="card">
          <div className="whatif-result-header">
            <div className="whatif-result-title">{wiResult.scenario_description}</div>
            <div className="whatif-result-badges"><span className="badge badge-upcoming">Preview Only</span></div>
          </div>
          {/* Solution tabs */}
          <div className="solution-tabs">
            {(wiResult.solutions||[]).map((sol:any,i:number)=>(
              <div key={i} className={`solution-tab ${wiActiveSol===i?'active':''}`} onClick={()=>setWiActiveSol(i)}>
                <div className="solution-tab-label">{sol.solution_label}</div>
                <div className="solution-tab-score">{sol.optimization_score}/100</div>
              </div>
            ))}
          </div>
          {wiResult.solutions&&wiResult.solutions[wiActiveSol]&&(()=>{
            const sol=wiResult.solutions[wiActiveSol];
            return (
              <div className="solution-content">
                <div className="solution-desc-bar"><ArrowRight size={13}/> {sol.solution_desc}</div>
                <div className="whatif-impact-row">
                  <div className="whatif-impact-card"><span className="whatif-impact-val success">{sol.success_count}</span><span className="whatif-impact-label">Schedulable</span></div>
                  <div className="whatif-impact-card"><span className="whatif-impact-val danger">{sol.fail_count}</span><span className="whatif-impact-label">Cannot Accommodate</span></div>
                  <div className="whatif-impact-card"><span className="whatif-impact-val warning">{sol.rescheduled_patients?.length||0}</span><span className="whatif-impact-label">Rescheduled</span></div>
                  <div className="whatif-impact-card"><span className="whatif-impact-val">{sol.resource_efficiency}%</span><span className="whatif-impact-label">Efficiency</span></div>
                </div>
                {sol.rescheduled_patients?.length>0&&(
                  <div style={{marginBottom:16}}>
                    <div className="form-section-title"><AlertTriangle size={12}/> Rescheduled Patients</div>
                    <div className="table-container"><table><thead><tr><th>Patient</th><th>Therapy</th><th>Original</th><th>New Time</th><th>New Room</th><th>New Therapist</th></tr></thead>
                    <tbody>{sol.rescheduled_patients.map((r:any,i:number)=>(
                      <tr key={i}><td><strong>{r.patient_name}</strong></td><td>{r.therapy_name}</td><td><s style={{color:'var(--danger)'}}>{r.original_time}</s></td><td><strong style={{color:'var(--success)'}}>{r.new_time}</strong></td><td>{r.new_room}</td><td>{r.new_therapist}</td></tr>
                    ))}</tbody></table></div>
                  </div>
                )}
                {sol.failed_patients?.length>0&&<div className="whatif-fail-section"><AlertTriangle size={13}/> Cannot accommodate: <strong>{sol.failed_patients.join(', ')}</strong></div>}
                <div className="form-section-title">Preview Schedule</div>
                <div className="table-container"><table><thead><tr><th>Patient</th><th>Therapy</th><th>Start</th><th>End</th><th>Room</th><th>Therapist</th></tr></thead>
                <tbody>{sol.preview_schedule.map((s:any,i:number)=>(
                  <tr key={i} className={s.is_emergency?'emergency-row':''}><td><strong>{s.patient_name}</strong>{s.is_emergency&&<span className="emergency-tag">EMERGENCY</span>}</td><td>{s.therapy_name}</td><td>{s.start_time}</td><td>{s.end_time}</td><td>{s.room_name}</td><td>{s.therapist_name}</td></tr>
                ))}</tbody></table></div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );

  // ── SAFETY ────────────────────────────────────────────────────────────────
  const renderSafety = () => (
    <div>
      <div className="card">
        <div className="card-title"><ShieldAlert size={16}/> Safety Guardrails — Contraindication Engine</div>
        {safetyFlags.filter(f=>!f.resolved).length===0 ? (
          <div className="safety-all-clear"><CheckCircle size={36} style={{color:'var(--success)'}}/><div>All Clear — No active safety flags</div></div>
        ) : (
          <div className="safety-flags-list">
            {safetyFlags.filter(f=>!f.resolved).map(flag=>(
              <div key={flag.id} className={`safety-flag-card severity-${flag.severity.toLowerCase()}`}>
                <div className="safety-flag-header">
                  <div className="safety-flag-patient"><ShieldAlert size={15}/><strong>{flag.patient_name}</strong><span className={`badge badge-${flag.severity==='High'?'high':'medium'}`}>{flag.severity} Risk</span></div>
                  <div className="safety-flag-time">{flag.created_at}</div>
                </div>
                <div className="safety-flag-therapy">Therapy: <strong>{flag.therapy_name}</strong></div>
                <div className="safety-flag-rule">{flag.rule_violated}</div>
                {flag.suggested_action&&<div className="safety-suggested-action"><Target size={12}/> Suggested: {flag.suggested_action}</div>}
                {flag.alternative_therapy&&<div className="safety-alternative"><Sparkles size={12}/> Alternative therapy: <strong>{flag.alternative_therapy}</strong></div>}
                <div className="safety-flag-footer">
                  <span className="safety-approval-required"><Clock size={11}/> Doctor approval required</span>
                  <button className="btn btn-primary btn-small" onClick={()=>handleResolveFlag(flag.id)}><CheckCircle size={11}/> Mark Reviewed & Allow</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card">
        <div className="card-title">Contraindication Rule Reference</div>
        <div className="contraindication-table">
          {[{t:'Swedana',r:['No heat','Fever active','Hypertension','Skin lesions']},{t:'Pizhichil',r:['No steam over lesions','Hypertension']},{t:'Basti',r:['No heat over lower back','Rectal bleeding','Pregnancy']},{t:'Abhyanga',r:['Open wound','Severe skin infection']},{t:'Nasya',r:['Nasal bleeding','Pregnancy']},{t:'Shirodhara',r:['Open head wound','Severe migraine']}].map(row=>(
            <div key={row.t} className="contraindication-row">
              <div className="contraindication-therapy">{row.t}</div>
              <div className="contraindication-rules">{row.r.map(r=><span key={r} className="contraindication-tag">{r}</span>)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ── KNOWLEDGE GRAPH ───────────────────────────────────────────────────────
  const renderKnowledgeGraph = () => (
    <div>
      <div className="card">
        <div className="card-title"><Network size={16}/> Ayurvedic Therapy Knowledge Graph</div>
        <p style={{fontSize:13,color:'var(--text-muted)',marginBottom:16}}>Visual representation of therapy prerequisites, follow-ups, and contraindication relationships.</p>
        <div className="kg-nodes-grid">
          {knowledgeGraph.nodes.map(node=>(
            <div key={node.id} className={`kg-node intensity-${(node.intensity||'medium').toLowerCase()}`}>
              <div className="kg-node-name">{node.name}</div>
              <div className="kg-node-meta"><Clock size={10}/> {node.duration}min · <span className={`badge badge-${node.intensity?.toLowerCase()==='high'?'high':node.intensity?.toLowerCase()==='low'?'low':'medium'}`} style={{fontSize:9}}>{node.intensity}</span></div>
              {node.prerequisites&&<div className="kg-node-prereq"><ArrowRight size={10}/> Needs: {node.prerequisites}</div>}
              {node.follow_up&&<div className="kg-node-followup"><ChevronRight size={10}/> Follow-up: {node.follow_up}</div>}
              {node.benefits&&<div className="kg-node-benefits">✦ {node.benefits.slice(0,50)}{node.benefits.length>50?'...':''}</div>}
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-title"><Brain size={16}/> Explainable Contraindication Engine — Conflict Check</div>
        <div className="form-row">
          <div className="form-group"><label>Select Patient</label><select value={graphPatientId||''} onChange={e=>setGraphPatientId(+e.target.value)}><option value="">-- Choose --</option>{patients.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="form-group"><label>Select Therapy</label><select value={graphTherapy} onChange={e=>setGraphTherapy(e.target.value)}><option value="">-- Choose --</option>{therapies.map(t=><option key={t.id} value={t.name}>{t.name}</option>)}</select></div>
        </div>
        <button className="btn btn-primary" onClick={handleKgCheck}><Brain size={13}/> Check Compatibility</button>
        {graphConflict&&(
          <div className="kg-result" style={{marginTop:16}}>
            <div className={`kg-result-header ${graphConflict.is_safe?'safe':'unsafe'}`}>
              {graphConflict.is_safe?<><CheckCircle size={16}/> {graphConflict.explanation}</>:<><AlertTriangle size={16}/> {graphConflict.explanation}</>}
            </div>
            {graphConflict.conflicts.map((c:any,i:number)=>(
              <div key={i} className="kg-conflict-item">
                <div className="kg-conflict-rule"><ShieldAlert size={12}/> {c.rule_violated}</div>
                <div className="kg-conflict-impact"><AlertTriangle size={11}/> Impact: {c.impact}</div>
              </div>
            ))}
            {graphConflict.warnings.map((w:any,i:number)=>(
              <div key={i} className="kg-warning-item"><Clock size={11}/> {w.message} — {w.recommended_action}</div>
            ))}
            {graphConflict.alternatives.map((a:any,i:number)=>(
              <div key={i} className="kg-alternative-item"><Sparkles size={11}/> Alternative: <strong>{a.therapy_name}</strong> — {a.reason}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  // ── RECOVERY COMPANION ────────────────────────────────────────────────────
  const renderRecovery = () => {
    const chartData = recoveryLogs.map(l=>({day:`Day ${l.day_number}`,score:l.overall_score,energy:l.energy_level,pain:l.pain_level,sleep:l.sleep_quality}));
    return (
      <div>
        <div className="card">
          <div className="card-title"><HeartPulse size={16}/> AI Recovery Companion {selPatient&&<span style={{fontSize:14,fontWeight:400,color:'var(--text-muted)'}}>— {selPatient.name}</span>}</div>
          {selPatient ? (
            <>
              {recoveryLogs.some(l=>l.ai_alert)&&(
                <div className="recovery-alert-banner">
                  <AlertOctagon size={18}/>
                  <div>
                    <strong>🚨 Recovery Pattern Change Detected</strong>
                    <div style={{fontSize:12,marginTop:4}}>{recoveryLogs.find(l=>l.ai_alert)?.ai_alert_message}</div>
                  </div>
                </div>
              )}
              <div className="recovery-log-form">
                <div className="form-section-title">Log Today's Recovery</div>
                <div className="recovery-sliders">
                  {([
                    ['Energy Level',rcEnergy,setRcEnergy,'↑ Higher = Better','var(--success)'],
                    ['Sleep Quality',rcSleep,setRcSleep,'↑ Higher = Better','var(--info)'],
                    ['Appetite',rcAppetite,setRcAppetite,'↑ Higher = Better','var(--gold)'],
                    ['Digestion',rcDigestion,setRcDigestion,'↑ Higher = Better','var(--success)'],
                    ['Pain Level',rcPain,setRcPain,'↓ Lower = Better','var(--danger)'],
                    ['Therapy Adherence',rcTh,setRcTh,'↑ Higher = Better','var(--primary)'],
                    ['Diet Adherence',rcDiet,setRcDiet,'↑ Higher = Better','var(--primary)'],
                  ] as [string,number,(v:number)=>void,string,string][]).map(([label,val,setter,hint,color])=>(
                    <div key={label} className="recovery-slider-row">
                      <div className="recovery-slider-label"><span>{label}</span><span style={{fontSize:10,color:'var(--text-muted)'}}>{hint}</span></div>
                      <input type="range" min={1} max={10} value={val} onChange={e=>setter(+e.target.value)}/>
                      <span className="recovery-slider-val" style={{color}}>{val}/10</span>
                    </div>
                  ))}
                </div>
                <div className="form-row" style={{marginTop:12}}>
                  <div className="form-group"><label>Day Number</label><input type="number" min={1} value={rcDay} onChange={e=>setRcDay(+e.target.value)}/></div>
                  <div className="form-group"><label>Symptoms Note</label><input value={rcNote} onChange={e=>setRcNote(e.target.value)} placeholder="Any symptoms today..."/></div>
                </div>
                <button className="btn btn-primary" onClick={handleLogRecovery}><HeartPulse size={13}/> Log Recovery Entry</button>
                {rcResult&&<div className={`recovery-log-result ${rcResult.ai_alert?'alert':'success'}`}>{rcResult.ai_alert?`🚨 ${rcResult.ai_alert_message}`:`✓ Logged! Overall score: ${rcResult.overall_score?.toFixed(1)}/10`}</div>}
              </div>
              {chartData.length>0&&(
                <div style={{marginTop:24}}>
                  <div className="form-section-title">Recovery Trend</div>
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/>
                      <XAxis dataKey="day" tick={{fontSize:11}}/><YAxis domain={[0,10]} tick={{fontSize:11}}/>
                      <Tooltip/><Legend/>
                      <Area type="monotone" dataKey="score" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.15} strokeWidth={2} name="Overall Score"/>
                      <Area type="monotone" dataKey="energy" stroke="var(--success)" fill="none" strokeWidth={1.5} name="Energy"/>
                      <Area type="monotone" dataKey="pain" stroke="var(--danger)" fill="none" strokeWidth={1.5} name="Pain"/>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </>
          ) : <div className="empty-state"><HeartPulse size={32}/><p>Select a patient first.</p></div>}
        </div>
      </div>
    );
  };

  // ── PREDICTIONS ───────────────────────────────────────────────────────────
  const renderPredictions = () => (
    <div>
      <div className="card">
        <div className="card-title"><TrendingUp size={16}/> Predictive Scheduling & Failure Prevention
          <button className="btn btn-outline btn-small" onClick={async()=>{ await fetch(`${API}/predictions/refresh`,{method:'POST'}); await loadAll(); showToast('Predictions refreshed.'); }}>↺ Refresh</button>
        </div>
        <p style={{fontSize:13,color:'var(--text-muted)',marginBottom:16}}>AI analyses historical workload + current schedule to predict bottlenecks <strong>before they occur</strong>.</p>
        {predictions.length===0 ? (
          <div className="empty-state"><TrendingUp size={32}/><p>No active predictions. Generate a schedule first.</p></div>
        ) : (
          <div className="predictions-list">
            {predictions.map(a=>(
              <div key={a.id} className={`prediction-card impact-${a.impact_level.toLowerCase()}`}>
                <div className="prediction-card-header">
                  <div className="prediction-type-icon" style={{color:IMPACT_COLOR[a.impact_level]}}>{ALERT_ICON[a.alert_type]||<Bell size={16}/>}</div>
                  <div className="prediction-card-info">
                    <div className="prediction-card-title">{a.resource_name}</div>
                    <div className="prediction-card-time"><Clock size={11}/> {a.predicted_time}</div>
                  </div>
                  <div style={{marginLeft:'auto',display:'flex',flexDirection:'column',alignItems:'flex-end',gap:6}}>
                    <span className={`badge badge-${a.impact_level==='High'||a.impact_level==='Critical'?'high':'medium'}`}>{a.impact_level} Impact</span>
                    <span style={{fontSize:12,fontWeight:700,color:IMPACT_COLOR[a.impact_level]}}>{Math.round(a.probability*100)}% probability</span>
                  </div>
                </div>
                <div className="prediction-card-action"><Target size={12}/> {a.suggested_action}</div>
                <div className="prediction-card-footer">
                  <span style={{fontSize:11,color:'var(--text-muted)'}}>{a.created_at}</span>
                  <button className="btn btn-primary btn-small" onClick={()=>handleResolvePrediction(a.id)}><CheckCircle size={11}/> Act on This</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card">
        <div className="card-title"><BarChart2 size={16}/> Historical Pattern</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={[{name:'Mon',sessions:18,conflicts:1},{name:'Tue',sessions:22,conflicts:2},{name:'Wed',sessions:25,conflicts:0},{name:'Thu',sessions:20,conflicts:1},{name:'Fri',sessions:28,conflicts:3},{name:'Sat',sessions:15,conflicts:0}]}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/>
            <Bar dataKey="sessions" fill="var(--primary)" radius={[3,3,0,0]} name="Sessions"/>
            <Bar dataKey="conflicts" fill="var(--danger)" radius={[3,3,0,0]} name="Conflicts"/>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  // ── WORKLOAD BALANCER ─────────────────────────────────────────────────────
  const renderWorkload = () => (
    <div>
      {workload ? (
        <>
          <div className="kpi-grid" style={{gridTemplateColumns:'repeat(3,1fr)',marginBottom:20}}>
            <div className="kpi-card"><div className="kpi-icon-wrapper"><Scale size={18}/></div><div className="kpi-content"><span className="kpi-value">{workload.system_balance_score}</span><span className="kpi-label">Balance Score /100</span></div></div>
            <div className="kpi-card gold"><div className="kpi-icon-wrapper"><TrendingUp size={18}/></div><div className="kpi-content"><span className="kpi-value">{workload.avg_utilization}%</span><span className="kpi-label">Avg Utilization</span></div></div>
            <div className={`kpi-card ${workload.overloaded_count>0?'danger':'success'}`}><div className="kpi-icon-wrapper"><AlertTriangle size={18}/></div><div className="kpi-content"><span className="kpi-value">{workload.overloaded_count}</span><span className="kpi-label">Overloaded</span></div></div>
          </div>
          <div className="card">
            <div className="card-title"><Scale size={16}/> Therapist Workload Analysis</div>
            <div className="workload-grid">
              {workload.therapists.map((t:any)=>(
                <div key={t.therapist_id} className={`workload-card status-${t.status}`}>
                  <div className="workload-header">
                    <div className="workload-name">{t.therapist_name}</div>
                    <span className={`badge badge-${t.status==='overloaded'?'high':t.status==='moderate'?'medium':'low'}`}>{t.status}</span>
                  </div>
                  <div className="workload-spec">{t.specialization}</div>
                  <div className="workload-bars">
                    <div className="workload-bar-row"><span>Utilization</span><div className="workload-bar"><div style={{width:`${t.utilization_pct}%`,background:t.utilization_pct>80?'var(--danger)':t.utilization_pct>50?'var(--warning)':'var(--success)'}}/></div><span>{t.utilization_pct}%</span></div>
                    <div className="workload-bar-row"><span>Fatigue</span><div className="workload-bar"><div style={{width:`${t.fatigue_score}%`,background:t.fatigue_score>70?'var(--danger)':'var(--warning)'}}/></div><span>{t.fatigue_score}</span></div>
                  </div>
                  <div className="workload-stats"><span>{t.sessions_today} sessions</span><span>{t.total_minutes} min</span><span>{t.high_intensity_sessions} high-intensity</span></div>
                  {t.suggestions?.map((s:any,i:number)=>(
                    <div key={i} className="workload-suggestion">
                      <div className="workload-suggestion-text"><AlertTriangle size={11}/> {s.reason}</div>
                      <div style={{fontSize:11,color:'var(--success)',marginTop:3}}>Reassign <strong>{s.patient_name}</strong> ({s.therapy_name}) → <strong>{s.to_therapist}</strong></div>
                      <div style={{fontSize:10,color:'var(--text-muted)',marginTop:2}}>{s.benefit}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <div className="card-title">Workload Distribution</div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={workload.therapists.map((t:any)=>({name:t.therapist_name.split(' ').pop(),sessions:t.sessions_today,fatigue:t.fatigue_score,utilization:t.utilization_pct}))}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/><XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Legend/>
                <Bar dataKey="sessions" fill="var(--primary)" radius={[3,3,0,0]} name="Sessions"/>
                <Bar dataKey="utilization" fill="var(--gold)" radius={[3,3,0,0]} name="Utilization %"/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : <div className="card empty-state"><Scale size={32}/><p>Loading workload data...</p></div>}
    </div>
  );

  // ── VOICE COMPANION ───────────────────────────────────────────────────────
  const INTENT_META: Record<string,{label:string;color:string;desc:string}> = {
    schedule_query: {label:'Schedule Query',   color:'var(--info)',    desc:'Fetches today\'s therapy slots for the patient'},
    symptom_log:    {label:'Symptom Log',      color:'var(--warning)', desc:'Records symptoms → visible on doctor dashboard'},
    doctor_alert:   {label:'Doctor Alert',     color:'var(--danger)',  desc:'Sends urgent alert to attending doctor'},
    general:        {label:'General Query',    color:'var(--primary)', desc:'Handled by AI knowledge base'},
  };

  const renderVoice = () => (
    <div>
      {/* Architecture + Pipeline banner */}
      <div className="voice-arch-banner">
        <div className="voice-arch-title"><Mic size={18}/> Multilingual AI Patient Companion</div>
        <div className="voice-arch-subtitle">Text & voice interface in Hindi and English — responses reflect on doctor dashboard in real time</div>
        <div className="voice-pipeline">
          {[
            {icon:'🗣️', label:'Patient Input', sub:'Text / Voice'},
            {icon:'→', label:'', sub:''},
            {icon:'🌐', label:'Language Detection', sub:'Hindi · English'},
            {icon:'→', label:'', sub:''},
            {icon:'🧠', label:'Intent Classification', sub:'schedule / symptom / alert / general'},
            {icon:'→', label:'', sub:''},
            {icon:'🔍', label:'Data Fetch', sub:'Schedule DB / Safety Engine'},
            {icon:'→', label:'', sub:''},
            {icon:'💬', label:'AI Response', sub:'Bilingual output'},
            {icon:'→', label:'', sub:''},
            {icon:'📋', label:'Doctor Dashboard', sub:'Symptoms logged'},
          ].map((s,i)=>s.label?(
            <div key={i} className="vp-step">
              <div className="vp-icon">{s.icon}</div>
              <div className="vp-label">{s.label}</div>
              <div className="vp-sub">{s.sub}</div>
            </div>
          ):<div key={i} className="vp-arrow">→</div>)}
        </div>
      </div>

      <div className="two-col-grid" style={{alignItems:'start'}}>
        {/* Left — Input panel */}
        <div className="card">
          <div className="card-title"><Mic size={15}/> Patient Query Interface</div>

          {/* Language toggle */}
          <div className="voice-lang-selector" style={{marginBottom:14}}>
            {[{code:'en',label:'🇬🇧 English'},{code:'hi',label:'🇮🇳 हिंदी'}].map(l=>(
              <div key={l.code} className={`voice-lang-btn ${voiceLang===l.code?'active':''}`} onClick={()=>setVoiceLang(l.code)}>{l.label}</div>
            ))}
          </div>

          {/* Patient context */}
          {selPatient ? (
            <div className="voice-patient-context">
              <Users size={12}/>
              <span>Speaking as: <strong>{selPatient.name}</strong></span>
              <span className="badge badge-upcoming" style={{marginLeft:'auto'}}>{selPatient.doctor}</span>
            </div>
          ) : (
            <div className="voice-patient-context" style={{background:'var(--warning-bg)',borderColor:'var(--warning)',color:'var(--warning)'}}>
              <AlertTriangle size={12}/> Select a patient in Patients tab first
            </div>
          )}

          {/* Intent buttons — quick demo triggers */}
          <div style={{marginTop:14,marginBottom:10}}>
            <div style={{fontSize:10.5,fontWeight:700,textTransform:'uppercase',letterSpacing:'0.6px',color:'var(--text-muted)',marginBottom:8}}>Quick Demo Queries</div>
            <div className="voice-examples-list">
              {(voiceLang==='hi'
                ? ['Aaj meri therapy kitne baje hai?','Mujhe sir dard ho raha hai','Doctor se milna hai urgent','Meri neend bahut kharab thi','Mera pain kam hua hai aaj']
                : ['What time is my therapy today?','I have a severe headache','I need to see the doctor urgently','My sleep was very poor last night','My pain has reduced today']
              ).map(ex=>(
                <span key={ex} className="voice-example-chip" onClick={()=>setVoiceInput(ex)}>{ex}</span>
              ))}
            </div>
          </div>

          {/* Input box */}
          <div className="voice-input-area">
            <div className="voice-input-row">
              <input
                className="voice-text-input"
                value={voiceInput}
                onChange={e=>setVoiceInput(e.target.value)}
                placeholder={voiceLang==='hi' ? 'Yahan apna sawaal likhein...' : 'Type your query here...'}
                onKeyDown={e=>e.key==='Enter'&&handleVoiceQuery()}
              />
              <button
                className={`voice-mic-btn ${isListening?'listening':''}`}
                onClick={startVoice}
                title={isListening?'Listening…':'Click to speak'}
              ><Mic size={17}/></button>
              <button className="btn btn-primary" onClick={handleVoiceQuery} disabled={!voiceInput.trim()}><ArrowRight size={14}/></button>
            </div>
            {isListening && (
              <div className="voice-listening-indicator">
                <span className="voice-pulse"/><span>Listening in {voiceLang==='hi'?'Hindi':'English'}… speak now</span>
              </div>
            )}
          </div>

          {/* Response card */}
          {voiceResponse && (
            <div className="voice-response-card">
              <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginBottom:8}}>
                <div className="voice-response-intent">
                  <Star size={11}/>
                  <span>Detected intent:</span>
                  {voiceIntent && (
                    <span style={{
                      padding:'2px 8px',borderRadius:10,fontSize:10,fontWeight:700,
                      background:INTENT_META[voiceIntent]?.color+'22',
                      color:INTENT_META[voiceIntent]?.color,
                      border:`1px solid ${INTENT_META[voiceIntent]?.color}44`,
                    }}>{INTENT_META[voiceIntent]?.label||voiceIntent}</span>
                  )}
                </div>
                <span style={{fontSize:10,color:'var(--text-muted)'}}>{voiceLang==='hi'?'हिंदी':'English'}</span>
              </div>
              {voiceIntent && INTENT_META[voiceIntent] && (
                <div style={{fontSize:11,color:'var(--text-muted)',marginBottom:8,display:'flex',alignItems:'center',gap:5}}>
                  <ChevronRight size={10}/> {INTENT_META[voiceIntent].desc}
                </div>
              )}
              <div className="voice-response-text">{voiceResponse}</div>
            </div>
          )}
        </div>

        {/* Right — Conversation history */}
        <div className="card" style={{minHeight:400}}>
          <div className="card-title"><Star size={15}/> Conversation History
            <span style={{fontSize:12,fontWeight:400,color:'var(--text-muted)'}}>{voiceLogs.length} messages</span>
          </div>
          {voiceLogs.length===0 ? (
            <div className="empty-state" style={{padding:32}}>
              <Mic size={30}/>
              <p>No conversations yet</p>
              <p style={{fontSize:11}}>Try a quick demo query on the left →</p>
            </div>
          ) : (
            <div className="voice-chat-list">
              {voiceLogs.slice(0,10).map(l=>(
                <div key={l.id} className="voice-chat-entry">
                  {/* Patient bubble */}
                  <div className="voice-chat-patient">
                    <div className="voice-chat-avatar patient">P</div>
                    <div className="voice-chat-bubble patient">
                      <div className="voice-chat-text">{l.transcript}</div>
                      <div className="voice-chat-meta">{l.language.toUpperCase()} · {l.created_at}</div>
                    </div>
                  </div>
                  {/* AI bubble */}
                  <div className="voice-chat-ai">
                    <div className="voice-chat-bubble ai">
                      <div style={{display:'flex',alignItems:'center',gap:5,marginBottom:4}}>
                        <Star size={10} style={{color:'var(--gold)'}}/>
                        <span style={{fontSize:10,fontWeight:700,color:'var(--primary)',textTransform:'uppercase',letterSpacing:'0.5px'}}>
                          {INTENT_META[l.intent]?.label||l.intent}
                        </span>
                      </div>
                      <div className="voice-chat-text">{l.response}</div>
                    </div>
                    <div className="voice-chat-avatar ai">AI</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Intent classification reference */}
      <div className="card">
        <div className="card-title"><Brain size={15}/> Intent Classification Engine</div>
        <div className="intent-grid">
          {Object.entries(INTENT_META).map(([key,meta])=>(
            <div key={key} className="intent-card" style={{borderLeft:`4px solid ${meta.color}`}}>
              <div className="intent-label" style={{color:meta.color}}>{meta.label}</div>
              <div className="intent-desc">{meta.desc}</div>
              <div className="intent-examples">
                {key==='schedule_query'&&<><span>"Aaj meri therapy kab hai?"</span><span>"When is my next session?"</span></>}
                {key==='symptom_log'&&<><span>"Mujhe dard ho raha hai"</span><span>"I have a headache"</span></>}
                {key==='doctor_alert'&&<><span>"Doctor se milna hai urgent"</span><span>"Need doctor immediately"</span></>}
                {key==='general'&&<><span>"Ayurveda kya hota hai?"</span><span>"Tell me about my treatment"</span></>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Future scope panel */}
      <div className="voice-future-scope">
        <div className="vfs-header"><Sparkles size={16}/> Future Scope — Multilingual Expansion Roadmap</div>
        <div className="vfs-grid">
          {[
            {lang:'🇮🇳 Hindi',status:'live',note:'Fully implemented'},
            {lang:'🇬🇧 English',status:'live',note:'Fully implemented'},
            {lang:'🇮🇳 Tamil',status:'planned',note:'Q1 expansion'},
            {lang:'🇮🇳 Bengali',status:'planned',note:'Q1 expansion'},
            {lang:'🇮🇳 Telugu',status:'planned',note:'Q2 expansion'},
            {lang:'🇮🇳 Marathi',status:'planned',note:'Q2 expansion'},
            {lang:'🇮🇳 Kannada',status:'planned',note:'Q3 expansion'},
            {lang:'🇮🇳 Malayalam',status:'planned',note:'Q3 expansion'},
          ].map(l=>(
            <div key={l.lang} className={`vfs-lang-card ${l.status}`}>
              <div className="vfs-lang">{l.lang}</div>
              <div className={`vfs-status ${l.status}`}>{l.status==='live'?'🟢 Live':'🔵 Planned'}</div>
              <div className="vfs-note">{l.note}</div>
            </div>
          ))}
        </div>
        <div className="vfs-tech-note">
          <Cpu size={13}/> Built on <strong>Web Speech API</strong> (browser-native) · Backend intent detection via keyword matching (extendable to <strong>IndicNLP / Bhashini API</strong> for full regional language support)
        </div>
      </div>
    </div>
  );

  // ── ANALYTICS ─────────────────────────────────────────────────────────────
  const renderAnalytics = () => {
    const cd = progressRecs.length>0 ? progressRecs.map((r,i)=>({day:`S${i+1}`,pain:r.pain_level,stress:r.stress_level,sleep:r.sleep_quality})) : stats.timeline_data;
    return (
      <div>
        {selPatient ? (
          <div className="card">
            <div className="card-title"><TrendingDown size={16}/> Progress Analytics — {selPatient.name}</div>
            <div className="clinical-support-alert"><ShieldAlert size={13}/> Patient-reported outcomes — not validated clinical data.</div>
            <div className="analytics-summary-row" style={{marginTop:16}}>
              {progressRecs.length>0&&[
                {l:'Pain (Latest)',v:progressRecs[progressRecs.length-1]?.pain_level,cl:'danger'},{l:'Stress',v:progressRecs[progressRecs.length-1]?.stress_level,cl:'warning'},
                {l:'Sleep Quality',v:progressRecs[progressRecs.length-1]?.sleep_quality,cl:'success'},{l:'Sessions',v:progressRecs.length,cl:''},
              ].map(k=><div key={k.l} className="analytics-summary-card"><div className="summary-label">{k.l}</div><div className={`summary-val ${k.cl}`}>{k.v}{k.cl?'/10':''}</div></div>)}
            </div>
            <div className="analytics-charts-grid" style={{marginTop:20}}>
              <div><h4 style={{fontSize:13,marginBottom:10}}>Pain & Stress Trend</h4>
                <ResponsiveContainer width="100%" height={220}><LineChart data={cd}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/><XAxis dataKey="day" tick={{fontSize:11}}/><YAxis domain={[0,10]} tick={{fontSize:11}}/><Tooltip/><Legend/><Line type="monotone" dataKey="pain" stroke="var(--danger)" strokeWidth={2} dot={{r:4}} name="Pain"/><Line type="monotone" dataKey="stress" stroke="var(--warning)" strokeWidth={2} dot={{r:4}} name="Stress"/></LineChart></ResponsiveContainer>
              </div>
              <div><h4 style={{fontSize:13,marginBottom:10}}>Sleep Quality</h4>
                <ResponsiveContainer width="100%" height={220}><BarChart data={cd}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)"/><XAxis dataKey="day" tick={{fontSize:11}}/><YAxis domain={[0,10]} tick={{fontSize:11}}/><Tooltip/><Legend/><Bar dataKey="sleep" fill="var(--primary)" radius={[4,4,0,0]} name="Sleep Quality"/></BarChart></ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : <div className="card empty-state"><Award size={32}/><p>Select a patient to view analytics.</p></div>}
      </div>
    );
  };

  // ── RESOURCES ─────────────────────────────────────────────────────────────
  const renderResources = () => (
    <div>
      <div className="card"><div className="card-title">Therapist Shift Management</div>
        <div className="table-container"><table><thead><tr><th>Therapist</th><th>Specialization</th><th>Shift</th><th>Sessions</th><th>Workload</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{therapists.map(t=>{const ts=schedules.filter(s=>s.therapist_id===t.id);return(
          <tr key={t.id}><td><strong>{t.name}</strong></td><td>{t.specialization}</td><td>{t.start_time}–{t.end_time}</td><td>{ts.length}/{t.max_sessions_per_day}</td>
          <td><div className="ai-score-bar-wrap"><div className="ai-score-bar"><div style={{width:`${Math.min(100,(ts.length/Math.max(t.max_sessions_per_day,1))*100)}%`,background:ts.length>t.max_sessions_per_day-1?'var(--danger)':'var(--success)'}}/></div><span style={{fontSize:11}}>{Math.round((ts.length/Math.max(t.max_sessions_per_day,1))*100)}%</span></div></td>
          <td><span className={`badge ${t.is_available?'badge-completed':'badge-delayed'}`}>{t.is_available?'Available':'Unavailable'}</span></td>
          <td><button className="btn btn-outline btn-small" onClick={()=>toggleResource('therapist',t.id,t.is_available)}>{t.is_available?'Mark Off':'Mark On'}</button></td></tr>
        )})}</tbody></table></div>
      </div>
      <div className="card"><div className="card-title">Room Availability</div>
        <div className="table-container"><table><thead><tr><th>Room</th><th>Today's Sessions</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{rooms.map(r=>{const rs=schedules.filter(s=>s.room_id===r.id);return(
          <tr key={r.id}><td><strong>{r.name}</strong></td><td>{rs.length}</td>
          <td><span className={`badge ${r.is_available?'badge-completed':'badge-delayed'}`}>{r.is_available?'Available':'Locked'}</span></td>
          <td><button className="btn btn-outline btn-small" onClick={()=>toggleResource('room',r.id,r.is_available)}>{r.is_available?'Lock':'Unlock'}</button></td></tr>
        )})}</tbody></table></div>
      </div>
      <div className="card"><div className="card-title">Equipment Inventory</div>
        <div className="equipment-grid">{equipment.map(eq=><div key={eq.id} className={`equipment-card ${eq.is_available?'available':'unavailable'}`}><div className="equipment-name">{eq.name}</div><span className={`badge ${eq.is_available?'badge-completed':'badge-delayed'}`}>{eq.is_available?'In Service':'Out of Service'}</span></div>)}</div>
      </div>
    </div>
  );

  // ── Sidebar groups ────────────────────────────────────────────────────────
  const sidebarGroups = [
    { label:'OPERATIONS', items:[
      {key:'dashboard',icon:<LayoutDashboard size={16}/>,label:'Dashboard'},
      {key:'patients',icon:<Users size={16}/>,label:'Patients'},
      {key:'assessments',icon:<ClipboardCheck size={16}/>,label:'Assessments'},
      {key:'plans',icon:<Flame size={16}/>,label:'Therapy Plans'},
      {key:'scheduler',icon:<Cpu size={16}/>,label:'AI Scheduler'},
    ]},
    { label:'MONITORING', items:[
      {key:'tracking',icon:<Activity size={16}/>,label:'Tracking'},
      {key:'digital-twin',icon:<Eye size={16}/>,label:'Digital Twin'},
      {key:'whatif',icon:<GitBranch size={16}/>,label:'What-If'},
      {key:'safety',icon:<ShieldAlert size={16}/>,label:'Safety',badge:safetyFlags.filter(f=>!f.resolved).length},
    ]},
    { label:'AI FEATURES', items:[
      {key:'risk-radar',icon:<Target size={16}/>,label:'Risk Radar'},
      {key:'knowledge-graph',icon:<Network size={16}/>,label:'Knowledge Graph'},
      {key:'recovery',icon:<HeartPulse size={16}/>,label:'Recovery Companion'},
      {key:'predictions',icon:<TrendingUp size={16}/>,label:'Predictions',badge:predictions.length},
      {key:'workload',icon:<Scale size={16}/>,label:'Workload Balancer'},
      {key:'voice',icon:<Mic size={16}/>,label:'Voice Companion'},
    ]},
    { label:'INSIGHTS', items:[
      {key:'analytics',icon:<Award size={16}/>,label:'Analytics'},
      {key:'resources',icon:<ShieldCheck size={16}/>,label:'Resources'},
    ]},
  ];

  const renderTab = () => {
    switch(tab){
      case 'dashboard': return renderDashboard();
      case 'patients': return renderPatients();
      case 'assessments': return renderAssessments();
      case 'plans': return renderPlans();
      case 'scheduler': return renderScheduler();
      case 'tracking': return renderTracking();
      case 'digital-twin': return renderDigitalTwin();
      case 'whatif': return renderWhatIf();
      case 'safety': return renderSafety();
      case 'risk-radar': return renderRiskRadar();
      case 'knowledge-graph': return renderKnowledgeGraph();
      case 'recovery': return renderRecovery();
      case 'predictions': return renderPredictions();
      case 'workload': return renderWorkload();
      case 'voice': return renderVoice();
      case 'analytics': return renderAnalytics();
      case 'resources': return renderResources();
      default: return renderDashboard();
    }
  };

  const currentTabLabel = sidebarGroups.flatMap(g=>g.items).find(i=>i.key===tab)?.label||'Dashboard';

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div>
          <div className="sidebar-header">
            <div className="sidebar-logo">
              <span className="sidebar-logo-mark"/>
              ARYA<span>SUTRA</span>
            </div>
            <div className="sidebar-tagline">AI · Panchakarma · Optimised</div>
          </div>
          <nav className="sidebar-menu">
            {sidebarGroups.map(group=>(
              <div key={group.label}>
                <div className="sidebar-group-label">{group.label}</div>
                {group.items.map(item=>(
                  <div key={item.key} className={`sidebar-item ${tab===item.key?'active':''}`} onClick={()=>setTab(item.key)}>
                    {item.icon} {item.label}
                    {(item as any).badge>0?<span className="sidebar-badge">{(item as any).badge}</span>:null}
                  </div>
                ))}
              </div>
            ))}
          </nav>
        </div>
        <div className="sidebar-footer">
          <div className="sidebar-avatar">DA</div>
          <div className="sidebar-user-info"><div className="sidebar-user-name">Dr. Anjali</div><div className="sidebar-user-role">Ayurvedic Chief Doctor</div></div>
        </div>
        <div className="sidebar-nadi-btn" onClick={()=>{ window.location.hash='#/nadi'; }} title="Open NADI Digital Twin">
          <span className="sidebar-nadi-orb"/>
          <span>NADI Twin</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div className="page-title"><p>Welcome back, Dr. Anjali</p><h1>{currentTabLabel}</h1></div>
          <div className="header-actions">
            <div className="demo-bar"><span>⚡ LIVE DEMO</span><button className="btn btn-outline btn-small" onClick={handleReset}>Reset Data</button></div>
            {loading&&<div className="loading-spinner"><RefreshCw size={15} className="spin"/></div>}
            <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}><RefreshCw size={13}/> Generate Schedule</button>
          </div>
        </header>
        {apiError&&<div className="api-error-bar"><AlertTriangle size={14}/> {apiError}</div>}
        {renderTab()}
      </main>

      {showModal&&(
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header"><h3>Record Therapy Outcome</h3><button className="btn btn-outline btn-small" onClick={()=>setShowModal(false)}>✕</button></div>
            <div className="modal-body">
              {[['Pain Level (1=None, 10=Severe)',mPain,setMPain],['Stress (1=Calm, 10=High)',mStress,setMStress],['Sleep Quality (1=Poor, 10=Restful)',mSleep,setMSleep]].map(([l,v,s])=>(
                <div key={l as string} className="form-group"><label>{l as string} <strong className="range-val">{v as number}/10</strong></label><input type="range" min={1} max={10} value={v as number} onChange={e=>(s as any)(+e.target.value)}/></div>
              ))}
              <div className="form-group"><label>Clinical Notes</label><textarea value={mNotes} onChange={e=>setMNotes(e.target.value)} placeholder="Patient-reported outcomes..."/></div>
            </div>
            <div className="modal-footer"><button className="btn btn-outline" onClick={()=>setShowModal(false)}>Cancel</button><button className="btn btn-primary" onClick={handleCompleteTherapy}><CheckCircle size={13}/> Save & Close</button></div>
          </div>
        </div>
      )}

      {toast&&(
        <div className={`toast toast-${toast.type}`}>
          {toast.type==='success'&&<CheckCircle size={14}/>}{toast.type==='error'&&<AlertTriangle size={14}/>}{toast.type==='info'&&<Sparkles size={14}/>}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
