import { useCallback, useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import AddForm from './AddForm.jsx';

export default function Boards({ userId }) {
  const [boards, setBoards] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setBoards(await api.listBoards(userId));
      setError('');
    } catch (failure) {
      setError(failure.message);
    }
  }, [userId]);

  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  async function create(title) {
    try {
      const id = await api.createBoard(title);
      window.location.hash = `#/board/${id}`;
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    }
  }

  return (
    <main className="page">
      <h1>Your boards</h1>
      <div className="new-board">
        <AddForm placeholder="New board name" button="Create board" maxLength={100} onAdd={create} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error} <button className="btn link" onClick={load}>Try again</button>
        </p>
      )}
      {boards === null && !error && <p>Loading…</p>}
      {boards?.length === 0 && <p className="muted">No boards yet. Create your first one above.</p>}
      <ul className="board-grid">
        {boards?.map((board) => (
          <li key={board.id}>
            <a className="board-tile" href={`#/board/${board.id}`}>
              <strong>{board.title}</strong>
              <span className={`badge ${board.role}`}>{board.role}</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
