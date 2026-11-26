import { useEffect, useRef } from 'react';

/** The native <dialog> element handles focus trapping and the Escape key. */
export default function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="btn icon" onClick={onClose} aria-label="Close">×</button>
      </div>
      {children}
    </dialog>
  );
}
