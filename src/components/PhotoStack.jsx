import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Group, Image as KonvaImage, Layer, Rect, Stage } from 'react-konva';

const LOGICAL_WIDTH = 1080;
const LOGICAL_HEIGHT = 1350;
const MAX_DISPLAY_WIDTH = 600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function getDropTarget(stack, clientY) {
  const items = Array.from(stack.querySelectorAll('.photo-overlay'));

  if (items.length === 0) {
    return null;
  }

  const firstItem = items[0];
  const firstBounds = firstItem.getBoundingClientRect();

  if (clientY < firstBounds.top) {
    return { id: firstItem.dataset.photoId, placement: 'before' };
  }

  for (const item of items) {
    const { top, bottom, height } = item.getBoundingClientRect();

    if (clientY <= bottom) {
      return {
        id: item.dataset.photoId,
        placement: clientY < top + height / 2 ? 'before' : 'after',
      };
    }
  }

  return { id: items.at(-1).dataset.photoId, placement: 'after' };
}

function usePhotoImage(url) {
  const [image, setImage] = useState(null);

  useEffect(() => {
    const loadedImage = new Image();
    loadedImage.onload = () => setImage(loadedImage);
    loadedImage.src = url;

    return () => {
      loadedImage.onload = null;
      loadedImage.src = '';
    };
  }, [url]);

  return image;
}

function clampTransform(image, rowHeight, zoom, position) {
  const boundedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const coverScale = Math.max(
    LOGICAL_WIDTH / image.naturalWidth,
    rowHeight / image.naturalHeight,
  );
  const width = image.naturalWidth * coverScale * boundedZoom;
  const height = image.naturalHeight * coverScale * boundedZoom;
  const maxX = Math.max(0, (width - LOGICAL_WIDTH) / 2);
  const maxY = Math.max(0, (height - rowHeight) / 2);

  return {
    zoom: boundedZoom,
    position: {
      x: Math.min(maxX, Math.max(-maxX, position.x)),
      y: Math.min(maxY, Math.max(-maxY, position.y)),
    },
  };
}

function PhotoCanvasItem({ photo, index, rowHeight, imagesRef }) {
  const image = usePhotoImage(photo.url);

  useEffect(() => {
    if (!image) {
      return undefined;
    }

    const images = imagesRef.current;
    images.set(photo.id, image);
    return () => {
      if (images.get(photo.id) === image) {
        images.delete(photo.id);
      }
    };
  }, [image, imagesRef, photo.id]);

  let imageLayout = null;

  if (image) {
    const transform = clampTransform(
      image,
      rowHeight,
      photo.zoom ?? MIN_ZOOM,
      photo.position ?? { x: 0, y: 0 },
    );
    const coverScale =
      Math.max(
        LOGICAL_WIDTH / image.naturalWidth,
        rowHeight / image.naturalHeight,
      ) * transform.zoom;
    const width = image.naturalWidth * coverScale;
    const height = image.naturalHeight * coverScale;

    imageLayout = {
      x: (LOGICAL_WIDTH - width) / 2 + transform.position.x,
      y: (rowHeight - height) / 2 + transform.position.y,
      width,
      height,
    };
  }

  return (
    <Group
      x={0}
      y={index * rowHeight}
      clipX={0}
      clipY={0}
      clipWidth={LOGICAL_WIDTH}
      clipHeight={rowHeight}
    >
      <Rect width={LOGICAL_WIDTH} height={rowHeight} fill="#222" />
      {image && imageLayout && (
        <KonvaImage image={image} {...imageLayout} listening={false} />
      )}
    </Group>
  );
}

function getDistance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function getMidpoint(first, second) {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  };
}

function handleWheelZoom(event, canvas, photosRef, imagesRef, transformsRef, onTransformChange) {
  event.preventDefault();
  const bounds = canvas.getBoundingClientRect();
  const logicalScale = bounds.width / LOGICAL_WIDTH;
  const point = {
    x: (event.clientX - bounds.left) / logicalScale,
    y: (event.clientY - bounds.top) / logicalScale,
  };
  const photos = photosRef.current;

  if (photos.length === 0) {
    return;
  }

  const rowHeight = LOGICAL_HEIGHT / photos.length;
  const photoIndex = Math.max(
    0,
    Math.min(photos.length - 1, Math.floor(point.y / rowHeight)),
  );
  const photo = photos[photoIndex];
  const image = imagesRef.current.get(photo.id);

  if (!image) {
    return;
  }

  const currentTransform = transformsRef.current.get(photo.id) ?? {
    zoom: photo.zoom ?? MIN_ZOOM,
    position: photo.position ?? { x: 0, y: 0 },
  };
  const zoom = Math.min(
    MAX_ZOOM,
    Math.max(MIN_ZOOM, currentTransform.zoom * Math.exp(-event.deltaY * 0.001)),
  );

  if (zoom === currentTransform.zoom) {
    return;
  }

  const centerY = (photoIndex + 0.5) * rowHeight;
  const focalX =
    (point.x - LOGICAL_WIDTH / 2 - currentTransform.position.x) /
    currentTransform.zoom;
  const focalY =
    (point.y - centerY - currentTransform.position.y) /
    currentTransform.zoom;
  const nextTransform = clampTransform(image, rowHeight, zoom, {
    x: point.x - LOGICAL_WIDTH / 2 - focalX * zoom,
    y: point.y - centerY - focalY * zoom,
  });

  transformsRef.current.set(photo.id, nextTransform);
  onTransformChange(photo.id, nextTransform);
}

export default function PhotoStack({
  photos,
  onRemove,
  onReorder,
  onTransformChange,
}) {
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const stackRef = useRef(null);
  const canvasRef = useRef(null);
  const imagesRef = useRef(new Map());
  const transformsRef = useRef(new Map());
  const photosRef = useRef(photos);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const hasPhotos = photos.length > 0;

  useLayoutEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    const stack = stackRef.current;

    if (!stack) {
      return undefined;
    }

    function updateWidth() {
      setContainerWidth(
        Math.min(stack.getBoundingClientRect().width, MAX_DISPLAY_WIDTH),
      );
    }

    updateWidth();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(stack);
    return () => observer.disconnect();
  }, [hasPhotos]);

  useEffect(() => {
    const photoIds = new Set(photos.map((photo) => photo.id));

    for (const photoId of transformsRef.current.keys()) {
      if (!photoIds.has(photoId)) {
        transformsRef.current.delete(photoId);
      }
    }
  }, [photos]);

  const rowHeight = LOGICAL_HEIGHT / photos.length;
  const scale = containerWidth / LOGICAL_WIDTH;

  function getPhotoAtY(y) {
    const index = Math.max(
      0,
      Math.min(photosRef.current.length - 1, Math.floor(y / rowHeight)),
    );

    return photosRef.current[index];
  }

  function getLogicalPoint(event) {
    const bounds = canvasRef.current.getBoundingClientRect();
    const logicalScale = bounds.width / LOGICAL_WIDTH;

    return {
      x: (event.clientX - bounds.left) / logicalScale,
      y: (event.clientY - bounds.top) / logicalScale,
    };
  }

  function getTransform(photo) {
    return (
      transformsRef.current.get(photo.id) ?? {
        zoom: photo.zoom ?? MIN_ZOOM,
        position: photo.position ?? { x: 0, y: 0 },
      }
    );
  }

  function applyTransform(photoId, zoom, position) {
    const photo = photosRef.current.find((item) => item.id === photoId);
    const image = imagesRef.current.get(photoId);

    if (!photo || !image) {
      return null;
    }

    const nextTransform = clampTransform(
      image,
      LOGICAL_HEIGHT / photosRef.current.length,
      zoom,
      position,
    );

    transformsRef.current.set(photoId, nextTransform);
    onTransformChange(photoId, nextTransform);
    return nextTransform;
  }

  useEffect(() => {
    if (!hasPhotos) {
      return undefined;
    }

    const canvas = canvasRef.current;

    if (!canvas) {
      return undefined;
    }

    const wheelListener = (event) =>
      handleWheelZoom(
        event,
        canvas,
        photosRef,
        imagesRef,
        transformsRef,
        onTransformChange,
      );
    canvas.addEventListener('wheel', wheelListener, { passive: false });

    return () => canvas.removeEventListener('wheel', wheelListener);
  }, [hasPhotos, onTransformChange]);

  function handleCanvasPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    const point = getLogicalPoint(event);
    const photo = getPhotoAtY(point.y);

    if (!photo || !imagesRef.current.has(photo.id)) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { point, photoId: photo.id });

    if (pointersRef.current.size === 1) {
      const transform = getTransform(photo);
      gestureRef.current = {
        type: 'pan',
        photoId: photo.id,
        pointerId: event.pointerId,
        initialTransform: transform,
      };
      return;
    }

    if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());

      if (first.photoId !== second.photoId) {
        gestureRef.current = null;
        return;
      }

      const transform = getTransform(photo);
      const midpoint = getMidpoint(first.point, second.point);
      const photoIndex = photosRef.current.findIndex(
        (item) => item.id === photo.id,
      );
      const centerY = (photoIndex + 0.5) * rowHeight;

      gestureRef.current = {
        type: 'pinch',
        photoId: photo.id,
        pointerIds: Array.from(pointersRef.current.keys()),
        startDistance: Math.max(1, getDistance(first.point, second.point)),
        startZoom: transform.zoom,
        focalPoint: {
          x:
            (midpoint.x - LOGICAL_WIDTH / 2 - transform.position.x) /
            transform.zoom,
          y: (midpoint.y - centerY - transform.position.y) / transform.zoom,
        },
        initialTransform: transform,
      };
      return;
    }

    gestureRef.current = null;
  }

  function updateCanvasPointer(event) {
    const pointer = pointersRef.current.get(event.pointerId);

    if (!pointer) {
      return;
    }

    const point = getLogicalPoint(event);
    pointersRef.current.set(event.pointerId, { ...pointer, point });
    const gesture = gestureRef.current;

    if (gesture?.type === 'pan' && gesture.pointerId === event.pointerId) {
      const photo = photosRef.current.find(
        (item) => item.id === gesture.photoId,
      );

      if (!photo) {
        return;
      }

      const transform = getTransform(photo);

      applyTransform(gesture.photoId, transform.zoom, {
        x: transform.position.x + point.x - pointer.point.x,
        y: transform.position.y + point.y - pointer.point.y,
      });
      return;
    }

    if (gesture?.type !== 'pinch') {
      return;
    }

    const [firstId, secondId] = gesture.pointerIds;
    const first = pointersRef.current.get(firstId);
    const second = pointersRef.current.get(secondId);

    if (!first || !second) {
      return;
    }

    const midpoint = getMidpoint(first.point, second.point);
    const zoom = Math.min(
      MAX_ZOOM,
      Math.max(
        MIN_ZOOM,
        gesture.startZoom *
          (getDistance(first.point, second.point) / gesture.startDistance),
      ),
    );
    const photoIndex = photosRef.current.findIndex(
      (photo) => photo.id === gesture.photoId,
    );
    const centerY = (photoIndex + 0.5) * rowHeight;

    applyTransform(gesture.photoId, zoom, {
      x:
        midpoint.x -
        LOGICAL_WIDTH / 2 -
        gesture.focalPoint.x * zoom,
      y: midpoint.y - centerY - gesture.focalPoint.y * zoom,
    });
  }

  function handleCanvasPointerUp(event) {
    updateCanvasPointer(event);
    pointersRef.current.delete(event.pointerId);

    const remainingPointers = Array.from(pointersRef.current.entries());

    if (remainingPointers.length === 1) {
      const [pointerId, pointer] = remainingPointers[0];
      const photo = photosRef.current.find(
        (item) => item.id === pointer.photoId,
      );

      if (photo) {
        gestureRef.current = {
          type: 'pan',
          photoId: photo.id,
          pointerId,
          initialTransform: getTransform(photo),
        };
        return;
      }
    }

    gestureRef.current = null;
  }

  function handleCanvasPointerCancel() {
    const gesture = gestureRef.current;

    if (gesture?.initialTransform) {
      applyTransform(
        gesture.photoId,
        gesture.initialTransform.zoom,
        gesture.initialTransform.position,
      );
    }

    pointersRef.current.clear();
    gestureRef.current = null;
  }

  function handlePointerDown(event, photoId) {
    if (event.button !== 0 || !event.isPrimary) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(photoId);
    setDropTarget(null);
  }

  function handleReorderPointerMove(event) {
    if (!draggingId) {
      return;
    }

    const target = getDropTarget(stackRef.current, event.clientY);
    setDropTarget(target);
  }

  function finishReorder(event, shouldReorder) {
    if (shouldReorder && draggingId) {
      const target = getDropTarget(stackRef.current, event.clientY);

      if (target) {
        onReorder(draggingId, target.id, target.placement);
      }
    }

    setDraggingId(null);
    setDropTarget(null);
  }

  if (!hasPhotos) {
    return <p className="empty-state">Nessuna foto selezionata.</p>;
  }

  return (
    <div className="photo-stack" ref={stackRef}>
      <div
        className="photo-canvas-layer"
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={updateCanvasPointer}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerCancel}
      >
        {scale > 0 && (
          <Stage
            width={containerWidth}
            height={LOGICAL_HEIGHT * scale}
            scaleX={scale}
            scaleY={scale}
          >
            <Layer listening={false}>
              {photos.map((photo, index) => (
                <PhotoCanvasItem
                  key={photo.id}
                  photo={photo}
                  index={index}
                  rowHeight={rowHeight}
                  imagesRef={imagesRef}
                />
              ))}
            </Layer>
          </Stage>
        )}
      </div>
      {photos.map((photo, index) => (
        <div
          className={[
            'photo-overlay',
            draggingId === photo.id ? 'is-dragging' : '',
            dropTarget?.id === photo.id ? `drop-${dropTarget.placement}` : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-photo-id={photo.id}
          key={photo.id}
          style={{
            top: `${(index / photos.length) * 100}%`,
            height: `${100 / photos.length}%`,
          }}
        >
          <div className="photo-controls">
            <button
              className="drag-handle"
              type="button"
              aria-label={`Trascina per riordinare ${photo.name}`}
              title="Trascina per riordinare"
              onPointerDown={(event) => handlePointerDown(event, photo.id)}
              onPointerMove={handleReorderPointerMove}
              onPointerUp={(event) => finishReorder(event, true)}
              onPointerCancel={(event) => finishReorder(event, false)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="8" cy="5" r="1.5" />
                <circle cx="16" cy="5" r="1.5" />
                <circle cx="8" cy="12" r="1.5" />
                <circle cx="16" cy="12" r="1.5" />
                <circle cx="8" cy="19" r="1.5" />
                <circle cx="16" cy="19" r="1.5" />
              </svg>
            </button>
            <button
              type="button"
              aria-label={`Rimuovi ${photo.name}`}
              title="Rimuovi"
              onClick={() => onRemove(photo.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
              </svg>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
