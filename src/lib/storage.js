const DATABASE_NAME = "cit-generator";
const DATABASE_VERSION = 1;
const PHOTO_STORE = "photos";

let databasePromise;

function openDatabase() {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB non è disponibile."));
  }

  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      let request;
      let settled = false;

      try {
        request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(error);
        queueMicrotask(() => {
          databasePromise = undefined;
        });
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains(PHOTO_STORE)) {
          database.createObjectStore(PHOTO_STORE, { keyPath: "id" });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };

        if (settled) {
          database.close();
          return;
        }

        settled = true;
        resolve(database);
      };

      request.onerror = () => {
        if (settled) {
          return;
        }

        settled = true;
        databasePromise = undefined;
        reject(request.error ?? new Error("Impossibile aprire IndexedDB."));
      };

      request.onblocked = () => {
        if (settled) {
          return;
        }

        settled = true;
        databasePromise = undefined;
        reject(new Error("Apertura di IndexedDB bloccata da un'altra scheda."));
      };
    });
  }

  return databasePromise;
}

export async function loadPhotos() {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, "readonly");
    const request = transaction.objectStore(PHOTO_STORE).getAll();

    request.onsuccess = () => {
      const photos = request.result
        .map(
          ({
            id,
            name,
            file,
            order,
            zoom,
            position,
            heightShare,
            quotes,
          }) => ({
            id,
            name,
            file,
            order,
            zoom,
            position,
            heightShare,
            quotes: Array.isArray(quotes) ? quotes : [],
          }),
        )
        .sort((first, second) => first.order - second.order);

      resolve(photos);
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Impossibile leggere le foto salvate."));
    };
  });
}

export async function savePhotos(photos) {
  const database = await openDatabase();
  const orderedPhotos = photos.map(
    ({ id, name, file, zoom, position, heightShare, quotes }, order) => ({
      id,
      name,
      file,
      order,
      zoom,
      position,
      heightShare,
      quotes: Array.isArray(quotes) ? quotes : [],
    }),
  );

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(PHOTO_STORE, "readwrite");
    const store = transaction.objectStore(PHOTO_STORE);

    store.clear();
    orderedPhotos.forEach((photo) => store.put(photo));

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => {
      reject(transaction.error ?? new Error("Impossibile salvare le foto."));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error("Salvataggio delle foto interrotto."));
    };
  });
}
