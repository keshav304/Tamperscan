# TamperScan — PDF Forensic Scanner

A browser-based web application that performs forensic analysis on PDF documents to detect editing, manipulation, or tampering. All analysis runs locally in the browser — no document data ever leaves the client.

## Features

- **Privacy-first** — Zero server-side document processing. All analysis executes in-browser.
- **13 Detection Modules** — Metadata, revision history, font anomalies, vector/raster detection, text layer analysis, OCR comparison, image forensics (ELA), clone detection, noise analysis, bounding box consistency, digit anomaly detection, layout consistency, and ML-based detection.
- **Analysis Profiles** — Quick, Standard, and Deep scan levels for speed vs. thoroughness control.
- **Tamper Score Engine** — Weighted scoring formula (0–100) with confidence levels, evidence strength, and interpretation bands.
- **Dual-Explanation System** — Plain-language findings for non-technical users with expandable technical details for forensic analysts.
- **Interactive Report Dashboard** — Animated tamper gauge, PDF viewer with forensic overlays (ELA, noise, OCR, layout, BBox), and clickable module detail pages.
- **Downloadable Reports** — Export findings as PDF or JSON with full forensic details.
- **Device-Adaptive** — Automatic capability detection adjusts worker count, render DPI, and module selection to the user's hardware.
- **Resilient** — Individual module failures degrade gracefully without crashing the scan.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| State Management | Zustand |
| PDF Parsing | pdf.js |
| OCR | Tesseract.js |
| Image Analysis | OpenCV.js |
| ML Inference | TensorFlow.js |
| Report Export | jsPDF, html2canvas |
| Server (optional) | Express, MongoDB |

## Project Structure

```
tamperscan/
├── client/                    # React frontend (Vite)
│   ├── src/
│   │   ├── analysis/          # Pipeline, modules, scoring engine
│   │   │   ├── modules/       # 13 detection modules
│   │   │   └── scoring/       # Aggregator, interpreter, explainer
│   │   ├── components/        # UI components
│   │   │   ├── PDFViewer/     # PDF viewer with forensic overlays
│   │   │   ├── layout/        # Header, Footer, Layout
│   │   │   └── ui/            # Primitives (Button, Card, Badge)
│   │   ├── hooks/             # React hooks
│   │   ├── lib/               # Utilities (validation, caching, reports)
│   │   ├── pages/             # Route pages
│   │   ├── stores/            # Zustand state
│   │   └── styles/            # Tailwind CSS
│   └── public/
├── server/                    # Express API (optional)
│   └── src/
└── docs/
```

## Getting Started

### Prerequisites

- Node.js 18+

### Install

```bash
npm install
npm run install:all
```

### Run (development)

```bash
# Client only (full scan functionality — no server needed)
npm run dev:client

# Or run both client + server
npm run dev
```

The client starts at `http://localhost:5173`. The server (if running) starts at `http://localhost:5000`.

### Build (production)

```bash
npm run build
```

### Environment Variables (optional, server only)

| Variable | Default | Description |
|---|---|---|
| `MONGODB_URI` | `mongodb://localhost:27017/tamperscan` | MongoDB connection string |
| `PORT` | `5000` | Server port |

No env vars are needed to run the client.

## How It Works

1. **Upload** — Drag-and-drop or pick a PDF file. Client-side validation checks file type, size, and magic bytes.
2. **Capability Detection** — Device is profiled (CPU cores, memory, GPU) to determine low/medium/high tier.
3. **Analysis Pipeline** — 16-stage pipeline runs detection modules based on the selected profile.
4. **Scoring** — Module signals are aggregated into a weighted tamper score (0–100) with confidence and evidence strength.
5. **Report** — Interactive dashboard with tamper gauge, forensic overlays, and downloadable PDF/JSON reports.

## Analysis Profiles

| Profile | Modules | Use Case |
|---|---|---|
| **Quick** | Metadata, revision, fonts, text layer, vector/raster | Fast triage |
| **Standard** | Quick + OCR, image forensics, BBox, digit anomaly, layout | Balanced analysis |
| **Deep** | Standard + clone detection, noise analysis, ML detection | Full forensic scan |

## License

Private — All rights reserved.
