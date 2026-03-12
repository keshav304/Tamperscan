import type { ModuleId } from '../analysis/types';

interface ModuleLabel {
  displayName: string;
  icon: string; // Material Symbols icon name
  description: string;
}

export const moduleLabels: Record<ModuleId, ModuleLabel> = {
  metadata: {
    displayName: 'Document Info Check',
    icon: 'description',
    description: 'Checks PDF metadata fields for inconsistencies',
  },
  revision: {
    displayName: 'Edit History',
    icon: 'history',
    description: 'Detects multiple revisions and incremental saves',
  },
  fonts: {
    displayName: 'Font Consistency',
    icon: 'text_fields',
    description: 'Checks for font anomalies and inconsistencies',
  },
  textlayer: {
    displayName: 'Text Layer Check',
    icon: 'article',
    description: 'Determines if pages have embedded text layers',
  },
  ocr: {
    displayName: 'Text Verification',
    icon: 'find_in_page',
    description: 'Compares visible text against embedded text layer via OCR',
  },
  imageForensics: {
    displayName: 'Image Analysis',
    icon: 'image_search',
    description: 'Error Level Analysis and image manipulation detection',
  },
  cloneDetection: {
    displayName: 'Copy-Paste Detection',
    icon: 'content_copy',
    description: 'Detects duplicated image regions',
  },
  noiseAnalysis: {
    displayName: 'Image Noise Check',
    icon: 'grain',
    description: 'Checks for noise consistency across image regions',
  },
  bboxConsistency: {
    displayName: 'Text Position Check',
    icon: 'straighten',
    description: 'Compares text positions between PDF layer and visible content',
  },
  digitAnomaly: {
    displayName: 'Number Consistency',
    icon: 'pin',
    description: 'Detects spacing and font anomalies in digit sequences',
  },
  vectorRaster: {
    displayName: 'Content Type Check',
    icon: 'layers',
    description: 'Detects pages that are images vs vector text',
  },
  layout: {
    displayName: 'Layout Check',
    icon: 'view_quilt',
    description: 'Checks text alignment, margins, and spacing consistency',
  },
  mlDetection: {
    displayName: 'AI Analysis',
    icon: 'smart_toy',
    description: 'AI-powered tampering detection',
  },
};

export function getModuleLabel(moduleId: ModuleId): ModuleLabel {
  return moduleLabels[moduleId];
}
