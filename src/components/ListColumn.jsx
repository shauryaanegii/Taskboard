import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { containerId } from '../lib/board.js';
import AddForm from './AddForm.jsx';
import CardItem from './CardItem.jsx';
import EditableTitle from './EditableTitle.jsx';

export default function ListColumn({ list, canEdit, onRename, onDelete, onAddCard, onOpenCard }) {
  const { setNodeRef } = useDroppable({ id: containerId(list.id), disabled: !canEdit });

  return (
    <section className="list" ref={setNodeRef} data-list={list.title} aria-label={`List: ${list.title}`}>
      <div className="list-head">
        <EditableTitle value={list.title} canEdit={canEdit} maxLength={100} label="Rename list" onSave={onRename} />
        <span className="count">{list.cards.length}</span>
        {canEdit && (
          <button className="btn icon" onClick={onDelete} aria-label={`Delete list ${list.title}`}>×</button>
        )}
      </div>
      <SortableContext items={list.cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ul className="cards">
          {list.cards.map((card) => (
            <CardItem key={card.id} card={card} canEdit={canEdit} onOpen={onOpenCard} done={list.title.trim().toLowerCase() === 'done'}/>
          ))}
          {list.cards.length === 0 && <li className="empty">{canEdit ? 'Drop a card here' : 'No cards'}</li>}
        </ul>
      </SortableContext>
      {canEdit && <AddForm placeholder="Add a card" button="Add" maxLength={200} onAdd={onAddCard} />}
    </section>
  );
}
