import React, { useState } from 'react';
import { Navigate, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { getRoleHomeRoute } from '../ProtectedRoute';
import womanImg from '../assets/woman.png';
import manImg from '../assets/man.png';
import frostBg from '../assets/frost.jpg';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const successMessage = location.state?.message || location.state?.successMessage || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForgotMsg, setShowForgotMsg] = useState(false);

  // If already authenticated, redirect to role's designated home route
  if (user) {
    return <Navigate to={getRoleHomeRoute(user.role)} replace />;
  }

  const validate = () => {
    if (!email.trim()) {
      return 'Email is required';
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address';
    }
    if (!password) {
      return 'Password is required';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const clientError = validate();
    if (clientError) {
      setError(clientError);
      return;
    }

    setLoading(true);

    try {
      const loggedInUser = await login(email.trim(), password);
      navigate(getRoleHomeRoute(loggedInUser.role), { replace: true, viewTransition: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full md:h-screen md:overflow-hidden bg-[#F6F8FB] text-[#111827] flex flex-col md:flex-row font-sans relative select-none overflow-x-hidden">
      {/* ================= TOP NAV OVERLAY (Overlays both panels) ================= */}
      <header className="absolute top-0 inset-x-0 z-40 flex items-center justify-between px-4 sm:px-8 md:px-12 pt-5 sm:pt-6 pb-4 pointer-events-auto">
        {/* Left side: Decorative navigation labels as in reference */}
        <nav
          className="hidden md:flex items-center gap-5 lg:gap-7 text-[13px] text-slate-600 font-normal tracking-wide"
          aria-label="Decorative Navigation"
        >
          <span>Overview</span>
          <span>Payroll</span>
          <span>Leave</span>
          <span>Attendance</span>
          <span>Reports</span>
          <span className="text-slate-400 font-light">|</span>
          <span>Help</span>
          <span>Contact</span>
        </nav>

        {/* Mobile brand fallback */}
        <div className="md:hidden text-sm font-bold text-[#111827]">
          Payroll System
        </div>

        {/* Right side: Log in link & Register black pill button over blue panel */}
        <div className="flex items-center gap-2.5 sm:gap-6 md:mr-6">
          <Link
            to="/login"
            className="text-xs sm:text-sm font-medium text-slate-800 md:text-white hover:opacity-80 transition cursor-pointer"
          >
            Log in
          </Link>
          <Link
            to="/register"
            className="bg-[#0B0B0B] hover:bg-[#222222] text-white px-3.5 sm:px-6 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer shadow-sm"
          >
            Register
          </Link>
        </div>
      </header>

      {/* ================= LEFT PANEL (~57.5% width, cream) ================= */}
      <section className="w-full md:w-[57.5%] min-h-screen md:h-full relative bg-[#FBF5E6] flex items-center justify-center px-4 sm:px-8 pt-20 pb-8 md:py-0 z-10">

        {/* Faint frosted ice texture background */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15 pointer-events-none mix-blend-multiply"
          style={{ backgroundImage: `url(${frostBg})` }}
          aria-hidden="true"
        />

        {/* Standing Woman Illustration (Desktop only, 3% to 17% width, ~60% height, same baseline) */}
        <div
          className="hidden lg:flex flex-col items-center absolute z-20 pointer-events-none"
          style={{
            left: '4.5%',
            bottom: '8vh',
            height: '60vh',
          }}
        >
          <img
            src={womanImg}
            alt="Smiling professional woman standing holding a tablet"
            className="h-full w-auto object-contain select-none"
            draggable={false}
          />
          {/* Ground shadow ellipse */}
          <div
            className="w-36 h-3 rounded-full bg-slate-400/35 blur-[3px] -mt-1"
            aria-hidden="true"
          />
        </div>

        {/* Login Form Column (~22% viewport width on desktop) */}
        <div className="w-full max-w-[310px] sm:max-w-[330px] xl:max-w-[340px] relative z-30 mx-auto">
          {/* Small back arrow button at top left of form */}
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="mb-2 text-[#111827] hover:text-[#4A80D1] p-1 -ml-1 transition cursor-pointer"
            aria-label="Go back"
          >
            <svg
              className="w-5 h-5 stroke-[2.5]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10 19l-7-7m0 0l7-7m-7 7h18"
              />
            </svg>
          </button>

          {/* Heading */}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] text-center mb-6">
            Log In
          </h1>

          {/* Green success message from router state (e.g. from registration) */}
          {successMessage && (
            <p
              id="login-success"
              role="status"
              className="text-xs text-emerald-600 font-semibold text-center mb-4 bg-emerald-50 border border-emerald-200/60 rounded-lg p-2.5"
            >
              {successMessage}
            </p>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Email field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[#111827] mb-1.5"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="name@company.com"
                className="w-full px-4 py-3 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none"
              />
            </div>

            {/* Password field with show/hide toggle */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#1F2933] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-11 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#111827] transition p-1 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>

              {/* Tiny right-aligned Forgot password? text */}
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={() => setShowForgotMsg(!showForgotMsg)}
                  className="text-[11px] text-[#5B6470] hover:text-[#B4531C] transition cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              {/* Forgot password message */}
              {showForgotMsg && (
                <p className="text-[11px] text-[#1F2933] bg-[#FFF1C2] border border-[#B7791F] rounded-md p-2 mt-1.5 text-left transition-all">
                  Please contact HR to reset your password.
                </p>
              )}
            </div>

            {/* Error line under fields */}
            {error && (
              <p
                id="login-error"
                role="alert"
                className="text-xs text-rose-600 font-medium text-left mt-1"
              >
                {error}
              </p>
            )}

            {/* Full-width primary Log in button */}
            <button
              id="submit-login"
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-[#B4531C] hover:bg-[#9A4213] active:bg-[#83370E] text-white font-medium rounded-xl text-sm transition duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-none"
            >
              {loading ? 'Signing in...' : 'Log in'}
            </button>
          </form>

          {/* Thin divider with 'or' */}
          <div className="relative my-4 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E8DCC4]"></div>
            </div>
            <span className="relative bg-[#FBF5E6] px-3 text-[11px] text-[#5B6470] font-medium uppercase tracking-wider">
              or
            </span>
          </div>

          {/* Disabled Sign in with Google button */}
          <div className="relative group">
            <button
              type="button"
              disabled
              title="Coming soon"
              className="w-full py-2.5 px-4 border border-[#E8DCC4] rounded-xl flex items-center justify-center text-xs font-medium text-[#5B6470] bg-[#FFFDF8] cursor-not-allowed transition"
            >
              <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.27 21.36 7.35 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.27 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                />
              </svg>
              Sign in with Google
            </button>
            <div className="absolute -top-7 left-1/2 -translate-x-1/2 hidden group-hover:block bg-[#1F2933] text-white text-[10px] font-medium py-0.5 px-2 rounded shadow pointer-events-none whitespace-nowrap">
              Coming soon
            </div>
          </div>

          {/* Registration link text */}
          <p className="mt-4 text-center text-xs text-[#5B6470]">
            If you don't have an account you can{' '}
            <Link
              to="/register"
              className="font-semibold text-[#B4531C] hover:underline"
            >
              register here!
            </Link>
          </p>

          {/* Decorative carousel indicators matching reference */}
          <div className="flex items-center justify-center gap-1.5 mt-4" aria-hidden="true">
            <span className="w-5 h-1 rounded-full bg-[#B4531C]" />
            <span className="w-2.5 h-1 rounded-full bg-[#E8DCC4]" />
          </div>
        </div>
      </section>

      {/* ================= RIGHT PANEL (~42.5% width, charcoal #2F3A45) ================= */}
      <section className="hidden md:block w-[42.5%] h-full relative bg-[#2F3A45] rounded-l-[32px] lg:rounded-l-[40px] overflow-hidden">
        {/* Charcoal diamond in the upper right (~12px blur) */}
        <div
          className="absolute -right-16 -top-12 w-64 h-64 bg-[#1F2933] opacity-90 transform rotate-45 pointer-events-none"
          style={{ filter: 'blur(12px)' }}
          aria-hidden="true"
        />

        {/* Terracotta diamond below it (~6px blur) */}
        <div
          className="absolute -right-20 top-44 w-72 h-72 bg-[#B4531C] opacity-85 transform rotate-45 pointer-events-none"
          style={{ filter: 'blur(6px)' }}
          aria-hidden="true"
        />

        {/* Lighter soft blurred shape behind the man (~20px blur) */}
        <div
          className="absolute left-6 top-1/4 w-72 h-72 bg-[#F0C7A5] rounded-full opacity-30 pointer-events-none"
          style={{ filter: 'blur(20px)' }}
          aria-hidden="true"
        />

        {/* Subtle 4-pointed sparkle star in lower right */}
        <svg
          className="absolute right-16 bottom-14 w-8 h-8 text-white/40 pointer-events-none"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 0C12 6.627 6.627 12 0 12C6.627 12 12 17.373 12 24C12 17.373 17.373 12 24 12C17.373 12 12 6.627 12 0Z" />
        </svg>
      </section>

      {/* ================= MAN FIGURE (Straddles the Seam at 57.5%) ================= */}
      {/* Laptop & front legs sit in white area, torso, head & chair back in blue area */}
      <div
        className="hidden md:flex flex-col items-center absolute z-30 pointer-events-none"
        style={{
          left: 'calc(57.5% - 110px)',
          bottom: '8vh',
          height: '58vh',
        }}
      >
        <img
          src={manImg}
          alt="Man working on laptop with coffee mug"
          className="h-full w-auto object-contain select-none"
          draggable={false}
        />
        {/* Ground shadow ellipse */}
        <div
          className="w-64 h-3.5 rounded-full bg-slate-700/25 blur-[4px] -mt-1.5"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
