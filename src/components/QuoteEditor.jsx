import { useState } from "react";
import { QUOTE_FONT_FAMILIES, SCENE_LABELS } from "../lib/quotes.js";

function ColorField({ label, value, onChange }) {
  return (
    <label className="quote-control quote-color-control">
      <span>{label}</span>
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function RangeField({ label, value, min, max, step = 1, onChange }) {
  return (
    <label className="quote-control quote-range-control">
      <span>
        {label} <output>{value}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function FontSizeField({ value, onChange }) {
  const min = 12;
  const max = 240;
  const [inputValue, setInputValue] = useState(String(value));

  function handleInputChange(event) {
    const nextValue = event.target.value;
    setInputValue(nextValue);

    if (nextValue === "") {
      return;
    }

    const numericValue = Number(nextValue);
    if (numericValue >= min && numericValue <= max) {
      onChange(numericValue);
    }
  }

  function commitInputValue() {
    const numericValue = Number(inputValue);
    if (!Number.isFinite(numericValue)) {
      setInputValue(String(value));
      return;
    }

    const boundedValue = Math.min(max, Math.max(min, numericValue));
    setInputValue(String(boundedValue));
    onChange(boundedValue);
  }

  return (
    <div className="quote-control quote-font-size-control">
      <label htmlFor="quote-font-size">Dimensione</label>
      <div className="quote-font-size-inputs">
        <input
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          aria-label="Dimensione font"
          onChange={(event) => {
            const nextValue = Number(event.target.value);
            setInputValue(String(nextValue));
            onChange(nextValue);
          }}
        />
        <input
          id="quote-font-size"
          type="number"
          min={min}
          max={max}
          step={1}
          value={inputValue}
          onChange={handleInputChange}
          onBlur={commitInputValue}
        />
      </div>
    </div>
  );
}

function ToggleField({ label, checked, onChange }) {
  return (
    <label className="quote-toggle-control">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export default function QuoteEditor({
  mode,
  quote,
  photos,
  photoId,
  onPhotoChange,
  onChange,
  onSave,
  onDelete,
  onClose,
  availableQuotes,
  onSelectCitation,
}) {
  const isCreating = mode === "create";
  const isChoosing = mode === "select";
  const style = quote?.style;

  if (isChoosing) {
    return (
      <section className="quote-editor" aria-label="Scegli una citazione">
        <div className="quote-editor-header">
          <h2>Modifica citazione</h2>
          <button
            className="tools-close-button"
            type="button"
            aria-label="Chiudi editor"
            onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="quote-editor-content">
          <label className="quote-control">
            <span>Seleziona la citazione</span>
            <select
              value=""
              onChange={(event) => onSelectCitation(event.target.value)}>
              <option value="" disabled>
                Scegli una citazione...
              </option>
              {availableQuotes.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
    );
  }

  function updateStyle(key, value) {
    onChange({ style: { ...style, [key]: value } });
  }

  return (
    <section
      className="quote-editor"
      aria-label={isCreating ? "Aggiungi citazione" : "Modifica citazione"}>
      <div className="quote-editor-header">
        <h2>{isCreating ? "Nuova citazione" : "Modifica citazione"}</h2>
        <button
          className="tools-close-button"
          type="button"
          aria-label={isCreating ? "Annulla citazione" : "Chiudi editor"}
          onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="quote-editor-content">
        {isCreating && (
          <label className="quote-control">
            <span>Foto</span>
            <select
              value={photoId}
              onChange={(event) => onPhotoChange(event.target.value)}>
              {photos.map((photo, index) => (
                <option key={photo.id} value={photo.id}>
                  {SCENE_LABELS[index]}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="quote-control quote-text-control">
          <span>Citazione</span>
          <textarea
            autoFocus={isCreating}
            rows={2}
            value={quote.text}
            onChange={(event) => onChange({ text: event.target.value })}
            placeholder="Scrivi la citazione..."
          />
        </label>

        <div className="quote-style-grid">
          <label className="quote-control">
            <span>Font</span>
            <select
              value={style.fontFamily}
              onChange={(event) =>
                updateStyle("fontFamily", event.target.value)
              }>
              {QUOTE_FONT_FAMILIES.map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </label>
          <FontSizeField
            key={quote.id}
            value={style.fontSize}
            onChange={(value) => updateStyle("fontSize", value)}
          />
          <ColorField
            label="Colore testo"
            value={style.fill}
            onChange={(value) => updateStyle("fill", value)}
          />
          <ColorField
            label="Colore contorno"
            value={style.stroke}
            onChange={(value) => updateStyle("stroke", value)}
          />
          <RangeField
            label="Spessore contorno"
            value={style.strokeWidth}
            min={0}
            max={16}
            step={0.5}
            onChange={(value) => updateStyle("strokeWidth", value)}
          />
          <ColorField
            label="Colore ombra"
            value={style.shadowColor}
            onChange={(value) => updateStyle("shadowColor", value)}
          />
          <ToggleField
            label="Ombra"
            checked={style.shadowEnabled}
            onChange={(value) => updateStyle("shadowEnabled", value)}
          />
          <RangeField
            label="Sfocatura ombra"
            value={style.shadowBlur}
            min={0}
            max={40}
            onChange={(value) => updateStyle("shadowBlur", value)}
          />
          <RangeField
            label="Opacità ombra"
            value={style.shadowOpacity}
            min={0}
            max={1}
            step={0.05}
            onChange={(value) => updateStyle("shadowOpacity", value)}
          />
          <div className="quote-toggle-group">
            <ToggleField
              label="Grassetto"
              checked={style.bold}
              onChange={(value) => updateStyle("bold", value)}
            />
            <ToggleField
              label="Corsivo"
              checked={style.italic}
              onChange={(value) => updateStyle("italic", value)}
            />
            <ToggleField
              label="Sottolineato"
              checked={style.underline}
              onChange={(value) => updateStyle("underline", value)}
            />
          </div>
        </div>

        <div className="quote-editor-actions">
          {isCreating ? (
            <button
              type="button"
              onClick={onSave}
              disabled={!quote.text.trim()}>
              Aggiungi citazione
            </button>
          ) : (
            <button className="quote-delete-button" type="button" onClick={onDelete}>
              Elimina citazione
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
