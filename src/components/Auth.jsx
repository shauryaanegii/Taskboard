import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function Auth() {
  const [mode, setMode] = useState('signin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const signingUp = mode === 'signup';

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = form.get('email').trim();
    const password = form.get('password');
    setBusy(true);
    setError('');
    setNotice('');

    const { data, error: failure } = signingUp
      ? await supabase.auth.signUp({ email, password, options: { data: { name: form.get('name').trim() } } })
      : await supabase.auth.signInWithPassword({ email, password });

    setBusy(false);
    if (failure) setError(failure.message);
    else if (signingUp && !data.session) setNotice('Check your email to confirm your account, then sign in.');
  }

  return (
    <main className="center">
      <form className="panel stack" onSubmit={submit}>
        <h1>Taskboard</h1>
        <p className="muted">Plan work with boards, lists and cards.</p>
        {signingUp && (
          <label>
            Name
              <input
                name="name"
                required
                maxLength={60}
                autoComplete="name"
                pattern="\s*\p{L}[\p{L}\p{M} .'\-]*"
                title="Use letters only. Spaces, dots, hyphens and apostrophes are allowed."
/>
          </label>
        )}
        <label>
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            pattern={signingUp ? '[A-Za-z][^@]*@.+' : undefined}
            title={signingUp ? 'Email must start with a letter.' : undefined}/>
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Please wait…' : signingUp ? 'Create account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="btn link"
          onClick={() => {
            setMode(signingUp ? 'signin' : 'signup');
            setError('');
            setNotice('');
          }}
        >
          {signingUp ? 'I already have an account' : 'Create a new account'}
        </button>
      </form>
    </main>
  );
}
