import {
  WEEKDAYS,
  toISODate,
  calcPercentage,
  meetsTarget,
  calcSafeBunksNow,
  calcClassesNeededNow,
  countUpcomingClasses,
  analyzeSubjectPossibilities,
  simulateByDayPlan,
} from './attendanceMath.js';

const FULL_DAY_NAMES = {
  sun: 'Sun',
  sunday: 'Sun',
  mon: 'Mon',
  monday: 'Mon',
  tue: 'Tue',
  tues: 'Tue',
  tuesday: 'Tue',
  wed: 'Wed',
  wednesday: 'Wed',
  thu: 'Thu',
  thur: 'Thu',
  thurs: 'Thu',
  thursday: 'Thu',
  fri: 'Fri',
  friday: 'Fri',
  sat: 'Sat',
  saturday: 'Sat',
};

/**
 * Generate proactive monitoring alerts for the user's current attendance state.
 */
export function generateProactiveAlerts(subjects, dates, dayStatusMap, targetPct = 75) {
  const alerts = [];
  const holidaySet = new Set(
    Object.entries(dayStatusMap)
      .filter(([, st]) => st === 'holiday')
      .map(([iso]) => iso)
  );

  for (const sub of subjects) {
    const curPct = calcPercentage(sub.attended, sub.conducted);
    const safeNow = meetsTarget(sub.attended, sub.conducted, targetPct);

    if (!safeNow) {
      const needed = calcClassesNeededNow(sub.attended, sub.conducted, targetPct);
      const { total: upcoming } = countUpcomingClasses(sub, dates, holidaySet);
      alerts.push({
        id: `shortage-${sub.id}`,
        severity: 'danger',
        title: `${sub.code} is below ${targetPct}% (${curPct.toFixed(2)}%)`,
        detail: `Attend ${needed} consecutive class(es) to recover. (${upcoming} scheduled in window)`,
        subjectId: sub.id,
      });
      continue;
    }

    // Check 1-class cliff: if missing 1 class drops below targetPct
    const afterOneSkip = calcPercentage(sub.attended, sub.conducted + 1);
    if (!meetsTarget(sub.attended, sub.conducted + 1, targetPct)) {
      alerts.push({
        id: `cliff-${sub.id}`,
        severity: 'warn',
        title: `${sub.code} is on the ${targetPct}% cliff (${curPct.toFixed(2)}%)`,
        detail: `Missing even 1 class drops it to ${afterOneSkip.toFixed(2)}%. Attend the next class!`,
        subjectId: sub.id,
      });
    }
  }

  // Check if there are full days that can be safely skipped
  const safeDays = findBestSkipDays(subjects, dates, holidaySet, targetPct);
  if (safeDays.skipDates.length > 0) {
    const labels = safeDays.skipDates
      .slice(0, 3)
      .map((d) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
    alerts.push({
      id: 'safe-days-opt',
      severity: 'safe',
      title: `You can safely take ${safeDays.skipDates.length} full day(s) off`,
      detail: `Best candidates: ${labels.join(', ')}${safeDays.skipDates.length > 3 ? '…' : ''} while keeping all subjects ≥ ${targetPct}%.`,
      action: {
        type: 'APPLY_SKIPS',
        label: `Apply ${safeDays.skipDates.length}-Day Safe Leave`,
        isos: safeDays.skipDates.map(toISODate),
      },
    });
  }

  return alerts;
}

/**
 * Greedy optimizer: finds the maximum number of full upcoming class days
 * that can be skipped simultaneously while keeping ALL subjects >= targetPct
 * (for subjects that are already >= targetPct; subjects in shortage are protected
 * from any additional skips).
 */
export function findBestSkipDays(subjects, dates, holidaySet = new Set(), targetPct = 75) {
  const workingMap = {};
  const candidateDates = [];

  for (const d of dates) {
    const iso = toISODate(d);
    if (holidaySet.has(iso)) {
      workingMap[iso] = 'holiday';
      continue;
    }
    const dayName = WEEKDAYS[d.getDay()];
    const hasAnyClass = subjects.some((s) => Number(s.weeklySchedule?.[dayName] || 0) > 0);
    if (hasAnyClass) {
      workingMap[iso] = 'attend';
      candidateDates.push(d);
    } else {
      workingMap[iso] = 'holiday';
    }
  }

  // Only protect subjects that can stay >= targetPct when attending all days
  const baselineSim = simulateByDayPlan(subjects, dates, workingMap, targetPct);
  const protectableIds = new Set(baselineSim.filter((s) => s.safe).map((s) => s.subjectId));

  const skipDates = [];
  for (const d of candidateDates) {
    const iso = toISODate(d);
    const trialMap = { ...workingMap, [iso]: 'skip' };
    const sim = simulateByDayPlan(subjects, dates, trialMap, targetPct);

    // Check: all protectable subjects stay >= targetPct, AND no shortage subject loses a class
    const ok = sim.every((res) => {
      if (protectableIds.has(res.subjectId)) return res.safe;
      // For subjects already in shortage, do not skip any of their classes
      const dayName = WEEKDAYS[d.getDay()];
      const sub = subjects.find((s) => s.id === res.subjectId);
      return Number(sub?.weeklySchedule?.[dayName] || 0) === 0;
    });

    if (ok) {
      workingMap[iso] = 'skip';
      skipDates.push(d);
    }
  }

  const finalSim = simulateByDayPlan(subjects, dates, workingMap, targetPct);
  return { skipDates, dayMap: workingMap, simulation: finalSim };
}

function matchSubjectInQuery(queryLower, subjects) {
  return subjects.find(
    (s) =>
      queryLower.includes(s.code.toLowerCase()) ||
      s.name
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.length >= 4 && queryLower.includes(w))
  );
}

function matchDatesInQuery(queryLower, dates) {
  const matched = [];
  if (/\btomorrow\b/.test(queryLower) && dates.length > 0) {
    matched.push(dates[0]);
  }
  if (/\bnext\s+(\d+)\s+days?\b/.test(queryLower)) {
    const m = queryLower.match(/\bnext\s+(\d+)\s+days?\b/);
    const n = Math.min(dates.length, Math.max(1, Number(m[1])));
    for (let i = 0; i < n; i += 1) {
      if (!matched.includes(dates[i])) matched.push(dates[i]);
    }
  }

  for (const [token, dayAbbr] of Object.entries(FULL_DAY_NAMES)) {
    const re = new RegExp(`\\b${token}\\b`, 'i');
    if (re.test(queryLower)) {
      const found = dates.find((d) => WEEKDAYS[d.getDay()] === dayAbbr && !matched.includes(d));
      if (found) matched.push(found);
    }
  }
  return matched;
}

/**
 * Local deterministic AI Attendance Agent grounded in exact attendanceMath.js.
 */
export function answerAgentQuery(rawQuery, { subjects, dates, dayStatusMap, targetPct = 75 }) {
  const query = rawQuery.trim();
  const q = query.toLowerCase();

  const holidaySet = new Set(
    Object.entries(dayStatusMap)
      .filter(([, st]) => st === 'holiday')
      .map(([iso]) => iso)
  );

  // 1. Reset simulator intent
  if (/\b(reset|clear)\b.*\b(plan|skip|leave|simulator|days)\b/.test(q)) {
    return {
      text: 'You can reset all upcoming days in the simulator back to **Attend** right now.',
      actions: [{ type: 'RESET_DAYS', label: 'Reset All Days to Attend' }],
    };
  }

  // 2. Optimize / Best days to skip / Safe leaves
  if (
    /\b(best|optimum|optimal|safe|max|maximum|plan|which)\b.*\b(skip|leave|bunk|off|holiday|days?)\b/.test(
      q
    ) ||
    /\boptimize\b/.test(q)
  ) {
    const { skipDates } = findBestSkipDays(subjects, dates, holidaySet, targetPct);
    if (skipDates.length === 0) {
      return {
        text: `Right now, no full class day in the next ${dates.length} days can be skipped without either dropping a subject below ${targetPct}% or skipping a class you need for recovery. Try attending consecutive classes first or check individual subject possibilities.`,
        actions: [],
      };
    }

    const formatted = skipDates
      .map((d) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))
      .join(', ');

    return {
      text: `I found **${skipDates.length} full day(s)** you can safely skip in this ${dates.length}-day window while keeping every safe subject ≥ ${targetPct}%:\n\n• **Recommended Skip Days:** ${formatted}\n\nClick below to preview this exact plan in your simulator.`,
      actions: [
        {
          type: 'APPLY_SKIPS',
          label: `Apply ${skipDates.length}-Day Skip Plan`,
          isos: skipDates.map(toISODate),
        },
      ],
    };
  }

  // 3. Specific day/date leave check ("Can I skip Friday?", "What if I skip tomorrow?")
  const mentionedDates = matchDatesInQuery(q, dates);
  if (mentionedDates.length > 0 && /\b(skip|leave|miss|bunk|off|absent|take)\b/.test(q)) {
    const trialMap = { ...dayStatusMap };
    mentionedDates.forEach((d) => {
      trialMap[toISODate(d)] = 'skip';
    });
    const sim = simulateByDayPlan(subjects, dates, trialMap, targetPct);
    const unsafe = sim.filter((s) => !s.safe);
    const dateLabels = mentionedDates
      .map((d) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))
      .join(', ');

    if (unsafe.length === 0) {
      return {
        text: `**Yes, you're safe!** Skipping **${dateLabels}** keeps **all ${subjects.length} subjects ≥ ${targetPct}%** over this ${dates.length}-day window.`,
        actions: [
          {
            type: 'APPLY_SKIPS',
            label: `Mark ${dateLabels} as Skip`,
            isos: mentionedDates.map(toISODate),
          },
        ],
      };
    }

    const riskList = unsafe
      .map((u) => {
        const sub = subjects.find((s) => s.id === u.subjectId);
        return `• **${sub?.code}** (${sub?.name}): drops to **${u.projPct.toFixed(2)}%** (${u.projAttended}/${u.projConducted})`;
      })
      .join('\n');

    return {
      text: `**Careful:** Skipping **${dateLabels}** puts **${unsafe.length} subject(s)** below ${targetPct}%:\n\n${riskList}`,
      actions: [
        {
          type: 'APPLY_SKIPS',
          label: 'Preview in Simulator Anyway',
          isos: mentionedDates.map(toISODate),
        },
      ],
    };
  }

  // 4. Specific subject inquiry
  const matchedSubject = matchSubjectInQuery(q, subjects);
  if (matchedSubject) {
    const customTargetMatch = q.match(/(\d{2})\s*%/);
    const effectiveTarget = customTargetMatch ? Number(customTargetMatch[1]) : targetPct;
    const { total: upcoming } = countUpcomingClasses(matchedSubject, dates, holidaySet);
    const analysis = analyzeSubjectPossibilities(matchedSubject, upcoming, effectiveTarget);

    let msg = `**${matchedSubject.code} — ${matchedSubject.name}**\n`;
    msg += `• Current: **${analysis.currentPct.toFixed(2)}%** (${matchedSubject.attended}/${matchedSubject.conducted})\n`;
    if (analysis.isCurrentlySafe) {
      msg += `• Status: Safe now — you can bunk **${analysis.safeBunksNow}** class(es) right now.\n`;
    } else {
      msg += `• Status: Shortage — you need **${analysis.classesNeededNow}** consecutive class(es) to reach ${effectiveTarget}%.\n`;
    }
    if (upcoming > 0 && analysis.optimum) {
      if (analysis.canMaintainTarget) {
        msg += `• **${dates.length}-Day Optimum (${effectiveTarget}%):** Attend **${analysis.optimum.attendCount}/${upcoming}** (skip **${analysis.optimum.skipCount}**) → **${analysis.optimum.projPct.toFixed(2)}%**.`;
      } else {
        msg += `• **${dates.length}-Day Recovery Optimum:** Attend all **${upcoming}/${upcoming}** → **${analysis.optimum.projPct.toFixed(2)}%** (${analysis.remainingAfterOptimum} more needed afterward).`;
      }
    }

    return {
      text: msg,
      actions: [
        {
          type: 'OPEN_POSSIBILITIES',
          label: `Explore All ${matchedSubject.code} Possibilities`,
          subjectId: matchedSubject.id,
          upcomingCount: upcoming,
        },
      ],
    };
  }

  // 5. Risk / Shortage / Summary inquiry
  if (/\b(risk|shortage|danger|recover|status|summary|overall|at risk|below)\b/.test(q)) {
    const below = [];
    const safe = [];
    subjects.forEach((s) => {
      const pct = calcPercentage(s.attended, s.conducted);
      if (meetsTarget(s.attended, s.conducted, targetPct)) {
        safe.push({ s, pct, bunks: calcSafeBunksNow(s.attended, s.conducted, targetPct) });
      } else {
        below.push({ s, pct, need: calcClassesNeededNow(s.attended, s.conducted, targetPct) });
      }
    });

    const lines = [];
    if (below.length > 0) {
      lines.push(`**Needs Recovery (< ${targetPct}%):**`);
      below.forEach((b) =>
        lines.push(`• **${b.s.code}** (${b.pct.toFixed(2)}%): attend **${b.need}** consecutive class(es)`)
      );
    } else {
      lines.push(`All **${subjects.length} subjects** are currently **≥ ${targetPct}%**!`);
    }

    if (safe.length > 0) {
      lines.push(`\n**Safe Buffer:**`);
      safe.forEach((x) =>
        lines.push(`• **${x.s.code}** (${x.pct.toFixed(2)}%): **${x.bunks}** safe bunk(s)`)
      );
    }

    return { text: lines.join('\n'), actions: [] };
  }

  // 6. Default helpful guidance
  return {
    text: `I'm monitoring all **${subjects.length} subjects** over the next **${dates.length} days** (target **${targetPct}%**). Ask me things like:\n• *"Which days can I skip safely?"*\n• *"Can I take leave tomorrow or on Friday?"*\n• *"Which subjects are at risk?"*\n• *"Check ${subjects[0]?.code || 'CS301'} for 80%"*`,
    actions: [],
  };
}
