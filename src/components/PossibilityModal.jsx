import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Star, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { analyzeSubjectPossibilities } from '../utils/attendanceMath';

export default function PossibilityModal({
  subject,
  scheduledUpcoming,
  targetPct = 75,
  isOpen,
  onClose,
}) {
  const dialogRef = useRef(null);
  const [customUpcoming, setCustomUpcoming] = useState(scheduledUpcoming);
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'safe75' | 'customTarget' | 'minSkips'
  const [customTarget, setCustomTarget] = useState(80);
  const [minSkips, setMinSkips] = useState(1);
  const [selectedK, setSelectedK] = useState(0);

  useEffect(() => {
    setCustomUpcoming(scheduledUpcoming);
  }, [scheduledUpcoming, subject]);

  const analysis = useMemo(() => {
    if (!subject) return null;
    return analyzeSubjectPossibilities(subject, Math.max(0, customUpcoming), targetPct);
  }, [subject, customUpcoming, targetPct]);

  useEffect(() => {
    if (analysis?.optimum) {
      setSelectedK(analysis.optimum.attendCount);
    }
  }, [analysis]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      setFilterMode('all');
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!subject || !analysis) {
    return <dialog ref={dialogRef} className="modal" />;
  }

  const filteredPossibilities = analysis.possibilities.filter((p) => {
    if (filterMode === 'safe75') return p.safe;
    if (filterMode === 'customTarget') return p.projPct >= customTarget;
    if (filterMode === 'minSkips') return p.skipCount >= minSkips;
    return true;
  });

  const activeScenario =
    analysis.possibilities[Math.min(selectedK, analysis.possibilities.length - 1)] ||
    analysis.optimum;

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="poss-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="modal-header">
        <div>
          <span className="subject-code mono">{subject.code}</span>
          <h3 id="poss-modal-title">{subject.name} — All Possibilities</h3>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <div className="modal-body">
        {/* Default Optimum Callout */}
        {analysis.optimum && (
          <div className={`optimum-box ${analysis.canMaintainTarget ? 'is-safe' : 'is-recovery'}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
              {analysis.canMaintainTarget ? (
                <Star size={16} color="var(--emerald)" aria-hidden="true" />
              ) : (
                <AlertTriangle size={16} color="var(--amber)" aria-hidden="true" />
              )}
              <span>
                {analysis.canMaintainTarget
                  ? `Default Optimum Possibility (Strictly ≥ ${targetPct}%)`
                  : `Recovery Optimum (Attend All ${analysis.upcomingCount} Upcoming Classes)`}
              </span>
            </div>
            <div>
              {analysis.canMaintainTarget ? (
                <>
                  Attend at least{' '}
                  <strong className="mono">
                    {analysis.optimum.attendCount} / {analysis.upcomingCount}
                  </strong>{' '}
                  upcoming classes (you can safely skip{' '}
                  <strong className="mono">{analysis.optimum.skipCount}</strong>) to reach{' '}
                  <strong className="mono">{analysis.optimum.projPct.toFixed(2)}%</strong> (
                  <span className="mono">
                    {analysis.optimum.projAttended}/{analysis.optimum.projConducted}
                  </span>
                  ).
                </>
              ) : (
                <>
                  Even attending all{' '}
                  <strong className="mono">{analysis.upcomingCount}</strong> classes gives{' '}
                  <strong className="mono">{analysis.optimum.projPct.toFixed(2)}%</strong>. You will
                  still need <strong className="mono">{analysis.remainingAfterOptimum}</strong>{' '}
                  additional consecutive classes after this window to cross {targetPct}%.
                </>
              )}
            </div>
          </div>
        )}

        {/* Interactive Customizer */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.85rem',
            padding: '0.9rem',
            background: 'var(--surface-muted)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="custom-upcoming">
              Upcoming Classes (Scheduled: {scheduledUpcoming})
            </label>
            <input
              id="custom-upcoming"
              type="number"
              min="1"
              max="60"
              className="input mono"
              style={{ minHeight: '40px' }}
              value={customUpcoming}
              onChange={(e) => setCustomUpcoming(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
            />
          </div>

          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="poss-filter">Filter by Your Need</label>
            <select
              id="poss-filter"
              className="input"
              style={{ minHeight: '40px' }}
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value)}
            >
              <option value="all">Show All Possibilities (0–{analysis.upcomingCount})</option>
              <option value="safe75">Strictly ≥ {targetPct}% Only</option>
              <option value="customTarget">Custom Target %</option>
              <option value="minSkips">Minimum Skips Desired</option>
            </select>
          </div>

          {filterMode === 'customTarget' && (
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="custom-target-pct">Desired Target %</label>
              <input
                id="custom-target-pct"
                type="number"
                min="1"
                max="100"
                className="input mono"
                style={{ minHeight: '40px' }}
                value={customTarget}
                onChange={(e) => setCustomTarget(Math.max(1, Math.min(100, Number(e.target.value) || 75)))}
              />
            </div>
          )}

          {filterMode === 'minSkips' && (
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="min-skips-input">At Least Skips</label>
              <input
                id="min-skips-input"
                type="number"
                min="0"
                max={analysis.upcomingCount}
                className="input mono"
                style={{ minHeight: '40px' }}
                value={minSkips}
                onChange={(e) => setMinSkips(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
          )}
        </div>

        {/* Interactive Slider */}
        {analysis.upcomingCount > 0 && activeScenario && (
          <div
            style={{
              padding: '0.85rem 1rem',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: '0.45rem',
              }}
            >
              <label htmlFor="whatif-slider" style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                What-If Simulator: Attend{' '}
                <span className="mono">
                  {activeScenario.attendCount} / {analysis.upcomingCount}
                </span>{' '}
                (Skip <span className="mono">{activeScenario.skipCount}</span>)
              </label>
              <span
                className={`badge ${
                  activeScenario.safe
                    ? activeScenario.borderline
                      ? 'badge-warn'
                      : 'badge-safe'
                    : 'badge-danger'
                }`}
              >
                {activeScenario.projPct.toFixed(2)}% (
                {activeScenario.projAttended}/{activeScenario.projConducted})
              </span>
            </div>
            <input
              id="whatif-slider"
              type="range"
              min="0"
              max={analysis.upcomingCount}
              value={selectedK}
              onChange={(e) => setSelectedK(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--primary)' }}
            />
          </div>
        )}

        {/* Full Possibility Matrix Table */}
        <div className="table-wrap" style={{ maxHeight: '300px', overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Attend</th>
                <th>Skip</th>
                <th>Projected Ratio</th>
                <th>Projected %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredPossibilities.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No possibilities match this filter. Try relaxing your target or increasing
                    upcoming classes.
                  </td>
                </tr>
              ) : (
                filteredPossibilities.map((p) => (
                  <tr key={p.attendCount} className={p.isOptimum ? 'row-optimum' : undefined}>
                    <td className="mono">
                      {p.attendCount} / {analysis.upcomingCount}
                    </td>
                    <td className="mono">{p.skipCount}</td>
                    <td className="mono">
                      {p.projAttended} / {p.projConducted}
                    </td>
                    <td className="mono">{p.projPct.toFixed(2)}%</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {p.safe ? (
                          <span className={`badge ${p.borderline ? 'badge-warn' : 'badge-safe'}`}>
                            <CheckCircle2 size={12} />
                            {p.borderline ? 'Borderline Safe' : 'Safe ≥ 75%'}
                          </span>
                        ) : (
                          <span className="badge badge-danger">Below {targetPct}%</span>
                        )}
                        {p.isOptimum && <span className="badge badge-primary">Optimum</span>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}
