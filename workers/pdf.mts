import { parentPort, workerData } from "node:worker_threads";
import { join, sep } from "node:path";
import { getDocument, PasswordException } from "pdfjs-dist/legacy/build/pdf.mjs";

export type Extraction = { pages: number | null; text: string | null; error: string | null };

async function extract(bytes: Uint8Array): Promise<Extraction> {
  const assets = join(process.cwd(), "node_modules/pdfjs-dist");
  const task = getDocument({
    data: bytes,
    stopAtErrors: true,
    useWorkerFetch: false,
    useWasm: false,
    disableFontFace: true,
    verbosity: 0,
    cMapPacked: true,
    cMapUrl: join(assets, "cmaps") + sep,
    standardFontDataUrl: join(assets, "standard_fonts") + sep,
  });
  let pages: number | null = null;
  try {
    const pdf = await task.promise;
    pages = pdf.numPages;
    if (pages > 500)
      return { pages, text: null, error: "Split this PDF into files of at most 500 pages." };
    const parts: string[] = [];
    let remaining = 1000000 - pages;
    for (let i = 1; i <= pages; i++) {
      const page = await pdf.getPage(i);
      const chunks: string[] = [];
      try {
        const reader = page.streamTextContent().getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          for (const item of value.items) {
            if (!("str" in item)) continue;
            const fragment = item.str.replace(/[\u0000\f]/g, " ") + (item.hasEOL ? "\n" : " ");
            remaining -= fragment.length;
            if (remaining < 0) {
              await reader.cancel(new Error("Text limit reached"));
              return {
                pages,
                text: null,
                error: "Too much text to extract. Split this PDF into smaller files.",
              };
            }
            chunks.push(fragment);
          }
        }
        parts.push(chunks.join("").trim());
      } finally {
        page.cleanup();
      }
    }
    if (!parts.some(Boolean))
      return {
        pages,
        text: null,
        error:
          "No selectable text found. Scanned and image-only PDFs need OCR, which isn’t supported yet.",
      };
    return { pages, text: parts.join("\f"), error: null };
  } catch (error) {
    return {
      pages,
      text: null,
      error:
        error instanceof PasswordException
          ? "This PDF is password protected. Upload an unlocked copy."
          : "The PDF could not be read. Export a fresh copy and try again.",
    };
  } finally {
    await task.destroy();
  }
}

const bytes: unknown = workerData;
if (!(bytes instanceof Uint8Array)) throw new Error("Missing PDF");
parentPort?.postMessage(await extract(bytes));
