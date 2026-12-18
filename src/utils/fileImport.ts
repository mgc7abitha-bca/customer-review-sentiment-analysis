import JSZip from "jszip";
import { BatchReviewInput } from "../types";

export const MAX_BATCH_LIMIT = 50;

export interface ImportedBatchResult {
  reviews: BatchReviewInput[];
  totalAvailable: number;
  displayFileName: string;
  notice?: string;
}

function hasBinaryBytes(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 4096);
  let controlCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if ((b >= 1 && b <= 8) || b === 11 || b === 12 || (b >= 14 && b <= 31)) {
      controlCount++;
    }
  }
  return sampleLen > 0 && controlCount / sampleLen > 0.05;
}

function decodeTextBytes(inputBytes: Uint8Array): string | null {
  let bytes: Uint8Array = inputBytes;
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2)).replace(/^\uFEFF/, "");
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    bytes = bytes.subarray(3);
  }

  if (hasBinaryBytes(bytes)) {
    return null;
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function detectDelimiter(sample: string): string {
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  const limit = Math.min(sample.length, 2000);

  for (let i = 0; i < limit; i++) {
    const ch = sample[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === "\n" || ch === "\r") break;
      if (ch === ",") commas++;
      else if (ch === ";") semicolons++;
      else if (ch === "\t") tabs++;
    }
  }

  if (tabs > commas && tabs >= semicolons) return "\t";
  if (semicolons > commas && semicolons > 0) return ";";
  return ",";
}

export function parseCsvRows(text: string, maxRows = 500): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
        if (rows.length >= maxRows) {
          return rows;
        }
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[_.-]+/g, " ")
    .replace(/\s+/g, " ");
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const exact = headers.indexOf(candidate);
    if (exact !== -1) return exact;
  }
  for (const candidate of candidates) {
    const partial = headers.findIndex((h) => h.includes(candidate));
    if (partial !== -1) return partial;
  }
  return -1;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseStructuredCsvText(
  content: string,
  defaultProduct: string,
  defaultSource: string
): { reviews: BatchReviewInput[]; totalAvailable: number } {
  const rows = parseCsvRows(content, 500);
  if (rows.length === 0) return { reviews: [], totalAvailable: 0 };

  const normalizedHeaders = rows[0].map(normalizeHeader);
  const reviewCol = findColumnIndex(normalizedHeaders, [
    "review text",
    "reviewtext",
    "reviews text",
    "review",
    "customer review",
    "feedback",
    "comment",
    "comments",
    "text",
    "body",
    "content",
    "message",
  ]);
  const productCol = findColumnIndex(normalizedHeaders, [
    "product name",
    "productname",
    "product",
    "item",
    "class name",
    "department name",
    "category",
    "clothing id",
  ]);
  const sourceCol = findColumnIndex(normalizedHeaders, [
    "source",
    "channel",
    "platform",
    "division name",
    "marketplace",
  ]);
  const reviewerCol = findColumnIndex(normalizedHeaders, [
    "reviewer name",
    "reviewer",
    "author",
    "customer",
    "name",
  ]);

  const hasHeaderRow =
    reviewCol !== -1 || productCol !== -1 || sourceCol !== -1 || reviewerCol !== -1;

  const dataRows = hasHeaderRow ? rows.slice(1) : rows;
  let targetReviewCol = reviewCol;

  if (targetReviewCol === -1 && dataRows.length > 0) {
    const sampleRows = dataRows.slice(0, 25);
    const maxCols = sampleRows.reduce((m, r) => Math.max(m, r.length), 0);
    let bestCol = 0;
    let bestScore = -1;
    for (let c = 0; c < maxCols; c++) {
      let totalLen = 0;
      let nonNumericCount = 0;
      for (const r of sampleRows) {
        const val = (r[c] || "").trim();
        if (!val) continue;
        if (!/^\d+(\.\d+)?$/.test(val) && !/^https?:\/\//i.test(val)) {
          nonNumericCount += 1;
          totalLen += val.length;
        }
      }
      const avgLen = nonNumericCount > 0 ? totalLen / sampleRows.length : 0;
      if (avgLen > bestScore) {
        bestScore = avgLen;
        bestCol = c;
      }
    }
    targetReviewCol = bestCol;
  }

  const allValid: BatchReviewInput[] = [];
  for (const cols of dataRows) {
    const rawReview = decodeHtmlEntities(cols[targetReviewCol] || "")
      .replace(/\s+/g, " ")
      .trim();
    if (rawReview.length < 3) continue;

    allValid.push({
      reviewText: rawReview,
      productName:
        productCol !== -1 && cols[productCol]?.trim()
          ? cols[productCol].trim()
          : defaultProduct,
      source:
        sourceCol !== -1 && cols[sourceCol]?.trim()
          ? cols[sourceCol].trim()
          : defaultSource,
      reviewerName:
        reviewerCol !== -1 && cols[reviewerCol]?.trim()
          ? cols[reviewerCol].trim()
          : undefined,
    });
  }

  return {
    reviews: allValid.slice(0, MAX_BATCH_LIMIT),
    totalAvailable: allValid.length,
  };
}

function isZipSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08)
  );
}

export async function importReviewFile(
  file: File,
  defaultProduct: string,
  defaultSource: string
): Promise<ImportedBatchResult> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const lowerName = file.name.toLowerCase();

  let targetBytes: Uint8Array = bytes;
  let targetFileName = file.name;
  let displayFileName = file.name;
  let wasZip = false;

  if (lowerName.endsWith(".zip") || isZipSignature(bytes)) {
    const zip = await JSZip.loadAsync(buffer);
    const candidates = Object.values(zip.files)
      .filter((entry) => {
        if (entry.dir) return false;
        const name = entry.name;
        const base = name.split("/").pop() || name;
        if (name.startsWith("__MACOSX/") || base.startsWith("._")) return false;
        const lower = base.toLowerCase();
        return lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt");
      })
      .sort((a, b) => {
        const aCsv = a.name.toLowerCase().endsWith(".csv") ? 0 : 1;
        const bCsv = b.name.toLowerCase().endsWith(".csv") ? 0 : 1;
        return aCsv - bCsv;
      });

    if (candidates.length === 0) {
      throw new Error(
        "This ZIP archive does not contain a .csv or .txt file. Please upload a CSV, TXT, or a ZIP containing a CSV dataset."
      );
    }

    const picked = candidates[0];
    targetBytes = new Uint8Array(await picked.async("arraybuffer"));
    targetFileName = picked.name.split("/").pop() || picked.name;
    displayFileName = `${file.name} -> ${targetFileName}`;
    wasZip = true;
  }

  const decodedText = decodeTextBytes(targetBytes);
  if (decodedText === null) {
    throw new Error(
      `"${targetFileName}" appears to be a binary file rather than UTF-8 or CSV text. Please export or save it as a .csv or .txt file.`
    );
  }

  const targetLower = targetFileName.toLowerCase();
  if (targetLower.endsWith(".csv") || targetLower.endsWith(".tsv")) {
    const { reviews, totalAvailable } = parseStructuredCsvText(
      decodedText,
      defaultProduct,
      defaultSource
    );
    if (totalAvailable === 0) {
      throw new Error(
        `No valid review rows were found in "${targetFileName}". Ensure it has a review text column with at least 3 characters per entry.`
      );
    }

    const prefix = wasZip ? `Extracted "${targetFileName}" from ${file.name}. ` : "";
    const notice = `${prefix}Loaded ${reviews.length} reviews (max ${MAX_BATCH_LIMIT} per file).`;

    return {
      reviews,
      totalAvailable,
      displayFileName,
      notice,
    };
  }

  const allLines = decodedText
    .split(/\r?\n/)
    .map((l) => decodeHtmlEntities(l).trim())
    .filter((l) => l.length >= 3);

  if (allLines.length === 0) {
    throw new Error(`No readable review lines were found in "${targetFileName}".`);
  }

  const sliced = allLines.slice(0, MAX_BATCH_LIMIT);
  const prefix = wasZip ? `Extracted "${targetFileName}" from ${file.name}. ` : "";

  return {
    reviews: sliced.map((line) => ({
      reviewText: line,
      productName: defaultProduct || "General Product",
      source: defaultSource || "Batch Import",
    })),
    totalAvailable: allLines.length,
    displayFileName,
    notice: `${prefix}Loaded ${sliced.length} reviews (max ${MAX_BATCH_LIMIT} per file).`,
  };
}
