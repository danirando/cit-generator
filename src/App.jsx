import { useEffect, useRef, useState } from "react";
import PhotoStack from "./components/PhotoStack.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import {
  CANVAS_FORMAT_STORAGE_KEY,
  DEFAULT_CANVAS_FORMAT_ID,
  getCanvasFormat,
} from "./lib/formats.js";
import { loadPhotos, savePhotos } from "./lib/storage.js";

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
  const photoUrls = useRef(new Set());
  const canvasFormat = getCanvasFormat(canvasFormatId);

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
          ({ id, name, file, zoom, position, heightShare }) => {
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

  return (
    <main className="app">
      <h1>Citazioni Cinema</h1>
      {storageWarning && (
        <p className="storage-warning" role="status">
          {storageWarning}
        </p>
      )}
      {!restoreComplete ? (
        <p role="status">Ripristino delle foto...</p>
      ) : (
        <>
          <PhotoUploader
            photoCount={photos.length}
            onFilesSelected={handleFilesSelected}
          />
          <PhotoStack
            format={canvasFormat}
            onFormatChange={setCanvasFormatId}
            photos={photos}
            onRemove={handleRemovePhoto}
            onReorder={handleReorderPhotos}
            onTransformChange={handlePhotoTransformChange}
            onHeightShareChange={handleHeightShareChange}
            onEqualizeHeights={handleEqualizeHeights}
          />
        </>
      )}
    </main>
  );
}
