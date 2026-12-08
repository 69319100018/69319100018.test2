import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { QRCodeSVG } from 'qrcode.react';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  width?: number;
}

export function BarcodeSvg({ value, height = 40, width = 1.5 }: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        lineColor: '#0F172A',
        width,
        height,
        displayValue: true,
        fontSize: 11,
        font: 'JetBrains Mono',
        margin: 4,
        background: '#FFFFFF',
      });
    } catch {
      // Fallback safely if non-ASCII entered
    }
  }, [value, height, width]);

  return <svg ref={svgRef} className="max-w-full" />;
}

interface QrDisplayProps {
  value: string;
  size?: number;
}

export function QrDisplay({ value, size = 84 }: QrDisplayProps) {
  return (
    <div className="inline-flex p-1.5 bg-white border border-slate-200 rounded-lg">
      <QRCodeSVG value={value || 'EMPTY'} size={size} level="M" />
    </div>
  );
}
