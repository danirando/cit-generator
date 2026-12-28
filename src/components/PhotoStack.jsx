export default function PhotoStack({ photos, onRemove }) {
  if (photos.length === 0) {
    return <p className="empty-state">Nessuna foto selezionata.</p>;
  }

  return (
    <div className="photo-stack">
      {photos.map((photo) => (
        <figure className="photo-item" key={photo.id}>
          <img src={photo.url} alt={photo.name} />
          <button type="button" onClick={() => onRemove(photo.id)}>
            Rimuovi
          </button>
        </figure>
      ))}
    </div>
  );
}
