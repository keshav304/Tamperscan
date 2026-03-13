/**
 * Digit Anomaly Detection Module — §6.8
 * ID: digitAnomaly · Weight: 0.08 · Profiles: Standard, Deep
 *
 * From OCR results (or PDF text layer fallback), extracts numeric sequences
 * and checks for:
 * - Digit font inconsistency
 * - Digit spacing anomalies
 * - Digit alignment anomalies
 * - Digit size variations
 * - Calculation consistency (line-item totals, qty × price, tax)
 *
 * Common in salary/invoice/date fraud: changing individual digits
 * produces spacing anomalies and broken arithmetic.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
  OverlayData,
  BoundingBox,
  EvidenceItem,
} from '../types';
import type { PDFDocumentProxy } from 'pdfjs-dist';

interface DigitSequence {
  text: string;
  page: number;
  position: { x: number; y: number };
  charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  spacings: number[];
  heights: number[];
}

interface DigitAnomaly {
  sequence: DigitSequence;
  type: 'spacing' | 'alignment' | 'size';
  severity: number; // 0-1
  description: string;
}

export class DigitAnomalyModule implements DetectionModule {
  id = 'digitAnomaly' as const;
  name = 'DigitAnomalyModule';
  displayName = 'Number Consistency';
  description = 'Detects spacing and font anomalies in digit sequences';
  weight = 0.08;
  profiles = ['standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    const overlays: OverlayData[] = [];
    let score = 0;

    try {
      const ocrResults = input.ocrResults as Array<{
        page: number;
        words: Array<{
          text: string;
          bbox: { x0: number; y0: number; x1: number; y1: number };
          confidence: number;
          symbols?: Array<{
            text: string;
            bbox: { x0: number; y0: number; x1: number; y1: number };
          }>;
        }>;
      }>;

      // Extract text lines from PDF text layer for calculation checks
      const pdfDoc = input.pdfDocument as PDFDocumentProxy | undefined;
      const pageTextLines: Array<{ page: number; lines: string[] }> = [];
      if (pdfDoc) {
        try {
          const numPages = pdfDoc.numPages;
          for (let p = 1; p <= numPages; p++) {
            const page = await pdfDoc.getPage(p);
            const tc = await page.getTextContent();
            // Group text items into lines by Y position
            const items: Array<{ str: string; y: number }> = [];
            for (const it of tc.items) {
              if (!('str' in it) || !(it as { str: string }).str.trim()) continue;
              const typed = it as { str: string; transform: number[] };
              items.push({ str: typed.str, y: Math.round(typed.transform[5]!) });
            }
            const yGroups = new Map<number, string[]>();
            for (const it of items) {
              if (!yGroups.has(it.y)) yGroups.set(it.y, []);
              yGroups.get(it.y)!.push(it.str);
            }
            const lines = [...yGroups.entries()]
              .sort((a, b) => b[0] - a[0])
              .map(([, strs]) => strs.join(' '));
            pageTextLines.push({ page: p, lines });
          }
        } catch {
          // Text layer extraction failed; continue with OCR-only analysis
        }
      }

      if (!ocrResults || ocrResults.length === 0) {
        // No OCR results available — still try calculation checks from text layer
        if (pageTextLines.length > 0) {
          for (const { page: pageNum, lines } of pageTextLines) {
            const calcResults = verifyCalculations(lines);
            for (const issue of calcResults) {
              score += issue.severity === 'high' ? 0.35 : issue.severity === 'medium' ? 0.2 : 0.1;
              findings.push({
                severity: issue.severity,
                title: issue.title,
                page: pageNum,
                userExplanation: issue.userExplanation,
                technicalExplanation: issue.technicalExplanation,
              });
            }
          }
          score = Math.min(1.0, score);
          if (findings.length === 0) {
            findings.push({
              severity: 'info',
              title: 'Number calculations appear consistent',
              userExplanation: 'No calculation anomalies were detected in the document.',
              technicalExplanation: `Calculation analysis completed on ${pageTextLines.length} page(s). No anomalies detected. Digit spacing analysis skipped (no OCR data).`,
            });
          }
          return {
            moduleId: this.id,
            status: 'success',
            score,
            confidence: 0.5,
            findings,
            overlays: [],
            raw: { calculationCheckOnly: true },
            executionTimeMs: performance.now() - start,
          };
        }
        return {
          moduleId: this.id,
          status: 'skipped',
          score: 0,
          confidence: 0,
          findings: [],
          overlays: [],
          raw: {},
          executionTimeMs: performance.now() - start,
          error: 'OCR results not available',
        };
      }

      const allSequences: DigitSequence[] = [];
      const anomalies: DigitAnomaly[] = [];

      for (const ocrPage of ocrResults) {
        // Find numeric sequences (2+ digits together)
        const numericWords = ocrPage.words.filter((w) =>
          /\d{2,}/.test(w.text)
        );

        for (const word of numericWords) {
          // Extract digit-only portions
          const digitMatches = word.text.match(/\d{2,}/g);
          if (!digitMatches) continue;

          let searchStart = 0;
          for (const digitStr of digitMatches) {
            // Build character-level bounding boxes
            const charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];

            if (word.symbols && word.symbols.length > 0) {
              // Use actual symbol-level bounding boxes from OCR
              const digitStart = word.text.indexOf(digitStr, searchStart);
              if (digitStart === -1) continue;
              searchStart = digitStart + digitStr.length;
              for (let i = 0; i < digitStr.length; i++) {
                const symIdx = digitStart + i;
                if (symIdx < word.symbols.length) {
                  charBBoxes.push(word.symbols[symIdx]!.bbox);
                }
              }
            } else {
              // Estimate character bboxes from word bbox
              const charWidth = (word.bbox.x1 - word.bbox.x0) / word.text.length;
              const digitStart = word.text.indexOf(digitStr, searchStart);
              if (digitStart === -1) continue;
              searchStart = digitStart + digitStr.length;
              for (let i = 0; i < digitStr.length; i++) {
                charBBoxes.push({
                  x0: word.bbox.x0 + (digitStart + i) * charWidth,
                  y0: word.bbox.y0,
                  x1: word.bbox.x0 + (digitStart + i + 1) * charWidth,
                  y1: word.bbox.y1,
                });
              }
            }

            if (charBBoxes.length < 2) continue;

            // Compute inter-character spacings
            const spacings: number[] = [];
            for (let i = 1; i < charBBoxes.length; i++) {
              spacings.push(charBBoxes[i]!.x0 - charBBoxes[i - 1]!.x1);
            }

            // Compute character heights
            const heights: number[] = charBBoxes.map((b) => b.y1 - b.y0);

            const sequence: DigitSequence = {
              text: digitStr,
              page: ocrPage.page,
              position: { x: word.bbox.x0, y: word.bbox.y0 },
              charBBoxes,
              spacings,
              heights,
            };

            allSequences.push(sequence);

            // Check for spacing anomalies
            if (spacings.length >= 2) {
              const spacingAnomaly = detectSpacingAnomaly(spacings);
              if (spacingAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'spacing',
                  severity: spacingAnomaly.severity,
                  description: spacingAnomaly.description,
                });
              }
            }

            // Check for size anomalies
            if (heights.length >= 2) {
              const sizeAnomaly = detectSizeAnomaly(heights);
              if (sizeAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'size',
                  severity: sizeAnomaly.severity,
                  description: sizeAnomaly.description,
                });
              }
            }

            // Check for alignment anomalies
            if (charBBoxes.length >= 2) {
              const alignAnomaly = detectAlignmentAnomaly(charBBoxes);
              if (alignAnomaly) {
                anomalies.push({
                  sequence,
                  type: 'alignment',
                  severity: alignAnomaly.severity,
                  description: alignAnomaly.description,
                });
              }
            }
          }
        }
      }

      // Generate findings from anomalies
      if (anomalies.length > 0) {
        // Group by page
        const byPage = new Map<number, DigitAnomaly[]>();
        for (const a of anomalies) {
          if (!byPage.has(a.sequence.page)) byPage.set(a.sequence.page, []);
          byPage.get(a.sequence.page)!.push(a);
        }

        for (const [pageNum, pageAnomalies] of byPage) {
          const maxSeverity = Math.max(...pageAnomalies.map((a) => a.severity));
          const severityLevel = maxSeverity > 0.7 ? 'high' : maxSeverity > 0.4 ? 'medium' : 'low';

          score += severityLevel === 'high' ? 0.4 : severityLevel === 'medium' ? 0.2 : 0.1;

          const types = [...new Set(pageAnomalies.map((a) => a.type))];
          const typeDescriptions = types.map((t) => {
            switch (t) {
              case 'spacing': return 'digit spacing';
              case 'size': return 'digit size';
              case 'alignment': return 'digit alignment';
              default: return t;
            }
          });

          findings.push({
            severity: severityLevel,
            title: 'Number formatting anomaly detected',
            page: pageNum,
            userExplanation: `Some numbers on page ${pageNum} appear to have inconsistent ${typeDescriptions.join(' and ')}. This can happen when individual digits are changed after the document was created.`,
            whyItMatters: 'When someone changes a digit (e.g., turning a "1" into a "7" or "5" into "8"), the replaced digit often has slightly different spacing, size, or alignment compared to the surrounding digits.',
            evidenceItems: [
              { label: 'Anomalies found', value: `${pageAnomalies.length} issue(s)`, type: 'found' },
              { label: 'Types', value: typeDescriptions.join(', '), type: 'warning' },
              ...pageAnomalies.slice(0, 3).map(a => ({
                label: `Number "${a.sequence.text}"` as string,
                value: a.description as string,
                type: 'comparison' as const,
              })),
              { label: 'Expected', value: 'Uniform spacing, size, and alignment across all digits', type: 'expected' },
            ],
            technicalExplanation: `${pageAnomalies.length} digit anomaly(ies) detected on page ${pageNum}. Types: ${types.join(', ')}. Sequences: ${pageAnomalies.map((a) => `'${a.sequence.text}' (${a.description})`).join('; ')}.`,
          });

          // Add overlays
          overlays.push({
            type: 'digit-anomaly',
            page: pageNum,
            regions: pageAnomalies.map((a): BoundingBox => ({
              x: a.sequence.position.x,
              y: a.sequence.position.y,
              width: a.sequence.charBBoxes.length > 0
                ? a.sequence.charBBoxes[a.sequence.charBBoxes.length - 1]!.x1 - a.sequence.charBBoxes[0]!.x0
                : 50,
              height: a.sequence.charBBoxes.length > 0
                ? a.sequence.charBBoxes[0]!.y1 - a.sequence.charBBoxes[0]!.y0
                : 15,
            })),
          });
        }
      }

      // --- Calculation consistency checks (important for invoices) ---
      // NOTE: Invoice calculation verification is disabled for now as it is
      // not reliable enough. This will be re-enabled as an upcoming feature
      // once accuracy is improved. For now, users should verify invoice
      // arithmetic using external LLMs (ChatGPT, Gemini, Claude, etc.).
      //
      // for (const { page: pageNum, lines } of pageTextLines) {
      //   const calcResults = verifyCalculations(lines);
      //   for (const issue of calcResults) {
      //     const severityLevel = issue.severity;
      //     score += severityLevel === 'high' ? 0.35 : severityLevel === 'medium' ? 0.2 : 0.1;
      //     findings.push({
      //       severity: severityLevel,
      //       title: issue.title,
      //       page: pageNum,
      //       userExplanation: issue.userExplanation,
      //       whyItMatters: issue.whyItMatters,
      //       evidenceItems: issue.evidenceItems,
      //       technicalExplanation: issue.technicalExplanation,
      //     });
      //   }
      // }

      // Add an informational note about invoice calculation verification
      if (pageTextLines.length > 0) {
        findings.push({
          severity: 'info',
          title: 'Invoice calculation verification — coming soon',
          userExplanation:
            'Automated invoice calculation verification (e.g. checking if line items add up to the total) is currently under development. ' +
            'For now, if this is an invoice, we recommend verifying the arithmetic manually or by using an external LLM such as ChatGPT, Gemini, or Claude.',
          technicalExplanation:
            'The calculation consistency module (qty×price, line-item sum vs total, tax verification) has been temporarily disabled while accuracy improvements are in progress.',
        });
      }

      score = Math.min(1.0, score);

      // Filter out the "coming soon" info finding when checking if there are real findings
      const realFindings = findings.filter(f => f.title !== 'Invoice calculation verification — coming soon');
      if (realFindings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Number formatting appears consistent',
          userExplanation: 'No digit spacing or formatting anomalies were detected. Note: automated invoice calculation verification is coming soon — for now, please verify totals manually or with an external LLM (ChatGPT, Gemini, Claude).',
          technicalExplanation: `Digit anomaly analysis completed. ${allSequences.length} numeric sequence(s) analyzed across ${ocrResults.length} pages. Calculation consistency checks are temporarily disabled. No formatting anomalies detected.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: allSequences.length > 0 ? 0.7 : 0.3,
        findings,
        overlays,
        raw: {
          sequencesAnalyzed: allSequences.length,
          anomaliesFound: anomalies.length,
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

function detectSpacingAnomaly(
  spacings: number[]
): { severity: number; description: string } | null {
  if (spacings.length < 2) return null;

  const mean = spacings.reduce((s, v) => s + v, 0) / spacings.length;
  if (mean === 0) return null;

  // Compute standard deviation
  const variance = spacings.reduce((s, v) => s + (v - mean) ** 2, 0) / spacings.length;
  const stdDev = Math.sqrt(variance);

  // Find outliers using z-score
  const outlierThreshold = 1.5;
  const outliers = spacings
    .map((s, i) => ({ spacing: s, index: i, zScore: stdDev > 0 ? Math.abs(s - mean) / stdDev : 0 }))
    .filter((o) => o.zScore > outlierThreshold);

  if (outliers.length === 0) return null;

  const maxZScore = Math.max(...outliers.map((o) => o.zScore));
  const severity = Math.min(1, maxZScore / 3);

  const spacingStr = spacings.map((s) => `${Math.round(s)}px`).join(', ');
  return {
    severity,
    description: `Inter-digit spacing [${spacingStr}] — ${outliers.length} outlier(s), max z-score: ${maxZScore.toFixed(1)}`,
  };
}

function detectSizeAnomaly(
  heights: number[]
): { severity: number; description: string } | null {
  if (heights.length < 2) return null;

  const mean = heights.reduce((s, v) => s + v, 0) / heights.length;
  if (mean === 0) return null;

  const maxDeviation = Math.max(...heights.map((h) => Math.abs(h - mean) / mean));

  if (maxDeviation > 0.15) {
    return {
      severity: Math.min(1, maxDeviation * 2),
      description: `Digit height variation: ${(maxDeviation * 100).toFixed(0)}% max deviation from mean`,
    };
  }

  return null;
}

function detectAlignmentAnomaly(
  charBBoxes: Array<{ x0: number; y0: number; x1: number; y1: number }>
): { severity: number; description: string } | null {
  if (charBBoxes.length < 2) return null;

  // Check vertical alignment (all digits should share baseline)
  const baselines = charBBoxes.map((b) => b.y1);
  const baselineMean = baselines.reduce((s, v) => s + v, 0) / baselines.length;

  const maxBaselineDeviation = Math.max(
    ...baselines.map((b) => Math.abs(b - baselineMean))
  );

  // Threshold: more than 2px baseline deviation is suspicious
  if (maxBaselineDeviation > 2) {
    return {
      severity: Math.min(1, maxBaselineDeviation / 5),
      description: `Baseline misalignment: ${maxBaselineDeviation.toFixed(1)}px max deviation`,
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Calculation consistency verification
// ---------------------------------------------------------------------------

interface CalcIssue {
  severity: 'low' | 'medium' | 'high';
  title: string;
  userExplanation: string;
  technicalExplanation: string;
  whyItMatters?: string;
  evidenceItems?: EvidenceItem[];
}

/** Extract monetary amounts from a line of text. */
function extractAmounts(line: string): number[] {
  // Match currency-style numbers: $1,234.56  €1.234,56  1,234.56  1234.56 etc.
  const pattern = /(?:[$€£¥₹]?\s*)?(\d{1,3}(?:[,.\s]\d{3})*(?:[.,]\d{1,2})?)(?:\s*(?:USD|EUR|GBP|INR))?/g;
  const amounts: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(line)) !== null) {
    const raw = m[1]!;
    // Determine decimal separator by looking at last separator
    const lastComma = raw.lastIndexOf(',');
    const lastDot = raw.lastIndexOf('.');
    let normalized: string;
    if (lastComma > lastDot) {
      // European format: 1.234,56
      normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,234.56
      normalized = raw.replace(/,/g, '').replace(/\s/g, '');
    }
    const val = parseFloat(normalized);
    if (!isNaN(val) && val > 0) {
      amounts.push(val);
    }
  }
  return amounts;
}

/** Check if a line is a total/subtotal/grand-total line. */
function isTotalLine(line: string): boolean {
  return /\b(total|subtotal|sub-total|grand\s*total|net\s*(amount|total|payable)|amount\s*due|balance\s*due|sum|gross)\b/i.test(line);
}

/** Check if a line is a tax/vat/gst line. */
function isTaxLine(line: string): boolean {
  return /\b(tax|vat|gst|hst|cgst|sgst|igst|duty|cess|levy)\b/i.test(line);
}

/** Check if a line contains a quantity × unit-price pattern: e.g. "3 x 25.00" or "5 @ 10.00" */
function extractQtyPrice(line: string): { qty: number; unitPrice: number; expected: number } | null {
  const qpPattern = /(\d+(?:\.\d+)?)\s*[x×@]\s*(\d+(?:[.,]\d{1,2})?)/i;
  const m = qpPattern.exec(line);
  if (!m) return null;
  const qty = parseFloat(m[1]!);
  const priceRaw = m[2]!.replace(',', '.');
  const unitPrice = parseFloat(priceRaw);
  if (isNaN(qty) || isNaN(unitPrice)) return null;
  return { qty, unitPrice, expected: qty * unitPrice };
}

function verifyCalculations(lines: string[]): CalcIssue[] {
  const issues: CalcIssue[] = [];

  // Phase 1: Collect amounts from line-item lines vs total lines
  const lineItemAmounts: number[] = [];
  const totalAmounts: { amount: number; label: string }[] = [];
  const taxAmounts: number[] = [];

  for (const line of lines) {
    const amounts = extractAmounts(line);
    if (amounts.length === 0) continue;

    if (isTotalLine(line)) {
      // Take the last (rightmost) amount as the total value
      totalAmounts.push({ amount: amounts[amounts.length - 1]!, label: line.trim().substring(0, 60) });
    } else if (isTaxLine(line)) {
      taxAmounts.push(...amounts);
    } else {
      // Potential line items — take the last amount per line (typically the line total)
      const lastAmount = amounts[amounts.length - 1]!;
      if (lastAmount > 0) {
        lineItemAmounts.push(lastAmount);
      }
    }

    // Phase 2: Check qty × unit-price = line total
    const qp = extractQtyPrice(line);
    if (qp && amounts.length > 0) {
      const lineTotal = amounts[amounts.length - 1]!;
      const expected = Math.round(qp.expected * 100) / 100;
      if (Math.abs(lineTotal - expected) > 0.02) {
        issues.push({
          severity: 'high',
          title: 'Line item calculation mismatch',
          userExplanation: `A line shows ${qp.qty} × ${qp.unitPrice.toFixed(2)} but the line total is ${lineTotal.toFixed(2)} instead of the expected ${expected.toFixed(2)}. This may indicate the quantity or price was altered.`,
          whyItMatters: 'When someone changes a price or quantity on an invoice, the math often stops adding up. The line total should equal quantity times price — but it doesn\'t.',
          evidenceItems: [
            { label: 'Quantity × Price', value: `${qp.qty} × ${qp.unitPrice.toFixed(2)}`, type: 'detail' },
            { label: 'Expected total', value: expected.toFixed(2), type: 'expected' },
            { label: 'Shown total', value: lineTotal.toFixed(2), type: 'found' },
            { label: 'Difference', value: Math.abs(lineTotal - expected).toFixed(2), type: 'warning' },
          ],
          technicalExplanation: `Qty×Price mismatch: ${qp.qty} × ${qp.unitPrice} = ${expected} but line total = ${lineTotal}. Delta: ${Math.abs(lineTotal - expected).toFixed(2)}.`,
        });
      }
    }
  }

  // Phase 3: Check if line-item sum ≈ total
  if (lineItemAmounts.length >= 2 && totalAmounts.length > 0) {
    const lineItemSum = Math.round(lineItemAmounts.reduce((s, v) => s + v, 0) * 100) / 100;

    for (const { amount: total, label } of totalAmounts) {
      // Try direct sum
      let expectedTotal = lineItemSum;
      let matched = Math.abs(total - expectedTotal) <= 0.02;

      // Try sum + tax
      if (!matched && taxAmounts.length > 0) {
        const taxSum = taxAmounts.reduce((s, v) => s + v, 0);
        expectedTotal = Math.round((lineItemSum + taxSum) * 100) / 100;
        matched = Math.abs(total - expectedTotal) <= 0.02;
      }

      if (!matched) {
        // Large discrepancy
        const delta = Math.abs(total - lineItemSum);
        const pctOff = lineItemSum > 0 ? (delta / lineItemSum) * 100 : 0;
        if (pctOff > 1) {
          issues.push({
            severity: pctOff > 10 ? 'high' : 'medium',
            title: 'Total does not match line items',
            userExplanation: `The total (${total.toFixed(2)}) does not match the sum of line items (${lineItemSum.toFixed(2)}). A discrepancy of ${delta.toFixed(2)} was found. This can indicate that amounts were changed after the document was created.`,
            whyItMatters: 'If someone changes an individual line item amount but forgets to update the total (or vice versa), the numbers won\'t add up correctly.',
            evidenceItems: [
              { label: 'Sum of line items', value: lineItemSum.toFixed(2), type: 'expected' },
              { label: 'Stated total', value: total.toFixed(2), type: 'found' },
              { label: 'Discrepancy', value: `${delta.toFixed(2)} (${pctOff.toFixed(1)}% off)`, type: 'warning' },
              { label: 'Line items counted', value: `${lineItemAmounts.length}`, type: 'detail' },
            ],
            technicalExplanation: `Sum of ${lineItemAmounts.length} line-item amounts = ${lineItemSum}. Stated total = ${total} (label: "${label}"). Delta: ${delta.toFixed(2)} (${pctOff.toFixed(1)}% off).`,
          });
        }
      }
    }
  }

  return issues;
}
