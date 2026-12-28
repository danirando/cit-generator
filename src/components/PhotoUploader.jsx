import { useState } from 'react';

const MAX_PHOTOS = 4;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ACCEPTED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function isSupportedImage(file) {
  if (file.type) {
    return ACCEPTED_TYPES.has(file.type);
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  return ACCEPTED_EXTENSIONS.has(extension);
}

export default function PhotoUploader({ photoCount, onFilesSelected }) {
  const [message, setMessage] = useState('');

  function handleChange(event) {
    const files = Array.from(event.target.files ?? []);
    const supportedFiles = files.filter(isSupportedImage);
    const availableSlots = Math.max(0, MAX_PHOTOS - photoCount);
    const filesToAdd = supportedFiles.slice(0, availableSlots);
    const warnings = [];

    if (filesToAdd.length > 0) {
      onFilesSelected(filesToAdd);
    }

    if (supportedFiles.length > availableSlots) {
      warnings.push('Puoi caricare al massimo 4 foto. Sono state aggiunte solo quelle disponibili.');
    }

    if (supportedFiles.length < files.length) {
      warnings.push('Sono supportate solo immagini JPG, PNG o WebP.');
    }

    setMessage(warnings.join(' '));
    event.target.value = '';
  }

  return (
    <section className="photo-uploader" aria-label="Caricamento foto">
      <input
        id="photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        onChange={handleChange}
      />
      <label className="upload-button" htmlFor="photo-input">
        Seleziona foto
      </label>
      <span className="photo-count">{photoCount}/4 foto</span>
      {message && (
        <p className="upload-message" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
