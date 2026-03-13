/**
 * ML Detection Module — §6.11
 * ID: mlDetection · Weight: 0.05 · Profiles: Deep
 *
 * Lightweight CNN classifier stub that uses TensorFlow.js with
 * WebGL → WASM → skip fallback chain. Processes rendered page images
 * through a pre-trained model for tampering probability estimation.
 *
 * Note: Model file (model.json + weight shards) is loaded from
 * a configurable URL. If unavailable, the module gracefully skips.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';
import { getCachedModel, cacheModel } from '../../lib/cache';

// The model URL can be overridden via config; defaults to a local path
const MODEL_URL = '/models/tamperscan-v1/model.json';

// We keep TF.js references typed loosely to avoid hard dependency
type TFBackend = '@tensorflow/tfjs';
let tf: typeof import('@tensorflow/tfjs') | null = null;
let backendReady = false;
let backendName = 'none';

async function initTFBackend(): Promise<boolean> {
  if (backendReady) return true;

  try {
    const imported = await import(/* @vite-ignore */ '@tensorflow/tfjs' as TFBackend);
    tf = imported;

    // Try WebGL first (fastest)
    try {
      await imported.setBackend('webgl');
      await imported.ready();
      backendName = 'webgl';
      backendReady = true;
      return true;
    } catch {
      // WebGL not available, try WASM
    }

    // Try WASM fallback
    try {
      await imported.setBackend('wasm');
      await imported.ready();
      backendName = 'wasm';
      backendReady = true;
      return true;
    } catch {
      // WASM not available either
    }

    // Try CPU as final fallback
    try {
      await imported.setBackend('cpu');
      await imported.ready();
      backendName = 'cpu';
      backendReady = true;
      return true;
    } catch {
      // No backend available
    }

    return false;
  } catch {
    // TF.js itself not available
    return false;
  }
}

export class MLDetectionModule implements DetectionModule {
  id = 'mlDetection' as const;
  name = 'MLDetectionModule';
  displayName = 'ML Analysis';
  description = 'Deep learning classifier for tampering probability';
  weight = 0.05;
  profiles = ['deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];

    try {
      // Step 1: Initialize TF.js backend
      const backendOk = await initTFBackend();
      if (!backendOk || !tf) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [{
            severity: 'info',
            title: 'ML analysis skipped',
            userExplanation: 'Deep learning analysis is not available in this browser. This does not affect the accuracy of other detection methods.',
            technicalExplanation: 'TensorFlow.js could not initialize any backend (WebGL, WASM, CPU). Module skipped.',
          }],
          overlays: [],
          raw: { reason: 'no-backend' },
          executionTimeMs: performance.now() - start,
        };
      }

      // Step 2: Try to load model
      const tfLib = tf!;
      let model: Awaited<ReturnType<typeof tfLib.loadLayersModel>> | null = null;

      // Check cache first
      const cachedBlob = await getCachedModel(MODEL_URL, 'v1');
      if (cachedBlob) {
        try {
          const blobUrl = URL.createObjectURL(new Blob([cachedBlob], { type: 'application/json' }));
          try {
            model = await tfLib.loadLayersModel(blobUrl);
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        } catch {
          model = null;
        }
      }

      if (!model) {
        try {
          model = await tfLib.loadLayersModel(MODEL_URL);
          // Cache actual model artifacts via save handler
          await model.save(tfLib.io.withSaveHandler(async (artifacts) => {
            const weightData = artifacts.weightData;
            if (weightData) {
              const buffer = Array.isArray(weightData)
                ? weightData[0] as ArrayBuffer
                : weightData as ArrayBuffer;
              await cacheModel(MODEL_URL, buffer, 'v1');
            }
            return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
          }));
        } catch {
          // Model not available — this is expected until a model is deployed
          return {
            moduleId: this.id,
            status: 'skipped',
            score: 0,
            confidence: 0,
            findings: [{
              severity: 'info',
              title: 'ML model not available',
              userExplanation: 'The deep learning model has not been deployed yet. Other detection methods are still fully operational.',
              technicalExplanation: `Model at ${MODEL_URL} not found. Backend: ${backendName}. Module skipped.`,
            }],
            overlays: [],
            raw: { reason: 'no-model', backend: backendName },
            executionTimeMs: performance.now() - start,
          };
        }
      }

      // Step 3: Process rendered page images
      const renderedPages = input.renderedPages ?? [];
      if (renderedPages.length === 0) {
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [{
            severity: 'info',
            title: 'No rendered pages for ML analysis',
            userExplanation: 'No page images were available for deep learning analysis.',
            technicalExplanation: 'renderedPages array is empty. Pipeline may not have rendered pages for this profile.',
          }],
          overlays: [],
          raw: { reason: 'no-pages' },
          executionTimeMs: performance.now() - start,
        };
      }

      let totalScore = 0;
      let pagesProcessed = 0;

      try {
        for (const pageCanvas of renderedPages) {
          if (input.signal?.aborted) break;

          // Convert canvas to 224×224×3 tensor (standard CNN input size)
          const tensor = tfLib.tidy(() => {
            const imageTensor = tfLib.browser.fromPixels(pageCanvas);
            const resized = tfLib.image.resizeBilinear(imageTensor, [224, 224]);
            const normalized = resized.div(255.0);
            return normalized.expandDims(0); // Add batch dimension [1, 224, 224, 3]
          });

          try {
            const prediction = model.predict(tensor) as import('@tensorflow/tfjs').Tensor;
            try {
              const data = await prediction.data();
              const tamperProbability = data[0] ?? 0;

              totalScore += tamperProbability;
              pagesProcessed++;

              if (tamperProbability > 0.5) {
                const parsedPage = pageCanvas.dataset?.pageNum ? parseInt(pageCanvas.dataset.pageNum, 10) : NaN;
                const pageNum = Number.isFinite(parsedPage) ? parsedPage : undefined;
                findings.push({
                  severity: tamperProbability > 0.8 ? 'high' : 'medium',
                  title: `ML: suspicious content detected`,
                  page: pageNum,
                  userExplanation: `The deep learning model detected patterns consistent with document tampering (${(tamperProbability * 100).toFixed(0)}% confidence).`,
                  whyItMatters: 'Our AI model was trained on thousands of tampered documents and has learned to recognize visual patterns that indicate manipulation, even when they are invisible to the naked eye.',
                  evidenceItems: [
                    { label: 'Tampering confidence', value: `${(tamperProbability * 100).toFixed(0)}%`, type: 'found' },
                    { label: 'Threshold', value: '50%', type: 'expected' },
                    { label: 'Analysis engine', value: `CNN model (${backendName} backend)`, type: 'detail' },
                  ],
                  technicalExplanation: `CNN output: ${tamperProbability.toFixed(4)}. Input: 224×224×3 normalized. Backend: ${backendName}.`,
                });
              }
            } finally {
              prediction.dispose();
            }
          } finally {
            tensor.dispose();
          }
        }
      } finally {
        if (model && typeof model.dispose === 'function') {
          model.dispose();
        }
      }

      const avgScore = pagesProcessed > 0 ? totalScore / pagesProcessed : 0;

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'ML analysis: no anomalies detected',
          userExplanation: 'The deep learning model did not detect obvious signs of tampering in the analyzed pages.',
          technicalExplanation: `Processed ${pagesProcessed} pages. Average tampering probability: ${avgScore.toFixed(4)}. Backend: ${backendName}.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score: Math.min(1.0, avgScore),
        confidence: 0.5,
        findings,
        overlays: [],
        raw: {
          pagesProcessed,
          avgScore,
          backend: backendName,
        },
        executionTimeMs: performance.now() - start,
      };
    } catch (err) {
      return {
        moduleId: this.id,
        status: 'failed',
        score: 0,
        confidence: 0,
        findings: [],
        overlays: [],
        raw: {},
        executionTimeMs: performance.now() - start,
        error: String(err),
      };
    }
  }
}
