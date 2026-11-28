import React, { useEffect, useMemo, useState } from 'react';
import {
  LogOut,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import LoginPortal from './components/LoginPortal';
import PossibilityModal from './components/PossibilityModal';
import SubjectEditorModal from './components/SubjectEditorModal';
import UpcomingPlanner from './components/UpcomingPlanner';
import ThemeToggle from './components/ThemeToggle';
import AiAgentPanel from './components/AiAgentPanel';
import {
  loadStudentProfile,
  saveStudentProfile,
  resetStudentProfile,
} from './data/sampleProfiles';
import {
  getUpcomingDates,
  countUpcomingClasses,
  analyzeSubjectPossibilities,
  calcPercentage,
  toISODate,
} from './utils/attendanceMath';

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('attendoptima_theme') || 'dark';
    } catch {
      return 'dark';
    }
  });
  const [profile, setProfile] = useState(null);
  const [forecastDays, setForecastDays] = useState(14);
  const [targetPct, setTargetPct] = useState(75);
  const [dayStatusMap, setDayStatusMap] = useState({});

  const [possibilitySubject, setPossibilitySubject] = useState(null);
  const [editorState, setEditorState] = useState({ open: false, subject: null });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('attendoptima_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const dates = useMemo(() => getUpcomingDates({ days: forecastDays }), [forecastDays]);

  const holidaySet = useMemo(() => {
    const set = new Set();
    Object.entries(dayStatusMap).forEach(([iso, status]) => {
      if (status === 'holiday') set.add(iso);
    });
    return set;
  }, [dayStatusMap]);

  const subjectAnalyses = useMemo(() => {
    if (!profile) return [];
    return profile.subjects.map((subject) => {
      const { total: upcomingCount } = countUpcomingClasses(subject, dates, holidaySet);
      const analysis = analyzeSubjectPossibilities(subject, upcomingCount, targetPct);
      return { subject, upcomingCount, analysis };
    });
  }, [profile, dates, holidaySet, targetPct]);

  const summary = useMemo(() => {
    if (!profile || profile.subjects.length === 0) {
      return {
        aggPct: 100,
        totalAttended: 0,
        totalConducted: 0,
        safeNowCount: 0,
        totalUpcoming: 0,
        optimumAttendTotal: 0,
        optimumSkipTotal: 0,
        subjectsNeedingRecovery: 0,
      };
    }

    let totalAttended = 0;
    let totalConducted = 0;
    let safeNowCount = 0;
    let totalUpcoming = 0;
    let optimumAttendTotal = 0;
    let optimumSkipTotal = 0;
    let subjectsNeedingRecovery = 0;

    for (const { subject, upcomingCount, analysis } of subjectAnalyses) {
      totalAttended += subject.attended;
      totalConducted += subject.conducted;
      if (analysis.isCurrentlySafe) safeNowCount += 1;
      totalUpcoming += upcomingCount;
      if (analysis.optimum) {
        optimumAttendTotal += analysis.optimum.attendCount;
        optimumSkipTotal += analysis.optimum.skipCount;
      }
      if (!analysis.canMaintainTarget) {
        subjectsNeedingRecovery += 1;
      }
    }

    return {
      aggPct: calcPercentage(totalAttended, totalConducted),
      totalAttended,
      totalConducted,
      safeNowCount,
      totalUpcoming,
      optimumAttendTotal,
      optimumSkipTotal,
      subjectsNeedingRecovery,
    };
  }, [profile, subjectAnalyses]);

  const handleLogin = (payload) => {
    if (payload.isLive) {
      const liveProfile = {
        regNo: payload.regNo,
        studentName: payload.studentName || `Student (${payload.regNo})`,
        semester: 'Adamas University UMS (Live)',
        targetPct: 75,
        subjects: payload.subjects || [],
        isLive: true,
        sourceUrl: payload.sourceUrl,
      };
      setProfile(liveProfile);
      saveStudentProfile(liveProfile);
      setTargetPct(75);
      setDayStatusMap({});
      return;
    }
    const loaded = loadStudentProfile(payload.regNo);
    setProfile(loaded);
    setTargetPct(loaded.targetPct || 75);
    setDayStatusMap({});
  };

  const handleLogout = () => {
    setProfile(null);
    setPossibilitySubject(null);
    setEditorState({ open: false, subject: null });
  };

  const updateSubjects = (nextSubjects) => {
    const nextProfile = { ...profile, subjects: nextSubjects, targetPct };
    setProfile(nextProfile);
    saveStudentProfile(nextProfile);
  };

  const handleSaveSubject = (saved) => {
    const exists = profile.subjects.some((s) => s.id === saved.id);
    const next = exists
      ? profile.subjects.map((s) => (s.id === saved.id ? saved : s))
      : [...profile.subjects, saved];
    updateSubjects(next);
  };

  const handleDeleteSubject = (id) => {
    updateSubjects(profile.subjects.filter((s) => s.id !== id));
  };

  const handleResetProfile = () => {
    const fresh = resetStudentProfile(profile.regNo);
    setProfile(fresh);
    setTargetPct(75);
    setDayStatusMap({});
  };

  const handleToggleDay = (iso, nextStatus) => {
    setDayStatusMap((prev) => ({ ...prev, [iso]: nextStatus }));
  };

  const handleResetDays = () => {
    setDayStatusMap({});
  };

  const handleApplySkipsFromAgent = (skipIsos) => {
    setDayStatusMap((prev) => {
      const next = {};
      dates.forEach((d) => {
        const iso = toISODate(d);
        if (prev[iso] === 'holiday') {
          next[iso] = 'holiday';
        } else if (skipIsos.includes(iso)) {
          next[iso] = 'skip';
        } else {
          next[iso] = 'attend';
        }
      });
      return next;
    });
  };

  if (!profile) {
    return <LoginPortal onLogin={handleLogin} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <div>
      {/* Sticky Top Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">
              75%
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.2 }}>
                AttendOptima
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Attendance Monitoring &amp; Possibility Assistant
              </div>
            </div>
          </div>

          <div className="student-meta">
            {profile.isLive && <span className="badge badge-safe">Live Adamas UMS</span>}
            <span className="reg-badge">
              <span>{profile.studentName}</span>
              <span className="mono" style={{ color: 'var(--accent-1)' }}>
                {profile.regNo}
              </span>
            </span>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button
              type="button"
              className="btn btn-glass btn-sm"
              onClick={handleResetProfile}
              title="Reset subjects to default sample data"
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset Data
            </button>
            <button type="button" className="btn btn-glass btn-sm" onClick={handleLogout}>
              <LogOut size={15} aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Forecast & Target Controls */}
        <section className="controls-bar" aria-label="Forecast settings">
          <div className="control-group">
            <span className="control-label">Upcoming Window:</span>
            <div className="segmented" role="group" aria-label="Forecast days">
              {[7, 14, 21, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={forecastDays === d}
                  onClick={() => setForecastDays(d)}
                >
                  {d} Days
                </button>
              ))}
            </div>
          </div>

          <div className="control-group">
            <label htmlFor="target-pct-input" className="control-label">
              Strict Target %:
            </label>
            <input
              id="target-pct-input"
              type="number"
              min="50"
              max="95"
              step="1"
              className="input mono"
              style={{ width: '80px', minHeight: '36px', padding: '0.25rem 0.5rem' }}
              value={targetPct}
              onChange={(e) => setTargetPct(Math.max(50, Math.min(95, Number(e.target.value) || 75)))}
            />
            {targetPct !== 75 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setTargetPct(75)}
              >
                Reset to 75%
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setEditorState({ open: true, subject: null })}
            >
              <Plus size={15} aria-hidden="true" />
              Add Subject
            </button>
          </div>
        </section>

        {/* Summary KPI Cards */}
        <section className="summary-grid" aria-label="Attendance summary">
          <div className="stat-card">
            <div className="stat-title">Aggregate Attendance</div>
            <div
              className="stat-value mono"
              style={{ color: summary.aggPct >= targetPct ? 'var(--emerald)' : 'var(--rose)' }}
            >
              {summary.aggPct.toFixed(2)}%
            </div>
            <div className="stat-sub mono">
              {summary.totalAttended} / {summary.totalConducted} total classes
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-title">Subjects ≥ {targetPct}% Now</div>
            <div className="stat-value mono">
              {summary.safeNowCount} / {profile.subjects.length}
            </div>
            <div className="stat-sub">
              {profile.subjects.length - summary.safeNowCount === 0
                ? 'All subjects currently safe'
                : `${profile.subjects.length - summary.safeNowCount} subject(s) need recovery`}
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-title">Upcoming ({forecastDays} Days)</div>
            <div className="stat-value mono">{summary.totalUpcoming}</div>
            <div className="stat-sub">Scheduled classes across all subjects</div>
          </div>

          <div className="stat-card highlight-optimum">
            <div className="stat-title" style={{ color: 'var(--primary)' }}>
              Optimum {targetPct}% Path
            </div>
            <div className="stat-value mono" style={{ color: 'var(--primary)' }}>
              {summary.optimumAttendTotal} / {summary.totalUpcoming}
            </div>
            <div className="stat-sub">
              Attend min <strong className="mono">{summary.optimumAttendTotal}</strong> · Max safe
              skips: <strong className="mono">{summary.optimumSkipTotal}</strong>
            </div>
          </div>
        </section>

        {/* Default Optimum Strategy Banner */}
        <section className="optimum-banner" aria-label="Default Optimum Possibility">
          <div>
            <div className="optimum-banner-title">
              <Sparkles size={18} aria-hidden="true" />
              Default Optimum Possibility — Strictly Maintain {targetPct}% Attendance
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Over the next <strong>{forecastDays} days</strong> ({summary.totalUpcoming} scheduled
              classes), your optimum per-subject strategy requires attending at least{' '}
              <strong className="mono">{summary.optimumAttendTotal}</strong> classes and allows up
              to <strong className="mono">{summary.optimumSkipTotal}</strong> safe skips.
              {summary.subjectsNeedingRecovery > 0 && (
                <>
                  {' '}
                  Note: <strong style={{ color: 'var(--rose)' }}>{summary.subjectsNeedingRecovery}</strong>{' '}
                  subject(s) cannot cross {targetPct}% within this {forecastDays}-day window alone—their
                  optimum is <strong>100% attendance</strong> for maximum recovery.
                </>
              )}
            </p>
          </div>
        </section>

        {/* Desktop Split-Pane: Subjects (Left) + Live Day-by-Day Simulator (Right) */}
        <div className="dashboard-split">
          {/* Subject Cards */}
          <section aria-labelledby="subjects-heading">
            <div className="section-header" style={{ marginBottom: '0.85rem' }}>
              <h2 id="subjects-heading">
                Subjects Listed on {profile.regNo} ({profile.subjects.length})
              </h2>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Click &ldquo;All Possibilities&rdquo; to explore every outcome
              </span>
            </div>

            <div className="subjects-grid">
              {subjectAnalyses.map(({ subject, upcomingCount, analysis }) => {
                const barColor = analysis.isCurrentlySafe
                  ? analysis.currentPct < targetPct + 2
                    ? 'var(--amber)'
                    : 'var(--emerald)'
                  : 'var(--rose)';

                return (
                  <article key={subject.id} className="subject-card">
                    <div className="subject-head">
                      <div>
                        <div className="subject-code mono">{subject.code}</div>
                        <h3 className="subject-name">{subject.name}</h3>
                        <div className="subject-faculty">{subject.faculty}</div>
                      </div>
                      <div>
                        <div className="pct-big mono" style={{ color: barColor }}>
                          {analysis.currentPct.toFixed(2)}%
                        </div>
                        <div
                          className="mono"
                          style={{
                            fontSize: '0.8rem',
                            color: 'var(--text-muted)',
                            textAlign: 'right',
                          }}
                        >
                          {subject.attended} / {subject.conducted}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar with 75% Marker */}
                    <div style={{ paddingTop: '0.75rem' }}>
                      <div className="progress-track" aria-hidden="true">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${Math.min(100, analysis.currentPct)}%`,
                            background: barColor,
                          }}
                        />
                        <div
                          className="progress-marker"
                          style={{ left: `${targetPct}%` }}
                          data-label={`${targetPct}%`}
                        />
                      </div>
                    </div>

                    {/* Current Status Pills */}
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {analysis.isCurrentlySafe ? (
                        <span className="badge badge-safe">
                          <CheckCircle2 size={13} />
                          Safe Now · Can bunk {analysis.safeBunksNow}
                        </span>
                      ) : (
                        <span className="badge badge-danger">
                          <AlertTriangle size={13} />
                          Shortage · Need {analysis.classesNeededNow}
                        </span>
                      )}
                      <span className="badge badge-primary mono">
                        +{upcomingCount} upcoming ({forecastDays}d)
                      </span>
                    </div>

                    {/* Default Optimum Box */}
                    {analysis.optimum && (
                      <div
                        className={`optimum-box ${
                          analysis.canMaintainTarget ? 'is-safe' : 'is-recovery'
                        }`}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontWeight: 700,
                          }}
                        >
                          <TrendingUp size={15} aria-hidden="true" />
                          <span>
                            {analysis.canMaintainTarget
                              ? `Optimum (${targetPct}% Strict):`
                              : 'Recovery Optimum:'}
                          </span>
                        </div>
                        {upcomingCount === 0 ? (
                          <span>No classes scheduled in this {forecastDays}-day window.</span>
                        ) : analysis.canMaintainTarget ? (
                          <span>
                            Attend{' '}
                            <strong className="mono">
                              {analysis.optimum.attendCount}/{upcomingCount}
                            </strong>{' '}
                            (skip <strong className="mono">{analysis.optimum.skipCount}</strong>) →{' '}
                            <strong className="mono">{analysis.optimum.projPct.toFixed(2)}%</strong>
                          </span>
                        ) : (
                          <span>
                            Attend all{' '}
                            <strong className="mono">
                              {upcomingCount}/{upcomingCount}
                            </strong>{' '}
                            → <strong className="mono">{analysis.optimum.projPct.toFixed(2)}%</strong>{' '}
                            ({analysis.remainingAfterOptimum} more needed after)
                          </span>
                        )}
                      </div>
                    )}

                    <div className="subject-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setPossibilitySubject({ subject, upcomingCount })}
                      >
                        <SlidersHorizontal size={14} aria-hidden="true" />
                        All Possibilities
                      </button>

                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-glass btn-sm"
                          onClick={() => setEditorState({ open: true, subject })}
                          aria-label={`Edit ${subject.name}`}
                        >
                          <Pencil size={14} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => handleDeleteSubject(subject.id)}
                          aria-label={`Delete ${subject.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Interactive Day-by-Day Leave Planner (Sticky Split Pane on Desktop) */}
          <div className="split-sticky">
            <UpcomingPlanner
              subjects={profile.subjects}
              dates={dates}
              dayStatusMap={dayStatusMap}
              onToggleDay={handleToggleDay}
              onResetDays={handleResetDays}
              targetPct={targetPct}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      <PossibilityModal
        subject={possibilitySubject?.subject || null}
        scheduledUpcoming={possibilitySubject?.upcomingCount ?? 0}
        targetPct={targetPct}
        isOpen={Boolean(possibilitySubject)}
        onClose={() => setPossibilitySubject(null)}
      />

      <SubjectEditorModal
        subject={editorState.subject}
        isOpen={editorState.open}
        onClose={() => setEditorState({ open: false, subject: null })}
        onSave={handleSaveSubject}
      />

      <AiAgentPanel
        subjects={profile.subjects}
        dates={dates}
        dayStatusMap={dayStatusMap}
        targetPct={targetPct}
        onApplySkips={handleApplySkipsFromAgent}
        onResetDays={handleResetDays}
        onOpenPossibilities={(subject, upcomingCount) =>
          setPossibilitySubject({ subject, upcomingCount })
        }
      />
    </div>
  );
}
