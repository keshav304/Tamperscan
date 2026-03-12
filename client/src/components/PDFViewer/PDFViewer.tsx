import { useState, useCallback, useEffect, useMemo } from 'react';
import PageCanvas from './PageCanvas';
import OverlayLayer from './OverlayLayer';
import RegionTooltip from './RegionTooltip';
import type { OverlayData, Finding, BoundingBox } from '../../analysis/types';

interface PDFViewerProps {
  pageCount: number;
  overlays: OverlayData[];
  findings: Finding[];
  initialPage?: number;
  overlayTypes?: string[];
}

interface SelectedRegion {
  region: BoundingBox;
  finding: Finding;
  position: { x: number; y: number };
}

export default function PDFViewer({
  pageCount,
  overlays,
  findings,
  initialPage = 1,
  overlayTypes,
}: PDFViewerProps) {
  const [currentPage, setCurrentPage] = useState(Math.max(1, Math.min(initialPage, pageCount || 1)));
  const [zoom, setZoom] = useState(100);
  const [overlaysEnabled, setOverlaysEnabled] = useState(true);
  const [selectedRegion, setSelectedRegion] = useState<SelectedRegion | null>(null);

  // Re-clamp currentPage when pageCount or initialPage changes
  useEffect(() => {
    setCurrentPage((prev) => {
      const max = pageCount || 1;
      if (prev > max) return max;
      if (prev < 1) return 1;
      return prev;
    });
  }, [pageCount, initialPage]);

  // Filter overlays for current page
  const pageOverlays = useMemo(() => overlays.filter((o) => o.page === currentPage), [overlays, currentPage]);

  // Available overlay types
  const availableTypes = useMemo(() => overlayTypes ?? [...new Set(overlays.map((o) => o.type))], [overlayTypes, overlays]);

  // Get findings for current page
  const pageFindings = useMemo(() => findings.filter((f) => f.page === currentPage), [findings, currentPage]);

  const handlePrevPage = useCallback(() => {
    setCurrentPage((p) => Math.max(1, p - 1));
    setSelectedRegion(null);
  }, []);

  const handleNextPage = useCallback(() => {
    setCurrentPage((p) => Math.min(pageCount, p + 1));
    setSelectedRegion(null);
  }, [pageCount]);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(200, z + 25));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(50, z - 25));
  }, []);

  const handleRegionClick = useCallback(
    (region: BoundingBox, event: React.MouseEvent | React.KeyboardEvent) => {
      // Find the closest finding for this region
      const matchingFinding = pageFindings.find(
        (f) =>
          f.region &&
          Math.abs(f.region.x - region.x) < 10 &&
          Math.abs(f.region.y - region.y) < 10
      );

      if (matchingFinding) {
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const scale = zoom / 100;
        const clientX = 'clientX' in event ? event.clientX : rect.left;
        const clientY = 'clientY' in event ? event.clientY : rect.top;
        setSelectedRegion({
          region,
          finding: matchingFinding,
          position: {
            x: (clientX - rect.left) / scale,
            y: (clientY - rect.top) / scale,
          },
        });
      }
    },
    [pageFindings, zoom]
  );

  const handleDismissTooltip = useCallback(() => {
    setSelectedRegion(null);
  }, []);

  return (
    <div
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
      role="region"
      aria-label="PDF document viewer with forensic overlays"
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex-wrap gap-2">
        {/* Zoom controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleZoomOut}
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 transition-colors"
            aria-label="Zoom out"
            disabled={zoom <= 50}
          >
            <span className="material-symbols-outlined text-lg">zoom_out</span>
          </button>
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 w-12 text-center">
            {zoom}%
          </span>
          <button
            onClick={handleZoomIn}
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 transition-colors"
            aria-label="Zoom in"
            disabled={zoom >= 200}
          >
            <span className="material-symbols-outlined text-lg">zoom_in</span>
          </button>
        </div>

        {/* Page navigation */}
        <div className="flex items-center gap-2">
          <button
            onClick={handlePrevPage}
            disabled={currentPage <= 1}
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 transition-colors"
            aria-label="Previous page"
          >
            <span className="material-symbols-outlined text-lg">
              chevron_left
            </span>
          </button>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Page{' '}
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {currentPage}
            </span>{' '}
            of {pageCount}
          </span>
          <button
            onClick={handleNextPage}
            disabled={currentPage >= pageCount}
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 disabled:opacity-30 transition-colors"
            aria-label="Next page"
          >
            <span className="material-symbols-outlined text-lg">
              chevron_right
            </span>
          </button>
        </div>

        {/* Overlay toggle */}
        <button
          onClick={() => setOverlaysEnabled(!overlaysEnabled)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            overlaysEnabled
              ? 'bg-primary text-white'
              : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
          }`}
          aria-pressed={overlaysEnabled}
          aria-label="Toggle forensic overlays"
        >
          <span className="material-symbols-outlined text-sm">
            {overlaysEnabled ? 'visibility' : 'visibility_off'}
          </span>
          Overlays {overlaysEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Canvas area */}
      <div
        className="relative overflow-auto bg-slate-200 dark:bg-slate-800"
        style={{ minHeight: 400, maxHeight: 600 }}
      >
        <div
          className="relative mx-auto"
          style={{
            transform: `scale(${zoom / 100})`,
            transformOrigin: 'top center',
          }}
        >
          <PageCanvas page={currentPage} />

          {/* Overlay layers */}
          {overlaysEnabled &&
            availableTypes.map((type) => {
              const typeOverlays = pageOverlays.filter(
                (o) => o.type === type
              );
              if (typeOverlays.length === 0) return null;
              return (
                <OverlayLayer
                  key={type}
                  type={type}
                  overlays={typeOverlays}
                  onRegionClick={handleRegionClick}
                />
              );
            })}

          {/* Region tooltip */}
          {selectedRegion && (
            <RegionTooltip
              finding={selectedRegion.finding}
              position={selectedRegion.position}
              onDismiss={handleDismissTooltip}
            />
          )}
        </div>
      </div>

      {/* Overlay legend */}
      {overlaysEnabled && availableTypes.length > 0 && (
        <div className="flex items-center gap-4 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex-wrap">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Layers:
          </span>
          {availableTypes.map((type) => (
            <div key={type} className="flex items-center gap-1.5">
              <div
                className={`w-2.5 h-2.5 rounded-sm ${getOverlayColor(type)}`}
              />
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 capitalize">
                {getOverlayLabel(type)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const OVERLAY_COLORS: Record<string, string> = {
  ela: 'bg-red-500',
  noise: 'bg-purple-500',
  ocr: 'bg-orange-500',
  layout: 'bg-blue-500',
  bbox: 'bg-cyan-500',
  clone: 'bg-pink-500',
};

const OVERLAY_LABELS: Record<string, string> = {
  ela: 'ELA Heatmap',
  noise: 'Noise Map',
  ocr: 'OCR Mismatch',
  layout: 'Layout Anomaly',
  bbox: 'BBox Check',
  clone: 'Clone Detection',
};

function getOverlayColor(type: string): string {
  return OVERLAY_COLORS[type] ?? 'bg-slate-500';
}

function getOverlayLabel(type: string): string {
  return OVERLAY_LABELS[type] ?? type;
}
