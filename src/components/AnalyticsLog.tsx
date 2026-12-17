import { useMemo, useState } from "react";
import { Download, Search, Trash2, X, RotateCcw } from "lucide-react";
import { ReviewAnalysis, SentimentLabel as SentimentType } from "../types";
import { HighlightedReviewText } from "./HighlightedReviewText";
import { SentimentLabel } from "./SentimentLabel";

interface AnalyticsLogProps {
  reviews: ReviewAnalysis[];
  onDeleteReview: (id: string) => void;
  onClearAll: () => void;
  onRestoreSamples: () => void;
  onNavigateToAnalyze: () => void;
}

type FilterOption = "All" | SentimentType;

export function AnalyticsLog({
  reviews,
  onDeleteReview,
  onClearAll,
  onRestoreSamples,
  onNavigateToAnalyze,
}: AnalyticsLogProps) {
  const [filter, setFilter] = useState<FilterOption>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const total = reviews.length;
    const positive = reviews.filter((r) => r.sentiment === "Positive").length;
    const negative = reviews.filter((r) => r.sentiment === "Negative").length;
    const neutral = reviews.filter((r) => r.sentiment === "Neutral").length;
    const avgPolarity =
      total > 0
        ? reviews.reduce((acc, r) => acc + r.polarityScore, 0) / total
        : 0;
    const avgConfidence =
      total > 0
        ? Math.round(reviews.reduce((acc, r) => acc + r.confidence, 0) / total)
        : 0;

    return {
      total,
      positive,
      negative,
      neutral,
      posPct: total > 0 ? Math.round((positive / total) * 100) : 0,
      negPct: total > 0 ? Math.round((negative / total) * 100) : 0,
      neuPct: total > 0 ? Math.round((neutral / total) * 100) : 0,
      avgPolarity,
      avgConfidence,
    };
  }, [reviews]);

  const topAspects = useMemo(() => {
    const map = new Map<
      string,
      { aspect: string; positive: number; negative: number; neutral: number; total: number }
    >();
    for (const rev of reviews) {
      for (const asp of rev.aspects) {
        const key = asp.aspect.trim();
        if (!key) continue;
        const current = map.get(key) ?? {
          aspect: key,
          positive: 0,
          negative: 0,
          neutral: 0,
          total: 0,
        };
        if (asp.sentiment === "Positive") current.positive += 1;
        else if (asp.sentiment === "Negative") current.negative += 1;
        else current.neutral += 1;
        current.total += 1;
        map.set(key, current);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter !== "All" && r.sentiment !== filter) return false;
      if (!q) return true;
      return (
        r.reviewText.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        r.reviewerName.toLowerCase().includes(q) ||
        r.keyThemes.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [reviews, filter, searchQuery]);

  const selectedReview = useMemo(
    () => reviews.find((r) => r.id === selectedReviewId) ?? null,
    [reviews, selectedReviewId]
  );

  function exportCsv() {
    if (filteredReviews.length === 0) return;
    const headers = [
      "ID",
      "AnalyzedAt",
      "Product",
      "Source",
      "Reviewer",
      "Sentiment",
      "Confidence",
      "PolarityScore",
      "Emotion",
      "Themes",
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
    const rows = filteredReviews.map((r) =>
      [
        r.id,
        r.analyzedAt,
        r.productName,
        r.source,
        r.reviewerName,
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
    link.download = `sentiment-analysis-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  if (reviews.length === 0) {
    return (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No Analyzed Reviews Yet
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto">
          Analyze a customer review or import a batch CSV to see sentiment distribution, aspect breakdowns, and searchable history here.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onNavigateToAnalyze}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Analyze First Review
          </button>
          <button
            type="button"
            onClick={onRestoreSamples}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Load Sample Dataset</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Metric Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Analyzed
          </span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {stats.total}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              avg {stats.avgConfidence}% conf
            </span>
          </div>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Positive Feedback
          </span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.posPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {stats.positive} {stats.positive === 1 ? "review" : "reviews"}
            </span>
          </div>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Negative Feedback
          </span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-red-700 dark:text-red-400">
              {stats.negPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {stats.negative} {stats.negative === 1 ? "review" : "reviews"}
            </span>
          </div>
        </div>

        <div className="p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Neutral & Avg Polarity
          </span>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {stats.neuPct}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              score {stats.avgPolarity > 0 ? "+" : ""}
              {stats.avgPolarity.toFixed(2)}
            </span>
          </div>
        </div>
      </section>

      {/* Distribution & Top Aspects */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Sentiment Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Share of Positive, Neutral, and Negative classifications
          </p>

          <div className="mt-5 h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
            {stats.positive > 0 && (
              <div
                className="bg-emerald-600 dark:bg-emerald-500 h-full"
                style={{ width: `${(stats.positive / stats.total) * 100}%` }}
                title={`Positive: ${stats.positive}`}
              />
            )}
            {stats.neutral > 0 && (
              <div
                className="bg-amber-500 dark:bg-amber-400 h-full"
                style={{ width: `${(stats.neutral / stats.total) * 100}%` }}
                title={`Neutral: ${stats.neutral}`}
              />
            )}
            {stats.negative > 0 && (
              <div
                className="bg-red-600 dark:bg-red-500 h-full"
                style={{ width: `${(stats.negative / stats.total) * 100}%` }}
                title={`Negative: ${stats.negative}`}
              />
            )}
          </div>

          <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="py-2.5 flex items-center justify-between">
              <SentimentLabel sentiment="Positive" size="sm" />
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {stats.positive} ({stats.posPct}%)
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <SentimentLabel sentiment="Neutral" size="sm" />
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {stats.neutral} ({stats.neuPct}%)
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between">
              <SentimentLabel sentiment="Negative" size="sm" />
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {stats.negative} ({stats.negPct}%)
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Frequent Review Aspects
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Topics most often praised or criticized across analyzed reviews
          </p>

          {topAspects.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4">Aspect</th>
                    <th className="py-2 pr-4 text-right">Positive</th>
                    <th className="py-2 pr-4 text-right">Neutral</th>
                    <th className="py-2 pr-4 text-right">Negative</th>
                    <th className="py-2 text-right">Mentions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {topAspects.map((row) => (
                    <tr key={row.aspect}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                        {row.aspect}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {row.positive}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {row.neutral}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        {row.negative}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Aspect metrics populate automatically as reviews are analyzed.
            </p>
          )}
        </section>
      </div>

      {/* Review Log Table + Detail Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          className={`${
            selectedReview ? "xl:col-span-7" : "xl:col-span-12"
          } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6`}
        >
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(["All", "Positive", "Neutral", "Negative"] as FilterOption[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reviews or products..."
                  aria-label="Search reviews"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-2 focus:outline-indigo-600 w-56"
                />
              </div>

              <button
                type="button"
                onClick={exportCsv}
                disabled={filteredReviews.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear Log</span>
              </button>
            </div>
          </div>

          {filteredReviews.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No reviews match your current search or sentiment filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter("All");
                  setSearchQuery("");
                }}
                className="mt-3 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Review & Product</th>
                    <th className="py-2.5 pr-4">Sentiment</th>
                    <th className="py-2.5 pr-4 text-right">Conf.</th>
                    <th className="py-2.5 pr-4 text-right">Polarity</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredReviews.map((rev) => {
                    const isSelected = rev.id === selectedReviewId;
                    return (
                      <tr
                        key={rev.id}
                        onClick={() => setSelectedReviewId(isSelected ? null : rev.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-indigo-50/60 dark:bg-indigo-950/30"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="py-3 pr-4 max-w-md">
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {rev.productName} · {rev.source}
                          </div>
                          <p className="text-slate-900 dark:text-slate-100 line-clamp-2 mt-0.5">
                            {rev.reviewText}
                          </p>
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <SentimentLabel sentiment={rev.sentiment} size="sm" />
                        </td>
                        <td className="py-3 pr-4 align-top text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {rev.confidence}%
                        </td>
                        <td className="py-3 pr-4 align-top text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {rev.polarityScore > 0 ? "+" : ""}
                          {rev.polarityScore.toFixed(2)}
                        </td>
                        <td className="py-3 align-top text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (selectedReviewId === rev.id) {
                                setSelectedReviewId(null);
                              }
                              onDeleteReview(rev.id);
                            }}
                            aria-label={`Delete review for ${rev.productName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Side Detail Inspector */}
        {selectedReview && (
          <aside className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedReview.productName} · {selectedReview.source} · {selectedReview.reviewerName}
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <SentimentLabel sentiment={selectedReview.sentiment} size="md" />
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {selectedReview.confidence}% conf · {selectedReview.polarityScore > 0 ? "+" : ""}
                    {selectedReview.polarityScore.toFixed(2)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReviewId(null)}
                aria-label="Close review detail"
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Highlighted Review Text
              </h4>
              <HighlightedReviewText
                text={selectedReview.reviewText}
                highlights={selectedReview.highlights}
              />
              {selectedReview.summary && (
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-900 dark:text-slate-100">Summary: </span>
                  {selectedReview.summary}
                </p>
              )}
            </div>

            {selectedReview.aspects.length > 0 && (
              <div className="py-4 border-b border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Aspects
                </h4>
                <div className="space-y-2">
                  {selectedReview.aspects.map((asp, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {asp.aspect}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400"> — &ldquo;{asp.excerpt}&rdquo;</span>
                      </div>
                      <SentimentLabel sentiment={asp.sentiment} size="sm" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 space-y-3 text-xs">
              <div>
                <span className="block font-medium text-slate-500 dark:text-slate-400">
                  Themes
                </span>
                <span className="text-slate-900 dark:text-slate-100">
                  {selectedReview.keyThemes.join(" · ") || "General"}
                </span>
              </div>
              <div>
                <span className="block font-medium text-slate-500 dark:text-slate-400">
                  Recommended Follow-Up
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  {selectedReview.suggestedAction}
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
