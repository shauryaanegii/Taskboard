import { useState } from 'react';
import Modal from './Modal.jsx';

export default function CardModal({ card, lists, canEdit, onSave, onDelete, onClose }) {
  // Remember what the card looked like when opened, so that saving only sends
  // the fields this person changed and does not undo a teammate's edits.
  const [original] = useState(card);
  const [form, setForm] = useState({
    title: card.title,
    description: card.description,
    due_date: card.due_date ?? '',
    list_id: card.list_id,
  });
  const field = (name) => ({
    value: form[name],
    disabled: !canEdit,
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
  });

  function submit(event) {
    event.preventDefault();
    const next = { ...form, title: form.title.trim(), due_date: form.due_date || null };
    if (!next.title) return;
    const changes = Object.fromEntries(
      Object.entries(next).filter(([key, value]) => value !== original[key]),
    );
    onSave(changes);
  }

  return (
    <Modal title={canEdit ? 'Edit card' : 'Card details'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>
          Title
          <input {...field('title')} required maxLength={200} />
        </label>
        <label>
          Description
          <textarea {...field('description')} rows={5} maxLength={5000} />
        </label>
        <div className="row">
          <label>
            Due date
            <input type="date" {...field('due_date')} />
          </label>
          <label>
            List
            <select {...field('list_id')}>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          </label>
        </div>
        {canEdit && (
          <div className="actions">
            <button type="button" className="btn danger" onClick={onDelete}>Delete card</button>
            <button className="btn primary">Save</button>
          </div>
        )}
      </form>
    </Modal>
  );
}
