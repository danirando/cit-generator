const MAX_PHOTOS = 4;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ACCEPTED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

function isSupportedImage(file) {
  if (file.type) {
    return ACCEPTED_TYPES.has(file.type);
  }

  const extension = file.name.split(".").pop()?.toLowerCase();
  return ACCEPTED_EXTENSIONS.has(extension);
}

export default function PhotoUploader({
  photoCount,
  onFilesSelected,
  onNotice,
  disabled = false,
}) {
  function handleChange(event) {
    const files = Array.from(event.target.files ?? []);
    const supportedFiles = files.filter(isSupportedImage);
    const availableSlots = Math.max(0, MAX_PHOTOS - photoCount);
    const filesToAdd = supportedFiles.slice(0, availableSlots);
    if (filesToAdd.length > 0) {
      onFilesSelected(filesToAdd);
    }

    const notices = [];
    if (supportedFiles.length > availableSlots) {
      notices.push(
        "Puoi caricare al massimo 4 foto. Sono state aggiunte solo quelle disponibili.",
      );
    }
    if (supportedFiles.length < files.length) {
      notices.push("Sono supportate solo immagini JPG, PNG o WebP.");
    }
    if (notices.length > 0) onNotice(notices.join(" "));

    event.target.value = "";
  }

  return (
    <div className="photo-uploader">
      <input
        id="photo-input"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        disabled={disabled}
        onChange={handleChange}
      />
      <label
        className={`toolbar-button upload-button${disabled ? " is-disabled" : ""}`}
        htmlFor="photo-input"
        aria-label="Seleziona foto"
        aria-disabled={disabled}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21M18 3v6m-3-3h6" />
        </svg>
        <span>Seleziona foto</span>
      </label>
    </div>
  );
}
