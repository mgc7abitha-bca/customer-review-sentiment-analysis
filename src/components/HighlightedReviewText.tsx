import { HighlightedPhrase, SentimentLabel } from "../types";

interface HighlightedReviewTextProps {
  text: string;
  highlights: HighlightedPhrase[];
}

interface TextSegment {
  text: string;
  sentiment?: SentimentLabel;
  reason?: string;
}

function getHighlightClasses(sentiment: SentimentLabel): string {
  if (sentiment === "Positive") {
    return "bg-emerald-500/12 dark:bg-emerald-500/20 border-b-2 border-emerald-600/70 dark:border-emerald-400/70 text-slate-900 dark:text-slate-100 px-0.5 rounded-xs";
  }
  if (sentiment === "Negative") {
    return "bg-red-500/12 dark:bg-red-500/20 border-b-2 border-red-600/70 dark:border-red-400/70 text-slate-900 dark:text-slate-100 px-0.5 rounded-xs";
  }
  return "bg-amber-500/12 dark:bg-amber-500/20 border-b-2 border-amber-600/70 dark:border-amber-400/70 text-slate-900 dark:text-slate-100 px-0.5 rounded-xs";
}

export function HighlightedReviewText({ text, highlights }: HighlightedReviewTextProps) {
  if (!highlights || highlights.length === 0) {
    return <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">{text}</p>;
  }

  const lowerText = text.toLowerCase();
  const spans: Array<{ start: number; end: number; sentiment: SentimentLabel; reason: string }> = [];

  for (const h of highlights) {
    const phrase = h.phrase?.trim();
    if (!phrase || phrase.length < 2) continue;
    const idx = lowerText.indexOf(phrase.toLowerCase());
    if (idx === -1) continue;
    const end = idx + phrase.length;
    const overlaps = spans.some((s) => !(end <= s.start || idx >= s.end));
    if (!overlaps) {
      spans.push({ start: idx, end, sentiment: h.sentiment, reason: h.reason });
    }
  }

  spans.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start) });
    }
    segments.push({
      text: text.slice(span.start, span.end),
      sentiment: span.sentiment,
      reason: span.reason,
    });
    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }

  return (
    <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
      {segments.map((seg, i) =>
        seg.sentiment ? (
          <mark
            key={i}
            title={`${seg.sentiment}: ${seg.reason}`}
            className={`${getHighlightClasses(seg.sentiment)} cursor-help`}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </p>
  );
}
