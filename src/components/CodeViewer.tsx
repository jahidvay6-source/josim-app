import React, { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';

export function QRCodeCanvas({ value, size = 120, className = '' }: { value: string; size?: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    QRCode.toCanvas(
      canvasRef.current,
      value,
      {
        width: size,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      },
      () => {
        /* ignore minor render errors */
      }
    );
  }, [value, size]);

  return <canvas ref={canvasRef} className={className} />;
}

export function BarcodeSvg({ value, height = 42, className = '' }: { value: string; height?: number; className?: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        width: 1.6,
        height,
        displayValue: true,
        fontSize: 11,
        margin: 4,
        background: '#ffffff',
        lineColor: '#0f172a',
      });
    } catch {
      // Fallback if barcode contains invalid chars
      try {
        JsBarcode(svgRef.current, value.replace(/[^\x20-\x7E]/g, '0') || '000000', {
          format: 'CODE128',
          width: 1.5,
          height,
          displayValue: true,
          fontSize: 11,
          margin: 4,
        });
      } catch {
        /* ignore */
      }
    }
  }, [value, height]);

  return <svg ref={svgRef} className={className} />;
}
