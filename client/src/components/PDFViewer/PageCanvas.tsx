interface PageCanvasProps {
  page: number;
}

export default function PageCanvas({ page }: PageCanvasProps) {
  return (
    <div
      className="relative bg-white shadow-lg mx-auto"
      style={{ width: 595, minHeight: 842 }}
      role="img"
      aria-label={`PDF page ${page}`}
    >
      {/* Placeholder representing rendered PDF page */}
      <div className="absolute inset-0 flex flex-col p-8 gap-4">
        {/* Simulated content blocks */}
        <div className="h-4 bg-slate-200 rounded w-3/4" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-5/6" />
        <div className="h-20 bg-slate-100 rounded w-2/3 mt-2" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-3/4" />
        <div className="h-3 bg-slate-100 rounded w-full mt-4" />
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-2/3" />
        <div className="h-16 bg-slate-50 border border-slate-200 rounded mt-4 w-1/2" />
        <div className="h-3 bg-slate-100 rounded w-full mt-4" />
        <div className="h-3 bg-slate-100 rounded w-5/6" />
        <div className="h-3 bg-slate-100 rounded w-full" />
      </div>

      {/* Page number */}
      <div className="absolute bottom-3 left-0 right-0 text-center">
        <span className="text-[10px] text-slate-400 font-medium">
          Page {page}
        </span>
      </div>
    </div>
  );
}
