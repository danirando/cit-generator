export const CANVAS_FORMATS = [
  { id: "4:5", label: "4:5", width: 1080, height: 1350 },
  { id: "3:4", label: "3:4", width: 1080, height: 1440 },
  { id: "1:1", label: "1:1", width: 1080, height: 1080 },
  { id: "9:16", label: "9:16", width: 1080, height: 1920 },
  { id: "16:9", label: "16:9", width: 1920, height: 1080 },
];

export const DEFAULT_CANVAS_FORMAT_ID = "4:5";
export const CANVAS_FORMAT_STORAGE_KEY = "cit-generator:canvas-format";

export function getCanvasFormat(formatId) {
  return (
    CANVAS_FORMATS.find((format) => format.id === formatId) ??
    CANVAS_FORMATS.find(
      (format) => format.id === DEFAULT_CANVAS_FORMAT_ID,
    )
  );
}
