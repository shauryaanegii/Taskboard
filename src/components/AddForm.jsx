import { useState } from 'react';

/** One text box and a button. Keeps the text if saving fails. */
export default function AddForm({ placeholder, button, maxLength, onAdd }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const title = value.trim();
    if (!title || busy) return;
    setBusy(true);
    if (await onAdd(title)) setValue('');
    setBusy(false);
  }

  return (
    <form className="add-form" onSubmit={submit}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={maxLength}
      />
      <button className="btn primary" disabled={busy || !value.trim()}>{button}</button>
    </form>
  );
}
