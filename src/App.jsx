import { useEffect, useRef, useState } from "react";
import PhotoStack from "./components/PhotoStack.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import QuoteEditor from "./components/QuoteEditor.jsx";
import ToolsSheet from "./components/ToolsSheet.jsx";
import {
  CANVAS_FORMAT_STORAGE_KEY,
  DEFAULT_CANVAS_FORMAT_ID,
  getCanvasFormat,
} from "./lib/formats.js";
import { loadPhotos, savePhotos } from "./lib/storage.js";
import ConfirmDialog from "./components/ConfirmDialog.jsx";
import { createQuote, normalizeQuote, SCENE_LABELS } from "./lib/quotes.js";

function normalizeHeightShares(photos) {
  if (photos.length === 0) {
    return [];
  }

  const shares = photos.map((photo) => photo.heightShare);

  if (
    shares.some((share) => !Number.isFinite(share) || share < 0.1 || share > 1)
  ) {
    const equalShare = 1 / photos.length;
    return photos.map((photo) => ({ ...photo, heightShare: equalShare }));
  }

  const total = shares.reduce((sum, share) => sum + share, 0);
  return photos.map((photo) => ({
    ...photo,
    heightShare: photo.heightShare / total,
  }));
}

function equalizeHeightShares(photos) {
  const heightShare = photos.length > 0 ? 1 / photos.length : 0;
  return photos.map((photo) => ({ ...photo, heightShare }));
}

export default function App() {
  const [photos, setPhotos] = useState([]);
  const [canvasFormatId, setCanvasFormatId] = useState(() => {
    try {
      return getCanvasFormat(
        window.localStorage.getItem(CANVAS_FORMAT_STORAGE_KEY),
      ).id;
    } catch (error) {
      console.warn("Impossibile leggere il formato del canvas salvato.", error);
      return DEFAULT_CANVAS_FORMAT_ID;
    }
  });
  const [restoreComplete, setRestoreComplete] = useState(false);
  const [persistenceEnabled, setPersistenceEnabled] = useState(true);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsMounted, setToolsMounted] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [quoteEditorMode, setQuoteEditorMode] = useState(null);
  const [draftQuote, setDraftQuote] = useState(null);
  const [draftPhotoId, setDraftPhotoId] = useState(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState(null);
  const [selectedQuotePhotoId, setSelectedQuotePhotoId] = useState(null);
  const [photoToRemove, setPhotoToRemove] = useState(null);
  const photoUrls = useRef(new Set());
  const noticeTimer = useRef(null);
  const toolsExitTimer = useRef(null);
  const canvasFormat = getCanvasFormat(canvasFormatId);

  useEffect(
    () => () => {
      clearTimeout(noticeTimer.current);
      clearTimeout(toolsExitTimer.current);
    },
    [],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(CANVAS_FORMAT_STORAGE_KEY, canvasFormatId);
    } catch (error) {
      console.warn("Impossibile salvare il formato del canvas.", error);
    }
  }, [canvasFormatId]);

  useEffect(() => {
    const urls = photoUrls.current;

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function restorePhotos() {
      try {
        const storedPhotos = await loadPhotos();

        if (cancelled) {
          return;
        }

        const restoredPhotos = storedPhotos.map(
          ({ id, name, file, zoom, position, heightShare, quotes }) => {
            if (!(file instanceof Blob)) {
              throw new Error(`File salvato non valido: ${name}`);
            }

            const url = URL.createObjectURL(file);
            photoUrls.current.add(url);

            return {
              id,
              name,
              file,
              url,
              zoom: Number.isFinite(zoom) ? Math.min(4, Math.max(1, zoom)) : 1,
              position: {
                x: Number.isFinite(position?.x) ? position.x : 0,
                y: Number.isFinite(position?.y) ? position.y : 0,
              },
              heightShare,
              quotes: Array.isArray(quotes) ? quotes.map(normalizeQuote) : [],
            };
          },
        );

        setPhotos(normalizeHeightShares(restoredPhotos));
      } catch (error) {
        if (!cancelled) {
          console.error(
            "Impossibile ripristinare le foto da IndexedDB.",
            error,
          );
          setPersistenceEnabled(false);
          setStorageWarning(
            "Archiviazione non disponibile: le foto saranno temporanee.",
          );
        }
      } finally {
        if (!cancelled) {
          setRestoreComplete(true);
        }
      }
    }

    restorePhotos();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!restoreComplete || !hasPendingChanges || !persistenceEnabled) {
      return undefined;
    }

    let active = true;

    const timeout = setTimeout(() => {
      savePhotos(photos)
        .then(() => {
          if (active) {
            setHasPendingChanges(false);
          }
        })
        .catch((error) => {
          if (active) {
            console.error("Impossibile salvare le foto in IndexedDB.", error);
            setPersistenceEnabled(false);
            setStorageWarning(
              "Archiviazione non disponibile: le foto saranno temporanee.",
            );
          }
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [photos, restoreComplete, hasPendingChanges, persistenceEnabled]);

  function handleFilesSelected(files) {
    const newPhotos = files.map((file) => {
      const url = URL.createObjectURL(file);
      photoUrls.current.add(url);

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: file.name,
        file,
        url,
        zoom: 1,
        position: { x: 0, y: 0 },
        quotes: [],
      };
    });

    setPhotos((currentPhotos) =>
      equalizeHeightShares([...currentPhotos, ...newPhotos]),
    );
    setHasPendingChanges(true);
  }

  function handleRemovePhoto(id) {
    const photo = photos.find((item) => item.id === id);

    if (!photo) {
      return;
    }

    URL.revokeObjectURL(photo.url);
    photoUrls.current.delete(photo.url);
    setPhotos((currentPhotos) =>
      equalizeHeightShares(currentPhotos.filter((item) => item.id !== id)),
    );
    if (selectedQuotePhotoId === id) {
      setSelectedQuoteId(null);
      setSelectedQuotePhotoId(null);
      setQuoteEditorMode(null);
    }
    if (draftPhotoId === id) {
      const nextPhoto = photos.find((item) => item.id !== id);
      if (nextPhoto) {
        setDraftPhotoId(nextPhoto.id);
      } else {
        setDraftQuote(null);
        setDraftPhotoId(null);
        setQuoteEditorMode(null);
      }
    }
    setHasPendingChanges(true);
  }

  function handleReorderPhotos(orderedIds) {
    setPhotos((current) =>
      orderedIds.map((id) => current.find((p) => p.id === id)),
    );
    setHasPendingChanges(true);
  }

  function handlePhotoTransformChange(id, transform) {
    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.id === id ? { ...photo, ...transform } : photo,
      ),
    );
    setHasPendingChanges(true);
  }

  function handleHeightShareChange(index, requestedUpperShare) {
    setPhotos((currentPhotos) => {
      const upperPhoto = currentPhotos[index];
      const lowerPhoto = currentPhotos[index + 1];

      if (!upperPhoto || !lowerPhoto) {
        return currentPhotos;
      }

      const pairTotal = upperPhoto.heightShare + lowerPhoto.heightShare;
      const nextUpperShare = Math.min(
        pairTotal - 0.1,
        Math.max(0.1, requestedUpperShare),
      );

      if (nextUpperShare === upperPhoto.heightShare) {
        return currentPhotos;
      }

      const nextPhotos = [...currentPhotos];
      nextPhotos[index] = {
        ...upperPhoto,
        heightShare: nextUpperShare,
      };
      nextPhotos[index + 1] = {
        ...lowerPhoto,
        heightShare: pairTotal - nextUpperShare,
      };
      return nextPhotos;
    });
    setHasPendingChanges(true);
  }

  function handleEqualizeHeights() {
    setPhotos(equalizeHeightShares(photos));
    setHasPendingChanges(true);
  }

  function handleStartQuote() {
    closeTools();
    if (photos.length === 0) {
      showUploadNotice(
        "Seleziona prima una foto per aggiungere una citazione.",
      );
      return;
    }
    if (draftQuote) {
      setSelectedQuoteId(draftQuote.id);
      setSelectedQuotePhotoId(draftPhotoId);
      setQuoteEditorMode("create");
      return;
    }

    const quote = createQuote();
    setDraftQuote(quote);
    setDraftPhotoId(photos[0].id);
    setSelectedQuoteId(quote.id);
    setSelectedQuotePhotoId(photos[0].id);
    setQuoteEditorMode("create");
  }

  function handleQuoteSelect(photoId, quoteId, openEditor = true) {
    const isDraft = draftQuote?.id === quoteId;
    setSelectedQuoteId(quoteId);
    setSelectedQuotePhotoId(photoId);
    if (openEditor) {
      setQuoteEditorMode(isDraft ? "create" : "edit");
    }
    if (isDraft) {
      setDraftPhotoId(photoId);
    }
  }

  function handleQuoteChange(patch) {
    if (quoteEditorMode === "create") {
      setDraftQuote((current) =>
        current
          ? {
              ...current,
              ...patch,
              style: patch.style
                ? { ...current.style, ...patch.style }
                : current.style,
            }
          : current,
      );
      return;
    }

    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.id !== selectedQuotePhotoId
          ? photo
          : {
              ...photo,
              quotes: photo.quotes.map((quote) =>
                quote.id === selectedQuoteId
                  ? {
                      ...quote,
                      ...patch,
                      style: patch.style
                        ? { ...quote.style, ...patch.style }
                        : quote.style,
                    }
                  : quote,
              ),
            },
      ),
    );
    setHasPendingChanges(true);
  }

  function handleQuotePositionChange(photoId, quoteId, position) {
    if (draftQuote?.id === quoteId) {
      setDraftQuote((current) => ({ ...current, position }));
      return;
    }

    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.id !== photoId
          ? photo
          : {
              ...photo,
              quotes: photo.quotes.map((quote) =>
                quote.id === quoteId ? { ...quote, position } : quote,
              ),
            },
      ),
    );
    setHasPendingChanges(true);
  }

  function handleQuoteSave() {
    if (!draftQuote?.text.trim() || !draftPhotoId) {
      return;
    }

    const photoExists = photos.some((photo) => photo.id === draftPhotoId);
    if (!photoExists) {
      showUploadNotice("La foto selezionata non è più disponibile.");
      return;
    }

    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.id === draftPhotoId
          ? { ...photo, quotes: [...photo.quotes, draftQuote] }
          : photo,
      ),
    );
    setHasPendingChanges(true);
    setSelectedQuoteId(draftQuote.id);
    setSelectedQuotePhotoId(draftPhotoId);
    setDraftQuote(null);
    setQuoteEditorMode("edit");
  }

  function handleQuoteDelete() {
    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) =>
        photo.id !== selectedQuotePhotoId
          ? photo
          : {
              ...photo,
              quotes: photo.quotes.filter(
                (quote) => quote.id !== selectedQuoteId,
              ),
            },
      ),
    );
    setHasPendingChanges(true);
    setSelectedQuoteId(null);
    setSelectedQuotePhotoId(null);
    setQuoteEditorMode(null);
  }

  function handleCenterQuotes() {
    const bottomPosition = { x: 0.5, y: 0.96 };
    setPhotos((currentPhotos) =>
      currentPhotos.map((photo) => ({
        ...photo,
        quotes: photo.quotes.map((quote) => ({
          ...quote,
          position: bottomPosition,
        })),
      })),
    );
    if (draftQuote) {
      setDraftQuote((current) => ({ ...current, position: bottomPosition }));
    }
    setHasPendingChanges(true);
    closeTools();
  }

  function handleCinemaPreset() {
    const applyPreset = (quote) => ({
      ...quote,
      position: { x: 0.5, y: 0.96 },
      style: {
        ...createQuote().style,
        fill: "#fff3b0",
        fontSize: 40,
        bold: false,
      },
    });

    setPhotos((current) =>
      current.map((photo) => ({
        ...photo,
        quotes: photo.quotes.map(applyPreset),
      })),
    );
    setDraftQuote((current) => current && applyPreset(current));
    setHasPendingChanges(true);
    closeTools();
  }

  function handleEditQuote() {
    closeTools();
    const selectedQuote = photos
      .find((photo) => photo.id === selectedQuotePhotoId)
      ?.quotes.find((quote) => quote.id === selectedQuoteId);
    if (selectedQuote) {
      setQuoteEditorMode("edit");
      return;
    }

    if (photos.some((photo) => photo.quotes.length > 0)) {
      setQuoteEditorMode("select");
    }
  }

  function handleChooseQuote(key) {
    const selected = photos
      .flatMap((photo) =>
        photo.quotes.map((quote) => ({ photoId: photo.id, quote })),
      )
      .find(({ photoId, quote }) => `${photoId}:${quote.id}` === key);

    if (!selected) {
      showUploadNotice("La citazione selezionata non è più disponibile.");
      setQuoteEditorMode(null);
      return;
    }

    setSelectedQuotePhotoId(selected.photoId);
    setSelectedQuoteId(selected.quote.id);
    setQuoteEditorMode("edit");
  }

  function closeQuoteEditor() {
    if (quoteEditorMode === "create") {
      setDraftQuote(null);
      setDraftPhotoId(null);
      setSelectedQuoteId(null);
      setSelectedQuotePhotoId(null);
    }
    setQuoteEditorMode(null);
  }

  function showUploadNotice(message) {
    setUploadNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setUploadNotice(""), 3000);
  }

  function openTools() {
    clearTimeout(toolsExitTimer.current);
    setToolsMounted(true);
    setToolsOpen(true);
  }

  function closeTools() {
    if (!toolsMounted || !toolsOpen) {
      return;
    }

    setToolsOpen(false);
    const reducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    toolsExitTimer.current = setTimeout(
      () => setToolsMounted(false),
      reducedMotion ? 0 : 400,
    );
  }

  const quoteBeingEdited =
    quoteEditorMode === "create"
      ? draftQuote
      : quoteEditorMode === "edit"
        ? photos
            .find((photo) => photo.id === selectedQuotePhotoId)
            ?.quotes.find((quote) => quote.id === selectedQuoteId)
        : null;
  const availableQuotes = photos.flatMap((photo, photoIndex) =>
    photo.quotes.map((quote) => ({
      key: `${photo.id}:${quote.id}`,
      label: `${SCENE_LABELS[photoIndex]} — ${quote.text.slice(0, 60)}`,
    })),
  );

  return (
    <main className="app">
      <header className="app-header">
        <h1 className="logo">Citerator</h1>
        <div className="app-header-actions">
          <PhotoUploader
            photoCount={photos.length}
            onFilesSelected={handleFilesSelected}
            onNotice={showUploadNotice}
            disabled={!restoreComplete}
          />
          <button
            className="toolbar-button"
            type="button"
            aria-label="Annulla"
            disabled>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 14-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-2" />
            </svg>
            <span>Annulla</span>
          </button>
          <button
            className="toolbar-button"
            type="button"
            aria-label="Ripeti"
            disabled>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12h2" />
            </svg>
            <span>Ripeti</span>
          </button>
          <button
            className="toolbar-button"
            type="button"
            aria-label="Strumenti"
            aria-haspopup="dialog"
            aria-expanded={toolsOpen}
            onClick={toolsOpen ? closeTools : openTools}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h9m4 0h3M4 17h3m4 0h9M13 4v6M7 14v6" />
              <circle cx="15" cy="7" r="2" />
              <circle cx="9" cy="17" r="2" />
            </svg>
            <span>Strumenti</span>
          </button>
        </div>
      </header>
      {!restoreComplete ? (
        <p className="app-status" role="status">
          Ripristino delle foto...
        </p>
      ) : storageWarning ? (
        <p className="app-status storage-warning" role="status">
          {storageWarning}
        </p>
      ) : null}
      <section className="app-canvas-area" aria-label="Anteprima canvas">
        {restoreComplete && (
          <PhotoStack
            format={canvasFormat}
            photos={photos}
            draftQuote={draftQuote}
            draftPhotoId={draftPhotoId}
            selectedQuoteId={selectedQuoteId}
            onRemove={setPhotoToRemove}
            onReorder={handleReorderPhotos}
            onTransformChange={handlePhotoTransformChange}
            onHeightShareChange={handleHeightShareChange}
            onQuoteSelect={handleQuoteSelect}
            onQuotePositionChange={handleQuotePositionChange}
          />
        )}
        {uploadNotice && (
          <div className="upload-banner" role="status">
            {uploadNotice}
          </div>
        )}
      </section>
      {quoteEditorMode &&
        (quoteBeingEdited || quoteEditorMode === "select") && (
          <QuoteEditor
            mode={quoteEditorMode}
            quote={quoteBeingEdited}
            photos={photos}
            photoId={draftPhotoId ?? selectedQuotePhotoId}
            availableQuotes={availableQuotes}
            onSelectCitation={handleChooseQuote}
            onPhotoChange={(photoId) => {
              setDraftPhotoId(photoId);
              setSelectedQuotePhotoId(photoId);
            }}
            onChange={handleQuoteChange}
            onSave={handleQuoteSave}
            onDelete={handleQuoteDelete}
            onClose={closeQuoteEditor}
          />
        )}
      {toolsMounted && (
        <ToolsSheet
          open={toolsOpen}
          formatId={canvasFormatId}
          onFormatChange={setCanvasFormatId}
          onEqualizeHeights={handleEqualizeHeights}
          onAddQuote={handleStartQuote}
          onEditQuote={handleEditQuote}
          onCenterQuotes={handleCenterQuotes}
          hasQuotes={availableQuotes.length > 0}
          onClose={closeTools}
          onCinemaPreset={handleCinemaPreset}
        />
      )}
      {photoToRemove && (
        <ConfirmDialog
          message="Eliminare questa foto?"
          onCancel={() => setPhotoToRemove(null)}
          onConfirm={() => {
            handleRemovePhoto(photoToRemove);
            setPhotoToRemove(null);
          }}
        />
      )}
    </main>
  );
}
