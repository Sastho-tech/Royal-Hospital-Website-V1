import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import RoyalLogo from '../../components/RoyalLogo.jsx';
import { useAdminAuth } from '../../context/AdminAuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { ADMIN_BASE_PATH, sanitizeAdminRedirect } from '../../utils/adminRedirect.js';

export default function AdminLoginPage() {
  const {
    loading,
    authenticated,
    user,
    portalStatus,
    sessionNotice,
    clearSessionNotice,
    login,
    bootstrapSuperAdmin,
  } = useAdminAuth();
  const { lang, toggleLang, L } = useLanguage();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedNext = searchParams.get('next') || '';

  // Standard login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  // Locked first-run Super Admin provisioning state (only active when zero staff exist & non-production)
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && authenticated && user) {
      const target = sanitizeAdminRedirect(requestedNext, {
        fallback: user.defaultRoute || `${ADMIN_BASE_PATH}/dashboard`,
      });
      navigate(target, { replace: true });
    }
  }, [loading, authenticated, user, requestedNext, navigate]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearSessionNotice();

    if (!identifier.trim() || !password) {
      setError(
        L(
          'Please enter both your email or username and password.',
          'অনুগ্রহ করে আপনার ইমেইল বা ইউজারনেম এবং পাসওয়ার্ড দিন।'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await login({
        identifier: identifier.trim(),
        password,
        rememberMe,
        ...(mfaStep ? { mfaCode: mfaCode.trim() } : {}),
      });

      if (result.mfaRequired) {
        setMfaStep(true);
        setMfaCode('');
        return;
      }

      const target = sanitizeAdminRedirect(requestedNext, {
        fallback: result.user?.defaultRoute || `${ADMIN_BASE_PATH}/dashboard`,
      });
      navigate(target, { replace: true });
    } catch (err) {
      setError(
        err.message ||
          L(
            'Sign-in failed. Please verify your credentials.',
            'লগইন ব্যর্থ হয়েছে। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।'
          )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (setupPassword !== setupConfirmPassword) {
      setError(L('Passwords do not match.', 'দুটি পাসওয়ার্ড মেলেনি।'));
      return;
    }

    setSubmitting(true);
    try {
      const result = await bootstrapSuperAdmin({
        fullName: setupName.trim(),
        email: setupEmail.trim(),
        username: setupUsername.trim(),
        password: setupPassword,
      });
      const target = result.user?.defaultRoute || `${ADMIN_BASE_PATH}/dashboard`;
      navigate(target, { replace: true });
    } catch (err) {
      setError(
        err.message ||
          L(
            'Failed to provision initial Super Admin account.',
            'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করা যায়নি।'
          )
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="admin-auth-shell">
        <div className="admin-auth-card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <p className="eyebrow" style={{ margin: 0 }}>
            {L('Royal Hospital Administration', 'রয়্যাল হাসপাতাল অ্যাডমিন পোর্টাল')}
          </p>
          <p style={{ margin: 0, color: 'var(--slate-muted)', fontSize: 15 }}>
            {L('Checking administrative portal status...', 'অ্যাডমিন পোর্টালের স্ট্যাটাস যাচাই করা হচ্ছে...')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-auth-page">
      {/* Left Institutional Brand Panel */}
      <aside className="admin-auth-brand-pane">
        <div className="admin-auth-brand-top">
          <div className="admin-auth-logo-surface">
            <RoyalLogo height={42} interactive={false} />
          </div>
          <p className="admin-auth-kicker">
            {L('Dedicated Administration Portal', 'সুরক্ষিত হাসপাতাল অ্যাডমিন পোর্টাল')}
          </p>
          <h1 className="admin-auth-hero-title">
            {L(
              'Royal Ultrasound & Hospital Management Console',
              'রয়্যাল আল্ট্রাসাউন্ড এন্ড হসপিটাল ম্যানেজমেন্ট পোর্টাল'
            )}
          </h1>
          <p className="admin-auth-hero-copy">
            {L(
              'Role-restricted administrative workspace for hospital directors, clinical coordinators, reception staff, doctors, and website content managers.',
              'হাসপাতাল পরিচালনা পর্ষদ, রিসেপশন, ডাক্তার, ডিপার্টমেন্ট ম্যানেজার এবং কনটেন্ট ম্যানেজারদের জন্য নির্ধারিত সুরক্ষিত কর্মক্ষেত্র।'
            )}
          </p>
        </div>

        <div className="admin-auth-security-list">
          <div className="admin-auth-security-item">
            <strong>{L('Isolated Staff Authentication', 'পৃথক স্টাফ অথেনটিকেশন')}</strong>
            <span>
              {L(
                'Separate staff credentials, HttpOnly sessions, and CSRF verification.',
                'সুরক্ষিত স্টাফ লগইন, HttpOnly সেশন এবং CSRF নিরাপত্তা ব্যবস্থা।'
              )}
            </span>
          </div>
          <div className="admin-auth-security-item">
            <strong>{L('Granular Role Permissions', 'রোল-ভিত্তিক পারমিশন নিয়ন্ত্রণ')}</strong>
            <span>
              {L(
                'Every route and API action is enforced server-side by assigned role.',
                'প্রতিটি পেজ ও কাজ নির্ধারিত রোল অনুযায়ী সার্ভার থেকে যাচাই করা হয়।'
              )}
            </span>
          </div>
          <div className="admin-auth-security-item">
            <strong>{L('Full Security Audit Trail', 'সম্পূর্ণ অ্যাক্টিভিটি লগ')}</strong>
            <span>
              {L(
                'Sign-ins, account changes, and permission updates are logged centrally.',
                'সব লগইন, অ্যাকাউন্ট পরিবর্তন ও পারমিশন আপডেট কেন্দ্রীয়ভাবে সংরক্ষিত থাকে।'
              )}
            </span>
          </div>
        </div>

        <div className="admin-auth-brand-footer">
          <span>{L('Taherpur · Bagmara · Rajshahi', 'তাহেরপুর · বাগমারা · রাজশাহী')}</span>
          <Link to="/" className="admin-auth-public-link">
            {L('Return to Public Website ↗', 'মূল ওয়েবসাইটে ফিরুন ↗')}
          </Link>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="admin-auth-form-pane">
        <div className="admin-auth-form-card">
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="admin-lang-toggle"
              onClick={toggleLang}
              aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>

          {portalStatus.bootstrapRequired && portalStatus.allowBootstrap ? (
            <>
              <div>
                <p className="eyebrow" style={{ margin: '0 0 6px' }}>
                  {L('One-Time Initial Provisioning', 'এককালীন প্রাথমিক সেটআপ')}
                </p>
                <h2 className="admin-auth-form-title">
                  {L('Provision Super Admin Account', 'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন')}
                </h2>
                <p className="admin-auth-form-lead">
                  {L(
                    'No staff administrator exists yet. Create the initial Super Admin account below. Once created, this setup form permanently locks.',
                    'এখনো কোনো অ্যাডমিন অ্যাকাউন্ট তৈরি হয়নি। নিচে প্রাথমিক সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন। তৈরি হয়ে গেলে এই ফর্মটি স্থায়ীভাবে বন্ধ হয়ে যাবে।'
                  )}
                </p>
              </div>

              <form onSubmit={handleBootstrapSubmit} className="admin-auth-form">
                <label className="admin-field">
                  <span>{L('Full Name', 'পূর্ণ নাম')}</span>
                  <input
                    type="text"
                    className="input-control"
                    required
                    placeholder={L('e.g. Dr. Mizanur Rahman', 'যেমন: ডা. মিজানুর রহমান')}
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    autoComplete="name"
                  />
                </label>

                <div className="admin-form-grid-2">
                  <label className="admin-field">
                    <span>{L('Work Email Address', 'অফিশিয়াল ইমেইল')}</span>
                    <input
                      type="email"
                      className="input-control"
                      required
                      placeholder="director@royalhospital.com"
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      autoComplete="email"
                    />
                  </label>
                  <label className="admin-field">
                    <span>{L('Username', 'ইউজারনেম')}</span>
                    <input
                      type="text"
                      className="input-control"
                      required
                      placeholder="superadmin"
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value)}
                      autoComplete="username"
                    />
                  </label>
                </div>

                <label className="admin-field">
                  <span>{L('Strong Password', 'শক্তিশালী পাসওয়ার্ড')}</span>
                  <input
                    type="password"
                    className="input-control"
                    required
                    placeholder={L(
                      'Min. 10 chars, upper, lower, number, symbol',
                      'কমপক্ষে ১০ অক্ষর (বড়/ছোট হাতের অক্ষর, সংখ্যা ও চিহ্ন)'
                    )}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </label>

                <label className="admin-field">
                  <span>{L('Confirm Password', 'পাসওয়ার্ড নিশ্চিত করুন')}</span>
                  <input
                    type="password"
                    className="input-control"
                    required
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </label>

                {error && (
                  <p className="admin-error-banner" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
                  <span>
                    {submitting
                      ? L('Provisioning Super Admin...', 'অ্যাকাউন্ট তৈরি হচ্ছে...')
                      : L('Create Super Admin Account', 'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন')}
                  </span>
                </button>
              </form>
            </>
          ) : portalStatus.bootstrapRequired && !portalStatus.allowBootstrap ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <p className="eyebrow" style={{ margin: 0 }}>
                {L('CLI Provisioning Required', 'CLI সেটআপ প্রয়োজন')}
              </p>
              <h2 className="admin-auth-form-title">
                {L('Initial Super Admin Not Provisioned', 'প্রাথমিক সুপার অ্যাডমিন তৈরি হয়নি')}
              </h2>
              <p className="admin-auth-form-lead">
                {L(
                  'Public web setup is disabled in production. Provision the initial Super Admin account on the server using environment variables and the one-time CLI command:',
                  'প্রোডাকশনে ওয়েব সেটআপ বন্ধ রাখা হয়েছে। সার্ভারে নিচের CLI কমান্ড ব্যবহার করে প্রাথমিক সুপার অ্যাডমিন তৈরি করুন:'
                )}
              </p>
              <pre className="admin-code-block">
                {`SUPER_ADMIN_EMAIL="director@royalhospital.com" \\
SUPER_ADMIN_PASSWORD="<strong-password>" \\
npm run admin:provision`}
              </pre>
            </div>
          ) : (
            <>
              <div>
                <p className="eyebrow" style={{ margin: '0 0 6px' }}>
                  {L('Authorized Staff Only', 'শুধুমাত্র অনুমোদিত স্টাফদের জন্য')}
                </p>
                <h2 className="admin-auth-form-title">
                  {mfaStep
                    ? L('Multi-Factor Verification', 'টু-স্টেপ ভেরিফিকেশন')
                    : L('Admin Portal Sign In', 'অ্যাডমিন পোর্টাল সাইন ইন')}
                </h2>
                <p className="admin-auth-form-lead">
                  {mfaStep
                    ? L(
                        'Enter the 6-digit verification code from your authenticator app.',
                        'আপনার অথেনটিকেটর অ্যাপ থেকে ৬ সংখ্যার ভেরিফিকেশন কোড দিন।'
                      )
                    : L(
                        'Sign in with your hospital staff email or username and password.',
                        'আপনার স্টাফ ইমেইল বা ইউজারনেম এবং পাসওয়ার্ড দিয়ে সাইন ইন করুন।'
                      )}
                </p>
              </div>

              {sessionNotice && (
                <div className="admin-info-banner" role="status">
                  {sessionNotice}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="admin-auth-form">
                {!mfaStep ? (
                  <>
                    <label className="admin-field">
                      <span>{L('Email Address or Username', 'ইমেইল বা ইউজারনেম')}</span>
                      <input
                        type="text"
                        className="input-control"
                        required
                        placeholder={L('staff@royalhospital.com or username', 'staff@royalhospital.com অথবা ইউজারনেম')}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        autoComplete="username"
                      />
                    </label>

                    <label className="admin-field">
                      <span>{L('Password', 'পাসওয়ার্ড')}</span>
                      <div className="admin-password-wrap">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          className="input-control"
                          required
                          placeholder={L('Enter your password', 'আপনার পাসওয়ার্ড লিখুন')}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          className="admin-password-toggle"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? L('Hide password', 'পাসওয়ার্ড লুকান') : L('Show password', 'পাসওয়ার্ড দেখুন')}
                        >
                          {showPassword ? L('Hide', 'লুকান') : L('Show', 'দেখুন')}
                        </button>
                      </div>
                    </label>

                    <div className="admin-auth-row">
                      <label className="admin-checkbox-row" style={{ fontWeight: 500, fontSize: 13.5 }}>
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                        />
                        <span>{L('Remember this device (14 days)', 'এই ডিভাইস মনে রাখুন (১৪ দিন)')}</span>
                      </label>
                      <Link
                        to={`${ADMIN_BASE_PATH}/forgot-password`}
                        className="admin-inline-link"
                      >
                        {L('Forgot password?', 'পাসওয়ার্ড ভুলে গেছেন?')}
                      </Link>
                    </div>
                  </>
                ) : (
                  <label className="admin-field">
                    <span>{L('6-Digit Authenticator Code', '৬ সংখ্যার অথেনটিকেটর কোড')}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      className="input-control tabular-nums"
                      required
                      placeholder="000000"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      autoComplete="one-time-code"
                    />
                  </label>
                )}

                {error && (
                  <p className="admin-error-banner" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
                  <span>
                    {submitting
                      ? L('Verifying credentials...', 'তথ্য যাচাই করা হচ্ছে...')
                      : mfaStep
                        ? L('Verify Code & Sign In', 'কোড যাচাই করে সাইন ইন করুন')
                        : L('Sign In to Admin Portal', 'অ্যাডমিন পোর্টালে সাইন ইন করুন')}
                  </span>
                </button>

                {mfaStep && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setMfaStep(false);
                      setMfaCode('');
                      setError('');
                    }}
                  >
                    {L('Back to credentials', 'পিছনে ফিরুন')}
                  </button>
                )}
              </form>

              <p className="admin-auth-footnote">
                {L(
                  'Staff accounts are provisioned exclusively by the Hospital Super Admin. Public registration is disabled.',
                  'স্টাফ অ্যাকাউন্ট শুধুমাত্র হাসপাতালের সুপার অ্যাডমিন তৈরি করতে পারবেন। পাবলিক রেজিস্ট্রেশন বন্ধ রয়েছে।'
                )}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
