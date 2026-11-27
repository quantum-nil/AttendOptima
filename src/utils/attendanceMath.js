/**
 * Exact Attendance Mathematics & Possibility Engine.
 * Uses integer cross-multiplication (attended * 100 >= targetPct * conducted)
 * wherever possible to avoid floating-point boundary errors around 75.00%.
 */

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const ACADEMIC_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Format a Date object as YYYY-MM-DD in local time.
 */
export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse YYYY-MM-DD as a local Date at midnight.
 */
export function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Generate an array of upcoming Date objects starting from tomorrow (or startISO)
 * up to `days` days (or endISO).
 */
export function getUpcomingDates({ startISO, days = 14, endISO = null }) {
  const result = [];
  const start = startISO ? parseISODate(startISO) : getTomorrow();
  if (endISO) {
    const end = parseISODate(endISO);
    const cur = new Date(start);
    let guard = 0;
    while (cur <= end && guard < 180) {
      result.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
      guard += 1;
    }
  } else {
    for (let i = 0; i < days; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      result.push(d);
    }
  }
  return result;
}

export function getTomorrow() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
}

/**
 * Exact percentage calculation.
 */
export function calcPercentage(attended, conducted) {
  if (conducted <= 0) return 100;
  return (attended / conducted) * 100;
}

/**
 * Strict check: attended / conducted >= targetPct / 100.
 * Uses integer scaling by 10000 to support up to 2 decimal places in targetPct.
 */
export function meetsTarget(attended, conducted, targetPct = 75) {
  if (conducted <= 0) return true;
  const tScaled = Math.round(targetPct * 100);
  return attended * 10000 >= tScaled * conducted;
}

/**
 * Current safe bunks available right now without dropping below targetPct.
 */
export function calcSafeBunksNow(attended, conducted, targetPct = 75) {
  if (!meetsTarget(attended, conducted, targetPct)) return 0;
  const tScaled = Math.round(targetPct * 100);
  if (tScaled <= 0) return Infinity;
  // attended * 10000 >= tScaled * (conducted + b)
  const b = Math.floor((attended * 10000 - tScaled * conducted) / tScaled);
  return Math.max(0, b);
}

/**
 * Consecutive classes needed right now to reach >= targetPct.
 */
export function calcClassesNeededNow(attended, conducted, targetPct = 75) {
  if (meetsTarget(attended, conducted, targetPct)) return 0;
  const tScaled = Math.round(targetPct * 100);
  const denom = 10000 - tScaled;
  if (denom <= 0) return Infinity;
  // n * (10000 - tScaled) >= tScaled * conducted - 10000 * attended
  const num = tScaled * conducted - 10000 * attended;
  return Math.max(0, Math.ceil(num / denom));
}

/**
 * Count how many classes of `subject` are scheduled across `dates`,
 * excluding any dates marked as holidays.
 */
export function countUpcomingClasses(subject, dates, holidaySet = new Set()) {
  let total = 0;
  const perDay = [];
  for (const d of dates) {
    const iso = toISODate(d);
    if (holidaySet.has(iso)) continue;
    const dayName = WEEKDAYS[d.getDay()];
    const count = Number(subject.weeklySchedule?.[dayName] || 0);
    if (count > 0) {
      total += count;
      perDay.push({ iso, dayName, count, date: d });
    }
  }
  return { total, perDay };
}

/**
 * Generate ALL possibilities (k = 0 .. upcomingCount) for a subject,
 * and identify the DEFAULT OPTIMUM POSSIBILITY that strictly maintains targetPct (75%).
 *
 * Optimum definition:
 *  - If at least one outcome k in [0..U] satisfies >= targetPct:
 *    The optimum possibility is the MINIMUM k (fewest classes needed to attend,
 *    maximum safe skips = U - k) that strictly maintains >= targetPct.
 *  - If NO outcome in [0..U] reaches targetPct:
 *    The optimum (recovery) possibility is k = U (attend all upcoming classes)
 *    to maximize attendance and minimize remaining recovery classes.
 */
export function analyzeSubjectPossibilities(subject, upcomingCount, targetPct = 75) {
  const { attended, conducted } = subject;
  const currentPct = calcPercentage(attended, conducted);
  const isCurrentlySafe = meetsTarget(attended, conducted, targetPct);
  const safeBunksNow = calcSafeBunksNow(attended, conducted, targetPct);
  const classesNeededNow = calcClassesNeededNow(attended, conducted, targetPct);

  const possibilities = [];
  let optimum = null;

  for (let k = 0; k <= upcomingCount; k += 1) {
    const skipped = upcomingCount - k;
    const projAttended = attended + k;
    const projConducted = conducted + upcomingCount;
    const projPct = calcPercentage(projAttended, projConducted);
    const safe = meetsTarget(projAttended, projConducted, targetPct);
    const borderline = safe && projPct < targetPct + 2;

    const item = {
      attendCount: k,
      skipCount: skipped,
      projAttended,
      projConducted,
      projPct,
      safe,
      borderline,
      isOptimum: false,
      deltaFromCurrent: projPct - currentPct,
    };
    possibilities.push(item);

    if (safe && optimum === null) {
      optimum = item;
    }
  }

  let canMaintainTarget = true;
  if (optimum) {
    optimum.isOptimum = true;
  } else {
    canMaintainTarget = false;
    // Recovery optimum: attend all upcoming classes
    optimum = possibilities[possibilities.length - 1];
    if (optimum) {
      optimum.isOptimum = true;
    }
  }

  const remainingAfterOptimum = optimum
    ? calcClassesNeededNow(optimum.projAttended, optimum.projConducted, targetPct)
    : 0;

  return {
    currentPct,
    isCurrentlySafe,
    safeBunksNow,
    classesNeededNow,
    upcomingCount,
    possibilities,
    optimum,
    canMaintainTarget,
    remainingAfterOptimum,
  };
}

/**
 * Simulate day-by-day attendance given:
 *  - dates: array of Date
 *  - dayStatusMap: { [isoDate]: 'attend' | 'skip' | 'holiday' } (defaults to 'attend')
 */
export function simulateByDayPlan(subjects, dates, dayStatusMap, targetPct = 75) {
  return subjects.map((subject) => {
    let addAttended = 0;
    let addConducted = 0;
    let upcomingTotal = 0;

    for (const d of dates) {
      const iso = toISODate(d);
      const status = dayStatusMap[iso] || 'attend';
      if (status === 'holiday') continue;
      const dayName = WEEKDAYS[d.getDay()];
      const count = Number(subject.weeklySchedule?.[dayName] || 0);
      if (count <= 0) continue;

      upcomingTotal += count;
      addConducted += count;
      if (status === 'attend') {
        addAttended += count;
      }
    }

    const projAttended = subject.attended + addAttended;
    const projConducted = subject.conducted + addConducted;
    const projPct = calcPercentage(projAttended, projConducted);
    const safe = meetsTarget(projAttended, projConducted, targetPct);

    return {
      subjectId: subject.id,
      addAttended,
      addConducted,
      addSkipped: addConducted - addAttended,
      upcomingTotal,
      projAttended,
      projConducted,
      projPct,
      safe,
      delta: projPct - calcPercentage(subject.attended, subject.conducted),
    };
  });
}
