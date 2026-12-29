import { useEffect } from "react";
import { CANVAS_FORMATS } from "../lib/formats.js";
import { exportImage } from "../lib/exportImage.js";

const FORMAT_LABELS = {
  "4:5": "4:5 – Post Instagram",
  "3:4": "3:4 – Post IG (foto smartphone)",
  "1:1": "1:1 – Post quadrato",
  "9:16": "9:16 – Storie, Reel, TikTok",
  "16:9": "16:9 – YouTube, X, desktop",
};

const TOOLS = [
  { label: "Altezze uguali", icon: "equalize", onClick: "equalize" },
  { label: "Aggiungi citazione", icon: "quote", onClick: "addQuote" },
  { label: "Modifica citazione", icon: "edit", onClick: "editQuote" },
  {
    label: "Centra testi in basso",
    icon: "center",
    onClick: "centerQuotes",
  },
  { label: "Preset cinema", icon: "cinema", onClick: "cinema" },
  { label: "Esporta", icon: "export", onClick: "export" },
];

function ToolIcon({ name }) {
  switch (name) {
    case "equalize":
      return (
        <>
          <rect x="4" y="3" width="16" height="18" rx="1" />
          <path d="M4 9h16M4 15h16" />
        </>
      );
    case "quote":
      return (
        <>
          <text
            x="3"
            y="20"
            fontFamily="Georgia, serif"
            fontSize="19"
            fontStyle="italic"
            fill="currentColor"
            stroke="none">
            A
          </text>
          <path d="M19 4v8m-4-4h8" />
        </>
      );
    case "edit":
      return (
        <path d="m4 16.5-.8 3.3 3.3-.8L19 6.5 16.5 4 4 16.5ZM14.8 5.7l3.5 3.5" />
      );
    case "center":
      return (
        <>
          <path d="M4 5h16M7 9h10M5 13h14M8 17h8M3 21h18" />
        </>
      );
    case "cinema":
      return (
        <>
          <path d="M3 7h18v14H3zM3 7l2-4h16l-2 4M8 3l2 4m3-4 2 4m3-4 2 4" />
        </>
      );
    case "export":
      return (
        <>
          <path d="M5 10h14v11H5zM12 15V3m-4 4 4-4 4 4" />
        </>
      );
    default:
      return null;
  }
}

function ToolButton({
  label,
  icon,
  disabled = false,
  comingSoon = false,
  onClick,
}) {
  return (
    <button
      className="tool-grid-button"
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <ToolIcon name={icon} />
      </svg>
      <span>{label}</span>
      {comingSoon && <small>in arrivo</small>}
    </button>
  );
}

export default function ToolsSheet({
  onCinemaPreset,
  open,
  formatId,
  onFormatChange,
  onEqualizeHeights,
  onAddQuote,
  onEditQuote,
  onCenterQuotes,
  hasQuotes,
  onClose,
}) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  const toolActions = {
    cinema: onCinemaPreset,
    equalize: onEqualizeHeights,
    addQuote: onAddQuote,
    editQuote: onEditQuote,
    centerQuotes: onCenterQuotes,
    export: exportImage,
  };

  return (
    <div
      className={`tools-backdrop${open ? " is-open" : " is-closing"}`}
      onClick={(event) => {
        if (open && event.target === event.currentTarget) {
          onClose();
        }
      }}>
      <section
        className={`tools-sheet${open ? " is-open" : " is-closing"}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        aria-labelledby="tools-sheet-title"
        inert={!open}>
        <div className="tools-sheet-header">
          <h2 id="tools-sheet-title">Strumenti</h2>
          <button
            className="tools-close-button"
            type="button"
            aria-label="Chiudi strumenti"
            onClick={onClose}
            tabIndex={open ? 0 : -1}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="tools-sheet-content">
          <div className="tool-format-field">
            <label className="tool-label" htmlFor="canvas-format">
              Formato canvas
            </label>
            <div className="format-select-control">
              <select
                id="canvas-format"
                value={formatId}
                onChange={(event) => onFormatChange(event.target.value)}
                tabIndex={open ? 0 : -1}>
                {CANVAS_FORMATS.map((format) => (
                  <option key={format.id} value={format.id}>
                    {FORMAT_LABELS[format.id]}
                  </option>
                ))}
              </select>
              <svg
                className="format-select-chevron"
                viewBox="0 0 24 24"
                aria-hidden="true">
                <path d="m7 10 5 5 5-5" />
              </svg>
            </div>
          </div>

          <div className="tool-grid" aria-label="Strumenti canvas">
            {TOOLS.map((tool) => (
              <ToolButton
                key={tool.label}
                label={tool.label}
                icon={tool.icon}
                disabled={
                  tool.disabled ||
                  (["editQuote", "cinema"].includes(tool.onClick) && !hasQuotes)
                }
                comingSoon={tool.disabled}
                onClick={toolActions[tool.onClick]}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
