import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ACADEMIC_DAYS } from '../utils/attendanceMath';

const EMPTY_SCHEDULE = { Mon: 1, Tue: 0, Wed: 1, Thu: 0, Fri: 1, Sat: 0 };

export default function SubjectEditorModal({ subject, isOpen, onClose, onSave }) {
  const dialogRef = useRef(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [faculty, setFaculty] = useState('');
  const [attended, setAttended] = useState('0');
  const [conducted, setConducted] = useState('0');
  const [weeklySchedule, setWeeklySchedule] = useState({ ...EMPTY_SCHEDULE });
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      if (subject) {
        setCode(subject.code);
        setName(subject.name);
        setFaculty(subject.faculty || '');
        setAttended(String(subject.attended));
        setConducted(String(subject.conducted));
        setWeeklySchedule({ ...EMPTY_SCHEDULE, ...(subject.weeklySchedule || {}) });
      } else {
        setCode('');
        setName('');
        setFaculty('');
        setAttended('0');
        setConducted('0');
        setWeeklySchedule({ ...EMPTY_SCHEDULE });
      }
      setError('');
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen, subject]);

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const att = Number(attended);
    const cond = Number(conducted);
    if (!code.trim() || !name.trim()) {
      setError('Subject code and name are required.');
      return;
    }
    if (!Number.isInteger(att) || !Number.isInteger(cond) || att < 0 || cond < 0) {
      setError('Attended and conducted counts must be non-negative whole numbers.');
      return;
    }
    if (att > cond) {
      setError('Attended classes cannot exceed total conducted classes.');
      return;
    }

    onSave({
      id: subject?.id || `sub-${Date.now()}`,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      faculty: faculty.trim() || 'Faculty TBA',
      attended: att,
      conducted: cond,
      weeklySchedule,
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="editor-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="modal-header">
        <h3 id="editor-modal-title">{subject ? 'Edit Subject & Schedule' : 'Add Subject'}</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.85rem' }}>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sub-code">Subject Code *</label>
              <input
                id="sub-code"
                className="input mono"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                placeholder="CS301"
              />
            </div>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sub-name">Subject Name *</label>
              <input
                id="sub-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Data Structures & Algorithms"
              />
            </div>
          </div>

          <div className="field" style={{ marginBlockEnd: 0 }}>
            <label htmlFor="sub-faculty">Faculty Name</label>
            <input
              id="sub-faculty"
              className="input"
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              placeholder="Dr. R. Subramanian"
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sub-attended">Classes Attended *</label>
              <input
                id="sub-attended"
                type="number"
                min="0"
                step="1"
                className="input mono"
                value={attended}
                onChange={(e) => setAttended(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBlockEnd: 0 }}>
              <label htmlFor="sub-conducted">Total Conducted *</label>
              <input
                id="sub-conducted"
                type="number"
                min="0"
                step="1"
                className="input mono"
                value={conducted}
                onChange={(e) => setConducted(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 600, fontSize: '0.875rem', marginBottom: '0.45rem' }}>
              Weekly Timetable (Classes per Day)
            </div>
            <div className="schedule-grid">
              {ACADEMIC_DAYS.map((day) => (
                <label key={day} className="schedule-cell">
                  <span>{day}</span>
                  <input
                    type="number"
                    min="0"
                    max="6"
                    step="1"
                    className="mono"
                    value={weeklySchedule[day] ?? 0}
                    onChange={(e) =>
                      setWeeklySchedule((prev) => ({
                        ...prev,
                        [day]: Math.max(0, Math.min(6, Number(e.target.value) || 0)),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="field-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Subject
          </button>
        </div>
      </form>
    </dialog>
  );
}
