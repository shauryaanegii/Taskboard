import { useEffect, useState } from 'react';
import { configError, supabase } from './lib/supabase.js';
import Auth from './components/Auth.jsx';
import Boards from './components/Boards.jsx';
import BoardView from './components/BoardView.jsx';

// Hash routes (#/board/<id>) need no server rewrite rules on any static host.
function useRoute() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash.match(/^#\/board\/([^/]+)$/)?.[1] ?? null;
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const boardId = useRoute();

  useEffect(() => {
    if (!supabase) return undefined;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (configError) {
    return (
      <main className="center">
        <div className="panel">
          <h1>Setup needed</h1>
          <p>{configError}</p>
          <p>See the README for step-by-step instructions.</p>
        </div>
      </main>
    );
  }
  if (session === undefined) return <p className="center">Loading…</p>;
  if (!session) return <Auth />;

  const { user } = session;
  const signOut = async () => {
    await supabase.auth.signOut({ scope: 'local' });
    window.location.hash = '';
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">Taskboard</a>
        <span className="who">{user.email}</span>
        <button className="btn ghost-light" onClick={signOut}>Sign out</button>
      </header>
      {boardId ? (
        <BoardView key={`${boardId}:${user.id}`} boardId={boardId} userId={user.id} />
      ) : (
        <Boards userId={user.id} />
      )}
    </div>
  );
}
