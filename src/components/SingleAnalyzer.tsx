import React, { useState } from "react";
import { ArrowRight, Loader2, RotateCcw, AlertTriangle } from "lucide-react";
import { SAMPLE_PRESETS } from "../data/sampleReviews";
import { ReviewAnalysis } from "../types";
import { HighlightedReviewText } from "./HighlightedReviewText";
import { SentimentLabel } from "./SentimentLabel";

interface SingleAnalyzerProps {
  onAnalyzed: (analysis: ReviewAnalysis) => void;
  latestAnalysis: ReviewAnalysis | null;
}

export function SingleAnalyzer({ onAnalyzed, latestAnalysis }: SingleAnalyzerProps) {
  const [reviewText, setReviewText] = useState("");
  const [productName, setProductName] = useState("");
  const [source, setSource] = useState("Verified Storefront");
  const [reviewerName, setReviewerName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (reviewText.trim().length < 3) {
      setError("Enter at least 3 characters of customer feedback to analyze.");
      return;
    }

    setIsLoading(true);
    setError(null);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60000);

    try {
      let data: Partial<ReviewAnalysis> & { error?: string } = {};
      let responseOk = false;

      for (let wakeAttempt = 0; wakeAttempt < 2; wakeAttempt++) {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewText: reviewText.trim(),
            productName: productName.trim() || undefined,
            source: source.trim() || undefined,
            reviewerName: reviewerName.trim() || undefined,
          }),
          signal: controller.signal,
        });

        responseOk = response.ok;
        const rawBody = await response.text();
        let isValidJson = true;
        try {
          data = rawBody ? (JSON.parse(rawBody) as Partial<ReviewAnalysis> & { error?: string }) : {};
        } catch {
          isValidJson = false;
        }

        if (!isValidJson) {
          const isTransientGateway = [404, 502, 503, 504].includes(response.status);
          if (isTransientGateway && wakeAttempt === 0) {
            await new Promise((r) => window.setTimeout(r, 2500));
            continue;
          }
          if (response.status === 404) {
            let healthStatus = "unreachable";
            try {
              const healthRes = await fetch("/api/health", { signal: controller.signal });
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
                ? `POST /api/analyze returned 404 on ${host} while /api/health is online${snippet ? ` (${snippet})` : ""}. Please refresh the page.`
                : `Backend API returned 404 on ${host} (/api/health: ${healthStatus}). If you are using a Shared App URL, republish it; otherwise click Refresh App to reconnect the server.`
            );
          }
          throw new Error(
            response.ok
              ? "Received an invalid response format from the server."
              : `Server error (${response.status}). Please try again.`
          );
        }

        if (response.status === 504 && wakeAttempt === 0) {
          await new Promise((r) => window.setTimeout(r, 1500));
          continue;
        }

        break;
      }

      if (!responseOk) {
        throw new Error(data?.error || "Unable to analyze review.");
      }

      onAnalyzed(data as ReviewAnalysis);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Analysis request timed out. Please try again.");
      } else {
        setError(err instanceof Error ? err.message : "An unexpected error occurred.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  }

  function applyPreset(presetIndex: number) {
    const preset = SAMPLE_PRESETS[presetIndex];
    if (!preset) return;
    setReviewText(preset.reviewText);
    setProductName(preset.productName);
    setSource(preset.source);
    setReviewerName(preset.reviewerName);
    setError(null);
  }

  function handleReset() {
    setReviewText("");
    setProductName("");
    setReviewerName("");
    setSource("Verified Storefront");
    setError(null);
  }

  const polarityPercent = latestAnalysis
    ? Math.round(((latestAnalysis.polarityScore + 1) / 2) * 100)
    : 50;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left column: Input Form */}
      <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Review Input
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Classify any customer review as Positive, Negative, or Neutral.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>

        {/* Quick presets */}
        <div className="mt-4">
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Try a sample review
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset, idx) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(idx)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="review-text"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Customer Review Text
            </label>
            <textarea
              id="review-text"
              rows={6}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Paste or type a customer review here (e.g., product quality, delivery speed, support experience)..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-2 focus:outline-indigo-600 focus:border-transparent resize-y"
            />
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Supports multi-aspect and mixed-tone reviews</span>
              <span className="font-mono tabular-nums">{reviewText.length} / 5000</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="product-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Product or Service
              </label>
              <input
                id="product-name"
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g., Wireless Mouse"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-indigo-600"
              />
            </div>

            <div>
              <label
                htmlFor="review-source"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Channel / Source
              </label>
              <select
                id="review-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-2 focus:outline-indigo-600"
              >
                <option value="Verified Storefront">Verified Storefront</option>
                <option value="Retail Marketplace">Retail Marketplace</option>
                <option value="Trustpilot">Trustpilot</option>
                <option value="G2 Crowd">G2 Crowd</option>
                <option value="App Store">App Store</option>
                <option value="Support Ticket">Support Ticket</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="reviewer-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Reviewer Name (optional)
            </label>
            <input
              id="reviewer-name"
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="Anonymous Customer"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-indigo-600"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-800 dark:text-red-300"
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

          <button
            type="submit"
            disabled={isLoading || reviewText.trim().length < 3}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Analyzing Sentiment...</span>
              </>
            ) : (
              <>
                <span>Analyze Sentiment</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </section>

      {/* Right column: NLP Classification Output */}
      <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        {isLoading ? (
          <div className="space-y-5 animate-pulse" aria-label="Analyzing review">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="h-6 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-5 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="h-14 bg-slate-100 dark:bg-slate-800/60 rounded" />
              <div className="h-14 bg-slate-100 dark:bg-slate-800/60 rounded" />
              <div className="h-14 bg-slate-100 dark:bg-slate-800/60 rounded" />
            </div>
            <div className="h-24 bg-slate-100 dark:bg-slate-800/60 rounded" />
            <div className="h-32 bg-slate-100 dark:bg-slate-800/60 rounded" />
          </div>
        ) : latestAnalysis ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {/* Classification Header */}
            <div className="pb-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{latestAnalysis.productName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{latestAnalysis.source}</span>
                  <span aria-hidden="true">·</span>
                  <span>{latestAnalysis.reviewerName}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-4">
                  <SentimentLabel sentiment={latestAnalysis.sentiment} size="lg" />
                  <span className="text-sm text-slate-600 dark:text-slate-300">
                    Tone: <strong className="font-medium text-slate-900 dark:text-slate-100">{latestAnalysis.emotion}</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-6">
                <div className="text-right">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Confidence
                  </span>
                  <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {latestAnalysis.confidence}%
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Polarity
                  </span>
                  <span className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {latestAnalysis.polarityScore > 0 ? "+" : ""}
                    {latestAnalysis.polarityScore.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Polarity Continuum Scale */}
            <div className="py-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-mono tabular-nums">-1.0 Negative</span>
                <span>0.0 Neutral</span>
                <span className="font-mono tabular-nums">+1.0 Positive</span>
              </div>
              <div className="relative h-2 w-full rounded-full bg-gradient-to-r from-red-500/80 via-amber-400/80 to-emerald-500/80">
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-900 dark:bg-white border-2 border-white dark:border-slate-900 shadow-sm"
                  style={{ left: `${polarityPercent}%` }}
                  aria-label={`Polarity score ${latestAnalysis.polarityScore}`}
                />
              </div>
            </div>

            {/* Highlighted Review Text */}
            <div className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Highlighted Sentiment Signals
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Hover underlined phrases to inspect reasoning
                </span>
              </div>
              <HighlightedReviewText
                text={latestAnalysis.reviewText}
                highlights={latestAnalysis.highlights}
              />
              {latestAnalysis.summary && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-900 dark:text-slate-100">Summary: </span>
                  {latestAnalysis.summary}
                </p>
              )}
            </div>

            {/* Aspect-Level Breakdown */}
            <div className="py-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Aspect-Level Sentiment
              </h3>
              {latestAnalysis.aspects.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2 pr-4">Aspect</th>
                        <th className="py-2 pr-4">Sentiment</th>
                        <th className="py-2">Evidence Excerpt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                      {latestAnalysis.aspects.map((asp, i) => (
                        <tr key={i}>
                          <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {asp.aspect}
                          </td>
                          <td className="py-2.5 pr-4">
                            <SentimentLabel sentiment={asp.sentiment} size="sm" />
                          </td>
                          <td className="py-2.5 text-slate-600 dark:text-slate-300">
                            &ldquo;{asp.excerpt}&rdquo;
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No distinct product aspects were isolated in this short review.
                </p>
              )}
            </div>

            {/* Key Themes & Suggested Action */}
            <div className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Extracted Themes
                </h3>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {latestAnalysis.keyThemes.length > 0
                    ? latestAnalysis.keyThemes.join(" · ")
                    : "General Feedback"}
                </p>
              </div>
              <div>
                <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Recommended Follow-Up
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {latestAnalysis.suggestedAction || "Archive feedback in review log."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-14 text-center max-w-md mx-auto">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Ready for NLP Sentiment Inspection
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
              Paste a customer review on the left or pick one of the sample presets to view Positive, Negative, or Neutral classification, aspect-level scores, and highlighted text signals.
            </p>
            <button
              type="button"
              onClick={() => applyPreset(0)}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load Sample Review
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
