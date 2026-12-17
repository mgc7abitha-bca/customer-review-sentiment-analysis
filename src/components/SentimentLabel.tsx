import { CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { SentimentLabel as SentimentType } from "../types";

interface SentimentLabelProps {
  sentiment: SentimentType;
  size?: "sm" | "md" | "lg";
}

export function SentimentLabel({ sentiment, size = "md" }: SentimentLabelProps) {
  const iconClass =
    size === "lg" ? "w-5 h-5 shrink-0" : size === "sm" ? "w-3.5 h-3.5 shrink-0" : "w-4 h-4 shrink-0";
  const textClass =
    size === "lg"
      ? "text-base font-semibold tracking-tight"
      : size === "sm"
      ? "text-xs font-medium"
      : "text-sm font-medium";

  if (sentiment === "Positive") {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-emerald-700 dark:text-emerald-400 ${textClass}`}>
        <CheckCircle2 className={iconClass} aria-hidden="true" />
        <span>Positive</span>
      </span>
    );
  }

  if (sentiment === "Negative") {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-red-700 dark:text-red-400 ${textClass}`}>
        <XCircle className={iconClass} aria-hidden="true" />
        <span>Negative</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-amber-700 dark:text-amber-400 ${textClass}`}>
      <MinusCircle className={iconClass} aria-hidden="true" />
      <span>Neutral</span>
    </span>
  );
}
