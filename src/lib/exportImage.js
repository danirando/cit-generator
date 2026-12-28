import Konva from "konva";

export async function exportImage() {
  const stage = Konva.stages[0];
  if (!stage) return;

  // risultato al doppio delle dimensioni base (es. 2160x2700 in 4:5)
  const canvas = stage.toCanvas({ pixelRatio: 2 / stage.scaleX() });
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.95),
  );
  if (!blob) return alert("Esportazione non riuscita");

  const name = `citerator-${Date.now()}.jpg`;
  const file = new File([blob], name, { type: "image/jpeg" });

  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }

  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
