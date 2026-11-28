import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  X,
  Send,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import {
  generateProactiveAlerts,
  findBestSkipDays,
  answerAgentQuery,
} from '../utils/attendanceAgent';
import {
  calcPercentage,
  calcSafeBunksNow,
  calcClassesNeededNow,
  countUpcomingClasses,
  analyzeSubjectPossibilities,
  toISODate,
} from '../utils/attendanceMath';

const QUICK_PROMPTS = [
  'Which days can I skip safely?',
  'Which subjects are at risk?',
  'Can I skip tomorrow?',
  'Give me a status summary',
];

export default function AiAgentPanel({
  subjects,
  dates,
  dayStatusMap,
  targetPct,
  onApplySkips,
  onResetDays,
  onOpenPossibilities,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [llmEnabled, setLlmEnabled] = useState(false);
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'agent',
      text: 'Hi! I am your **AttendOptima AI Assistant**. I monitor all your subjects and upcoming classes in real time. Ask me about taking leave, recovering a shortage, or optimizing your 75% plan.',
      actions: [],
    },
  ]);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    fetch('/api/assistant/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.llmEnabled === 'boolean') {
          setLlmEnabled(d.llmEnabled);
        }
      })
      .catch(() => {
        // stay in built-in deterministic mode
      });
  }, []);

  const alerts = useMemo(
    () => generateProactiveAlerts(subjects, dates, dayStatusMap, targetPct),
    [subjects, dates, dayStatusMap, targetPct]
  );

  const urgentCount = alerts.filter((a) => a.severity === 'danger' || a.severity === 'warn').length;

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const handleAction = (action) => {
    if (!action) return;
    if (action.type === 'APPLY_SKIPS') {
      onApplySkips(action.isos);
    } else if (action.type === 'RESET_DAYS') {
      onResetDays();
    } else if (action.type === 'OPEN_POSSIBILITIES') {
      const sub = subjects.find((s) => s.id === action.subjectId);
      if (sub) onOpenPossibilities(sub, action.upcomingCount);
    }
  };

  const sendMessage = async (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');

    // Always compute exact deterministic reply & simulator actions first
    const localReply = answerAgentQuery(trimmed, {
      subjects,
      dates,
      dayStatusMap,
      targetPct,
    });

    let finalText = localReply.text;

    if (llmEnabled) {
      setSending(true);
      try {
        const holidaySet = new Set(
          Object.entries(dayStatusMap)
            .filter(([, st]) => st === 'holiday')
            .map(([iso]) => iso)
        );
        const bestSkips = findBestSkipDays(subjects, dates, holidaySet, targetPct);
        const attendanceContext = {
          targetPct,
          forecastDays: dates.length,
          bestSafeSkipDates: bestSkips.skipDates.map(toISODate),
          alerts: alerts.map((a) => ({ severity: a.severity, title: a.title, detail: a.detail })),
          subjects: subjects.map((s) => {
            const { total: upcoming } = countUpcomingClasses(s, dates, holidaySet);
            const analysis = analyzeSubjectPossibilities(s, upcoming, targetPct);
            return {
              code: s.code,
              name: s.name,
              attended: s.attended,
              conducted: s.conducted,
              currentPct: Number(calcPercentage(s.attended, s.conducted).toFixed(2)),
              safeBunksNow: calcSafeBunksNow(s.attended, s.conducted, targetPct),
              classesNeededNow: calcClassesNeededNow(s.attended, s.conducted, targetPct),
              upcomingInWindow: upcoming,
              optimum: analysis.optimum
                ? {
                    attendCount: analysis.optimum.attendCount,
                    skipCount: analysis.optimum.skipCount,
                    projPct: Number(analysis.optimum.projPct.toFixed(2)),
                    canMaintainTarget: analysis.canMaintainTarget,
                  }
                : null,
            };
          }),
        };

        const resp = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: messages.map((m) => ({ role: m.role, text: m.text })),
            attendanceContext,
          }),
        });
        const data = await resp.json();
        if (data?.ok && data.text) {
          finalText = data.text;
        }
      } catch {
        // seamless fallback to localReply.text
      } finally {
        setSending(false);
      }
    }

    const agentMsg = {
      id: `a-${Date.now() + 1}`,
      role: 'agent',
      text: finalText,
      actions: localReply.actions || [],
    };
    setMessages((prev) => [...prev, agentMsg]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      {/* Floating Launcher Pill */}
      <button
        type="button"
        className="btn btn-primary agent-fab"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="ai-agent-drawer"
      >
        <Bot size={18} aria-hidden="true" />
        <span>AI Assistant</span>
        {urgentCount > 0 && (
          <span className="agent-fab-badge mono" title={`${urgentCount} active alert(s)`}>
            {urgentCount}
          </span>
        )}
      </button>

      {/* Slide-Over Glass Drawer */}
      {isOpen && (
        <aside
          id="ai-agent-drawer"
          className="agent-drawer glass-panel"
          aria-label="AttendOptima AI Assistant"
        >
          <div className="agent-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <div className="brand-icon" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <Bot size={17} aria-hidden="true" />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>AttendOptima AI</div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  {llmEnabled ? 'Gemini AI + Math Engine' : 'Built-In Smart Agent'} ·{' '}
                  {subjects.length} Subjects · {targetPct}%
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI Assistant"
            >
              <X size={18} />
            </button>
          </div>

          {/* Proactive Monitor Strip */}
          {alerts.length > 0 && (
            <div className="agent-alerts" aria-label="Proactive monitoring alerts">
              <div className="agent-alerts-title">
                <Sparkles size={13} aria-hidden="true" />
                <span>Proactive Monitor ({alerts.length})</span>
              </div>
              <div className="agent-alerts-list">
                {alerts.map((al) => (
                  <div key={al.id} className={`agent-alert-item severity-${al.severity}`}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
                      {al.severity === 'danger' ? (
                        <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      ) : al.severity === 'warn' ? (
                        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      ) : (
                        <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.78rem' }}>{al.title}</div>
                        <div style={{ fontSize: '0.74rem', opacity: 0.9 }}>{al.detail}</div>
                        {al.action && (
                          <button
                            type="button"
                            className="btn btn-glass btn-sm"
                            style={{ marginTop: '0.4rem', minHeight: 28, fontSize: '0.74rem' }}
                            onClick={() => handleAction(al.action)}
                          >
                            {al.action.label}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chat Messages */}
          <div ref={scrollRef} className="agent-messages">
            {messages.map((m) => (
              <div key={m.id} className={`agent-msg agent-msg-${m.role}`}>
                <div className="agent-bubble">
                  {m.text.split('\n').map((line, i) => (
                    <div key={i} style={{ minHeight: line ? undefined : '0.45rem' }}>
                      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
                        part.startsWith('**') && part.endsWith('**') ? (
                          <strong key={j}>{part.slice(2, -2)}</strong>
                        ) : (
                          <React.Fragment key={j}>{part}</React.Fragment>
                        )
                      )}
                    </div>
                  ))}
                  {m.actions && m.actions.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
                      {m.actions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ minHeight: 30, fontSize: '0.76rem' }}
                          onClick={() => handleAction(act)}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="agent-msg agent-msg-agent">
                <div className="agent-bubble" style={{ color: 'var(--text-muted)' }}>
                  Thinking…
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="agent-chips">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="agent-chip"
                onClick={() => sendMessage(prompt)}
                disabled={sending}
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form className="agent-input-bar" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="input"
              style={{ minHeight: '40px', fontSize: '0.9rem' }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about leaves, 75% recovery, or a subject…"
              aria-label="Message AttendOptima AI"
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ minHeight: 40, paddingInline: '0.85rem' }}
              aria-label="Send"
              disabled={sending}
            >
              <Send size={16} />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
