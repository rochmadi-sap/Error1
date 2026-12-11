import React from 'react';
import { Images, Maximize2 } from 'lucide-react';

interface FieldReportPhotoGalleryProps {
  photos: string[];
  title: string;
  onOpenLightbox: (index: number) => void;
  size?: 'sm' | 'md';
}

export const FieldReportPhotoGallery: React.FC<FieldReportPhotoGalleryProps> = ({
  photos,
  title,
  onOpenLightbox,
  size = 'md',
}) => {
  if (!photos || photos.length === 0) return null;

  const isSmall = size === 'sm';
  const thumbCls = isSmall ? 'w-11 h-11' : 'w-14 h-14 sm:w-16 sm:h-16';
  const hasMultiple = photos.length > 1;

  return (
    <div className="space-y-1 shrink-0">
      <div className="flex items-center gap-1.5 flex-wrap">
        {photos.map((src, idx) => (
          <button
            key={`${idx}-${src.slice(0, 24)}`}
            type="button"
            onClick={() => onOpenLightbox(idx)}
            className={`group relative ${thumbCls} rounded-lg overflow-hidden border border-slate-200 hover:border-blue-500 bg-slate-100 shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-blue-600`}
            title={`Perbesar foto ${idx + 1} dari ${photos.length}`}
          >
            <img
              src={src}
              alt={`${title} - foto ${idx + 1}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
            />
            <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/25 transition-colors flex items-center justify-center">
              <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
            </span>
            {hasMultiple && (
              <span className="absolute bottom-0.5 right-0.5 px-1 text-[9px] font-mono font-semibold bg-slate-900/75 text-white rounded">
                {idx + 1}
              </span>
            )}
          </button>
        ))}
      </div>
      {hasMultiple && (
        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded">
          <Images className="w-3 h-3" />
          <span>{photos.length} Foto</span>
        </div>
      )}
    </div>
  );
};
