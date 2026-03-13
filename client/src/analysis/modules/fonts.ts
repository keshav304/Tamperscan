/**
 * Font Anomaly Detection Module — §6.3
 * ID: fonts · Weight: 0.08 · Profiles: Quick, Standard, Deep
 *
 * Checks: Mixed font families, non-embedded fonts, unusual font names,
 * font subset naming patterns.
 */
import type {
  DetectionModule,
  ModuleInput,
  ModuleResult,
  Finding,
} from '../types';
import type { PDFDocumentProxy } from 'pdfjs-dist';

interface FontInfo {
  name: string;
  type: string;
  isEmbedded: boolean;
  page: number;
}

export class FontAnomalyModule implements DetectionModule {
  id = 'fonts' as const;
  name = 'FontAnomalyModule';
  displayName = 'Font Consistency';
  description = 'Checks for font anomalies and inconsistencies';
  weight = 0.08;
  profiles = ['quick' as const, 'standard' as const, 'deep' as const];

  async analyze(input: ModuleInput): Promise<ModuleResult> {
    const start = performance.now();
    const findings: Finding[] = [];
    let score = 0;

    try {
      const pdfDoc = input.pdfDocument as PDFDocumentProxy;
      const allFonts: FontInfo[] = [];
      const fontsByPage = new Map<number, FontInfo[]>();

      // Extract fonts from each page via operator list
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const opList = await page.getOperatorList();
        const pageFonts: FontInfo[] = [];

        // We look at fnArray for font-related operators
        // Getting common fonts from the page
        const commonObjs = page.commonObjs;
        const fontNames = new Set<string>();

        for (let j = 0; j < opList.fnArray.length; j++) {
          // OPS.setFont = 1 in pdf.js
          if (opList.fnArray[j] === 1) {
            const fontId = opList.argsArray[j]?.[0];
            if (fontId && typeof fontId === 'string') {
              fontNames.add(fontId);
            }
          }
        }

        for (const fontId of fontNames) {
          try {
            const fontObj = commonObjs.get(fontId) as Record<string, unknown> | undefined;
            if (fontObj) {
              const fontInfo: FontInfo = {
                name: String(fontObj.name ?? fontId),
                type: String(fontObj.type ?? 'Unknown'),
                isEmbedded: !fontObj.missingFile,
                page: i,
              };
              pageFonts.push(fontInfo);
              allFonts.push(fontInfo);
            }
          } catch {
            // Font object not accessible
          }
        }

        fontsByPage.set(i, pageFonts);
      }

      // Analysis: check for anomalies

      // Check 1: Mixed font families in body text
      const fontFamilies = new Set(allFonts.map((f) => extractFontFamily(f.name)));
      if (fontFamilies.size > 4) {
        score += 0.25;
        findings.push({
          severity: 'medium',
          title: 'Multiple font families detected',
          userExplanation: `This document uses ${fontFamilies.size} different font families. Using many different fonts can indicate that text was added from different sources.`,
          whyItMatters: 'Most legitimate documents use 1–3 fonts. When you see many different fonts, it often means text was copied in from another document or added with a different tool.',
          evidenceItems: [
            { label: 'Font count', value: `${fontFamilies.size} different families`, type: 'warning' },
            { label: 'Fonts found', value: [...fontFamilies].join(', '), type: 'found' },
            { label: 'Normal range', value: '1–3 font families', type: 'expected' },
          ],
          technicalExplanation: `${fontFamilies.size} distinct font families: ${[...fontFamilies].join(', ')}. Documents typically use 1-3 font families.`,
        });
      }

      // Check 2: Non-embedded fonts
      const nonEmbedded = allFonts.filter((f) => !f.isEmbedded);
      if (nonEmbedded.length > 0) {
        score += 0.1;
        const fontNames = [...new Set(nonEmbedded.map((f) => f.name))];
        findings.push({
          severity: 'low',
          title: 'Non-embedded fonts detected',
          userExplanation:
            'Some fonts in this document are not embedded. This means the document may look different on other computers.',
          whyItMatters: 'When editing a PDF, newly added text sometimes uses fonts that aren\'t embedded into the file. This can be a sign of post-creation modifications.',
          evidenceItems: [
            { label: 'Non-embedded fonts', value: fontNames.join(', '), type: 'found' },
            { label: 'Occurrences', value: `${nonEmbedded.length} usage(s)`, type: 'detail' },
          ],
          technicalExplanation: `${nonEmbedded.length} non-embedded font usage(s): ${fontNames.join(', ')}. These fonts rely on system availability.`,
        });
      }

      // Check 3: Unusual font names (auto-generated or obfuscated)
      const unusualFonts = allFonts.filter((f) => isUnusualFontName(f.name));
      if (unusualFonts.length > 0) {
        score += 0.2;
        const names = [...new Set(unusualFonts.map((f) => f.name))];
        findings.push({
          severity: 'medium',
          title: 'Unusual font names detected',
          userExplanation:
            'Some fonts in this document have unusual or auto-generated names. This can happen when documents are modified with certain tools.',
          whyItMatters: 'Auto-generated font names (random letters and numbers) often appear when text is modified with editing tools — the original font gets replaced with a new, system-generated one.',
          evidenceItems: [
            { label: 'Unusual fonts', value: names.join(', '), type: 'found' },
            { label: 'Why suspicious', value: 'Names appear auto-generated or obfuscated', type: 'warning' },
          ],
          technicalExplanation: `Unusual font name patterns detected: ${names.join(', ')}. These may be auto-generated subsets or obfuscated font names.`,
        });
      }

      // Check 4: Font subset naming patterns (e.g., ABCDEF+FontName)
      const subsetFonts = allFonts.filter((f) => /^[A-Z]{6}\+/.test(f.name));
      if (subsetFonts.length > 0) {
        // Subsets are normal; only flag if inconsistent usage
        const subsetPages = new Set(subsetFonts.map((f) => f.page));
        const totalPages = pdfDoc.numPages;
        if (subsetPages.size < totalPages * 0.5 && subsetPages.size > 0) {
          score += 0.15;
          findings.push({
            severity: 'low',
            title: 'Font subset inconsistency',
            userExplanation:
              'Some pages use font subsets while others don\'t. This can indicate that pages were created or modified independently.',
            whyItMatters: 'In a single document, all pages usually use fonts the same way. When only some pages use subsets, it suggests those pages come from a different source or were edited separately.',
            evidenceItems: [
              { label: 'Pages with subsets', value: `${subsetPages.size} of ${totalPages} pages`, type: 'comparison' },
              { label: 'Subset fonts', value: [...new Set(subsetFonts.map((f) => f.name))].join(', '), type: 'found' },
              { label: 'Subset pages', value: [...subsetPages].join(', '), type: 'detail' },
            ],
            technicalExplanation: `Font subsets found on ${subsetPages.size} of ${totalPages} pages. Subset fonts: ${[...new Set(subsetFonts.map((f) => f.name))].join(', ')}.`,
          });
        }
      }

      score = Math.min(1.0, score);

      if (findings.length === 0) {
        findings.push({
          severity: 'info',
          title: 'Fonts appear consistent',
          userExplanation:
            'No significant font anomalies were detected in this document.',
          technicalExplanation: `${allFonts.length} font usage(s) found across ${pdfDoc.numPages} pages. ${fontFamilies.size} font families. All appear consistent.`,
        });
      }

      return {
        moduleId: this.id,
        status: 'success',
        score,
        confidence: allFonts.length > 0 ? 0.7 : 0.3,
        findings,
        overlays: [],
        raw: {
          totalFonts: allFonts.length,
          fontFamilies: [...fontFamilies],
          nonEmbeddedCount: nonEmbedded.length,
          fonts: allFonts.map((f) => ({
            name: f.name,
            type: f.type,
            isEmbedded: f.isEmbedded,
            page: f.page,
          })),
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

function extractFontFamily(fontName: string): string {
  // Remove subset prefix (e.g., ABCDEF+)
  let name = fontName.replace(/^[A-Z]{6}\+/, '');
  // Remove style suffixes
  name = name.replace(/[-,](Bold|Italic|Light|Regular|Medium|Semibold|BoldItalic|Oblique)$/i, '');
  return name;
}

function isUnusualFontName(name: string): boolean {
  // Font names with many numbers or very short generated names
  const stripped = name.replace(/^[A-Z]{6}\+/, '');
  if (/^\d+$/.test(stripped)) return true;
  if (/^[A-Z]\d+$/.test(stripped)) return true;
  if (stripped.length <= 2 && !/^[A-Z]{2}$/.test(stripped)) return true;
  // Names that look auto-generated
  if (/^[a-f0-9]{8,}$/i.test(stripped)) return true;
  return false;
}
