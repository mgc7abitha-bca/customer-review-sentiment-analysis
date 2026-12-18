import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portArgIndex = process.argv.indexOf("--port");
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const cliPort = Number(process.argv[portArgIndex + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

const PORT = resolvePort();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429") || raw.toLowerCase().includes("quota");
}

function extractRetryAfterSec(raw: string): number | undefined {
  const match = raw.match(/retry\s*(?:in|after)?\s*(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const sec = Math.ceil(Number(match[1]));
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(90, Math.max(3, sec));
    }
  }
  return undefined;
}

async function runWithModelFallback(
  ai: GoogleGenAI,
  params: {
    input: string;
    systemInstruction: string;
    schema: Record<string, unknown>;
    preferLite?: boolean;
  }
) {
  const models: Array<{ model: string; thinkingLevel: "low" | "minimal" }> =
    params.preferLite === false
      ? [
          { model: "gemini-4-hydrogen", thinkingLevel: "low" },
          { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
        ]
      : [
          { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
          { model: "gemini-4-hydrogen", thinkingLevel: "low" },
        ];

  let lastErr: unknown;
  for (let i = 0; i < models.length; i++) {
    const { model, thinkingLevel } = models[i];
    try {
      const requestPromise = ai.interactions.create({
        model,
        system_instruction: params.systemInstruction,
        input: params.input,
        store: false,
        generation_config: { thinking_level: thinkingLevel },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: params.schema,
        },
      });
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error(`MODEL_TIMEOUT_${model}`)), 40000);
      });
      return await Promise.race([requestPromise, timeoutPromise]);
    } catch (err) {
      lastErr = err;
      const isTimeout = err instanceof Error && err.message.startsWith("MODEL_TIMEOUT_");
      if ((isRateLimitError(err) || isTimeout) && i < models.length - 1) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { status: number; message: string; retryAfterSec?: number } {
  const raw = err instanceof Error ? err.message : String(err);
  console.error("[Gemini API error]", raw);
  if (raw === "GEMINI_API_KEY_MISSING") {
    return {
      status: 500,
      message:
        "Gemini API key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID") || raw.includes("403")) {
    return {
      status: 403,
      message:
        "Gemini API authentication failed. Please check your API key in Settings > Secrets.",
    };
  }
  if (isRateLimitError(err)) {
    const retryAfterSec = extractRetryAfterSec(raw);
    return {
      status: 429,
      retryAfterSec,
      message: retryAfterSec
        ? `API rate limit reached (retry in ~${retryAfterSec}s), or select a billing-enabled API key in Settings > Secrets for higher quota.`
        : "API rate limit reached. Wait a moment and retry, or select a billing-enabled API key in Settings > Secrets for higher quota.",
    };
  }
  if (raw.startsWith("MODEL_TIMEOUT_")) {
    return {
      status: 504,
      message:
        "The AI model took too long to classify this batch. Please retry — progress is saved so remaining reviews can resume.",
    };
  }
  return {
    status: 500,
    message: raw || "Failed to analyze review sentiment.",
  };
}

const SINGLE_REVIEW_SCHEMA = {
  type: "object",
  properties: {
    sentiment: {
      type: "string",
      enum: ["Positive", "Negative", "Neutral"],
      description: "Overall customer review sentiment classification.",
    },
    confidence: {
      type: "integer",
      description: "Confidence percentage from 0 to 100.",
    },
    polarityScore: {
      type: "number",
      description: "Continuous sentiment polarity score from -1.0 (very negative) to 1.0 (very positive).",
    },
    emotion: {
      type: "string",
      description: "Primary emotional tone (e.g., Delighted, Satisfied, Frustrated, Disappointed, Indifferent, Mixed).",
    },
    summary: {
      type: "string",
      description: "Concise one-sentence summary of the customer feedback.",
    },
    aspects: {
      type: "array",
      description: "Aspect-level sentiment breakdown mentioned in the review.",
      items: {
        type: "object",
        properties: {
          aspect: {
            type: "string",
            description: "Topic or aspect evaluated (e.g., Product Quality, Delivery, Customer Support, Pricing, Usability).",
          },
          sentiment: {
            type: "string",
            enum: ["Positive", "Negative", "Neutral"],
          },
          excerpt: {
            type: "string",
            description: "Short phrase from the review supporting this aspect sentiment.",
          },
        },
        required: ["aspect", "sentiment", "excerpt"],
      },
    },
    highlights: {
      type: "array",
      description: "Exact substrings copied verbatim from the original review text that drive the sentiment.",
      items: {
        type: "object",
        properties: {
          phrase: {
            type: "string",
            description: "Exact verbatim substring from the review text.",
          },
          sentiment: {
            type: "string",
            enum: ["Positive", "Negative", "Neutral"],
          },
          reason: {
            type: "string",
            description: "Brief explanation of why this phrase signals the sentiment.",
          },
        },
        required: ["phrase", "sentiment", "reason"],
      },
    },
    keyThemes: {
      type: "array",
      description: "2 to 4 short thematic tags (1-3 words each).",
      items: { type: "string" },
    },
    suggestedAction: {
      type: "string",
      description: "Recommended next step for the customer experience or product team.",
    },
  },
  required: [
    "sentiment",
    "confidence",
    "polarityScore",
    "emotion",
    "summary",
    "aspects",
    "highlights",
    "keyThemes",
    "suggestedAction",
  ],
};

const BATCH_REVIEW_SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          sentiment: {
            type: "string",
            enum: ["Positive", "Negative", "Neutral"],
          },
          confidence: { type: "integer" },
          polarityScore: { type: "number" },
          emotion: { type: "string" },
          summary: { type: "string" },
          aspects: {
            type: "array",
            items: {
              type: "object",
              properties: {
                aspect: { type: "string" },
                sentiment: {
                  type: "string",
                  enum: ["Positive", "Negative", "Neutral"],
                },
                excerpt: { type: "string" },
              },
              required: ["aspect", "sentiment", "excerpt"],
            },
          },
          keyThemes: {
            type: "array",
            items: { type: "string" },
          },
          suggestedAction: { type: "string" },
        },
        required: [
          "index",
          "sentiment",
          "confidence",
          "polarityScore",
          "emotion",
          "summary",
          "aspects",
          "keyThemes",
          "suggestedAction",
        ],
      },
    },
  },
  required: ["results"],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.use("/api", (req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/analyze", async (req, res) => {
    try {
      const { reviewText, productName, source, reviewerName } = req.body ?? {};
      if (typeof reviewText !== "string" || reviewText.trim().length < 3) {
        return res.status(400).json({
          error: "Please enter a customer review with at least 3 characters.",
        });
      }

      const trimmedReview = reviewText.trim().slice(0, 5000);
      const cleanProduct =
        typeof productName === "string" && productName.trim()
          ? productName.trim().slice(0, 120)
          : "General Product";
      const cleanSource =
        typeof source === "string" && source.trim()
          ? source.trim().slice(0, 80)
          : "Direct Feedback";
      const cleanReviewer =
        typeof reviewerName === "string" && reviewerName.trim()
          ? reviewerName.trim().slice(0, 80)
          : "Anonymous Customer";

      const ai = getGeminiClient();
      const prompt = [
        `Product / Service: ${cleanProduct}`,
        `Channel / Source: ${cleanSource}`,
        `Customer Review Text:`,
        `"""`,
        trimmedReview,
        `"""`,
      ].join("\n");

      const interaction = await runWithModelFallback(ai, {
        input: prompt,
        systemInstruction:
          "You are an expert NLP Sentiment Analysis engine for customer reviews. Classify the overall review strictly as Positive, Negative, or Neutral. Extract accurate confidence (0-100), polarityScore (-1.0 to 1.0), dominant emotion, aspect-level sentiments, verbatim highlight phrases copied directly from the review text without altering capitalization or punctuation, concise key themes, and a practical suggested action.",
        schema: SINGLE_REVIEW_SCHEMA,
        preferLite: true,
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        return res.status(502).json({
          error: "No analysis output was returned by the NLP model.",
        });
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(jsonText) as Record<string, unknown>;
      } catch {
        return res.status(502).json({
          error: "The NLP model returned an incomplete response. Please try again.",
        });
      }

      const result = {
        id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        reviewText: trimmedReview,
        productName: cleanProduct,
        source: cleanSource,
        reviewerName: cleanReviewer,
        analyzedAt: new Date().toISOString(),
        sentiment: parsed.sentiment,
        confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
        polarityScore: Math.max(
          -1,
          Math.min(1, Number(Number(parsed.polarityScore || 0).toFixed(2)))
        ),
        emotion: String(parsed.emotion || "Neutral"),
        summary: String(parsed.summary || ""),
        aspects: Array.isArray(parsed.aspects) ? parsed.aspects.slice(0, 8) : [],
        highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 10) : [],
        keyThemes: Array.isArray(parsed.keyThemes) ? parsed.keyThemes.slice(0, 5) : [],
        suggestedAction: String(parsed.suggestedAction || ""),
      };

      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSec: formatted.retryAfterSec,
      });
    }
  });

  app.post("/api/analyze-batch", async (req, res) => {
    try {
      const { reviews } = req.body ?? {};
      if (!Array.isArray(reviews) || reviews.length === 0) {
        return res.status(400).json({
          error: "Please provide at least one customer review to analyze.",
        });
      }

      const bounded = reviews
        .slice(0, 25)
        .map((item, index) => ({
          index,
          reviewText:
            typeof item?.reviewText === "string"
              ? item.reviewText.trim().slice(0, 2500)
              : "",
          productName:
            typeof item?.productName === "string" && item.productName.trim()
              ? item.productName.trim().slice(0, 120)
              : "General Product",
          source:
            typeof item?.source === "string" && item.source.trim()
              ? item.source.trim().slice(0, 80)
              : "Batch Import",
          reviewerName:
            typeof item?.reviewerName === "string" && item.reviewerName.trim()
              ? item.reviewerName.trim().slice(0, 80)
              : `Customer #${index + 1}`,
        }))
        .filter((item) => item.reviewText.length >= 3);

      if (bounded.length === 0) {
        return res.status(400).json({
          error: "No valid reviews (minimum 3 characters each) were found.",
        });
      }

      const ai = getGeminiClient();
      const formattedInput = bounded
        .map(
          (item) =>
            `[Review ${item.index}] Product: ${item.productName}\nText: ${item.reviewText.slice(0, 1000)}`
        )
        .join("\n\n");

      const interaction = await runWithModelFallback(ai, {
        input: formattedInput,
        systemInstruction:
          "You are an expert NLP Sentiment Analysis engine. Analyze every numbered customer review in the batch and return one entry in `results` preserving its exact `index`. Classify sentiment strictly as Positive, Negative, or Neutral with confidence (0-100), polarityScore (-1.0 to 1.0), 1-word emotion, concise summary (<=12 words), up to 2 short aspects, 2 short keyThemes, and brief suggestedAction (<=8 words).",
        schema: BATCH_REVIEW_SCHEMA,
        preferLite: true,
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        return res.status(502).json({
          error: "No batch analysis output was returned by the NLP model.",
        });
      }

      let parsed: { results?: Array<Record<string, unknown>> };
      try {
        parsed = JSON.parse(jsonText) as { results?: Array<Record<string, unknown>> };
      } catch {
        return res.status(502).json({
          error: "Batch NLP response was truncated or malformed. Please try a smaller batch.",
        });
      }
      const rawResults: Array<Record<string, unknown>> = Array.isArray(parsed.results)
        ? parsed.results
        : [];

      const byIndex = new Map<number, Record<string, unknown>>();
      for (const entry of rawResults) {
        if (typeof entry.index === "number") {
          byIndex.set(entry.index, entry);
        }
      }

      const now = new Date().toISOString();
      const results = bounded.map((item) => {
        const match = byIndex.get(item.index) ?? {};
        const sentiment =
          match.sentiment === "Positive" ||
          match.sentiment === "Negative" ||
          match.sentiment === "Neutral"
            ? match.sentiment
            : "Neutral";

        return {
          id: `rev_${Date.now()}_${item.index}_${Math.random().toString(36).slice(2, 7)}`,
          reviewText: item.reviewText,
          productName: item.productName,
          source: item.source,
          reviewerName: item.reviewerName,
          analyzedAt: now,
          sentiment,
          confidence: Math.max(0, Math.min(100, Math.round(Number(match.confidence) || 75))),
          polarityScore: Math.max(
            -1,
            Math.min(1, Number(Number(match.polarityScore || 0).toFixed(2)))
          ),
          emotion: String(match.emotion || sentiment),
          summary: String(match.summary || ""),
          aspects: Array.isArray(match.aspects) ? match.aspects.slice(0, 6) : [],
          highlights: Array.isArray(match.highlights) ? match.highlights.slice(0, 8) : [],
          keyThemes: Array.isArray(match.keyThemes) ? match.keyThemes.slice(0, 5) : [],
          suggestedAction: String(match.suggestedAction || ""),
        };
      });

      return res.json({ results });
    } catch (err) {
      const formatted = formatGeminiError(err);
      return res.status(formatted.status).json({
        error: formatted.message,
        retryAfterSec: formatted.retryAfterSec,
      });
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Requested API endpoint was not found." });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Application build not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
