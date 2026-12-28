import { useEffect, useRef, useState } from 'react';
import PhotoStack from './components/PhotoStack.jsx';
import PhotoUploader from './components/PhotoUploader.jsx';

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
        id: crypto.randomUUID(),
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
    setPhotos((currentPhotos) => currentPhotos.filter((item) => item.id !== id));
  }

  return (
    <main className="app">
      <h1>Citazioni Cinema</h1>
      <PhotoUploader photoCount={photos.length} onFilesSelected={handleFilesSelected} />
      <PhotoStack photos={photos} onRemove={handleRemovePhoto} />
    </main>
  );
}
