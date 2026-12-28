import { useState } from 'react';

function getDropTarget(stack, clientY) {
  const items = Array.from(stack.querySelectorAll('.photo-item'));

  if (items.length === 0) {
    return null;
  }

  const firstItem = items[0];
  const firstBounds = firstItem.getBoundingClientRect();

  if (clientY < firstBounds.top) {
    return { id: firstItem.dataset.photoId, placement: 'before' };
  }

  for (const item of items) {
    const { top, bottom, height } = item.getBoundingClientRect();

    if (clientY <= bottom) {
      return {
        id: item.dataset.photoId,
        placement: clientY < top + height / 2 ? 'before' : 'after',
      };
    }
  }

  return { id: items.at(-1).dataset.photoId, placement: 'after' };
}

export default function PhotoStack({ photos, onRemove, onReorder }) {
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);

  if (photos.length === 0) {
    return <p className="empty-state">Nessuna foto selezionata.</p>;
  }

  function handlePointerDown(event, photoId) {
    if (event.button !== 0 || !event.isPrimary) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(photoId);
    setDropTarget(null);
  }

  function handlePointerMove(event) {
    if (!draggingId) {
      return;
    }

    const stack = event.currentTarget.closest('.photo-stack');
    const target = getDropTarget(stack, event.clientY);
    setDropTarget(target);
  }

  function finishPointerDrag(event, shouldReorder) {
    if (shouldReorder && draggingId) {
      const stack = event.currentTarget.closest('.photo-stack');
      const target = getDropTarget(stack, event.clientY);

      if (target) {
        onReorder(draggingId, target.id, target.placement);
      }
    }

    setDraggingId(null);
    setDropTarget(null);
  }

  return (
    <div
      className="photo-stack"
      style={{ gridTemplateRows: `repeat(${photos.length}, minmax(0, 1fr))` }}
    >
      {photos.map((photo) => (
        <figure
          className={[
            'photo-item',
            draggingId === photo.id ? 'is-dragging' : '',
            dropTarget?.id === photo.id ? `drop-${dropTarget.placement}` : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-photo-id={photo.id}
          key={photo.id}
        >
          <img src={photo.url} alt={photo.name} />
          <div className="photo-controls">
            <button
              className="drag-handle"
              type="button"
              aria-label={`Trascina per riordinare ${photo.name}`}
              title="Trascina per riordinare"
              onPointerDown={(event) => handlePointerDown(event, photo.id)}
              onPointerMove={handlePointerMove}
              onPointerUp={(event) => finishPointerDrag(event, true)}
              onPointerCancel={(event) => finishPointerDrag(event, false)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="8" cy="5" r="1.5" />
                <circle cx="16" cy="5" r="1.5" />
                <circle cx="8" cy="12" r="1.5" />
                <circle cx="16" cy="12" r="1.5" />
                <circle cx="8" cy="19" r="1.5" />
                <circle cx="16" cy="19" r="1.5" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={`Rimuovi ${photo.name}`}
              title="Rimuovi"
              onClick={() => onRemove(photo.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
              </svg>
            </button>
          </div>
        </figure>
      ))}
    </div>
  );
}
