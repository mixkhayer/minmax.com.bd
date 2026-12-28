import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, QrCode, X } from 'lucide-react';
import type { Language } from '../../core/types';
import type { RackConfiguratorOutput, RackFamilyOption } from '../../core/rackEngineering';

const FAMILY_CODE: Record<RackFamilyOption, string> = {
  'selective-pallet': 'SEL',
  'double-deep-pallet': 'DDP',
  'drive-in-pallet': 'DIN',
  'longspan-shelving': 'LSP',
  'mezzanine-platform': 'MEZ',
};

const FAMILY_LABEL: Record<RackFamilyOption, string> = {
  'selective-pallet': 'Selective Heavy Duty Pallet Rack',
  'double-deep-pallet': 'Double-Deep Pallet Rack',
  'drive-in-pallet': 'Drive-In High-Density Pallet Rack',
  'longspan-shelving': 'Longspan Carton Shelving',
  'mezzanine-platform': 'Multi-Tier Mezzanine System',
};

export interface ConfiguratorQrModalProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  companyName: string;
  family: RackFamilyOption;
  bays: number;
  levels: number;
  bayWidthMm: number;
  depthMm: number;
  uprightHeightMm: number;
  loadPerLevelKg: number;
  output: RackConfiguratorOutput;
  customNotes?: string;
}

export interface FactoryFloorQrSpecPayload {
  schema: 'minmax.rack.spec.v1';
  sku: string;
  family: RackFamilyOption;
  dimsMm: {
    bayWidth: number;
    depth: number;
    height: number;
    totalRun: number;
  };
  bays: number;
  levels: number;
  loadPerLevelKg: number;
  totalLoadKg: number;
  steelKg: number;
  bom: {
    frames: number;
    beamPairs: number;
    pins: number;
    anchors: number;
    spacers: number;
    decks: number;
  };
  notes?: string;
}

export function buildFactoryFloorQrPayload(params: {
  family: RackFamilyOption;
  bays: number;
  levels: number;
  bayWidthMm: number;
  depthMm: number;
  uprightHeightMm: number;
  loadPerLevelKg: number;
  output: RackConfiguratorOutput;
  customNotes?: string;
}): FactoryFloorQrSpecPayload {
  const {
    family,
    bays,
    levels,
    bayWidthMm,
    depthMm,
    uprightHeightMm,
    loadPerLevelKg,
    output,
    customNotes,
  } = params;
  const trimmedNotes = (customNotes || '').trim();
  const payload: FactoryFloorQrSpecPayload = {
    schema: 'minmax.rack.spec.v1',
    sku: `MM-${FAMILY_CODE[family] || 'RCK'}-${bays}B${levels}L-${loadPerLevelKg}`,
    family,
    dimsMm: {
      bayWidth: bayWidthMm,
      depth: depthMm,
      height: uprightHeightMm,
      totalRun: output.totalLengthMm,
    },
    bays,
    levels,
    loadPerLevelKg,
    totalLoadKg: bays * levels * loadPerLevelKg,
    steelKg: Math.round(output.estimatedSteelWeightKg),
    bom: {
      frames: output.bom.uprightFrames,
      beamPairs: output.bom.pairOfBeams,
      pins: output.bom.safetyLockPins,
      anchors: output.bom.anchorBolts,
      spacers: output.bom.rowSpacers,
      decks: output.bom.deckingPanels,
    },
  };
  if (trimmedNotes) {
    payload.notes = trimmedNotes;
  }
  return payload;
}

export const ConfiguratorQrModal: React.FC<ConfiguratorQrModalProps> = ({
  open,
  onClose,
  language,
  companyName,
  family,
  bays,
  levels,
  bayWidthMm,
  depthMm,
  uprightHeightMm,
  loadPerLevelKg,
  output,
  customNotes,
}) => {
  const bn = language === 'bn';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const payload = useMemo(
    () =>
      buildFactoryFloorQrPayload({
        family,
        bays,
        levels,
        bayWidthMm,
        depthMm,
        uprightHeightMm,
        loadPerLevelKg,
        output,
        customNotes,
      }),
    [family, bays, levels, bayWidthMm, depthMm, uprightHeightMm, loadPerLevelKg, output, customNotes]
  );

  const jsonCompact = useMemo(() => JSON.stringify(payload), [payload]);
  const jsonPretty = useMemo(() => JSON.stringify(payload, null, 2), [payload]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setErrorMsg(null);
    QRCode.toDataURL(jsonCompact, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 480,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg((err as Error)?.message || 'Could not generate QR code.');
        }
      });

    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, jsonCompact, onClose]);

  if (!open) return null;

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(jsonCompact);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg(bn ? 'কপি করা যায়নি।' : 'Clipboard permission denied.');
    }
  }

  async function handleDownloadPng() {
    if (!qrDataUrl) return;
    try {
      const width = 900;
      const height = payload.notes ? 1140 : 1060;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // White printable card background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Outer border
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, width - 36, height - 36);

      // Header band
      ctx.fillStyle = '#282A75';
      ctx.fillRect(18, 18, width - 36, 118);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(companyName || 'MinMax Rack Industry Ltd.', 48, 70);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 20px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`FACTORY FLOOR SPEC LABEL  ·  ${payload.sku}`, 48, 108);

      // Draw crisp QR image
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = qrDataUrl;
      });
      const qrSize = 460;
      const qrX = (width - qrSize) / 2;
      ctx.drawImage(qrImg, qrX, 166, qrSize, qrSize);

      // SKU under QR
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(payload.sku, width / 2, 672);

      ctx.fillStyle = '#334155';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(FAMILY_LABEL[family] || family, width / 2, 710);

      // Divider
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(52, 742);
      ctx.lineTo(width - 52, 742);
      ctx.stroke();

      // Structured specification rows
      ctx.textAlign = 'left';
      const rows: Array<[string, string]> = [
        ['Configuration', `${bays} Bays × ${levels} Levels`],
        ['Dimensions (mm)', `${bayWidthMm}W × ${depthMm}D × ${uprightHeightMm}H (Run ${output.totalLengthMm})`],
        ['Load / Total Cap.', `${loadPerLevelKg.toLocaleString()} kg/lvl · ${payload.totalLoadKg.toLocaleString()} kg total`],
        ['Est. Steel Mass', `${payload.steelKg.toLocaleString()} kg`],
        [
          'BOM Summary',
          `${payload.bom.frames} Frames · ${payload.bom.beamPairs} Beam Prs · ${payload.bom.anchors} Anchors · ${payload.bom.decks} Decks`,
        ],
      ];

      let y = 796;
      rows.forEach(([label, value]) => {
        ctx.fillStyle = '#64748B';
        ctx.font = '600 18px system-ui, -apple-system, sans-serif';
        ctx.fillText(label, 52, y);
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 19px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(value, 245, y);
        y += 46;
      });

      if (payload.notes) {
        ctx.fillStyle = '#F1F5F9';
        ctx.fillRect(52, y - 14, width - 104, 68);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(52, y - 14, width - 104, 68);
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
        ctx.fillText('NOTES:', 68, y + 12);
        ctx.fillStyle = '#0F172A';
        ctx.font = '500 17px system-ui, -apple-system, sans-serif';
        const clipped = payload.notes.length > 74 ? `${payload.notes.slice(0, 71)}...` : payload.notes;
        ctx.fillText(clipped, 68, y + 38);
      }

      // Trigger download
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `MinMax-QR-${payload.sku}.png`;
      a.click();
      setDownloadDone(true);
      window.setTimeout(() => setDownloadDone(false), 2500);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Failed to render printable PNG.');
    }
  }

  function handlePrintLabel() {
    document.body.setAttribute('data-print-target', 'configurator-qr-label');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.removeAttribute('data-print-target');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 15000);
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cfg-qr-modal-title"
        data-testid="cfg-qr-modal"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#18181b] shadow-2xl">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[var(--brand-interactive)]">
                <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{bn ? 'ফ্যাক্টরি ফ্লোর স্ক্যান লেবেল' : 'Factory Floor Scan Label'}</span>
              </div>
              <h2
                id="cfg-qr-modal-title"
                className="text-base font-display font-bold text-zinc-900 dark:text-zinc-50 mt-0.5 truncate"
              >
                {payload.sku}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {FAMILY_LABEL[family] || family}
              </p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              data-testid="cfg-qr-modal-close"
              onClick={onClose}
              aria-label="Close QR label modal"
              className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 p-4">
              <div className="shrink-0 rounded-lg border border-zinc-300 dark:border-zinc-600 bg-white p-2.5 shadow-sm">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Factory floor QR code for ${payload.sku}`}
                    data-testid="cfg-qr-image"
                    className="w-40 h-40 block"
                  />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center text-xs text-zinc-400 font-mono">
                    {errorMsg ? 'QR Error' : 'Rendering...'}
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 w-full space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">{bn ? 'বে × লেভেল' : 'Bays × Levels'}</div>
                    <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {bays}B × {levels}L
                    </div>
                  </div>
                  <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">{bn ? 'লোড/লেভেল' : 'Load / Level'}</div>
                    <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {loadPerLevelKg.toLocaleString()} kg
                    </div>
                  </div>
                  <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">{bn ? 'মোট ওজন (স্টিল)' : 'Est. Steel'}</div>
                    <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {payload.steelKg.toLocaleString()} kg
                    </div>
                  </div>
                  <div className="rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5">
                    <div className="text-[10px] text-zinc-500">{bn ? 'ফ্রেম / বিম' : 'Frames / Prs'}</div>
                    <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {payload.bom.frames}F / {payload.bom.beamPairs}P
                    </div>
                  </div>
                </div>

                <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-300 tabular-nums">
                  {bayWidthMm}W × {depthMm}D × {uprightHeightMm}H mm · Run {output.totalLengthMm} mm
                </div>

                {payload.notes && (
                  <div className="rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <span className="font-semibold">{bn ? 'নোট: ' : 'Notes: '}</span>
                    {payload.notes}
                  </div>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="cfg-qr-download-png-btn"
                disabled={!qrDataUrl}
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {downloadDone ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {downloadDone
                    ? bn
                      ? 'PNG ডাউনলোড হয়েছে'
                      : 'PNG Downloaded'
                    : bn
                    ? 'PNG লেবেল ডাউনলোড'
                    : 'Download PNG'}
                </span>
              </button>

              <button
                type="button"
                data-testid="cfg-qr-print-label-btn"
                disabled={!qrDataUrl}
                onClick={handlePrintLabel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>{bn ? 'লেবেল প্রিন্ট করুন' : 'Print Label'}</span>
              </button>

              <button
                type="button"
                data-testid="cfg-qr-copy-json-btn"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (bn ? 'কপি হয়েছে' : 'Copied JSON') : bn ? 'JSON কপি' : 'Copy JSON'}</span>
              </button>
            </div>

            {/* Collapsible JSON payload preview */}
            <details className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-xs">
              <summary className="px-3 py-2 font-mono font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
                {bn ? 'এনকোডেড JSON স্পেক পেলোড দেখুন' : 'Inspect Encoded JSON Spec Payload'} ({jsonCompact.length} bytes)
              </summary>
              <pre
                data-testid="cfg-qr-json-preview"
                className="px-3 pb-3 pt-1 overflow-x-auto text-[11px] font-mono text-zinc-700 dark:text-zinc-300 leading-relaxed"
              >
                {jsonPretty}
              </pre>
            </details>
          </div>
        </div>
      </div>

      {/* Dedicated Printable Thermal/A4 QR Label Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="mm-qr-print-portal" data-testid="configurator-qr-print-sheet" aria-hidden="true">
            <div className="border-2 border-slate-900 p-5 max-w-[420px] mx-auto bg-white text-slate-900 font-sans space-y-3">
              <div className="border-b-2 border-[#282A75] pb-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#282A75]">{companyName}</div>
                  <div className="text-[10px] font-mono text-slate-600">FACTORY FLOOR RACK SPEC LABEL</div>
                </div>
                <div className="text-right text-[10px] font-mono text-slate-600">
                  <div>{payload.sku}</div>
                  <div>{new Date().toISOString().slice(0, 10)}</div>
                </div>
              </div>

              <div className="flex items-center justify-center py-2">
                {qrDataUrl && <img src={qrDataUrl} alt={payload.sku} className="w-52 h-52" />}
              </div>

              <div className="text-center border-b border-slate-300 pb-2">
                <div className="text-base font-mono font-bold tracking-tight">{payload.sku}</div>
                <div className="text-[11px] text-slate-700">{FAMILY_LABEL[family] || family}</div>
              </div>

              <table className="w-full text-[10.5px] font-mono border-collapse">
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="py-1 text-slate-600">Layout</td>
                    <td className="py-1 text-right font-bold">{bays} Bays × {levels} Levels</td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-1 text-slate-600">Dims (mm)</td>
                    <td className="py-1 text-right font-bold">{bayWidthMm}W × {depthMm}D × {uprightHeightMm}H</td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-1 text-slate-600">Load / Total</td>
                    <td className="py-1 text-right font-bold">
                      {loadPerLevelKg.toLocaleString()} kg/lvl · {payload.totalLoadKg.toLocaleString()} kg
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="py-1 text-slate-600">BOM</td>
                    <td className="py-1 text-right font-bold">
                      {payload.bom.frames}F · {payload.bom.beamPairs}P · {payload.bom.anchors}A · {payload.bom.decks}D
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 text-slate-600">Est. Steel</td>
                    <td className="py-1 text-right font-bold">{payload.steelKg.toLocaleString()} kg</td>
                  </tr>
                </tbody>
              </table>

              {payload.notes && (
                <div className="border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[10px]">
                  <strong>Notes:</strong> {payload.notes}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
