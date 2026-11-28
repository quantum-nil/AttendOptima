import React, { useMemo } from 'react';
import { CalendarDays, RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  WEEKDAYS,
  toISODate,
  simulateByDayPlan,
  calcPercentage,
} from '../utils/attendanceMath';
import { findBestSkipDays } from '../utils/attendanceAgent';

const NEXT_STATUS = {
  attend: 'skip',
  skip: 'holiday',
  holiday: 'attend',
};

const STATUS_LABEL = {
  attend: 'Attend',
  skip: 'Skip Day',
  holiday: 'Holiday',
};

export default function UpcomingPlanner({
  subjects,
  dates,
  dayStatusMap,
  onToggleDay,
  onResetDays,
  onApplySkips,
  targetPct = 75,
}) {
  const simulation = useMemo(
    () => simulateByDayPlan(subjects, dates, dayStatusMap, targetPct),
    [subjects, dates, dayStatusMap, targetPct]
  );

  const countClassesOnDay = (date) => {
    const dayName = WEEKDAYS[date.getDay()];
    return subjects.reduce((sum, s) => sum + Number(s.weeklySchedule?.[dayName] || 0), 0);
  };

  const skippedDaysCount = dates.filter((d) => dayStatusMap[toISODate(d)] === 'skip').length;
  const holidayDaysCount = dates.filter((d) => dayStatusMap[toISODate(d)] === 'holiday').length;
  const atRiskAfterPlan = simulation.filter((s) => !s.safe).length;

  return (
    <section className="planner-card" aria-labelledby="planner-heading">
      <div className="section-header">
        <div>
          <h2 id="planner-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CalendarDays size={20} color="var(--primary)" aria-hidden="true" />
            Upcoming Days Leave &amp; What-If Simulator
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Click any upcoming date to cycle between <strong>Attend</strong> →{' '}
            <strong>Skip Day</strong> → <strong>Holiday</strong> and see the exact impact on every
            subject.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {skippedDaysCount > 0 && (
            <span className="badge badge-danger">{skippedDaysCount} Skip Day(s)</span>
          )}
          {holidayDaysCount > 0 && (
            <span className="badge badge-primary">{holidayDaysCount} Holiday(s)</span>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onResetDays}>
            <RotateCcw size={14} aria-hidden="true" />
            Reset All to Attend
          </button>
          {/* Quick Logger Buttons */}
          <button type="button" className="btn btn-success btn-sm" onClick={() => onQuickLog?.('attended')}>
            +1 Attended
          </button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => onQuickLog?.('missed')}>
            +1 Missed
          </button>
          {/* Re‑sync UMS */}
          <button type="button" className="btn btn-primary btn-sm" onClick={onResync?.}>
            Re‑sync UMS
          </button>
        </div>
      </div>

      <div className="days-strip">
        {dates.map((d) => {
          const iso = toISODate(d);
          const dayName = WEEKDAYS[d.getDay()];
          const classCount = countClassesOnDay(d);
          const status = dayStatusMap[iso] || (classCount === 0 ? 'holiday' : 'attend');
          const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

          return (
            <button
              key={iso}
              type="button"
              className={`day-tile status-${status}`}
              onClick={() => onToggleDay(iso, NEXT_STATUS[status])}
              title={`Click to change ${label} (${dayName})`}
            >
              <div className="day-tile-top">
                <span>{dayName}</span>
                <span className="mono">{classCount} cls</span>
              </div>
              <div className="day-tile-date">{label}</div>
              <div
                className="day-tile-status"
                style={{
                  color:
                    status === 'attend'
                      ? 'var(--emerald)'
                      : status === 'skip'
                      ? 'var(--rose)'
                      : 'var(--text-muted)',
                }}
              >
                {STATUS_LABEL[status]}
              </div>
            </button>
          );
        })}
      </div>

      {/* Live Impact Table */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.5rem',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
            Projected Subject Attendance Under This Plan
          </span>
          {atRiskAfterPlan === 0 ? (
            <span className="badge badge-safe">
              <CheckCircle2 size={13} />
              All subjects stay ≥ {targetPct}%
            </span>
          ) : (
            <span className="badge badge-danger">
              <AlertTriangle size={13} />
              {atRiskAfterPlan} subject(s) below {targetPct}%
            </span>
          )}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Current</th>
                <th>Upcoming (+Att / +Skip)</th>
                <th>Projected Ratio</th>
                <th>Projected %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((sub) => {
                const sim = simulation.find((x) => x.subjectId === sub.id);
                if (!sim) return null;
                const curPct = calcPercentage(sub.attended, sub.conducted);
                return (
                  <tr key={sub.id}>
                    <td>
                      <strong className="mono">{sub.code}</strong> — {sub.name}
                    </td>
                    <td className="mono">
                      {curPct.toFixed(2)}% ({sub.attended}/{sub.conducted})
                    </td>
                    <td className="mono">
                      +{sim.addAttended} / +{sim.addSkipped}
                    </td>
                    <td className="mono">
                      {sim.projAttended}/{sim.projConducted}
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {sim.projPct.toFixed(2)}%{' '}
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: sim.delta >= 0 ? 'var(--emerald)' : 'var(--rose)',
                        }}
                      >
                        ({sim.delta >= 0 ? '+' : ''}
                        {sim.delta.toFixed(2)}%)
                      </span>
                    </td>
                    <td>
                      {sim.safe ? (
                        <span className="badge badge-safe">Safe ≥ {targetPct}%</span>
                      ) : (
                        <span className="badge badge-danger">Below {targetPct}%</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
