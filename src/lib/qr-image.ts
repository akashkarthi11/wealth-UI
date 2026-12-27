import { qrModules } from "./qr";

const SCALE = 8;
const QUIET = 4;

// The payment QR as a PNG file, drawn on a canvas from the same modules the page shows. Null when the text does not fit a QR or the browser cannot draw.
export async function qrPngFile(text: string, name: string): Promise<File | null> {
  let modules: boolean[][];
  try {
    modules = qrModules(text);
  } catch {
    return null;
  }
  const side = (modules.length + QUIET * 2) * SCALE;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, side, side);
  ctx.fillStyle = "#000";
  modules.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect((x + QUIET) * SCALE, (y + QUIET) * SCALE, SCALE, SCALE)));
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? new File([blob], `${name}.png`, { type: "image/png" }) : null;
}

export type ShareOutcome = "shared" | "downloaded" | "cancelled" | "failed";

// Hands the file to the share sheet (WhatsApp, Save Image, ...) where the browser allows files; elsewhere downloads it.
export async function shareOrDownload(file: File, title: string, text?: string): Promise<ShareOutcome> {
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return "shared";
    }
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") return "cancelled";
  }
  try {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    return "downloaded";
  } catch {
    return "failed";
  }
}
