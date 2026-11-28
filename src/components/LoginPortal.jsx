import React, { useState, useRef } from 'react';
import {
  GraduationCap,
  CheckCircle2,
  Eye,
  EyeOff,
  Sparkles,
  ShieldCheck,
  Calculator,
} from 'lucide-react';
import { SAMPLE_CREDENTIALS } from '../data/sampleProfiles';
import ThemeToggle from './ThemeToggle';

export default function LoginPortal({ onLogin, theme, onToggleTheme }) {
  const [regNo, setRegNo] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [passError, setPassError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const regRef = useRef(null);
  const passRef = useRef(null);

  const validateReg = (val) => {
    const trimmed = val.trim();
    if (!trimmed) return 'Please enter your full registration number.';
    if (!/^[A-Za-z0-9\-/]{6,24}$/.test(trimmed)) {
      return 'Use 6–24 alphanumeric characters (letters, digits, - or /).';
    }
    return '';
  };

  const validatePass = (val) => {
    if (!val) return 'Please enter your portal password.';
    if (val.length < 4) return 'Password must be at least 4 characters.';
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    const rErr = validateReg(regNo);
    const pErr = validatePass(password);
    setRegError(rErr);
    setPassError(pErr);

    if (rErr) {
      regRef.current?.focus();
      return;
    }
    if (pErr) {
      passRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/adamas/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regNo: regNo.trim(), password }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setServerError(data.error || 'Could not sign in to Adamas UMS.');
        return;
      }
      onLogin({
        regNo: data.regNo,
        studentName: data.studentName,
        subjects: data.subjects,
        sourceUrl: data.sourceUrl,
        attendanceLinks: data.attendanceLinks,
        isLive: true,
      });
    } catch (err) {
      setServerError(
        `Unable to reach the local Adamas UMS proxy (${err.message}). Make sure the backend server is running.`
      );
    } finally {
      setLoading(false);
    }
  };

  const loadSampleDemo = () => {
    onLogin({
      regNo: SAMPLE_CREDENTIALS.regNo,
      isLive: false,
    });
  };

  return (
    <main className="login-shell">
      <header className="login-topbar">
        <div className="brand-mark">
          <div className="brand-icon" aria-hidden="true">
            75%
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.2 }}>
              AttendOptima
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Attendance Monitoring &amp; Possibility Assistant
            </div>
          </div>
        </div>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </header>

      {/* 3-Step Onboarding Banner */}
      <section className="onboarding-banner" aria-label="How AttendOptima works">
        <div className="onboarding-steps">
          <div className="onboarding-step">
            <span className="step-num" aria-hidden="true">
              1
            </span>
            <div>
              <div className="step-title">Sign In with UMS</div>
              <div className="step-desc">
                Enter your full registration number &amp; password to fetch your live subjects.
              </div>
            </div>
          </div>
          <div className="onboarding-step">
            <span className="step-num" aria-hidden="true">
              2
            </span>
            <div>
              <div className="step-title">Check Optimum 75%</div>
              <div className="step-desc">
                See exact minimum classes to attend &amp; maximum safe skips per subject.
              </div>
            </div>
          </div>
          <div className="onboarding-step">
            <span className="step-num" aria-hidden="true">
              3
            </span>
            <div>
              <div className="step-title">Simulate Upcoming Days</div>
              <div className="step-desc">
                Toggle upcoming dates as Skip or Holiday &amp; explore all possibilities.
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="login-grid">
        <section className="login-hero">
          <span className="brand-pill">
            <GraduationCap size={16} aria-hidden="true" />
            Attendance Monitoring &amp; Possibility Assistant
          </span>
          <h1>Know every attendance possibility before you skip a single class.</h1>
          <p>
            Sign in with your full registration number to inspect every subject listed on your
            name, forecast upcoming days, and see the <strong>default optimum path</strong> that
            strictly maintains your <strong>75% attendance</strong>.
          </p>
          <ul className="feature-list">
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>Exact 75% Optimum Finder:</strong> Automatically highlights the minimum
                classes you must attend (and maximum safe skips) per subject.
              </span>
            </li>
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>All Possibilities Matrix:</strong> Explore every outcome for the next 7, 14,
                or 30 days, or filter by your custom target percentage.
              </span>
            </li>
            <li>
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                <strong>Day-by-Day Leave Planner:</strong> Toggle specific upcoming dates as
                &ldquo;Skip&rdquo; or &ldquo;Holiday&rdquo; and see live impact across all subjects.
              </span>
            </li>
          </ul>
        </section>

        <section className="login-card">
          <h2 id="login-heading">Student Portal Sign In</h2>
          <p className="subtitle">Enter your full registration number and password to continue.</p>

          <form aria-labelledby="login-heading" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="reg-no">
                Full Registration Number <span aria-hidden="true">*</span>
              </label>
              <input
                ref={regRef}
                id="reg-no"
                name="regNo"
                type="text"
                className="input mono"
                value={regNo}
                onChange={(e) => {
                  setRegNo(e.target.value);
                  if (regError) setRegError('');
                }}
                onBlur={() => setRegError(validateReg(regNo))}
                aria-invalid={regError ? 'true' : 'false'}
                aria-describedby={regError ? 'reg-help reg-error' : 'reg-help'}
                autocomplete="username"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                enterkeyhint="next"
                required
                placeholder="e.g. 2023BCS0142"
              />
              <span id="reg-help" className="field-hint">
                6–24 characters (letters, numbers, &ldquo;-&rdquo; or &ldquo;/&rdquo;).
              </span>
              <span id="reg-error" className="field-error" role="alert">
                {regError}
              </span>
            </div>

            <div className="field">
              <label htmlFor="portal-password">
                Password <span aria-hidden="true">*</span>
              </label>
              <div className="input-wrap">
                <input
                  ref={passRef}
                  id="portal-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input input-with-btn"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passError) setPassError('');
                  }}
                  onBlur={() => setPassError(validatePass(password))}
                  aria-invalid={passError ? 'true' : 'false'}
                  aria-describedby={passError ? 'pass-error' : undefined}
                  autocomplete="current-password"
                  enterkeyhint="done"
                  required
                  minLength={4}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="input-icon-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <span id="pass-error" className="field-error" role="alert">
                {passError}
              </span>
            </div>

            {serverError && (
              <div
                role="alert"
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem 0.9rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--rose-soft)',
                  border: '1px solid var(--rose-border)',
                  color: 'var(--rose)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                }}
              >
                {serverError}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={loading}
            >
              <Calculator size={18} aria-hidden="true" />
              {loading ? 'Fetching from Adamas UMS…' : 'Sign In & Fetch Real Attendance'}
            </button>
          </form>

          <div className="demo-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
              <ShieldCheck size={16} color="var(--primary)" aria-hidden="true" />
              <span>Connected to Adamas University UMS</span>
            </div>
            <span>
              Your credentials are sent only through your local proxy to{' '}
              <code className="mono">adamasknowledgecity.ac.in/student/login</code> to fetch your
              live subjects and attendance. Your password is never stored.
            </span>
            <button type="button" className="btn btn-glass btn-sm" onClick={loadSampleDemo}>
              <Sparkles size={15} aria-hidden="true" />
              Or Try Sample Demo ({SAMPLE_CREDENTIALS.regNo})
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
