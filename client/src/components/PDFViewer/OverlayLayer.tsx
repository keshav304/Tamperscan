import type { OverlayData, BoundingBox } from '../../analysis/types';

interface OverlayLayerProps {
  type: string;
  overlays: OverlayData[];
  onRegionClick: (region: BoundingBox, event: React.MouseEvent) => void;
}

function getTypeStyles(type: string) {
  switch (type) {
    case 'ela':
      return {
        border: 'border-red-500',
        bg: 'bg-red-500/15',
        label: 'bg-red-600 text-white',
        labelText: 'ELA',
      };
    case 'noise':
      return {
        border: 'border-purple-500',
        bg: 'bg-purple-500/15',
        label: 'bg-purple-600 text-white',
        labelText: 'NOISE',
      };
    case 'ocr':
      return {
        border: 'border-orange-500',
        bg: 'bg-orange-500/15',
        label: 'bg-orange-600 text-white',
        labelText: 'OCR',
      };
    case 'layout':
      return {
        border: 'border-blue-500',
        bg: 'bg-blue-500/15',
        label: 'bg-blue-600 text-white',
        labelText: 'LAYOUT',
      };
    case 'bbox':
      return {
        border: 'border-cyan-500',
        bg: 'bg-cyan-500/15',
        label: 'bg-cyan-600 text-white',
        labelText: 'BBOX',
      };
    case 'clone':
      return {
        border: 'border-pink-500',
        bg: 'bg-pink-500/15',
        label: 'bg-pink-600 text-white',
        labelText: 'CLONE',
      };
    default:
      return {
        border: 'border-slate-500',
        bg: 'bg-slate-500/15',
        label: 'bg-slate-600 text-white',
        labelText: type.toUpperCase(),
      };
  }
}

export default function OverlayLayer({
  type,
  overlays,
  onRegionClick,
}: OverlayLayerProps) {
  const styles = getTypeStyles(type);

  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {overlays.flatMap((overlay) =>
        overlay.regions.map((region, i) => (
          <div
            key={`${type}-${overlay.page}-${i}`}
            className={`absolute border-2 ${styles.border} ${styles.bg} cursor-pointer pointer-events-auto hover:opacity-80 transition-opacity`}
            style={{
              left: region.x,
              top: region.y,
              width: region.width,
              height: region.height,
            }}
            onClick={(e) => onRegionClick(region, e)}
            role="button"
            tabIndex={0}
            aria-label={`${styles.labelText} region at position ${region.x}, ${region.y}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onRegionClick(region, e as unknown as React.MouseEvent);
              }
            }}
          >
            {/* Region label */}
            <span
              className={`absolute -top-5 left-0 px-1.5 py-0.5 text-[9px] font-bold rounded-t ${styles.label}`}
            >
              {styles.labelText}
            </span>
          </div>
        ))
      )}
    </div>
  );
}
