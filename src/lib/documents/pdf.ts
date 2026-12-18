export const MAX_BYTES = 20 * 1024 * 1024;
export const PDF_TYPE = "application/pdf";

export function validatePdf(name: string, type: string, size: number) {
  if (!size) return "This file is empty.";
  if (size > MAX_BYTES) return "Choose a PDF no larger than 20 MB.";
  if (type.toLowerCase() !== PDF_TYPE || !/\.pdf$/i.test(name)) return "Choose a PDF file.";
  if (
    name.length > 200 ||
    !name.slice(0, -4).trim() ||
    name.includes("..") ||
    /[\\/:\p{Cc}\p{Cf}]/u.test(name)
  )
    return "Rename the PDF using a short filename without paths.";
  return null;
}

export function hasPdfHeader(bytes: Uint8Array) {
  return /^%PDF-(1\.[0-7]|2\.0)[\r\n\s]/.test(new TextDecoder().decode(bytes.subarray(0, 12)));
}

export function fileSize(bytes: number | null) {
  if (bytes === null) return "Size unknown";
  if (bytes < 1024) return bytes + " B";
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
}

export const statusLabels: Record<string, string> = {
  pending: "Uploading",
  uploaded: "Uploaded",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

export const documentFields =
  "id,title,original_filename,file_size,page_count,created_at,status,processing_error" as const;

export type LibraryDocument = {
  id: string;
  title: string;
  original_filename: string;
  file_size: number | null;
  page_count: number | null;
  created_at: string;
  status: string;
  processing_error: string | null;
};
