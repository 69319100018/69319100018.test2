import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductVisualProps {
  name: string;
  sku: string;
  imageUrl?: string;
  categoryName?: string;
  className?: string;
}

const SVG_PRESETS: Record<string, { bg: string; accent: string; label: string; kind: 'juice' | 'soap' | 'detergent' | 'tissue' | 'noodle' | 'soda' | 'oil' | 'generic' }> = {
  'PRD-004': { bg: '#FFF7ED', accent: '#EA580C', label: '100% JUICE', kind: 'juice' },
  'PRD-005': { bg: '#F0FDF4', accent: '#15803D', label: 'PURE SOAP', kind: 'soap' },
  'PRD-007': { bg: '#EFF6FF', accent: '#1D4ED8', label: 'CLEAN WASH', kind: 'detergent' },
  'PRD-008': { bg: '#F8FAFC', accent: '#0F172A', label: 'SOFT ROLLS', kind: 'tissue' },
  'PRD-009': { bg: '#FEF2F2', accent: '#DC2626', label: 'NOODLE CUP', kind: 'noodle' },
  'PRD-011': { bg: '#EFF6FF', accent: '#0284C7', label: 'SPARKLING', kind: 'soda' },
  'PRD-012': { bg: '#FEFCE8', accent: '#CA8A04', label: 'COOKING OIL', kind: 'oil' },
};

export function ProductVisual({ name, sku, imageUrl, className = 'w-12 h-12' }: ProductVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed && (imageUrl.startsWith('/src/') || imageUrl.startsWith('http'))) {
    return (
      <div className={`relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shrink-0 ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const preset = SVG_PRESETS[sku] || { bg: '#EFF6FF', accent: '#1D63DC', label: sku, kind: 'generic' as const };

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-slate-200 flex items-center justify-center shrink-0 ${className}`}
      style={{ backgroundColor: preset.bg }}
      aria-label={name}
    >
      <svg viewBox="0 0 64 64" className="w-4/5 h-4/5" fill="none" aria-hidden="true">
        {preset.kind === 'juice' && (
          <>
            <rect x="20" y="14" width="24" height="38" rx="4" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <path d="M24 14L28 8H36L40 14" fill={preset.accent} />
            <circle cx="32" cy="33" r="7" fill={preset.accent} fillOpacity="0.18" stroke={preset.accent} strokeWidth="2" />
            <path d="M32 28C33.5 30 35 31.5 35 33.5C35 35.1 33.6 36.5 32 36.5C30.4 36.5 29 35.1 29 33.5C29 31.5 30.5 30 32 28Z" fill={preset.accent} />
          </>
        )}
        {preset.kind === 'soap' && (
          <>
            <rect x="14" y="22" width="36" height="22" rx="8" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <rect x="21" y="27" width="22" height="12" rx="4" fill={preset.accent} fillOpacity="0.16" />
            <circle cx="24" cy="16" r="3" fill={preset.accent} fillOpacity="0.35" />
            <circle cx="34" cy="14" r="2" fill={preset.accent} fillOpacity="0.5" />
          </>
        )}
        {preset.kind === 'detergent' && (
          <>
            <rect x="14" y="16" width="36" height="36" rx="5" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <path d="M14 26H50" stroke={preset.accent} strokeWidth="2" />
            <circle cx="32" cy="39" r="7" fill={preset.accent} fillOpacity="0.2" stroke={preset.accent} strokeWidth="2" />
            <path d="M26 16V12H38V16" stroke={preset.accent} strokeWidth="2.5" />
          </>
        )}
        {preset.kind === 'tissue' && (
          <>
            <ellipse cx="26" cy="22" rx="12" ry="5" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2" />
            <path d="M14 22V44C14 46.8 19.4 49 26 49C32.6 49 38 46.8 38 44V22" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2" />
            <ellipse cx="26" cy="22" rx="4" ry="1.8" fill={preset.accent} fillOpacity="0.25" />
            <path d="M38 26H48V42H38" fill="#E2E8F0" stroke={preset.accent} strokeWidth="2" />
          </>
        )}
        {preset.kind === 'noodle' && (
          <>
            <path d="M16 22H48L44 48H20L16 22Z" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <ellipse cx="32" cy="22" rx="16" ry="4" fill={preset.accent} fillOpacity="0.2" stroke={preset.accent} strokeWidth="2" />
            <path d="M23 32C26 30 29 34 32 32C35 30 38 34 41 32" stroke={preset.accent} strokeWidth="2" strokeLinecap="round" />
            <path d="M24 39C27 37 30 41 33 39C36 37 38 40 40 39" stroke={preset.accent} strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {preset.kind === 'soda' && (
          <>
            <rect x="22" y="14" width="20" height="36" rx="4" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <path d="M22 25H42V38H22V25Z" fill={preset.accent} fillOpacity="0.18" />
            <path d="M26 14L28 11H36L38 14" stroke={preset.accent} strokeWidth="2" />
          </>
        )}
        {preset.kind === 'oil' && (
          <>
            <path d="M26 12H38V18L44 26V50H20V26L26 18V12Z" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2.5" />
            <rect x="24" y="30" width="16" height="12" rx="2" fill={preset.accent} fillOpacity="0.22" />
            <rect x="28" y="8" width="8" height="4" rx="1" fill={preset.accent} />
          </>
        )}
        {preset.kind === 'generic' && (
          <g>
            <rect x="14" y="14" width="36" height="36" rx="8" fill="#FFFFFF" stroke={preset.accent} strokeWidth="2" />
            <foreignObject x="20" y="20" width="24" height="24">
              <div className="w-full h-full flex items-center justify-center text-[#1D63DC]">
                <Package className="w-5 h-5" />
              </div>
            </foreignObject>
          </g>
        )}
      </svg>
    </div>
  );
}
