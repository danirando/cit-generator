import { useEffect, useRef, useState } from "react";
import PhotoStack from "./components/PhotoStack.jsx";
import PhotoUploader from "./components/PhotoUploader.jsx";

export default function App() {
  const [photos, setPhotos] = useState([]);
  const photoUrls = useRef(new Set());

  useEffect(() => {
    const urls = photoUrls.current;

    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function handleFilesSelected(files) {
    const newPhotos = files.map((file) => {
      const url = URL.createObjectURL(file);
      photoUrls.current.add(url);

      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: file.name,
        url,
      };
    });

    setPhotos((currentPhotos) => [...currentPhotos, ...newPhotos]);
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
  }

  function handleReorderPhotos(sourceId, targetId, placement) {
    setPhotos((currentPhotos) => {
      const sourceIndex = currentPhotos.findIndex(
        (photo) => photo.id === sourceId,
      );
      const targetIndex = currentPhotos.findIndex(
        (photo) => photo.id === targetId,
      );

      if (sourceIndex === -1 || targetIndex === -1 || sourceId === targetId) {
        return currentPhotos;
      }

      const reorderedPhotos = [...currentPhotos];
      const [movingPhoto] = reorderedPhotos.splice(sourceIndex, 1);
      const targetPosition = reorderedPhotos.findIndex(
        (photo) => photo.id === targetId,
      );
      const insertionIndex = targetPosition + (placement === "after" ? 1 : 0);
      reorderedPhotos.splice(insertionIndex, 0, movingPhoto);

      return reorderedPhotos;
    });
  }

  return (
    <main className="app">
      <h1>Citazioni Cinema</h1>
      <PhotoUploader
        photoCount={photos.length}
        onFilesSelected={handleFilesSelected}
      />
      <PhotoStack
        photos={photos}
        onRemove={handleRemovePhoto}
        onReorder={handleReorderPhotos}
      />
    </main>
  );
}
