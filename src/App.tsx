/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import {
  BarChart3,
  Layers,
  Menu,
  MessageSquareText,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { AnalyticsLog } from "./components/AnalyticsLog";
import { BatchAnalyzer } from "./components/BatchAnalyzer";
import { SingleAnalyzer } from "./components/SingleAnalyzer";
import { INITIAL_SAMPLE_REVIEWS } from "./data/sampleReviews";
import { ReviewAnalysis } from "./types";

type ActiveTab = "single" | "batch" | "analytics";

const STORAGE_KEY = "verdict_reviews_v1";
const THEME_KEY = "verdict_theme_v1";

function loadInitialReviews(): ReviewAnalysis[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_SAMPLE_REVIEWS;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("single");
  const [reviews, setReviews] = useState<ReviewAnalysis[]>(loadInitialReviews);
  const [latestAnalysis, setLatestAnalysis] = useState<ReviewAnalysis | null>(
    () => loadInitialReviews()[0] ?? null
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === "dark";
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
    } catch {
      // Ignore quota errors
    }
  }, [reviews]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  function handleSingleAnalyzed(analysis: ReviewAnalysis) {
    setLatestAnalysis(analysis);
    setReviews((prev) => [analysis, ...prev]);
  }

  function handleBatchAnalyzed(results: ReviewAnalysis[]) {
    if (results.length === 0) return;
    setLatestAnalysis(results[0]);
    setReviews((prev) => [...results, ...prev]);
  }

  function handleDeleteReview(id: string) {
    setReviews((prev) => prev.filter((r) => r.id !== id));
    if (latestAnalysis?.id === id) {
      setLatestAnalysis(null);
    }
  }

  function handleClearAll() {
    setReviews([]);
    setLatestAnalysis(null);
  }

  function handleRestoreSamples() {
    setReviews(INITIAL_SAMPLE_REVIEWS);
    setLatestAnalysis(INITIAL_SAMPLE_REVIEWS[0]);
  }

  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof MessageSquareText }> = [
    { id: "single", label: "Analyze Review", icon: MessageSquareText },
    { id: "batch", label: "Batch Classifier", icon: Layers },
    { id: "analytics", label: "Review Log & Insights", icon: BarChart3 },
  ];

  const pageTitleMap: Record<ActiveTab, { breadcrumb: string; heading: string; subtitle: string }> = {
    single: {
      breadcrumb: "Workspace / Analyze Review",
      heading: "Customer Review Sentiment Analysis",
      subtitle:
        "Classify customer feedback into Positive, Negative, or Neutral sentiment with aspect-level NLP scoring and inline phrase highlights.",
    },
    batch: {
      breadcrumb: "Workspace / Batch Classifier",
      heading: "Batch Review Sentiment Classifier",
      subtitle:
        "Upload a CSV dataset or paste multiple customer reviews to classify sentiment polarity and extract themes in one pass.",
    },
    analytics: {
      breadcrumb: "Workspace / Review Log & Insights",
      heading: "Sentiment Insights & Review Log",
      subtitle:
        "Track Positive, Negative, and Neutral sentiment distribution, compare aspect performance, and export structured results.",
    },
  };

  const currentMeta = pageTitleMap[activeTab];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-14 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            Verdict
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Workspace Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === "analytics" && (
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    {reviews.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Appearance</span>
            <span className="inline-flex items-center gap-1.5 text-slate-900 dark:text-slate-100">
              {isDark ? (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              )}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold tracking-tight">Verdict</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === "analytics" && (
                      <span className="font-mono tabular-nums text-xs">{reviews.length}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <span>Appearance</span>
                <span>{isDark ? "Dark" : "Light"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-14 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
              {currentMeta.breadcrumb}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== "analytics" ? (
              <button
                type="button"
                onClick={() => setActiveTab("analytics")}
                className="px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View Review Log ({reviews.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("single")}
                className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Review Analysis
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1320px] w-full mx-auto">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              {currentMeta.heading}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
              {currentMeta.subtitle}
            </p>
          </div>

          {activeTab === "single" && (
            <SingleAnalyzer
              onAnalyzed={handleSingleAnalyzed}
              latestAnalysis={latestAnalysis}
            />
          )}

          {activeTab === "batch" && (
            <BatchAnalyzer onBatchAnalyzed={handleBatchAnalyzed} />
          )}

          {activeTab === "analytics" && (
            <AnalyticsLog
              reviews={reviews}
              onDeleteReview={handleDeleteReview}
              onClearAll={handleClearAll}
              onRestoreSamples={handleRestoreSamples}
              onNavigateToAnalyze={() => setActiveTab("single")}
            />
          )}
        </main>
      </div>
    </div>
  );
}
