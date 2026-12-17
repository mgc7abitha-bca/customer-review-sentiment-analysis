import { ReviewAnalysis } from "../types";

export const SAMPLE_PRESETS = [
  {
    label: "Positive hardware review",
    productName: "AeroPro ANC Headphones",
    source: "Verified Storefront",
    reviewerName: "Hannah Lin",
    reviewText:
      "I have been using these headphones on daily flights for three weeks and the active noise cancellation is phenomenal. Battery easily lasts 32 hours on a single charge, and the ear cushions stay comfortable even after five hours of wear. Setup paired to my laptop in seconds.",
  },
  {
    label: "Negative SaaS billing review",
    productName: "MetricFlow Analytics",
    source: "G2 Crowd",
    reviewerName: "Marcus Vance",
    reviewText:
      "The dashboard looks clean, but the CSV export has failed silently three times this week when exporting more than 5,000 rows. Worse, customer support took four days to respond with a generic link to documentation that did not address the timeout bug. At $149/month this reliability is unacceptable.",
  },
  {
    label: "Neutral mixed delivery review",
    productName: "Nordic Ceramic Kettle",
    source: "Retail Marketplace",
    reviewerName: "Devon Patel",
    reviewText:
      "The kettle boils water quickly and the matte finish matches my kitchen counter nicely. However, the package arrived three days later than promised with a dented outer box, and the lid sits slightly looser than expected. Works fine overall for the price, though nothing extraordinary.",
  },
];

export const INITIAL_SAMPLE_REVIEWS: ReviewAnalysis[] = [
  {
    id: "sample_1",
    reviewText:
      "The espresso machine heats up in under 45 seconds and pulls consistently rich shots with thick crema. Cleaning the steam wand takes moments, and the brushed steel chassis feels built to last.",
    productName: "BaristaPro Compact E2",
    source: "Verified Storefront",
    reviewerName: "Elena Rostova",
    analyzedAt: "2026-12-14T16:20:00.000Z",
    sentiment: "Positive",
    confidence: 96,
    polarityScore: 0.89,
    emotion: "Delighted",
    summary:
      "Customer praises rapid heat-up time, espresso extraction quality, easy cleaning, and durable stainless steel build.",
    aspects: [
      { aspect: "Performance", sentiment: "Positive", excerpt: "heats up in under 45 seconds and pulls consistently rich shots" },
      { aspect: "Maintenance", sentiment: "Positive", excerpt: "Cleaning the steam wand takes moments" },
      { aspect: "Build Quality", sentiment: "Positive", excerpt: "brushed steel chassis feels built to last" },
    ],
    highlights: [
      { phrase: "heats up in under 45 seconds", sentiment: "Positive", reason: "Highlights fast startup speed" },
      { phrase: "consistently rich shots with thick crema", sentiment: "Positive", reason: "Indicates high espresso quality" },
      { phrase: "feels built to last", sentiment: "Positive", reason: "Expresses strong confidence in durability" },
    ],
    keyThemes: ["Fast Heat-Up", "Espresso Quality", "Build Durability"],
    suggestedAction: "Invite customer to share a photo review or feature quote in product marketing.",
    isSample: true,
  },
  {
    id: "sample_2",
    reviewText:
      "Waited twelve days for shipping even though I paid extra for two-day express delivery. When the desk lamp finally arrived, the dimmer dial flickered at low brightness and support offered store credit instead of a refund.",
    productName: "LumenArc Task Lamp",
    source: "Trustpilot",
    reviewerName: "Jordan Mercer",
    analyzedAt: "2026-12-14T18:05:00.000Z",
    sentiment: "Negative",
    confidence: 97,
    polarityScore: -0.84,
    emotion: "Frustrated",
    summary:
      "Severe dissatisfaction driven by missed express shipping, a flickering hardware defect, and an unwanted store-credit resolution.",
    aspects: [
      { aspect: "Shipping & Delivery", sentiment: "Negative", excerpt: "Waited twelve days for shipping even though I paid extra" },
      { aspect: "Hardware Reliability", sentiment: "Negative", excerpt: "dimmer dial flickered at low brightness" },
      { aspect: "Customer Support", sentiment: "Negative", excerpt: "offered store credit instead of a refund" },
    ],
    highlights: [
      { phrase: "Waited twelve days for shipping", sentiment: "Negative", reason: "Severe fulfillment delay after paying for express" },
      { phrase: "dimmer dial flickered at low brightness", sentiment: "Negative", reason: "Reports functional product defect" },
      { phrase: "offered store credit instead of a refund", sentiment: "Negative", reason: "Unresolved refund policy friction" },
    ],
    keyThemes: ["Express Shipping Delay", "Dimmer Defect", "Refund Friction"],
    suggestedAction: "Escalate ticket to billing and QA to issue a full refund plus express shipping fee reimbursement.",
    isSample: true,
  },
  {
    id: "sample_3",
    reviewText:
      "The running shoes are lightweight and breathable for 5K runs, though the arch support feels a bit flat compared to my previous pair. Sizing runs true to chart. Fine for casual mileage.",
    productName: "StrideLite Tempo 4",
    source: "Mobile App",
    reviewerName: "Samira Okafor",
    analyzedAt: "2026-12-15T08:40:00.000Z",
    sentiment: "Neutral",
    confidence: 86,
    polarityScore: 0.08,
    emotion: "Balanced",
    summary:
      "Mixed, measured feedback appreciating weight and breathability while noting flatter-than-expected arch support.",
    aspects: [
      { aspect: "Weight & Breathability", sentiment: "Positive", excerpt: "lightweight and breathable for 5K runs" },
      { aspect: "Comfort & Support", sentiment: "Negative", excerpt: "arch support feels a bit flat" },
      { aspect: "Sizing", sentiment: "Neutral", excerpt: "Sizing runs true to chart" },
    ],
    highlights: [
      { phrase: "lightweight and breathable", sentiment: "Positive", reason: "Positive fit and airflow feedback" },
      { phrase: "arch support feels a bit flat", sentiment: "Negative", reason: "Mild ergonomic limitation" },
      { phrase: "Fine for casual mileage", sentiment: "Neutral", reason: "Tempered overall conclusion" },
    ],
    keyThemes: ["Breathability", "Arch Support", "True Sizing"],
    suggestedAction: "Include arch-profile guidance on the product listing and monitor insole feedback.",
    isSample: true,
  },
  {
    id: "sample_4",
    reviewText:
      "Migration from our legacy CRM took one afternoon thanks to the guided field mapper. Our sales reps picked up the pipeline view immediately without extra training sessions.",
    productName: "RelayWorkspace CRM",
    source: "G2 Crowd",
    reviewerName: "Clara Lindqvist",
    analyzedAt: "2026-12-15T11:15:00.000Z",
    sentiment: "Positive",
    confidence: 94,
    polarityScore: 0.82,
    emotion: "Satisfied",
    summary:
      "Fast onboarding experience with intuitive data migration and zero-friction team adoption.",
    aspects: [
      { aspect: "Onboarding", sentiment: "Positive", excerpt: "Migration from our legacy CRM took one afternoon" },
      { aspect: "Usability", sentiment: "Positive", excerpt: "picked up the pipeline view immediately without extra training" },
    ],
    highlights: [
      { phrase: "took one afternoon thanks to the guided field mapper", sentiment: "Positive", reason: "Demonstrates high onboarding efficiency" },
      { phrase: "without extra training sessions", sentiment: "Positive", reason: "Strong signal of intuitive UX" },
    ],
    keyThemes: ["Fast Migration", "Team Adoption", "Pipeline UX"],
    suggestedAction: "Share onboarding case insight with enterprise sales enablement.",
    isSample: true,
  },
  {
    id: "sample_5",
    reviewText:
      "Noise reduction on the microphone works reasonably well in quiet rooms, but background keyboard clicks still come through during open-office calls. Build materials feel standard for this price bracket.",
    productName: "VoiceCast USB Mic",
    source: "Retail Marketplace",
    reviewerName: "Noah Takahashi",
    analyzedAt: "2026-12-15T14:30:00.000Z",
    sentiment: "Neutral",
    confidence: 83,
    polarityScore: -0.05,
    emotion: "Matter-of-Fact",
    summary:
      "Adequate quiet-room vocal capture tempered by incomplete background noise rejection in busy environments.",
    aspects: [
      { aspect: "Audio Clarity", sentiment: "Positive", excerpt: "works reasonably well in quiet rooms" },
      { aspect: "Noise Isolation", sentiment: "Negative", excerpt: "background keyboard clicks still come through" },
      { aspect: "Value", sentiment: "Neutral", excerpt: "standard for this price bracket" },
    ],
    highlights: [
      { phrase: "works reasonably well in quiet rooms", sentiment: "Positive", reason: "Acceptable baseline audio quality" },
      { phrase: "background keyboard clicks still come through", sentiment: "Negative", reason: "Limitation in noisy spaces" },
      { phrase: "standard for this price bracket", sentiment: "Neutral", reason: "Expectations met without delight" },
    ],
    keyThemes: ["Noise Isolation", "Price Value", "Office Audio"],
    suggestedAction: "Recommend software noise-gate presets in the quick-start guide.",
    isSample: true,
  },
  {
    id: "sample_6",
    reviewText:
      "The latest firmware update wiped all saved thermostat schedules and disconnected our living room sensor twice overnight. Rolling back is not possible from the mobile app.",
    productName: "ThermoGrid Smart Hub",
    source: "App Store",
    reviewerName: "Priya Nair",
    analyzedAt: "2026-12-15T17:50:00.000Z",
    sentiment: "Negative",
    confidence: 98,
    polarityScore: -0.91,
    emotion: "Alarmed",
    summary:
      "Critical regression after firmware update causing lost user schedules, sensor drops, and no rollback option.",
    aspects: [
      { aspect: "Firmware Stability", sentiment: "Negative", excerpt: "wiped all saved thermostat schedules" },
      { aspect: "Connectivity", sentiment: "Negative", excerpt: "disconnected our living room sensor twice overnight" },
      { aspect: "Recovery Options", sentiment: "Negative", excerpt: "Rolling back is not possible from the mobile app" },
    ],
    highlights: [
      { phrase: "wiped all saved thermostat schedules", sentiment: "Negative", reason: "Data loss regression" },
      { phrase: "disconnected our living room sensor twice overnight", sentiment: "Negative", reason: "Hardware reliability failure" },
      { phrase: "Rolling back is not possible", sentiment: "Negative", reason: "Lack of user recovery path" },
    ],
    keyThemes: ["Firmware Regression", "Sensor Dropouts", "No Rollback"],
    suggestedAction: "Flag to firmware engineering immediately for hotfix release and cloud schedule backup.",
    isSample: true,
  },
];
