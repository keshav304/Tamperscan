/**
 * Revision Detection Module — §6.2
 * ID: revision · Weight: 0.12 · Profiles: Quick, Standard, Deep
 *
 * Scans raw PDF bytes for multiple %%EOF markers, startxref entries,
 * and incremental update sections.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';

export class RevisionDetectionModule implements DetectionModule {
  id = 'revision' as const;
  name = 'RevisionDetectionModule';
  displayName = 'Edit History';
  description = 'Detects multiple revisions and incremental saves';
  weight = 0.12;
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    let score = 0;

    try {
      const bytes = new Uint8Array(input.rawBytes);
      const text = new TextDecoder('latin1').decode(bytes);

      // Count %%EOF markers
      const eofMarkers = countOccurrences(text, '%%EOF');

      // Count startxref entries
      const startxrefCount = countOccurrences(text, 'startxref');

      // Count xref table entries
      const xrefCount = countOccurrences(text, 'xref');

      // Check for incremental updates (multiple %%EOF markers)
      if (eofMarkers > 1) {
        const revisionCount = eofMarkers;

        score += Math.min(0.5, revisionCount * 0.1);
        findings.push({
          severity: revisionCount > 3 ? 'medium' : 'low',
          title: `${revisionCount} document revisions detected`,
          userExplanation:
            revisionCount > 3
              ? `This document was saved or modified ${revisionCount} times. An unusually high number of edits may warrant closer inspection.`
              : `This document was saved or modified ${revisionCount} times. That does not always mean tampering, but it indicates the document has been edited after it was first created.`,
          whyItMatters: 'Each save/edit leaves a revision marker inside the PDF. Multiple revisions mean the document was opened and changed multiple times after it was originally created.',
          evidenceItems: [
            { label: 'Revisions found', value: `${revisionCount}`, type: 'found' },
            { label: 'Normal for original', value: '1 revision', type: 'expected' },
            { label: 'EOF markers', value: `${eofMarkers}`, type: 'detail' },
            { label: 'Cross-ref tables', value: `${xrefCount}`, type: 'detail' },
          ],
          technicalExplanation: `${eofMarkers} %%EOF markers detected. ${startxrefCount} startxref entries. ${xrefCount} xref sections. Indicating ${revisionCount} incremental update(s).`,
        });
      }

      // Check for cross-reference table rebuilds
      if (xrefCount > 1 && eofMarkers <= 1) {
        score += 0.15;
        findings.push({
          severity: 'medium',
          title: 'Cross-reference table rebuilt',
          userExplanation:
            'The internal structure of this document was rebuilt, which can happen when documents are edited with certain tools.',
          whyItMatters: 'Rebuilding the internal structure can be a way to clean up traces of previous edits, sometimes used to hide modification history.',
          evidenceItems: [
            { label: 'Xref tables found', value: `${xrefCount}`, type: 'found' },
            { label: 'Normal count', value: '1', type: 'expected' },
          ],
          technicalExplanation: `Cross-reference table rebuilt ${xrefCount} times. This indicates structural modifications to the PDF object graph.`,
        });
      }

      // Check for object stream modifications (look for /ObjStm markers in later revisions)
      const objStmCount = countOccurrences(text, '/ObjStm');
      if (objStmCount > 1 && eofMarkers > 1) {
        score += 0.05;
        findings.push({
          severity: 'low',
          title: 'Multiple object streams detected',
          userExplanation:
            'Multiple object streams detected — may be normal in modern PDFs; not definitive evidence of revision-based tampering.',
          evidenceItems: [
            { label: 'Object streams', value: `${objStmCount}`, type: 'detail' },
            { label: 'Across revisions', value: `${eofMarkers}`, type: 'detail' },
          ],
          technicalExplanation: `${objStmCount} object stream references found across ${eofMarkers} revisions. Multiple object streams are common in modern PDF generators and do not necessarily indicate tampering.`,
        });
      }

      // Clamp score
      score = Math.min(1.0, score);

      if (findings.length === 0) {
        const eofMessage = eofMarkers === 0
          ? 'no %%EOF marker found (malformed PDF)'
          : eofMarkers === 1
            ? '1 %%EOF marker found'
            : `${eofMarkers} %%EOF markers found`;
        findings.push({
          severity: 'info',
          title: 'Single revision detected',
          userExplanation:
            'This document appears to have been saved only once, with no additional modifications.',
          technicalExplanation:
            `${eofMessage}. No incremental updates detected. Single cross-reference table.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: eofMarkers > 1 ? 0.8 : 0.6,
        findings,
        overlays: [],
        raw: { eofMarkers, startxrefCount, xrefCount, objStmCount },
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

function countOccurrences(text: string, search: string): number {
  let count = 0;
  let pos = 0;
  while ((pos = text.indexOf(search, pos)) !== -1) {
    count++;
    pos += search.length;
  }
  return count;
}
