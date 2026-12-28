import { useEffect, useRef, useState } from "react";
import PhotoStack from "./components/PhotoStack.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";
import { loadPhotos, savePhotos } from "./lib/storage.js";

export default function App() {
  const [photos, setPhotos] = useState([]);
  const [restoreComplete, setRestoreComplete] = useState(false);
  const [persistenceEnabled, setPersistenceEnabled] = useState(true);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const photoUrls = useRef(new Set());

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
          ({ id, name, file, zoom, position }) => {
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
              zoom: Number.isFinite(zoom)
                ? Math.min(4, Math.max(1, zoom))
                : 1,
              position: {
                x: Number.isFinite(position?.x) ? position.x : 0,
                y: Number.isFinite(position?.y) ? position.y : 0,
              },
            };
          },
        );

        setPhotos(restoredPhotos);
      } catch (error) {
        if (!cancelled) {
          console.error("Impossibile ripristinare le foto da IndexedDB.", error);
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

    setPhotos((currentPhotos) => [...currentPhotos, ...newPhotos]);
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
      currentPhotos.filter((item) => item.id !== id),
    );
    setHasPendingChanges(true);
  }

  function handleReorderPhotos(sourceId, targetId, placement) {
    const sourceIndex = photos.findIndex((photo) => photo.id === sourceId);
    const targetIndex = photos.findIndex((photo) => photo.id === targetId);

    if (sourceIndex === -1 || targetIndex === -1 || sourceId === targetId) {
      return;
    }

    const reorderedPhotos = [...photos];
    const [movingPhoto] = reorderedPhotos.splice(sourceIndex, 1);
    const targetPosition = reorderedPhotos.findIndex(
      (photo) => photo.id === targetId,
    );
    const insertionIndex = targetPosition + (placement === "after" ? 1 : 0);
    reorderedPhotos.splice(insertionIndex, 0, movingPhoto);

    setPhotos(reorderedPhotos);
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
            photos={photos}
            onRemove={handleRemovePhoto}
            onReorder={handleReorderPhotos}
            onTransformChange={handlePhotoTransformChange}
          />
        </>
      )}
    </main>
  );
}
