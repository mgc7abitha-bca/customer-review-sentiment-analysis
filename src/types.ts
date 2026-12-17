export type SentimentLabel = "Positive" | "Negative" | "Neutral";

export interface AspectSentiment {
  aspect: string;
  sentiment: SentimentLabel;
  excerpt: string;
}

export interface HighlightedPhrase {
  phrase: string;
  sentiment: SentimentLabel;
  reason: string;
}

export interface ReviewAnalysis {
  id: string;
  reviewText: string;
  productName: string;
  source: string;
  reviewerName: string;
  analyzedAt: string;
  sentiment: SentimentLabel;
  confidence: number;
  polarityScore: number;
  emotion: string;
  summary: string;
  aspects: AspectSentiment[];
  highlights: HighlightedPhrase[];
  keyThemes: string[];
  suggestedAction: string;
  isSample?: boolean;
}

export interface BatchReviewInput {
  reviewText: string;
  productName?: string;
  source?: string;
  reviewerName?: string;
}
