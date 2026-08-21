import React, { useState, useEffect, useCallback, useRef } from 'react';

const API = 'http://localhost:8000';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Patient { id: number; name: string; priority: string; risk_level: string; ai_priority_score: number; vata_pct: number; pitta_pct: number; kapha_pct: number; current_condition: string; contraindications: string; doctor: string; }
interface TherapyPlanItem { sequence_order: number; therapy: { name: string; duration: number; intensity: string; }; }
interface TherapyPlan { id: number; patient_id: number; status: string; items: TherapyPlanItem[]; }
interface WorkloadTherapist { therapist_id: number; therapist_name: string; utilization_pct: number; fatigue_score: number; status: string; sessions_today: number; suggestions: any[]; }
interface WorkloadData { therapists: WorkloadTherapist[]; system_balance_score: number; avg_utilization: number; }
interface KgNode { id: number; name: string; intensity: string; prerequisites: string; contraindicated_with: string; follow_up: string; benefits: string; }
interface KgData { nodes: KgNode[]; edges: any[]; }
interface DashStats { total_patients: number; today_therapies: number; conflicts: number; resource_efficiency: number; safety_flags: number; today_schedule: any[]; }
interface WhatIfSolution { solution_label: string; solution_desc: string; success_count: number; fail_count: number; optimization_score: number; resource_efficiency: number; rescheduled_patients: any[]; preview_schedule: any[]; }

// ─── River node states ────────────────────────────────────────────────────────
type NodeState = 'done' | 'active' | 'pending' | 'affected';

interface RiverNode { id: string; label: string; time: string; x: number; y: number; state: NodeState; icon: string; }

const NADI_RIVER_NODES: RiverNode[] = [
  { id: 'n1', label: 'Abhyanga',    time: 'Step 1',  x: 70,  y: 155, state: 'done',    icon: '✓' },
  { id: 'n2', label: 'Swedana',     time: 'Step 2',  x: 230, y: 95,  state: 'done',    icon: '✓' },
  { id: 'n3', label: 'Shirodhara',  time: 'Step 3',  x: 395, y: 170, state: 'active',  icon: '◐' },
  { id: 'n4', label: 'Basti',       time: 'Step 4',  x: 555, y: 85,  state: 'pending', icon: '○' },
  { id: 'n5', label: 'Nasya',       time: 'Step 5',  x: 715, y: 165, state: 'pending', icon: '○' },
  { id: 'n6', label: 'Follow-up',   time: 'Final',   x: 885, y: 110, state: 'pending', icon: '○' },
];

export default function NadiTwin() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selPatientId, setSelPatientId] = useState<number | null>(null);
  const [selPatient, setSelPatient] = useState<Patient | null>(null);
  const [plan, setPlan] = useState<TherapyPlan | null>(null);
  const [workload, setWorkload] = useState<WorkloadData | null>(null);
  const [kgData, setKgData] = useState<KgData | null>(null);
  const [stats, setStats] = useState<DashStats | null>(null);
  const [riverNodes, setRiverNodes] = useState<RiverNode[]>(NADI_RIVER_NODES);

  // What-if
  const [wiScenario, setWiScenario] = useState('therapist_absent');
  const [wiTherapistId, setWiTherapistId] = useState<number | null>(null);
  const [wiRoomId, setWiRoomId] = useState<number | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState<{ solutions: WhatIfSolution[]; impact_summary: string } | null>(null);
  const [gaugeVal, setGaugeVal] = useState(0);
  const [activeSol, setActiveSol] = useState(0);
  const gaugeRef = useRef<SVGCircleElement>(null);

  // KG conflict check
  const [kgCheckResult, setKgCheckResult] = useState<any>(null);

  const loadAll = useCallback(async () => {
    try {
      const [rP, rWl, rKg, rSt] = await Promise.all([
        fetch(`${API}/patients`),
        fetch(`${API}/workload/analysis`),
        fetch(`${API}/knowledge-graph`),
        fetch(`${API}/analytics/dashboard`),
      ]);
      const dP = await rP.json();
      const dWl = await rWl.json();
      const dKg = await rKg.json();
      const dSt = await rSt.json();
      setPatients(dP);
      setWorkload(dWl);
      setKgData(dKg);
      setStats(dSt);
      if (!selPatientId && dP.length) setSelPatientId(dP[0].id);
      if (dWl?.therapists?.length) setWiTherapistId(dWl.therapists[0].therapist_id);
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!selPatientId) return;
    const p = patients.find(x => x.id === selPatientId);
    if (p) setSelPatient(p);
    fetch(`${API}/therapy-plans/patient/${selPatientId}`)
      .then(r => r.json())
      .then(d => {
        if (d?.items) {
          setPlan(d);
          // Build river nodes from actual plan items
          const updated = d.items.slice(0, 6).map((item: TherapyPlanItem, i: number) => ({
            ...NADI_RIVER_NODES[i] || NADI_RIVER_NODES[NADI_RIVER_NODES.length - 1],
            id: `n${i + 1}`,
            label: item.therapy.name,
            time: `Step ${item.sequence_order}`,
            state: (i === 0 ? 'done' : i === 1 ? 'done' : i === 2 ? 'active' : 'pending') as NodeState,
            icon: i < 2 ? '✓' : i === 2 ? '◐' : '○',
          }));
          if (d.items.length > 0) setRiverNodes(updated);
        } else {
          setPlan(null);
          setRiverNodes(NADI_RIVER_NODES);
        }
      }).catch(() => { setPlan(null); });

    // Run contraindication check for first therapy if patient has contraindications
    if (p?.contraindications && p.contraindications !== 'None') {
      fetch(`${API}/knowledge-graph/conflict-check/${selPatientId}/Basti`)
        .then(r => r.json()).then(setKgCheckResult).catch(() => {});
    } else {
      setKgCheckResult(null);
    }
  }, [selPatientId, patients]);

  // Gauge animation
  useEffect(() => {
    if (gaugeVal === 0) return;
    const circumference = 207;
    const offset = circumference - (circumference * gaugeVal / 100);
    if (gaugeRef.current) {
      gaugeRef.current.style.strokeDashoffset = String(offset);
      gaugeRef.current.style.stroke = gaugeVal > 70 ? '#c1443c' : gaugeVal > 45 ? '#e8a33d' : '#7c9473';
    }
  }, [gaugeVal]);

  const handleRunSim = async () => {
    setSimRunning(true);
    setGaugeVal(0);
    setSimResult(null);
    // Mark affected nodes
    setRiverNodes(prev => prev.map((n, i) => i >= 3 ? { ...n, state: 'affected' } : n));
    try {
      const body: any = { scenario: wiScenario };
      if (wiScenario === 'therapist_absent') body.therapist_id = wiTherapistId;
      if (wiScenario === 'room_closed') body.room_id = wiRoomId || 1;
      if (wiScenario === 'emergency_patient') { body.emergency_patient_name = 'Emergency Patient'; body.emergency_priority = 'High'; }
      const r = await fetch(`${API}/schedule/whatif`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const d = await r.json();
      setSimResult(d);
      setActiveSol(0);
      // Animate gauge
      const targetScore = Math.min(95, Math.max(20, 100 - (d.solutions?.[0]?.optimization_score || 80)));
      let cur = 0;
      const iv = setInterval(() => {
        cur = Math.min(cur + 2, targetScore);
        setGaugeVal(cur);
        if (cur >= targetScore) clearInterval(iv);
      }, 22);
    } catch (e) { console.error(e); }
    finally { setSimRunning(false); }
  };

  const handleApplySolution = (sol: WhatIfSolution) => {
    // Restore nodes to un-affected after applying
    setRiverNodes(prev => prev.map((n, i) => i >= 3 ? { ...n, state: 'pending' } : n));
    setGaugeVal(0);
  };

  const getNodeColor = (state: NodeState) => {
    switch (state) {
      case 'done': return '#7c9473';
      case 'active': return '#e8a33d';
      case 'affected': return '#c1443c';
      default: return 'rgba(242,233,220,0.16)';
    }
  };

  const getNodeIcon = (state: NodeState, icon: string) => {
    if (state === 'affected') return '⚠';
    return icon;
  };

  const doshaLabel = selPatient
    ? `${selPatient.vata_pct >= selPatient.pitta_pct && selPatient.vata_pct >= selPatient.kapha_pct ? 'Vata' : selPatient.pitta_pct >= selPatient.kapha_pct ? 'Pitta' : 'Kapha'}–${selPatient.risk_level} Risk`
    : 'Select Patient';

  return (
    <div className="nadi-app">
      {/* ── SIDEBAR ── */}
      <aside className="nadi-sidebar">
        <div className="nadi-mark" />
        <div className="nadi-nav-icon nadi-active" title="Digital Twin">◎</div>
        <div className="nadi-nav-icon" title="Schedule" onClick={() => window.open('http://localhost:3000', '_blank')}>▤</div>
        <div className="nadi-nav-icon" title="Knowledge Graph">◈</div>
        <div className="nadi-nav-icon" title="Recovery">◍</div>
        <div className="nadi-nav-icon" title="Workload">▥</div>
        <div style={{ flex: 1 }} />
        <div className="nadi-nav-icon" title="Back to Main App" onClick={() => { window.location.hash = ''; }}>↩</div>
      </aside>

      {/* ── MAIN ── */}
      <main className="nadi-main">
        {/* Top bar */}
        <div className="nadi-topbar">
          <div>
            <p className="nadi-eyebrow">AYURSUTRA · Panchakarma Digital Twin</p>
            <h1 className="nadi-h1">
              {selPatient?.name || 'Select Patient'}
              <span className="nadi-dosha-badge">{doshaLabel}</span>
            </h1>
          </div>
          <select
            className="nadi-patient-select"
            value={selPatientId || ''}
            onChange={e => setSelPatientId(+e.target.value)}
          >
            {patients.map(p => (
              <option key={p.id} value={p.id}>{p.name} — {p.priority}</option>
            ))}
          </select>
        </div>

        {/* Stats strip */}
        <div className="nadi-stats">
          <div className="nadi-stat">
            <div className="nadi-stat-num">{stats?.total_patients || 0}</div>
            <div className="nadi-stat-lbl">Active patients today</div>
          </div>
          <div className="nadi-stat nadi-warn">
            <div className="nadi-stat-num">{stats?.conflicts || 0}</div>
            <div className="nadi-stat-lbl">Conflicts detected</div>
          </div>
          <div className="nadi-stat nadi-ok">
            <div className="nadi-stat-num">{stats?.resource_efficiency || 0}%</div>
            <div className="nadi-stat-lbl">Resource utilisation</div>
          </div>
          <div className="nadi-stat">
            <div className="nadi-stat-num">{stats?.today_therapies || 0}</div>
            <div className="nadi-stat-lbl">Sessions today</div>
          </div>
          <div className={`nadi-stat ${stats?.safety_flags ? 'nadi-warn' : 'nadi-ok'}`}>
            <div className="nadi-stat-num">{stats?.safety_flags || 0}</div>
            <div className="nadi-stat-lbl">Safety flags</div>
          </div>
        </div>

        {/* River card — Therapy Journey */}
        <div className="nadi-river-card">
          <div className="nadi-river-head">
            <h2 className="nadi-river-title">Therapy Journey — Live Twin</h2>
            <span className="nadi-river-sub">
              {plan ? `Plan #${plan.id} · ${plan.items.length} therapies · ${plan.status}` : 'flow = sequence · nodes = therapy checkpoints'}
            </span>
          </div>
          <svg className="nadi-river-svg" viewBox="0 0 980 240" style={{ width: '100%', height: 'auto' }}>
            <defs>
              <linearGradient id="riverGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7c9473" />
                <stop offset="55%" stopColor="#e8a33d" />
                <stop offset="100%" stopColor="#c17817" />
              </linearGradient>
            </defs>
            {/* Flow path */}
            <path
              className="nadi-flowpath"
              d="M70,155 C150,110 185,95 230,95 S315,155 395,170 S475,90 555,85 S635,145 715,165 S795,95 885,110"
            />
            {/* Connecting lines between nodes */}
            {riverNodes.map((n, i) => {
              const next = riverNodes[i + 1];
              if (!next) return null;
              return (
                <line
                  key={`edge-${i}`}
                  x1={n.x} y1={n.y} x2={next.x} y2={next.y}
                  stroke="rgba(242,233,220,0.1)" strokeWidth="1.5" strokeDasharray="4 6"
                />
              );
            })}
            {/* Nodes */}
            {riverNodes.map(node => {
              const isAbove = node.y < 140;
              const textY = isAbove ? node.y - 30 : node.y + 36;
              const timeY = isAbove ? node.y - 18 : node.y + 49;
              const isAffected = node.state === 'affected';
              return (
                <g key={node.id} className={`nadi-node nadi-node-${node.state}`}>
                  {/* Glow ring for affected */}
                  {isAffected && (
                    <circle cx={node.x} cy={node.y} r="28"
                      fill="none" stroke="#c1443c" strokeWidth="1"
                      opacity="0.4" className="nadi-pulse-ring"
                    />
                  )}
                  <circle cx={node.x} cy={node.y} r="22"
                    fill="rgba(33,37,64,0.9)"
                    stroke={getNodeColor(node.state)}
                    strokeWidth={node.state === 'active' ? 2.5 : 2}
                  />
                  <text x={node.x} y={node.y + 5} textAnchor="middle"
                    fill={getNodeColor(node.state)} fontSize="14" fontFamily="IBM Plex Sans">
                    {getNodeIcon(node.state, node.icon)}
                  </text>
                  <text x={node.x} y={textY} textAnchor="middle"
                    fill="rgba(242,233,220,0.9)" fontSize="11" fontFamily="IBM Plex Sans" fontWeight="500">
                    {node.label}
                  </text>
                  <text x={node.x} y={timeY} textAnchor="middle"
                    fill="rgba(139,143,163,0.8)" fontSize="9.5" fontFamily="IBM Plex Mono">
                    {node.time}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="nadi-river-legend">
            {[['#7c9473', 'Completed'], ['#e8a33d', 'In Progress'], ['rgba(242,233,220,0.2)', 'Pending'], ['#c1443c', 'Conflict Detected']].map(([c, l]) => (
              <div key={l} className="nadi-legend-item">
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: c as string, display: 'inline-block', marginRight: 5 }} />
                {l}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom split: workload + knowledge graph */}
        <div className="nadi-split">
          {/* Workload card */}
          <div className="nadi-card">
            <h3 className="nadi-card-h3"><span className="nadi-dot" />Therapist Workload Balance</h3>
            {workload?.therapists.map(t => (
              <div key={t.therapist_id}>
                <div className="nadi-therapist-row">
                  <span className="nadi-tname">{t.therapist_name.split(' ').pop()}</span>
                  <div className="nadi-bar-track">
                    <div className="nadi-bar-fill" style={{
                      width: `${t.utilization_pct}%`,
                      background: t.utilization_pct > 80 ? '#c1443c' : t.utilization_pct > 60 ? '#e8a33d' : '#7c9473',
                    }} />
                  </div>
                  <span className="nadi-pct">{t.utilization_pct}%</span>
                </div>
                {t.suggestions?.length > 0 && (
                  <div className="nadi-suggest">
                    ⚠ High load — suggest {t.suggestions[0].action}: {t.suggestions[0].patient_name} → {t.suggestions[0].to_therapist}
                  </div>
                )}
              </div>
            ))}
            {workload && (
              <div className="nadi-balance-score">
                System balance score: <strong style={{ color: '#e8a33d' }}>{workload.system_balance_score}/100</strong>
                &nbsp;· Avg utilisation: <strong>{workload.avg_utilization}%</strong>
              </div>
            )}
          </div>

          {/* Knowledge graph + contraindication reasoning */}
          <div className="nadi-card">
            <h3 className="nadi-card-h3"><span className="nadi-dot" />Contraindication Reasoning</h3>
            <svg className="nadi-kg-svg" viewBox="0 0 300 155">
              {/* Edges */}
              <line className="nadi-kg-edge" x1="55" y1="32" x2="150" y2="78" />
              <line className="nadi-kg-edge" x1="150" y1="78" x2="245" y2="32" />
              <line className="nadi-kg-edge" x1="150" y1="78" x2="150" y2="135" />
              {/* Therapy node — bad if conflict */}
              <circle className={`nadi-kg-node ${kgCheckResult && !kgCheckResult.is_safe ? 'nadi-kg-bad' : ''}`} cx="55" cy="32" r="20" />
              <text className="nadi-kg-label" x="55" y="36" textAnchor="middle">
                {kgCheckResult ? kgCheckResult.therapy_name.slice(0, 7) : 'Basti'}
              </text>
              {/* Patient condition node */}
              <circle className="nadi-kg-node" cx="150" cy="78" r="22" />
              <text className="nadi-kg-label" x="150" y="74" textAnchor="middle">Patient</text>
              <text className="nadi-kg-label" x="150" y="86" textAnchor="middle">Condition</text>
              {/* Alternative node — green if safe alternative exists */}
              <circle className={`nadi-kg-node ${kgCheckResult?.alternatives?.length ? 'nadi-kg-good' : ''}`} cx="245" cy="32" r="20" />
              <text className="nadi-kg-label" x="245" y="36" textAnchor="middle">
                {kgCheckResult?.alternatives?.[0]?.therapy_name?.slice(0, 8) || 'Abhyanga'}
              </text>
              {/* Rule node */}
              <circle className="nadi-kg-node" cx="150" cy="135" r="16" />
              <text className="nadi-kg-label" x="150" y="139" textAnchor="middle">Safety Rule</text>
            </svg>
            <div className="nadi-reason-box">
              {kgCheckResult ? (
                kgCheckResult.is_safe
                  ? <span>✅ <strong style={{ color: '#7c9473' }}>Safe to proceed.</strong> {kgCheckResult.explanation}</span>
                  : <>
                    <span>⚠️ <strong style={{ color: '#f2e9dc' }}>Not recommended as-is.</strong></span>
                    {kgCheckResult.conflicts?.slice(0, 1).map((c: any, i: number) => (
                      <span key={i}> Reason → {c.rule_violated}</span>
                    ))}
                    {kgCheckResult.alternatives?.[0] && (
                      <span> Alternative → <strong style={{ color: '#7c9473' }}>{kgCheckResult.alternatives[0].therapy_name}</strong> — {kgCheckResult.alternatives[0].reason.slice(0, 60)}...</span>
                    )}
                  </>
              ) : (
                <span>
                  ⚠️ <strong style={{ color: '#f2e9dc' }}>Example XAI output.</strong>{' '}
                  Rule R-14: Basti contraindicated with certain conditions. Alternative → Abhyanga achieves similar detox with lower risk.
                </span>
              )}
            </div>
            {/* Knowledge graph nodes reference */}
            <div className="nadi-kg-nodes-list">
              {kgData?.nodes.slice(0, 4).map(n => (
                <div key={n.id} className="nadi-kg-node-chip">
                  <span className="nadi-kg-chip-name">{n.name}</span>
                  <span className={`nadi-kg-chip-intensity ${n.intensity?.toLowerCase()}`}>{n.intensity}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* ── SIMULATION PANEL ── */}
      <aside className="nadi-simpanel">
        <div>
          <p className="nadi-eyebrow2">What-if simulation</p>
          <h2 className="nadi-sim-h2">Run a scenario</h2>
        </div>

        <div>
          <select
            className="nadi-scenario-select"
            value={wiScenario}
            onChange={e => setWiScenario(e.target.value)}
          >
            <option value="therapist_absent">Therapist becomes unavailable</option>
            <option value="room_closed">Room double-booked / closed</option>
            <option value="emergency_patient">Emergency patient arrives</option>
          </select>
          {wiScenario === 'therapist_absent' && workload?.therapists && (
            <select
              className="nadi-scenario-select"
              style={{ marginTop: 8 }}
              onChange={e => setWiTherapistId(+e.target.value)}
            >
              {workload.therapists.map(t => (
                <option key={t.therapist_id} value={t.therapist_id}>{t.therapist_name}</option>
              ))}
            </select>
          )}
        </div>

        <button className="nadi-run-btn" onClick={handleRunSim} disabled={simRunning}>
          {simRunning ? '⟳ Simulating…' : '▶  Simulate impact'}
        </button>

        {/* Gauge */}
        <div className="nadi-gauge-wrap">
          <svg className="nadi-gauge" viewBox="0 0 76 76">
            <circle className="nadi-gauge-track" cx="38" cy="38" r="33" />
            <circle
              ref={gaugeRef}
              className="nadi-gauge-fill"
              cx="38" cy="38" r="33"
              style={{ strokeDashoffset: 207 }}
            />
            <text className="nadi-gauge-num" x="38" y="43" textAnchor="middle">{gaugeVal}</text>
          </svg>
          <div className="nadi-impact-meta">
            <div className="nadi-impact-t">Impact score</div>
            <div className="nadi-impact-v">{gaugeVal > 70 ? 'High disruption' : gaugeVal > 40 ? 'Moderate impact' : gaugeVal > 0 ? 'Low impact' : 'Run simulation'}</div>
            <div className="nadi-impact-t">Higher = more disruptive</div>
          </div>
        </div>

        {/* Consequences */}
        {simResult && (
          <div className="nadi-consequences">
            {[
              `${simResult.solutions?.[0]?.rescheduled_patients?.length || 0} patients rescheduled`,
              `${simResult.solutions?.[0]?.fail_count || 0} sessions cannot be accommodated`,
              simResult.impact_summary,
            ].map((c, i) => (
              <div key={i} className={`nadi-consequence nadi-consequence-show`} style={{ animationDelay: `${i * 0.18}s` }}>
                <span className="nadi-mk">●</span> {c}
              </div>
            ))}
          </div>
        )}

        {/* Solution cards */}
        {simResult?.solutions && (
          <div>
            <p className="nadi-eyebrow2" style={{ marginBottom: 8 }}>Alternative Schedules</p>
            {simResult.solutions.map((sol, i) => (
              <div
                key={i}
                className={`nadi-alt-card nadi-alt-card-show ${activeSol === i ? 'nadi-alt-active' : ''}`}
                style={{ animationDelay: `${0.7 + i * 0.22}s` }}
                onClick={() => setActiveSol(i)}
              >
                <div className="nadi-alt-row1">
                  <strong style={{ fontSize: 13 }}>{sol.solution_label.split('—')[1]?.trim() || sol.solution_label}</strong>
                  <span className={`nadi-score ${sol.optimization_score >= 90 ? 'high' : 'mid'}`}>
                    {sol.optimization_score}
                  </span>
                </div>
                <div className="nadi-alt-desc">{sol.solution_desc}</div>
                <div style={{ fontSize: 11, color: '#8b8fa3', marginTop: 4 }}>
                  {sol.success_count} schedulable · {sol.fail_count} unschedulable · {sol.resource_efficiency}% efficiency
                </div>
                <span className="nadi-apply" onClick={() => handleApplySolution(sol)}>
                  Apply this schedule →
                </span>
              </div>
            ))}
          </div>
        )}

        {!simResult && (
          <p className="nadi-hint">Simulation runs on the live schedule graph — nothing is booked until applied.</p>
        )}
      </aside>
    </div>
  );
}
