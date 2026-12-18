import React, { useEffect, useRef, useState } from "react";
import { Upload, Play, Loader2, AlertTriangle, FileText, CheckCircle2, X, Download, RotateCcw } from "lucide-react";
import { BatchReviewInput, ReviewAnalysis } from "../types";
import { importReviewFile, MAX_BATCH_LIMIT } from "../utils/fileImport";
import { SentimentLabel } from "./SentimentLabel";

interface BatchAnalyzerProps {
  onBatchAnalyzed: (results: ReviewAnalysis[]) => void;
}

const BATCH_QUEUE_STORAGE_KEY = "verdict_batch_queue_v1";
const CHUNK_SIZE = 10;
const INTER_CHUNK_DELAY_MS = 1200;
const RETRY_DELAYS_MS = [6000, 15000, 30000];
const REQUEST_TIMEOUT_MS = 90000;

const DEFAULT_BATCH_SAMPLE = `The insulated travel mug kept my coffee hot for seven hours during a winter commute. Leak-proof lid works great.
Customer service never replied to two follow-up emails about my missing charger cable, and the return portal threw an error.
Packaging was sturdy and arrived on time. The fabric feels decent, though slightly thinner than the listing photo suggested.
Setup took less than five minutes and the mobile alerts have been completely reliable since day one.
The blender motor overheated after thirty seconds of crushing ice and smelled like burning plastic.`;

function parseInputToBatch(raw: string, defaultProduct: string, defaultSource: string): BatchReviewInput[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  return lines.slice(0, MAX_BATCH_LIMIT).map((line) => ({
    reviewText: line,
    productName: defaultProduct || "General Product",
    source: defaultSource || "Batch Import",
  }));
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Cancelled", "AbortError"));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Cancelled", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function loadSavedQueue(): {
  rawText: string;
  uploadedReviews: BatchReviewInput[] | null;
  uploadedFileName: string | null;
} {
  try {
    const raw = localStorage.getItem(BATCH_QUEUE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        rawText?: string;
        uploadedReviews?: BatchReviewInput[] | null;
        uploadedFileName?: string | null;
      };
      return {
        rawText: typeof parsed.rawText === "string" ? parsed.rawText : "",
        uploadedReviews: Array.isArray(parsed.uploadedReviews) ? parsed.uploadedReviews : null,
        uploadedFileName: typeof parsed.uploadedFileName === "string" ? parsed.uploadedFileName : null,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { rawText: "", uploadedReviews: null, uploadedFileName: null };
}

export function BatchAnalyzer({ onBatchAnalyzed }: BatchAnalyzerProps) {
  const initialQueue = loadSavedQueue();
  const [rawText, setRawText] = useState(initialQueue.rawText);
  const [defaultProduct, setDefaultProduct] = useState("Product Feedback Batch");
  const [defaultSource, setDefaultSource] = useState("CSV / Bulk Import");
  const [uploadedReviews, setUploadedReviews] = useState<BatchReviewInput[] | null>(
    initialQueue.uploadedReviews
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(
    initialQueue.uploadedFileName
  );
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [recentBatch, setRecentBatch] = useState<ReviewAnalysis[]>([]);
  const [resumeFromIndex, setResumeFromIndex] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    statusText: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        BATCH_QUEUE_STORAGE_KEY,
        JSON.stringify({ rawText, uploadedReviews, uploadedFileName })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [rawText, uploadedReviews, uploadedFileName]);

  const pendingReviews: BatchReviewInput[] = uploadedReviews
    ? uploadedReviews
    : parseInputToBatch(rawText, defaultProduct, defaultSource);

  const totalLinesTyped = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3).length;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setImportNotice(null);
    setResumeFromIndex(0);

    try {
      const result = await importReviewFile(file, defaultProduct, defaultSource);
      setUploadedReviews(result.reviews);
      setUploadedFileName(result.displayFileName);
      setImportNotice(result.notice ?? null);
      setRawText(result.reviews.map((r) => r.reviewText).join("\n"));
    } catch (err) {
      setUploadedReviews(null);
      setUploadedFileName(null);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to read the uploaded file. Please upload a valid CSV, TXT, or ZIP dataset."
      );
    }
  }

  function handleCancelBatch() {
    abortControllerRef.current?.abort();
  }

  async function sendChunkWithRetry(
    chunk: BatchReviewInput[],
    completedSoFar: number,
    totalCount: number,
    masterSignal: AbortSignal
  ): Promise<ReviewAnalysis[]> {
    let attempt = 0;
    let wakeAttempts = 0;

    while (attempt <= RETRY_DELAYS_MS.length) {
      const chunkController = new AbortController();
      const timeoutId = window.setTimeout(() => chunkController.abort("timeout"), REQUEST_TIMEOUT_MS);
      const onMasterAbort = () => chunkController.abort("cancelled");
      masterSignal.addEventListener("abort", onMasterAbort, { once: true });

      try {
        const response = await fetch("/api/analyze-batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reviews: chunk }),
          signal: chunkController.signal,
        });

        const rawBody = await response.text();
        let data: { results?: ReviewAnalysis[]; error?: string; retryAfterSec?: number } = {};
        let isValidJson = true;
        try {
          data = rawBody
            ? (JSON.parse(rawBody) as {
                results?: ReviewAnalysis[];
                error?: string;
                retryAfterSec?: number;
              })
            : {};
        } catch {
          isValidJson = false;
        }

        if (!isValidJson) {
          const isTransientGateway = [404, 502, 503, 504].includes(response.status);
          if (isTransientGateway && wakeAttempts < 2) {
            wakeAttempts += 1;
            const waitSec = wakeAttempts * 3;
            setProgress({
              completed: completedSoFar,
              total: totalCount,
              statusText: `Reconnecting to analysis server — retrying in ${waitSec}s...`,
            });
            await abortableSleep(waitSec * 1000, masterSignal);
            try {
              await fetch("/api/health", { signal: masterSignal });
            } catch {
              // Ignore health probe error and retry main endpoint
            }
            setProgress({
              completed: completedSoFar,
              total: totalCount,
              statusText: `Analyzing up to ${MAX_BATCH_LIMIT} reviews in chunks of ${CHUNK_SIZE}...`,
            });
            continue;
          }
          if (response.status === 404) {
            let healthStatus = "unreachable";
            try {
              const healthRes = await fetch("/api/health", { signal: masterSignal });
              const healthText = await healthRes.text();
              healthStatus = healthRes.ok && healthText.includes('"ok"')
                ? "online"
                : `HTTP ${healthRes.status}`;
            } catch {
              healthStatus = "unreachable";
            }
            const host = window.location.host;
            const snippet = rawBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
            throw new Error(
              healthStatus === "online"
                ? `POST /api/analyze-batch returned 404 on ${host} while /api/health is online${snippet ? ` (${snippet})` : ""}. Please click Refresh App.`
                : `Backend API returned 404 on ${host} (/api/health: ${healthStatus}). If you are using a Shared App URL, republish it; otherwise click Refresh App to reconnect the server.`
            );
          }
          throw new Error(
            response.ok
              ? "Received an invalid response format from the server."
              : `Server error (${response.status}). Please retry.`
          );
        }

        if (response.status === 429 && attempt < RETRY_DELAYS_MS.length) {
          const fallbackDelay = RETRY_DELAYS_MS[attempt];
          const waitMs =
            typeof data.retryAfterSec === "number" && data.retryAfterSec > 0
              ? Math.min(60000, Math.max(5000, data.retryAfterSec * 1000))
              : fallbackDelay;
          attempt += 1;
          const waitSec = Math.round(waitMs / 1000);
          setProgress({
            completed: completedSoFar,
            total: totalCount,
            statusText: `Rate limit pause — retrying automatically in ${waitSec}s (attempt ${attempt}/${RETRY_DELAYS_MS.length})...`,
          });
          await abortableSleep(waitMs, masterSignal);
          setProgress({
            completed: completedSoFar,
            total: totalCount,
            statusText: `Generating sentiment classifications in chunks of ${CHUNK_SIZE}...`,
          });
          continue;
        }

        if (response.status === 504 && wakeAttempts < 1) {
          wakeAttempts += 1;
          setProgress({
            completed: completedSoFar,
            total: totalCount,
            statusText: `Model response was slow — retrying this chunk automatically...`,
          });
          await abortableSleep(2000, masterSignal);
          setProgress({
            completed: completedSoFar,
            total: totalCount,
            statusText: `Analyzing up to ${MAX_BATCH_LIMIT} reviews in chunks of ${CHUNK_SIZE}...`,
          });
          continue;
        }

        if (!response.ok) {
          throw new Error(data?.error || `Batch request failed (${response.status}).`);
        }

        return Array.isArray(data?.results) ? data.results : [];
      } finally {
        window.clearTimeout(timeoutId);
        masterSignal.removeEventListener("abort", onMasterAbort);
      }
    }

    return [];
  }

  async function handleRunBatch(startOffset = 0) {
    if (pendingReviews.length === 0) {
      setError("Paste at least one review line or upload a CSV/ZIP file first.");
      return;
    }

    const masterController = new AbortController();
    abortControllerRef.current = masterController;

    setIsLoading(true);
    setError(null);
    if (startOffset === 0) {
      setRecentBatch([]);
    }

    let completedCount = startOffset;
    setProgress({
      completed: completedCount,
      total: pendingReviews.length,
      statusText: `Analyzing up to ${MAX_BATCH_LIMIT} reviews in chunks of ${CHUNK_SIZE}...`,
    });

    try {
      for (let i = startOffset; i < pendingReviews.length; i += CHUNK_SIZE) {
        if (masterController.signal.aborted) {
          throw new DOMException("Batch classification cancelled.", "AbortError");
        }

        if (i > startOffset) {
          await abortableSleep(INTER_CHUNK_DELAY_MS, masterController.signal);
        }

        const chunk = pendingReviews.slice(i, i + CHUNK_SIZE);
        const chunkResults = await sendChunkWithRetry(
          chunk,
          completedCount,
          pendingReviews.length,
          masterController.signal
        );

        if (chunkResults.length > 0) {
          setRecentBatch((prev) => [...prev, ...chunkResults]);
          onBatchAnalyzed(chunkResults);
        }

        completedCount += chunk.length;
        setResumeFromIndex(completedCount < pendingReviews.length ? completedCount : 0);
        setProgress({
          completed: completedCount,
          total: pendingReviews.length,
          statusText: `Analyzing up to ${MAX_BATCH_LIMIT} reviews in chunks of ${CHUNK_SIZE}...`,
        });
      }

      setResumeFromIndex(0);
    } catch (err) {
      setResumeFromIndex(completedCount < pendingReviews.length ? completedCount : 0);
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(
          completedCount > 0
            ? `Batch paused at ${completedCount}/${pendingReviews.length} reviews. Click "Resume Remaining" to continue.`
            : "Batch classification was cancelled."
        );
      } else if (err === "timeout") {
        setError(
          completedCount > 0
            ? `Request timed out at ${completedCount}/${pendingReviews.length} reviews. Click "Resume Remaining" to continue.`
            : "Request timed out while waiting for the NLP model. Please try again."
        );
      } else {
        const msg = err instanceof Error ? err.message : "Unable to run batch sentiment analysis.";
        setError(
          completedCount > 0
            ? `${msg} (${completedCount}/${pendingReviews.length} reviews completed — click "Resume Remaining" to continue.)`
            : msg
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
      setProgress(null);
    }
  }

  function loadSampleBatch() {
    setUploadedReviews(null);
    setUploadedFileName(null);
    setImportNotice(null);
    setResumeFromIndex(0);
    setRawText(DEFAULT_BATCH_SAMPLE);
    setDefaultProduct("Multi-Product Batch");
    setError(null);
  }

  function exportBatchCsv() {
    if (recentBatch.length === 0) return;
    const headers = [
      "Product",
      "Source",
      "Sentiment",
      "Confidence",
      "PolarityScore",
      "Emotion",
      "KeyThemes",
      "Summary",
      "ReviewText",
    ];
    const escapeCell = (val: string | number) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const rows = recentBatch.map((r) =>
      [
        r.productName,
        r.source,
        r.sentiment,
        r.confidence,
        r.polarityScore,
        r.emotion,
        r.keyThemes.join("; "),
        r.summary,
        r.reviewText,
      ]
        .map(escapeCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `batch-sentiment-results-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const posCount = recentBatch.filter((r) => r.sentiment === "Positive").length;
  const negCount = recentBatch.filter((r) => r.sentiment === "Negative").length;
  const neuCount = recentBatch.filter((r) => r.sentiment === "Neutral").length;
  const progressPct =
    progress && progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;
  const remainingCount = pendingReviews.length - resumeFromIndex;

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Batch Review Classifier
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Import a CSV, TXT, or ZIP dataset (up to {MAX_BATCH_LIMIT} reviews max) or paste reviews below to generate sentiment results.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadSampleBatch}
              disabled={isLoading}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load 5 Sample Reviews
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Import CSV / ZIP</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,.zip"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="batch-product"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Default Product / Cohort Label
            </label>
            <input
              id="batch-product"
              type="text"
              value={defaultProduct}
              onChange={(e) => setDefaultProduct(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-indigo-600"
            />
          </div>
          <div>
            <label
              htmlFor="batch-source"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Default Channel / Source
            </label>
            <input
              id="batch-source"
              type="text"
              value={defaultSource}
              onChange={(e) => setDefaultSource(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-indigo-600"
            />
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="batch-textarea"
              className="text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Reviews Queue (1 review per line)
            </label>
            {uploadedFileName && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{uploadedFileName}</span>
              </span>
            )}
          </div>
          <textarea
            id="batch-textarea"
            rows={7}
            value={rawText}
            onChange={(e) => {
              setUploadedReviews(null);
              setUploadedFileName(null);
              setImportNotice(null);
              setResumeFromIndex(0);
              setRawText(e.target.value);
            }}
            placeholder={`Paste up to ${MAX_BATCH_LIMIT} customer reviews here (1 per line), or import a CSV / ZIP file...`}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-indigo-600 resize-y"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {pendingReviews.length} {pendingReviews.length === 1 ? "review" : "reviews"} queued
              {!uploadedReviews && totalLinesTyped > MAX_BATCH_LIMIT
                ? ` (trimmed from ${totalLinesTyped} to max ${MAX_BATCH_LIMIT})`
                : ` (max ${MAX_BATCH_LIMIT})`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {!isLoading && resumeFromIndex > 0 && remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRunBatch(resumeFromIndex)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resume Remaining ({remainingCount})</span>
                </button>
              )}
              {isLoading && (
                <button
                  type="button"
                  onClick={handleCancelBatch}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRunBatch(0)}
                disabled={isLoading || pendingReviews.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span className="font-mono tabular-nums">
                      Classifying {progress?.completed ?? 0}/{progress?.total ?? pendingReviews.length}...
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>Analyze {pendingReviews.length} Reviews</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {isLoading && progress && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>{progress.statusText}</span>
                <span className="font-mono tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${Math.max(4, progressPct)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {importNotice && !error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{importNotice}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-800 dark:text-red-300"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {error.includes("404") && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-900 dark:text-red-100 bg-white dark:bg-red-900/50 border border-red-300 dark:border-red-700 rounded-md hover:bg-red-100 dark:hover:bg-red-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh App</span>
              </button>
            )}
          </div>
        )}
      </section>

      {recentBatch.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Generated Sentiment Results
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All classified entries have also been added to your Review Log.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400">
                  Positive: {posCount}
                </span>
                <span className="text-neutral-400" aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400">
                  Neutral: {neuCount}
                </span>
                <span className="text-neutral-400" aria-hidden="true">·</span>
                <span className="text-red-700 dark:text-red-400">
                  Negative: {negCount}
                </span>
              </div>
              <button
                type="button"
                onClick={exportBatchCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Review & Summary</th>
                  <th className="py-2.5 pr-4">Sentiment</th>
                  <th className="py-2.5 pr-4 text-right">Confidence</th>
                  <th className="py-2.5 pr-4 text-right">Polarity</th>
                  <th className="py-2.5">Key Themes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {recentBatch.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 max-w-md">
                      <p className="text-slate-900 dark:text-slate-100 line-clamp-2">
                        {item.reviewText}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {item.summary}
                      </p>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <SentimentLabel sentiment={item.sentiment} size="sm" />
                    </td>
                    <td className="py-3 pr-4 align-top text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.confidence}%
                    </td>
                    <td className="py-3 pr-4 align-top text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {item.polarityScore > 0 ? "+" : ""}
                      {item.polarityScore.toFixed(2)}
                    </td>
                    <td className="py-3 align-top text-xs text-slate-600 dark:text-slate-400">
                      {item.keyThemes.join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
