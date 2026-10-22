import React, { useState, useEffect } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { getRoleHomeRoute } from '../ProtectedRoute';
import { apiFetch } from '../api';
import womanImg from '../assets/woman.png';
import manImg from '../assets/man.png';
import frostBg from '../assets/frost.jpg';

export default function Register() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [teamId, setTeamId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password visibility toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Teams fetching state
  const [teams, setTeams] = useState([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [teamsError, setTeamsError] = useState('');

  // Submission state
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Redirect authenticated users immediately to their role's home route
  if (user) {
    return <Navigate to={getRoleHomeRoute(user.role)} replace />;
  }

  // Fetch teams once on page load (public call, no token)
  useEffect(() => {
    let isMounted = true;
    async function fetchTeams() {
      setLoadingTeams(true);
      setTeamsError('');
      try {
        const response = await apiFetch('/teams');
        if (isMounted) {
          if (response && Array.isArray(response.data)) {
            setTeams(response.data);
          } else if (Array.isArray(response)) {
            setTeams(response);
          } else {
            setTeams([]);
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error('Failed to load teams:', err);
          setTeamsError('Could not load teams. Refresh the page.');
        }
      } finally {
        if (isMounted) {
          setLoadingTeams(false);
        }
      }
    }

    fetchTeams();

    return () => {
      isMounted = false;
    };
  }, []);

  const validate = () => {
    if (!name.trim()) {
      return 'Full name is required';
    }
    if (!email.trim()) {
      return 'Email is required';
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address';
    }
    if (!teamId) {
      return 'Please select your team';
    }
    if (!password) {
      return 'Password is required';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters long';
    }
    if (!confirmPassword) {
      return 'Please confirm your password';
    }
    if (password !== confirmPassword) {
      return 'Passwords do not match';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Frontend validation checks before sending request
    const clientError = validate();
    if (clientError) {
      setError(clientError);
      return;
    }

    if (teamsError) {
      setError('Could not load teams. Refresh the page.');
      return;
    }

    setLoading(true);

    try {
      // POST body contains { name, email, password, team_id } ONLY
      // Never send role or confirm password
      await apiFetch('/auth/register', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          team_id: parseInt(teamId, 10),
        },
      });

      // On 201: redirect to /login and pass green success message in router state
      navigate('/login', {
        replace: true,
        state: {
          message: 'Account created. Please log in.',
        },
      });
    } catch (err) {
      // On error: display backend message in red, retain entered values
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full md:h-screen md:overflow-hidden bg-[#F6F8FB] text-[#111827] flex flex-col md:flex-row font-sans relative select-none overflow-x-hidden">
      {/* ================= TOP NAV OVERLAY (Overlays both panels) ================= */}
      <header className="absolute top-0 inset-x-0 z-40 flex items-center justify-between px-4 sm:px-8 md:px-12 pt-5 sm:pt-6 pb-4 pointer-events-auto">
        {/* Left side: Decorative navigation labels matching Login */}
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

        {/* Register Form Column (~22% viewport width on desktop) */}
        <div className="w-full max-w-[310px] sm:max-w-[330px] xl:max-w-[350px] relative z-30 mx-auto my-auto py-2">
          {/* Small back arrow button at top left of form */}
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/login'))}
            className="mb-1 text-[#111827] hover:text-[#4A80D1] p-1 -ml-1 transition cursor-pointer"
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
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] text-center mb-4">
            Register
          </h1>

          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            {/* 1. Full name field */}
            <div>
              <label
                htmlFor="full_name"
                className="block text-xs font-semibold text-[#111827] mb-1"
              >
                Full name
              </label>
              <input
                id="full_name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Jane Doe"
                className="w-full px-4 py-2.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none"
              />
            </div>

            {/* 2. Email field */}
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[#1F2933] mb-1"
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
                className="w-full px-4 py-2.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none"
              />
            </div>

            {/* 3. Team dropdown field */}
            <div>
              <label
                htmlFor="team"
                className="block text-xs font-semibold text-[#1F2933] mb-1"
              >
                Team
              </label>
              <select
                id="team"
                value={teamId}
                disabled={loadingTeams || Boolean(teamsError)}
                onChange={(e) => {
                  setTeamId(e.target.value);
                  if (error) setError('');
                }}
                className="app-select w-full"
              >
                {loadingTeams ? (
                  <option value="" disabled>
                    Loading teams...
                  </option>
                ) : (
                  <>
                    <option value="" disabled>
                      Select your team
                    </option>
                    {teams.map((t) => (
                      <option key={t.team_id} value={t.team_id}>
                        {t.team_name}
                      </option>
                    ))}
                  </>
                )}
              </select>
              {/* Teams fetch error */}
              {teamsError && (
                <p
                  id="teams-error"
                  role="alert"
                  className="text-xs text-rose-600 font-medium text-left mt-1"
                >
                  {teamsError}
                </p>
              )}
            </div>

            {/* 4. Password field */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#111827] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-500 hover:text-slate-700 transition cursor-pointer"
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
            </div>

            {/* 5. Confirm password field (frontend only, never sent to server) */}
            <div>
              <label
                htmlFor="confirm_password"
                className="block text-xs font-semibold text-[#1F2933] mb-1"
              >
                Confirm password
              </label>
              <div className="relative">
                <input
                  id="confirm_password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-xl text-sm font-medium text-[#1F2933] placeholder:text-[#5B6470] focus:outline-none focus:ring-2 focus:ring-[#B4531C] transition shadow-none pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-500 hover:text-slate-700 transition cursor-pointer"
                >
                  {showConfirmPassword ? (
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
            </div>

            {/* Error line under fields */}
            {error && (
              <p
                id="register-error"
                role="alert"
                className="text-xs text-rose-600 font-medium text-left mt-1"
              >
                {error}
              </p>
            )}

            {/* Full-width primary Register button */}
            <button
              id="submit-register"
              type="submit"
              disabled={loading || Boolean(teamsError)}
              className="w-full py-2.5 sm:py-3 px-4 mt-2 bg-[#B4531C] hover:bg-[#9A4213] active:bg-[#83370E] text-white font-medium rounded-xl text-sm transition duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-none"
            >
              {loading ? 'Registering...' : 'Register'}
            </button>
          </form>

          {/* Link to Login */}
          <p className="mt-3 text-center text-xs text-[#5B6470]">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-semibold text-[#B4531C] hover:underline"
            >
              Log in
            </Link>
          </p>

          {/* Decorative carousel indicators matching Login */}
          <div className="flex items-center justify-center gap-1.5 mt-3" aria-hidden="true">
            <span className="w-2.5 h-1 rounded-full bg-[#E8DCC4]" />
            <span className="w-5 h-1 rounded-full bg-[#B4531C]" />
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
