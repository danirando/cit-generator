import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Konva from "konva";
import {
  Group,
  Image as KonvaImage,
  Layer,
  Rect,
  Stage,
  Text,
} from "react-konva";
import { waitForQuoteFonts } from "../lib/quotes.js";

const MAX_DISPLAY_WIDTH = 600;
const MAX_VIEWPORT_HEIGHT_RATIO = 0.75;
const MAX_PREVIEW_EDGE = 2160;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const previewCache = new WeakMap();

Konva.pixelRatio = Math.min(Konva.pixelRatio || 1, 2);

function getPhotoBounds(photos, index, logicalHeight) {
  const equalShare = 1 / photos.length;
  const topShare = photos
    .slice(0, index)
    .reduce((total, photo) => total + (photo.heightShare ?? equalShare), 0);
  const heightShare = photos[index].heightShare ?? equalShare;

  return {
    top: topShare * logicalHeight,
    height: heightShare * logicalHeight,
  };
}

function resizePreview(image) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const scale = Math.min(
    1,
    MAX_PREVIEW_EDGE / Math.max(sourceWidth, sourceHeight),
  );

  if (scale === 1) {
    return image;
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Impossibile ridimensionare l’anteprima della foto.");
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return canvas;
}

function loadImageFromUrl(url) {
  const image = new Image();
  image.src = url;

  if (typeof image.decode === "function") {
    return image.decode().then(() => resizePreview(image));
  }

  return new Promise((resolve, reject) => {
    image.onload = () => resolve(resizePreview(image));
    image.onerror = () =>
      reject(new Error("Impossibile decodificare la foto."));
  });
}

function getPreviewImage(file, url) {
  let imagePromise = previewCache.get(file);

  if (!imagePromise) {
    imagePromise =
      typeof createImageBitmap === "function"
        ? createImageBitmap(file)
            .then(resizePreview)
            .catch(() => loadImageFromUrl(url))
        : loadImageFromUrl(url);
    previewCache.set(file, imagePromise);
  }

  return imagePromise;
}

function usePhotoImage(photo) {
  const [image, setImage] = useState(null);

  useEffect(() => {
    let active = true;

    getPreviewImage(photo.file, photo.url)
      .then((previewImage) => {
        if (active) {
          setImage(previewImage);
        }
      })
      .catch((error) => {
        if (active) {
          console.error(
            `Impossibile caricare l’anteprima di ${photo.name}.`,
            error,
          );
        }
      });

    return () => {
      active = false;
    };
  }, [photo.file, photo.name, photo.url]);

  return image;
}

function getImageDimensions(image) {
  return {
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
  };
}

function clampTransform(image, logicalWidth, rowHeight, zoom, position) {
  const { width: imageWidth, height: imageHeight } = getImageDimensions(image);
  const boundedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  const coverScale = Math.max(
    logicalWidth / imageWidth,
    rowHeight / imageHeight,
  );
  const width = imageWidth * coverScale * boundedZoom;
  const height = imageHeight * coverScale * boundedZoom;
  const maxX = Math.max(0, (width - logicalWidth) / 2);
  const maxY = Math.max(0, (height - rowHeight) / 2);

  return {
    zoom: boundedZoom,
    position: {
      x: Math.min(maxX, Math.max(-maxX, position.x)),
      y: Math.min(maxY, Math.max(-maxY, position.y)),
    },
  };
}

function PhotoCanvasItem({
  photo,
  logicalWidth,
  top,
  rowHeight,
  imagesRef,
  transformsRef,
  onTransformChange,
}) {
  const image = usePhotoImage(photo);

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

  useEffect(() => {
    if (!image) {
      return;
    }

    const transform = clampTransform(
      image,
      logicalWidth,
      rowHeight,
      photo.zoom ?? MIN_ZOOM,
      photo.position ?? { x: 0, y: 0 },
    );
    const boundedTransform = {
      zoom: transform.zoom,
      position: transform.position,
    };
    transformsRef.current.set(photo.id, boundedTransform);

    if (
      boundedTransform.zoom !== photo.zoom ||
      boundedTransform.position.x !== photo.position?.x ||
      boundedTransform.position.y !== photo.position?.y
    ) {
      onTransformChange(photo.id, boundedTransform);
    }
  }, [
    image,
    onTransformChange,
    photo.id,
    photo.position,
    photo.position?.x,
    photo.position?.y,
    logicalWidth,
    photo.zoom,
    rowHeight,
    transformsRef,
  ]);

  let imageLayout = null;

  if (image) {
    const { width: imageWidth, height: imageHeight } =
      getImageDimensions(image);
    const transform = clampTransform(
      image,
      logicalWidth,
      rowHeight,
      photo.zoom ?? MIN_ZOOM,
      photo.position ?? { x: 0, y: 0 },
    );
    const coverScale =
      Math.max(logicalWidth / imageWidth, rowHeight / imageHeight) *
      transform.zoom;
    const width = imageWidth * coverScale;
    const height = imageHeight * coverScale;

    imageLayout = {
      x: (logicalWidth - width) / 2 + transform.position.x,
      y: (rowHeight - height) / 2 + transform.position.y,
      width,
      height,
    };
  }

  return (
    <Group
      x={0}
      y={top}
      clipX={0}
      clipY={0}
      clipWidth={logicalWidth}
      clipHeight={rowHeight}>
      <Rect width={logicalWidth} height={rowHeight} fill="#222" />
      {image && imageLayout && (
        <KonvaImage image={image} {...imageLayout} listening={false} />
      )}
    </Group>
  );
}

function QuoteCanvasItem({
  quote,
  logicalWidth,
  scale,
  rowHeight,
  groupTop,
  onSelect,
  onPositionChange,
  onTextHeightChange,
  onDragStart,
  onDragEnd,
}) {
  const textRef = useRef(null);
  const [textHeight, setTextHeight] = useState(0);
  const [textScale, setTextScale] = useState(1);
  const { style } = quote;
  const width = logicalWidth * 0.88;
  const fontStyle = [
    style.bold ? "bold" : "",
    style.italic ? "italic" : "",
  ]
    .filter(Boolean)
    .join(" ");

  useLayoutEffect(() => {
    const node = textRef.current;
    const height = node?.height();
    if (Number.isFinite(height) && height > 0) {
      const nextScale = Math.min(1, rowHeight / height);
      const visibleHeight = height * nextScale;
      const visibleWidth = width * nextScale;
      setTextHeight(height);
      setTextScale(nextScale);
      onTextHeightChange(quote.id, visibleHeight, nextScale);

      const nextPosition = {
        x: Math.min(
          1 - visibleWidth / (2 * logicalWidth),
          Math.max(visibleWidth / (2 * logicalWidth), quote.position.x),
        ),
        y: Math.min(
          1,
          Math.max(visibleHeight / rowHeight, quote.position.y),
        ),
      };
      if (
        Math.abs(nextPosition.x - quote.position.x) > 0.000001 ||
        Math.abs(nextPosition.y - quote.position.y) > 0.000001
      ) {
        node.position({
          x: nextPosition.x * logicalWidth,
          y: nextPosition.y * rowHeight,
        });
        onPositionChange(nextPosition);
      }
    }
  }, [
    logicalWidth,
    onTextHeightChange,
    onPositionChange,
    quote.id,
    quote.position.x,
    quote.position.y,
    quote.text,
    rowHeight,
    style.bold,
    style.fontFamily,
    style.fontSize,
    style.italic,
    style.underline,
    width,
  ]);

  function commitPosition(node) {
    onPositionChange({
      x: node.x() / logicalWidth,
      y: node.y() / rowHeight,
    });
  }

  return (
    <Text
      ref={textRef}
      name="quote-text"
      x={quote.position.x * logicalWidth}
      y={quote.position.y * rowHeight}
      offsetX={width / 2}
      offsetY={textHeight}
      width={width}
      scaleX={textScale}
      scaleY={textScale}
      text={quote.text}
      align="center"
      wrap="word"
      fontFamily={style.fontFamily}
      fontSize={style.fontSize}
      fontStyle={fontStyle || "normal"}
      textDecoration={style.underline ? "underline" : ""}
      fill={style.fill}
      stroke={style.stroke}
      strokeWidth={style.strokeWidth}
      fillAfterStrokeEnabled
      shadowColor={style.shadowEnabled ? style.shadowColor : undefined}
      shadowBlur={style.shadowEnabled ? style.shadowBlur : 0}
      shadowOpacity={style.shadowEnabled ? style.shadowOpacity : 0}
      shadowOffsetX={style.shadowEnabled ? style.shadowOffsetX : 0}
      shadowOffsetY={style.shadowEnabled ? style.shadowOffsetY : 0}
      draggable
      dragBoundFunc={function boundQuotePosition(position) {
        const nodeWidth = this.width() * this.scaleX();
        const nodeHeight = this.height() * this.scaleY();
        const sceneTop = groupTop * scale;
        const scaledRowHeight = rowHeight * scale;
        return {
          x: Math.min(
            (logicalWidth - nodeWidth / 2) * scale,
            Math.max((nodeWidth / 2) * scale, position.x),
          ),
          y:
            sceneTop +
            Math.min(
              scaledRowHeight,
              Math.max(
                Math.min(nodeHeight, rowHeight) * scale,
                position.y - sceneTop,
              ),
            ),
        };
      }}
      onPointerDown={(event) => {
        event.cancelBubble = true;
        event.evt.stopPropagation();
      }}
      onClick={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      onTap={(event) => {
        event.cancelBubble = true;
        onSelect();
      }}
      onDragStart={(event) => {
        event.cancelBubble = true;
        onSelect(false);
        onDragStart();
      }}
      onDragMove={(event) => {
        event.cancelBubble = true;
      }}
      onDragEnd={(event) => {
        event.cancelBubble = true;
        commitPosition(event.target);
        onDragEnd();
      }}
    />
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

function handleWheelZoom(
  event,
  canvas,
  format,
  photosRef,
  imagesRef,
  transformsRef,
  onTransformChange,
) {
  event.preventDefault();
  const bounds = canvas.getBoundingClientRect();
  const logicalScale = bounds.width / format.width;
  const point = {
    x: (event.clientX - bounds.left) / logicalScale,
    y: (event.clientY - bounds.top) / logicalScale,
  };
  const photos = photosRef.current;

  if (photos.length === 0) {
    return;
  }

  let photoIndex = photos.length - 1;
  for (let index = 0; index < photos.length; index += 1) {
    const { top, height } = getPhotoBounds(photos, index, format.height);
    if (point.y < top + height) {
      photoIndex = index;
      break;
    }
  }
  const photo = photos[photoIndex];
  const { top, height: rowHeight } = getPhotoBounds(
    photos,
    photoIndex,
    format.height,
  );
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

  const centerY = top + rowHeight / 2;
  const focalX =
    (point.x - format.width / 2 - currentTransform.position.x) /
    currentTransform.zoom;
  const focalY =
    (point.y - centerY - currentTransform.position.y) / currentTransform.zoom;
  const nextTransform = clampTransform(image, format.width, rowHeight, zoom, {
    x: point.x - format.width / 2 - focalX * zoom,
    y: point.y - centerY - focalY * zoom,
  });

  transformsRef.current.set(photo.id, nextTransform);
  onTransformChange(photo.id, nextTransform);
}

export default function PhotoStack({
  format,
  photos,
  draftQuote,
  draftPhotoId,
  selectedQuoteId,
  onRemove,
  onReorder,
  onTransformChange,
  onHeightShareChange,
  onQuoteSelect,
  onQuotePositionChange,
}) {
  const [draggingId, setDraggingId] = useState(null);
  const [resizingBoundary, setResizingBoundary] = useState(null);
  const [dragOrder, setDragOrder] = useState(null);
  const [dragPoint, setDragPoint] = useState(null);
  const [draggingQuoteId, setDraggingQuoteId] = useState(null);
  const [availableSize, setAvailableSize] = useState({ width: 0, height: 0 });
  const [quoteTextHeights, setQuoteTextHeights] = useState({});
  const [quoteTextScales, setQuoteTextScales] = useState({});
  const [fontsReady, setFontsReady] = useState(false);
  const [fontLoadError, setFontLoadError] = useState(false);
  const containerRef = useRef(null);
  const stackRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const imagesRef = useRef(new Map());
  const transformsRef = useRef(new Map());
  const photosRef = useRef(photos);
  const pointersRef = useRef(new Map());
  const gestureRef = useRef(null);
  const heightGestureRef = useRef(null);
  const hasPhotos = photos.length > 0;

  const handleQuoteTextHeightChange = useCallback((quoteId, height, scale) => {
    setQuoteTextHeights((current) =>
      current[quoteId] === height
        ? current
        : { ...current, [quoteId]: height },
    );
    setQuoteTextScales((current) =>
      current[quoteId] === scale ? current : { ...current, [quoteId]: scale },
    );
  }, []);

  useLayoutEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    let active = true;
    waitForQuoteFonts()
      .then(() => {
        if (active) {
          setFontsReady(true);
        }
      })
      .catch((error) => {
        console.error("Impossibile caricare i font delle citazioni.", error);
        if (active) {
          setFontLoadError(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return undefined;
    }

    function updateWidth() {
      const bounds = container.getBoundingClientRect();
      const nextSize = {
        width: bounds.width,
        height: bounds.height,
      };

      setAvailableSize((currentSize) =>
        currentSize.width === nextSize.width &&
        currentSize.height === nextSize.height
          ? currentSize
          : nextSize,
      );
    }

    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    window.addEventListener("resize", updateWidth);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateWidth);
    };
  }, []);

  useEffect(() => {
    const photoIds = new Set(photos.map((photo) => photo.id));

    for (const photoId of transformsRef.current.keys()) {
      if (!photoIds.has(photoId)) {
        transformsRef.current.delete(photoId);
      }
    }
  }, [photos]);

  const maxWidthForViewport =
    (Math.min(
      availableSize.height,
      window.innerHeight * MAX_VIEWPORT_HEIGHT_RATIO,
    ) *
      format.width) /
    format.height;
  const canvasWidth = Math.max(
    0,
    Math.min(availableSize.width, MAX_DISPLAY_WIDTH, maxWidthForViewport),
  );
  const canvasHeight = (canvasWidth * format.height) / format.width;
  const scale = canvasWidth / format.width;

  function getPhotoAtY(y) {
    const currentPhotos = photosRef.current;
    return (
      currentPhotos.find((photo, index) => {
        const { top, height } = getPhotoBounds(
          currentPhotos,
          index,
          format.height,
        );
        return y >= top && y < top + height;
      }) ?? currentPhotos.at(-1)
    );
  }

  function getLogicalPoint(event) {
    const bounds = canvasRef.current.getBoundingClientRect();
    const logicalScale = bounds.width / format.width;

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
      format.width,
      photo.heightShare * format.height,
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
        format,
        photosRef,
        imagesRef,
        transformsRef,
        onTransformChange,
      );
    canvas.addEventListener("wheel", wheelListener, { passive: false });

    return () => canvas.removeEventListener("wheel", wheelListener);
  }, [format, hasPhotos, onTransformChange]);

  function handleCanvasPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    const stage = stageRef.current;
    if (stage) {
      stage.setPointersPositions(event.nativeEvent ?? event);
      const stagePoint = stage.getPointerPosition();
      const target = stagePoint && stage.getIntersection(stagePoint);
      if (target?.hasName("quote-text")) {
        return;
      }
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
        type: "pan",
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
      const { top, height } = getPhotoBounds(
        photosRef.current,
        photoIndex,
        format.height,
      );
      const centerY = top + height / 2;

      gestureRef.current = {
        type: "pinch",
        photoId: photo.id,
        pointerIds: Array.from(pointersRef.current.keys()),
        startDistance: Math.max(1, getDistance(first.point, second.point)),
        startZoom: transform.zoom,
        focalPoint: {
          x:
            (midpoint.x - format.width / 2 - transform.position.x) /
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

    if (gesture?.type === "pan" && gesture.pointerId === event.pointerId) {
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

    if (gesture?.type !== "pinch") {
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
    const { top, height } = getPhotoBounds(
      photosRef.current,
      photoIndex,
      format.height,
    );
    const centerY = top + height / 2;

    applyTransform(gesture.photoId, zoom, {
      x: midpoint.x - format.width / 2 - gesture.focalPoint.x * zoom,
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
          type: "pan",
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
    if (event.button !== 0 || !event.isPrimary) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingId(photoId);
    setDragOrder(photos.map((photo) => photo.id));
    setDragPoint({ x: event.clientX, y: event.clientY });
  }

  function handleReorderPointerMove(event) {
    if (!draggingId || !dragOrder) return;

    setDragPoint({ x: event.clientX, y: event.clientY });

    const bounds = stackRef.current.getBoundingClientRect();
    const y = (event.clientY - bounds.top) / bounds.height;
    const share = (id) => photos.find((photo) => photo.id === id).heightShare;
    const i = dragOrder.indexOf(draggingId);
    const top = dragOrder.slice(0, i).reduce((sum, id) => sum + share(id), 0);
    const prev = dragOrder[i - 1];
    const next = dragOrder[i + 1];

    let j = i;
    if (prev && y < top - share(prev) / 2) j = i - 1;
    else if (next && y > top + share(draggingId) + share(next) / 2) j = i + 1;
    if (j === i) return;

    const order = [...dragOrder];
    [order[i], order[j]] = [order[j], order[i]];
    setDragOrder(order);
  }

  function finishReorder(shouldReorder) {
    const finalOrder = dragOrder;
    setDraggingId(null);
    setDragOrder(null);
    setDragPoint(null);
    if (shouldReorder && finalOrder) onReorder(finalOrder);
  }

  function handleHeightPointerDown(event, boundaryIndex) {
    if (event.button !== 0 || !event.isPrimary) {
      return;
    }

    const upperPhoto = photos[boundaryIndex];
    const lowerPhoto = photos[boundaryIndex + 1];

    if (!upperPhoto || !lowerPhoto) {
      return;
    }

    event.preventDefault();
    event.target.setPointerCapture(event.pointerId);
    heightGestureRef.current = {
      pointerId: event.pointerId,
      boundaryIndex,
      startY: event.clientY,
      startUpperShare: upperPhoto.heightShare,
    };
    setResizingBoundary(boundaryIndex);
  }

  function updateHeightPointer(event) {
    const gesture = heightGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return;
    }

    const stackHeight = stackRef.current.getBoundingClientRect().height;
    const shareDelta = (event.clientY - gesture.startY) / stackHeight;
    onHeightShareChange(
      gesture.boundaryIndex,
      gesture.startUpperShare + shareDelta,
    );
  }

  function finishHeightPointer(event, shouldCommit) {
    const gesture = heightGestureRef.current;

    if (!gesture || gesture.pointerId !== event.pointerId) {
      return;
    }

    if (shouldCommit) {
      updateHeightPointer(event);
    } else {
      onHeightShareChange(gesture.boundaryIndex, gesture.startUpperShare);
    }

    heightGestureRef.current = null;
    setResizingBoundary(null);
  }

  const order = dragOrder ?? photos.map((photo) => photo.id);
  const tops = new Map();
  let offset = 0;
  for (const id of order) {
    tops.set(id, offset);
    offset += photos.find((photo) => photo.id === id).heightShare;
  }
  const photoLayouts = photos.map((photo) => ({
    photo,
    topShare: tops.get(photo.id),
  }));
  const heightBoundaries = photoLayouts
    .slice(0, -1)
    .map(({ photo, topShare }, index) => ({
      index,
      position: topShare + photo.heightShare,
    }));
  const selectedQuoteLayout = selectedQuoteId
    ? photoLayouts
        .map(({ photo, topShare }) => ({
          photo,
          topShare,
          quote:
            photo.quotes?.find((item) => item.id === selectedQuoteId) ??
            (draftPhotoId === photo.id && draftQuote?.id === selectedQuoteId
              ? draftQuote
              : null),
        }))
        .find(({ quote }) => quote)
    : null;
  const selectedQuoteHeight =
    selectedQuoteLayout &&
    (quoteTextHeights[selectedQuoteId] ??
      selectedQuoteLayout.quote.style.fontSize * 1.2);
  const selectedQuoteScale = quoteTextScales[selectedQuoteId] ?? 1;
  const selectionFrame =
    selectedQuoteLayout &&
    selectedQuoteLayout.quote.text.trim() &&
    selectedQuoteHeight &&
    !draggingQuoteId
      ? {
          left:
            (selectedQuoteLayout.quote.position.x * format.width -
              format.width * 0.44 * selectedQuoteScale) *
            scale,
          top:
            (selectedQuoteLayout.topShare * format.height +
              selectedQuoteLayout.quote.position.y *
                selectedQuoteLayout.photo.heightShare *
                format.height -
              selectedQuoteHeight) *
            scale,
          width: format.width * 0.88 * selectedQuoteScale * scale,
          height: selectedQuoteHeight * scale,
        }
      : null;

  return (
    <div className="photo-stack-container" ref={containerRef}>
      {hasPhotos ? (
        <div className="photo-stack-frame">
          <div
            className="photo-stack"
            ref={stackRef}
            style={{
              width: `${canvasWidth}px`,
              height: `${canvasHeight}px`,
            }}>
            <div
              className="photo-canvas-layer"
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={updateCanvasPointer}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerCancel}>
              {scale > 0 && (
                <Stage
                  ref={stageRef}
                  key="photo-preview-stage"
                  width={canvasWidth}
                  height={canvasHeight}
                  scaleX={scale}
                  scaleY={scale}>
                  <Layer key="photo-preview-layer" listening={false}>
                    {photoLayouts.map(({ photo, topShare }) => {
                      const rowHeight = photo.heightShare * format.height;
                      return (
                        <PhotoCanvasItem
                          key={photo.id}
                          photo={photo}
                          logicalWidth={format.width}
                          top={topShare * format.height}
                          rowHeight={rowHeight}
                          imagesRef={imagesRef}
                          transformsRef={transformsRef}
                          onTransformChange={onTransformChange}
                        />
                      );
                    })}
                  </Layer>
                  <Layer key="quote-edit-layer">
                    {fontsReady &&
                      photoLayouts.map(({ photo, topShare }) => {
                        const rowHeight =
                          photo.heightShare * format.height;
                        const quotes = [
                          ...(photo.quotes ?? []),
                          ...(draftPhotoId === photo.id && draftQuote
                            ? [draftQuote]
                            : []),
                        ];

                        return (
                          <Group
                            key={`quotes-${photo.id}`}
                            x={0}
                            y={topShare * format.height}
                            clipX={0}
                            clipY={0}
                            clipWidth={format.width}
                            clipHeight={rowHeight}>
                            {quotes
                              .filter((quote) => quote.text.trim())
                              .map((quote) => (
                                <QuoteCanvasItem
                                  key={quote.id}
                                  quote={quote}
                                  logicalWidth={format.width}
                                  scale={scale}
                                  rowHeight={rowHeight}
                                  groupTop={topShare * format.height}
                                  onSelect={(openEditor = true) =>
                                    onQuoteSelect(
                                      photo.id,
                                      quote.id,
                                      openEditor,
                                    )
                                  }
                                  onPositionChange={(position) =>
                                    onQuotePositionChange(
                                      photo.id,
                                      quote.id,
                                      position,
                                    )
                                  }
                                  onTextHeightChange={
                                    handleQuoteTextHeightChange
                                  }
                                  onDragStart={() =>
                                    setDraggingQuoteId(quote.id)
                                  }
                                  onDragEnd={() => setDraggingQuoteId(null)}
                                />
                              ))}
                          </Group>
                        );
                      })}
                  </Layer>
                </Stage>
              )}
            </div>
            {selectionFrame && (
              <div
                className="quote-selection-frame"
                aria-hidden="true"
                style={selectionFrame}
              />
            )}
            {fontLoadError && (
              <p className="quote-font-error" role="alert">
                Impossibile caricare i font delle citazioni.
              </p>
            )}
            {photoLayouts.map(({ photo, topShare }) => (
              <div
                className={[
                  "photo-overlay",
                  draggingId === photo.id ? "is-dragging" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                data-photo-id={photo.id}
                key={photo.id}
                style={{
                  top: `${topShare * 100}%`,
                  height: `${photo.heightShare * 100}%`,
                }}>
                <div className="photo-controls">
                  <button
                    className="drag-handle"
                    type="button"
                    aria-label={`Trascina per riordinare ${photo.name}`}
                    title="Trascina per riordinare"
                    onPointerDown={(event) =>
                      handlePointerDown(event, photo.id)
                    }
                    onPointerMove={handleReorderPointerMove}
                    onPointerUp={() => finishReorder(true)}
                    onPointerCancel={() => finishReorder(false)}
                    onLostPointerCapture={() => finishReorder(true)}>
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
                    onClick={() => onRemove(photo.id)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
            {!draggingId &&
              heightBoundaries.map(({ index, position }) => (
                <button
                  className={[
                    "height-divider",
                    resizingBoundary === index ? "is-resizing" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  key={photos[index].id}
                  type="button"
                  aria-label={`Regola altezza tra ${photos[index].name} e ${photos[index + 1].name}`}
                  title="Trascina per regolare l'altezza"
                  style={{ top: `${position * 100}%` }}
                  onPointerDown={(event) =>
                    handleHeightPointerDown(event, index)
                  }
                  onPointerMove={updateHeightPointer}
                  onPointerUp={(event) => finishHeightPointer(event, true)}
                  onPointerCancel={(event) =>
                    finishHeightPointer(event, false)
                  }>
                  <span className="height-divider-pill" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="m7 10 5-5 5 5M7 14l5 5 5-5" />
                    </svg>
                  </span>
                </button>
              ))}
            {draggingId && dragPoint && (
              <img
                className="drag-preview"
                src={photos.find((photo) => photo.id === draggingId)?.url}
                alt=""
                style={{ left: dragPoint.x, top: dragPoint.y }}
              />
            )}
          </div>
        </div>
      ) : (
        <p className="empty-state">Nessuna foto selezionata.</p>
      )}
    </div>
  );
}
