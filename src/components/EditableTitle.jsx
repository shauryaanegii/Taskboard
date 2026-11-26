import { useRef, useState } from 'react';

/** A heading that turns into a text box when clicked, for people who may edit it. */
export default function EditableTitle({ as: Tag = 'h2', value, canEdit, maxLength, label, onSave }) {
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);

  if (!canEdit) return <Tag className="title">{value}</Tag>;

  if (!editing) {
    return (
      <Tag className="title">
        <button
          className="title-button"
          title={label}
          onClick={() => {
            cancelled.current = false;
            setEditing(true);
          }}
        >
          {value}
        </button>
      </Tag>
    );
  }

  return (
    <input
      className="title-input"
      aria-label={label}
      autoFocus
      defaultValue={value}
      maxLength={maxLength}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        const next = e.target.value.trim();
        setEditing(false);
        if (!cancelled.current && next && next !== value) onSave(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') cancelled.current = true;
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
      }}
    />
  );
}
