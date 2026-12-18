import "server-only";
import { Worker } from "node:worker_threads";
import { join } from "node:path";
import type { Extraction } from "../../../workers/pdf.mts";

// The HTTP handler holds a slot from body read through final metadata write.
let active = 0;
export function reserveUpload() {
  if (active >= 2) return null;
  active++;
  return () => {
    active--;
  };
}

export async function extractPdf(bytes: Uint8Array<ArrayBuffer>): Promise<Extraction> {
  const failed = {
    pages: null,
    text: null,
    error: "Extraction failed. Try a smaller PDF or export a fresh copy.",
  };
  try {
    const worker = new Worker(join(process.cwd(), "workers/pdf.mts"), {
      workerData: bytes,
      transferList: [bytes.buffer],
      env: {},
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 160, maxYoungGenerationSizeMb: 16 },
    });
    let timeout: NodeJS.Timeout | undefined;
    try {
      return await new Promise<Extraction>((resolve) => {
        timeout = setTimeout(
          () => resolve({ ...failed, error: "Extraction timed out. Split the PDF and try again." }),
          25000,
        );
        worker.once("message", (result: Extraction) => resolve(result));
        worker.once("error", () => resolve(failed));
        worker.once("exit", () => resolve(failed));
      });
    } finally {
      clearTimeout(timeout);
      await worker.terminate();
    }
  } catch {
    return failed;
  }
}
