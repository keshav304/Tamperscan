import type { AnalysisProfile, ModuleId } from './types';

interface ProfileConfig {
  id: AnalysisProfile;
  label: string;
  description: string;
  modules: ModuleId[];
  targetDurationLabel: string;
}

export const profileConfigs: Record<AnalysisProfile, ProfileConfig> = {
  quick: {
    id: 'quick',
    label: 'Quick Scan',
    description: 'Structure & metadata only',
    modules: ['metadata', 'revision', 'fonts', 'layout', 'vectorRaster', 'textlayer'],
    targetDurationLabel: '~2–5 seconds',
  },
  standard: {
    id: 'standard',
    label: 'Standard Scan',
    description: 'Balanced analysis covering most fraud patterns',
    modules: [
      'metadata', 'revision', 'fonts', 'layout', 'vectorRaster', 'textlayer',
      'ocr', 'imageForensics', 'bboxConsistency', 'digitAnomaly',
    ],
    targetDurationLabel: '~10–30 seconds',
  },
  deep: {
    id: 'deep',
    label: 'Deep Scan',
    description: 'Maximum thoroughness. All modules enabled.',
    modules: [
      'metadata', 'revision', 'fonts', 'layout', 'vectorRaster', 'textlayer',
      'ocr', 'imageForensics', 'bboxConsistency', 'digitAnomaly',
      'cloneDetection', 'noiseAnalysis', 'mlDetection',
    ],
    targetDurationLabel: '~30–90 seconds',
  },
};
