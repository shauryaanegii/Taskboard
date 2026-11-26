import { useState } from 'react';
import Modal from './Modal.jsx';

const ORDER = { owner: 0, member: 1, viewer: 2 };

export default function MembersModal({ members, userId, isOwner, onAdd, onChangeRole, onRemove, onClose }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function attempt(action) {
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (await attempt(() => onAdd(email, role))) setEmail('');
  }

  const sorted = [...members].sort(
    (a, b) => ORDER[a.role] - ORDER[b.role] || a.profiles.name.localeCompare(b.profiles.name),
  );

  return (
    <Modal title="Board members" onClose={onClose}>
      <ul className="members">
        {sorted.map((m) => (
          <li key={m.user_id} data-member={m.profiles.email}>
            <div className="person">
              <strong>{m.profiles.name}{m.user_id === userId ? ' (you)' : ''}</strong>
              <span className="muted">{m.profiles.email}</span>
            </div>
            {isOwner && m.role !== 'owner' ? (
              <>
                <select
                  aria-label={`Role for ${m.profiles.email}`}
                  value={m.role}
                  disabled={busy}
                  onChange={(e) => attempt(() => onChangeRole(m.user_id, e.target.value))}
                >
                  <option value="member">member</option>
                  <option value="viewer">viewer</option>
                </select>
                <button className="btn danger" disabled={busy} onClick={() => attempt(() => onRemove(m))}>
                  Remove
                </button>
              </>
            ) : (
              <>
                <span className={`badge ${m.role}`}>{m.role}</span>
                {m.user_id === userId && m.role !== 'owner' && (
                  <button className="btn danger" disabled={busy} onClick={() => attempt(() => onRemove(m))}>
                    Leave board
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <form className="invite" onSubmit={submit}>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email of a registered user"
            aria-label="Email of a registered user"
          />
          <select aria-label="Role for new person" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="member">member</option>
            <option value="viewer">viewer</option>
          </select>
          <button className="btn primary" disabled={busy}>Add person</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <dl className="role-help">
        <dt>Owner</dt><dd>Everything, including members, renaming and deleting the board.</dd>
        <dt>Member</dt><dd>Add, edit, move and delete lists and cards.</dd>
        <dt>Viewer</dt><dd>Read only.</dd>
      </dl>
    </Modal>
  );
}
