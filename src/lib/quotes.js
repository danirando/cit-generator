export const QUOTE_FONT_FAMILIES = [
  { value: "DejaVu Sans", label: "DejaVu Sans" },
  { value: "Anton", label: "Anton" },
  { value: "Playfair Display", label: "Playfair Display" },
];

export const SCENE_LABELS = [
  "Prima scena",
  "Seconda scena",
  "Terza scena",
  "Quarta scena",
];

export const DEFAULT_QUOTE_STYLE = {
  fontFamily: "DejaVu Sans",
  fontSize: 56,
  fill: "#ffffff",
  stroke: "#000000",
  strokeWidth: 4,
  shadowEnabled: true,
  shadowColor: "#000000",
  shadowBlur: 8,
  shadowOpacity: 0.7,
  shadowOffsetX: 0,
  shadowOffsetY: 3,
  bold: true,
  italic: true,
  underline: false,
};

function normalizeColor(color, fallback) {
  return /^#[\da-f]{6}$/i.test(color) ? color : fallback;
}

export function createQuote(text = "") {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    text,
    position: { x: 0.5, y: 0.9 },
    style: { ...DEFAULT_QUOTE_STYLE },
  };
}

export function normalizeQuote(quote) {
  const defaults = createQuote();
  const style = quote?.style ?? {};

  return {
    ...defaults,
    ...quote,
    id: typeof quote?.id === "string" ? quote.id : defaults.id,
    text: typeof quote?.text === "string" ? quote.text : "",
    position: {
      x: Number.isFinite(quote?.position?.x)
        ? Math.min(1, Math.max(0, quote.position.x))
        : 0.5,
      y: Number.isFinite(quote?.position?.y)
        ? Math.min(1, Math.max(0, quote.position.y))
        : 0.9,
    },
    style: {
      ...DEFAULT_QUOTE_STYLE,
      ...style,
      fontFamily: QUOTE_FONT_FAMILIES.some(
        (font) => font.value === style.fontFamily,
      )
        ? style.fontFamily
        : DEFAULT_QUOTE_STYLE.fontFamily,
      fontSize: Number.isFinite(style.fontSize)
        ? Math.min(240, Math.max(12, style.fontSize))
        : DEFAULT_QUOTE_STYLE.fontSize,
      fill: normalizeColor(style.fill, DEFAULT_QUOTE_STYLE.fill),
      stroke: normalizeColor(style.stroke, DEFAULT_QUOTE_STYLE.stroke),
      strokeWidth: Number.isFinite(style.strokeWidth)
        ? Math.min(16, Math.max(0, style.strokeWidth))
        : DEFAULT_QUOTE_STYLE.strokeWidth,
      shadowColor: normalizeColor(
        style.shadowColor,
        DEFAULT_QUOTE_STYLE.shadowColor,
      ),
      shadowBlur: Number.isFinite(style.shadowBlur)
        ? Math.min(40, Math.max(0, style.shadowBlur))
        : DEFAULT_QUOTE_STYLE.shadowBlur,
      shadowOffsetX: Number.isFinite(style.shadowOffsetX)
        ? Math.min(50, Math.max(-50, style.shadowOffsetX))
        : DEFAULT_QUOTE_STYLE.shadowOffsetX,
      shadowOffsetY: Number.isFinite(style.shadowOffsetY)
        ? Math.min(50, Math.max(-50, style.shadowOffsetY))
        : DEFAULT_QUOTE_STYLE.shadowOffsetY,
      shadowOpacity: Number.isFinite(style.shadowOpacity)
        ? Math.min(1, Math.max(0, style.shadowOpacity))
        : DEFAULT_QUOTE_STYLE.shadowOpacity,
      bold: typeof style.bold === "boolean" ? style.bold : true,
      italic: typeof style.italic === "boolean" ? style.italic : true,
      underline: typeof style.underline === "boolean" ? style.underline : false,
      shadowEnabled:
        typeof style.shadowEnabled === "boolean" ? style.shadowEnabled : true,
    },
  };
}

export async function waitForQuoteFonts() {
  if (!document.fonts) {
    throw new Error("Il caricamento dei font non è supportato da questo browser.");
  }

  await Promise.all([
    document.fonts.load('400 56px "DejaVu Sans"'),
    document.fonts.load('700 56px "DejaVu Sans"'),
    document.fonts.load('italic 400 56px "DejaVu Sans"'),
    document.fonts.load('italic 700 56px "DejaVu Sans"'),
    document.fonts.load("400 56px Anton"),
    document.fonts.load('400 56px "Playfair Display"'),
    document.fonts.load('700 56px "Playfair Display"'),
    document.fonts.load('italic 400 56px "Playfair Display"'),
    document.fonts.load('italic 700 56px "Playfair Display"'),
  ]);
  await document.fonts.ready;
}
