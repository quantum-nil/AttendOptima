export const SAMPLE_CREDENTIALS = {
  regNo: '2023BCS0142',
  password: 'demo-password',
};

const DEFAULT_SUBJECTS = [
  {
    id: 'sub-cs301',
    code: 'CS301',
    name: 'Data Structures & Algorithms',
    faculty: 'Dr. R. Subramanian',
    attended: 34,
    conducted: 42, // 80.95%
    weeklySchedule: { Mon: 1, Tue: 0, Wed: 1, Thu: 1, Fri: 1, Sat: 0 },
  },
  {
    id: 'sub-cs302',
    code: 'CS302',
    name: 'Operating Systems',
    faculty: 'Prof. M. Chatterjee',
    attended: 27,
    conducted: 36, // 75.00% exact boundary
    weeklySchedule: { Mon: 1, Tue: 1, Wed: 0, Thu: 1, Fri: 0, Sat: 0 },
  },
  {
    id: 'sub-cs303',
    code: 'CS303',
    name: 'Database Management Systems',
    faculty: 'Dr. A. Deshmukh',
    attended: 22,
    conducted: 32, // 68.75% (needs recovery)
    weeklySchedule: { Mon: 0, Tue: 1, Wed: 1, Thu: 0, Fri: 1, Sat: 1 },
  },
  {
    id: 'sub-cs304',
    code: 'CS304',
    name: 'Computer Networks',
    faculty: 'Prof. S. Nair',
    attended: 29,
    conducted: 34, // 85.29%
    weeklySchedule: { Mon: 1, Tue: 1, Wed: 1, Thu: 0, Fri: 0, Sat: 0 },
  },
  {
    id: 'sub-ma301',
    code: 'MA301',
    name: 'Discrete Mathematics',
    faculty: 'Dr. K. Iyer',
    attended: 24,
    conducted: 31, // 77.42%
    weeklySchedule: { Mon: 0, Tue: 1, Wed: 0, Thu: 1, Fri: 1, Sat: 0 },
  },
  {
    id: 'sub-cs305l',
    code: 'CS305L',
    name: 'Systems & Networks Lab',
    faculty: 'Prof. V. Kulkarni',
    attended: 11,
    conducted: 15, // 73.33% (just below 75%)
    weeklySchedule: { Mon: 0, Tue: 0, Wed: 1, Thu: 0, Fri: 0, Sat: 1 },
  },
];

const STORAGE_PREFIX = 'attendoptima_profile_v1_';

/**
 * Deterministic slight variation for non-sample registration numbers
 * so each registration number feels personalized, while remaining editable.
 */
function buildSubjectsForRegNo(regNo) {
  const clean = regNo.trim().toUpperCase();
  if (clean === SAMPLE_CREDENTIALS.regNo) {
    return DEFAULT_SUBJECTS.map((s) => ({ ...s, weeklySchedule: { ...s.weeklySchedule } }));
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) % 997;
  }
  return DEFAULT_SUBJECTS.map((s, idx) => {
    const shift = ((hash + idx * 7) % 5) - 2; // -2 .. +2
    const attended = Math.max(5, Math.min(s.conducted, s.attended + shift));
    return {
      ...s,
      attended,
      weeklySchedule: { ...s.weeklySchedule },
    };
  });
}

export function loadStudentProfile(regNo) {
  const normalized = regNo.trim().toUpperCase();
  const key = `${STORAGE_PREFIX}${normalized}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.subjects)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }

  const profile = {
    regNo: normalized,
    studentName: normalized === SAMPLE_CREDENTIALS.regNo ? 'Aarav Sharma' : `Student (${normalized})`,
    semester: 'Semester V · B.Tech CSE',
    targetPct: 75,
    subjects: buildSubjectsForRegNo(normalized),
  };
  saveStudentProfile(profile);
  return profile;
}

export function saveStudentProfile(profile) {
  const key = `${STORAGE_PREFIX}${profile.regNo.trim().toUpperCase()}`;
  try {
    localStorage.setItem(key, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function resetStudentProfile(regNo) {
  const normalized = regNo.trim().toUpperCase();
  const key = `${STORAGE_PREFIX}${normalized}`;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
  return loadStudentProfile(normalized);
}
