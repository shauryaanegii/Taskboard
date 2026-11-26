import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export function CardFace({ card, done}) {
  let due = null;
  if (card.due_date) {
    const date = new Date(`${card.due_date}T00:00:00`);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const late = !done && date<today ;
    due = (
      <span className={`due ${late ? 'overdue' : ''}`}>
        {late ? 'Overdue: ' : 'Due '}
        {date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
      </span>
    );
  }
  return (
    <>
      <span className="card-title">{card.title}</span>
      {(due || card.description) && (
        <span className="card-meta">
          {due}
          {card.description && <span title="Has a description">≡ Notes</span>}
        </span>
      )}
    </>
  );
}

export default function CardItem({ card, canEdit, onOpen, done}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    disabled: !canEdit,
  });
  const dragProps = canEdit ? { ...attributes, ...listeners } : {};

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`card ${canEdit ? 'draggable' : ''} ${isDragging ? 'dragging' : ''}`}
      {...dragProps}
      role="button"
      tabIndex={0}
      data-card={card.title}
      onClick={() => onOpen(card.id)}
      onKeyDown={(e) => {
        // Enter opens the card. Space picks it up for keyboard drag and drop.
        if (e.key === 'Enter' && !isDragging) {
          e.preventDefault();
          onOpen(card.id);
        } else if (canEdit) {
          listeners?.onKeyDown?.(e);
        }
      }}
    >
      <CardFace card={card} done={done}/>
    </li>
  );
}
