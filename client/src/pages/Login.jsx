import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { AccentWord, Banner } from '../components/ui.jsx';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter an email and a password. Anything works.'); return; }
    login(email);
  };

  return (
    <main className="login" id="main">
      <div className="login-hero">
        <div className="brand">Year<b>Reflector</b></div>
        <h1>Your year,<br /><AccentWord>reflected</AccentWord></h1>
        <p>Journal, calendar, photos, music and searches in one private place, with a reflection where every sentence is backed by a source.</p>
      </div>
      <form className="card login-card" onSubmit={submit} noValidate aria-labelledby="login-title">
        <h2 id="login-title">Sign in</h2>
        <p className="sub">Demo sign-in: type any email and any password. Nothing is checked, and your data never leaves this machine.</p>
        <Banner>{error}</Banner>
        <label htmlFor="login-email">Email</label>
        <input id="login-email" type="text" inputMode="email" autoComplete="username" placeholder="owner@mystore.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error && !email.trim()} autoFocus />
        <label htmlFor="login-password">Password</label>
        <input id="login-password" type="password" autoComplete="current-password" placeholder="anything" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error && !password} />
        <button type="submit" className="accent login-submit">Sign in</button>
        <button type="button" className="ghost login-submit" onClick={() => login('demo@yearreflector.app')}>Continue as demo user</button>
      </form>
    </main>
  );
}
