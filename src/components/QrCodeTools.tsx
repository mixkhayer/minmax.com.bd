import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  Download,
  Keyboard,
  Printer,
  QrCode,
  Upload,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { playBarcodeSuccessSound } from '../lib/audioFeedback';

interface QrCodeDisplayProps {
  value: string;
  size?: number;
  className?: string;
}

export const QrCodeDisplay: React.FC<QrCodeDisplayProps> = ({
  value,
  size = 160,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value || 'MINMAX', {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#090F1E',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center rounded border border-[var(--border-subtle)] bg-white text-slate-400 ${className}`}
      >
        <QrCode className="w-6 h-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR Code for ${value}`}
      width={size}
      height={size}
      className={`rounded border border-[var(--border-subtle)] bg-white p-1 ${className}`}
    />
  );
};

interface QrLabelModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  qrCodeId: string;
  payloadValue: string;
  metaRows: Array<{ label: string; value: string }>;
}

export const QrLabelModal: React.FC<QrLabelModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  qrCodeId,
  payloadValue,
  metaRows,
}) => {
  const [pngUrl, setPngUrl] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(payloadValue, {
      width: 480,
      margin: 2,
      color: { dark: '#090F1E', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then(setPngUrl)
      .catch(() => setPngUrl(''));
  }, [open, payloadValue]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Printable QR Label ${qrCodeId}`}
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-semibold text-[var(--brand-interactive)]">
              {qrCodeId}
            </div>
            <h3 className="text-base font-display font-bold">{title}</h3>
            <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR tag modal"
            className="p-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Tag Preview */}
        <div className="rounded-lg border border-slate-300 bg-white text-slate-900 p-4 flex flex-col sm:flex-row items-center gap-4">
          <QrCodeDisplay value={payloadValue} size={148} className="shrink-0" />
          <div className="flex-1 min-w-0 space-y-1.5 text-xs">
            <div className="font-display font-bold text-[#282A75] text-sm">MinMax Family</div>
            <div className="font-mono font-semibold text-slate-900 break-all">{qrCodeId}</div>
            {metaRows.map((row) => (
              <div key={row.label} className="flex justify-between gap-2 border-b border-slate-100 pb-0.5">
                <span className="text-slate-500">{row.label}</span>
                <span className="font-mono font-medium text-right truncate">{row.value}</span>
              </div>
            ))}
            <div className="pt-1 font-mono text-[10px] text-slate-500 break-all">
              {payloadValue}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
          {pngUrl && (
            <a
              href={pngUrl}
              download={`${qrCodeId}.png`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:opacity-90 font-semibold"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download PNG</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-white font-semibold"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Component Tag</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  quickPicks: Array<{ label: string; qrPayload: string; qrCodeId: string }>;
  onDetected: (rawQrText: string) => void;
  enableCaptureFeedback?: boolean;
  soundEnabled?: boolean;
  onSoundEnabledChange?: (enabled: boolean) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  title,
  quickPicks,
  onDetected,
  enableCaptureFeedback = true,
  soundEnabled: controlledSoundEnabled,
  onSoundEnabledChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const captureTimeoutRef = useRef<number | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [decodeFeedback, setDecodeFeedback] = useState<string | null>(null);
  const [scanState, setScanState] = useState<'scanning' | 'captured'>('scanning');
  const [capturedCodePreview, setCapturedCodePreview] = useState<string | null>(null);
  const [internalSoundEnabled, setInternalSoundEnabled] = useState(true);
  const soundEnabled = controlledSoundEnabled ?? internalSoundEnabled;
  const toggleSound = () => {
    const next = !soundEnabled;
    setInternalSoundEnabled(next);
    onSoundEnabledChange?.(next);
  };
  const [soundPlayedCount, setSoundPlayedCount] = useState(0);

  function stopCamera() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function handleSuccessCapture(rawCode: string) {
    if (scanState === 'captured') return;
    stopCamera();
    setDecodeFeedback(null);

    if (!enableCaptureFeedback) {
      onDetectedRef.current(rawCode);
      return;
    }

    setCapturedCodePreview(rawCode);
    setScanState('captured');
    if (soundEnabled) {
      playBarcodeSuccessSound(true);
      setSoundPlayedCount((c) => c + 1);
    }

    if (captureTimeoutRef.current !== null) {
      window.clearTimeout(captureTimeoutRef.current);
    }
    captureTimeoutRef.current = window.setTimeout(() => {
      captureTimeoutRef.current = null;
      onDetectedRef.current(rawCode);
    }, 650);
  }

  useEffect(() => {
    if (!open) {
      if (captureTimeoutRef.current !== null) {
        window.clearTimeout(captureTimeoutRef.current);
        captureTimeoutRef.current = null;
      }
      stopCamera();
      setCameraError(null);
      setDecodeFeedback(null);
      setScanState('scanning');
      setCapturedCodePreview(null);
      return;
    }

    if (mode !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera stream unavailable in this browser. Upload a barcode photo or select a tag below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);

        const BarcodeDetCtor = (window as unknown as {
          BarcodeDetector?: new (opts?: { formats: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
          };
        }).BarcodeDetector;
        let detector: { detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> } | null = null;
        if (BarcodeDetCtor) {
          try {
            detector = new BarcodeDetCtor({
              formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a'],
            });
          } catch {
            detector = new BarcodeDetCtor({ formats: ['qr_code'] });
          }
        }

        timerRef.current = window.setInterval(async () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth || 480;
          const h = video.videoHeight || 360;
          if (!w || !h) return;

          if (detector) {
            try {
              const found = await detector.detect(video);
              if (found && found[0]?.rawValue) {
                handleSuccessCapture(found[0].rawValue);
                return;
              }
            } catch {
              // Fallback to jsQR canvas frame below
            }
          }

          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            handleSuccessCapture(decoded.data);
          }
        }, 180);
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission unavailable. Use image upload, manual barcode entry, or quick floor tags below.');
        }
      }
    }

    startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, mode]);

  async function handleImageFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDecodeFeedback(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          handleSuccessCapture(decoded.data);
        } else {
          setDecodeFeedback('No readable QR or barcode found in the selected image. Try a clearer crop or enter the tag ID.');
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] p-5 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>{title}</span>
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Align a rack component QR or barcode inside the pulsing optical frame, upload a photo, or select a floor tag.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute scan sound' : 'Enable scan sound'}
              title={soundEnabled ? 'Success chime enabled' : 'Success chime muted'}
              data-sound-enabled={soundEnabled ? 'true' : 'false'}
              data-sound-played={soundPlayedCount}
              className="p-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--brand-interactive)]" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR scanner"
              className="p-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scanner Mode Toggle */}
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => setMode('camera')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-md border font-semibold ${
              mode === 'camera'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Live Camera / Photo</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-md border font-semibold ${
              mode === 'manual'
                ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Manual Code / Quick Tag</span>
          </button>
        </div>

        {(mode === 'camera' || scanState === 'captured') && (
          <div className="space-y-3">
            <div className="relative rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[#090F1E] aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {!cameraActive && scanState !== 'captured' && (
                <div className="absolute inset-x-0 bottom-2 px-4 text-center text-[11px] text-slate-300/90 flex items-center justify-center gap-1.5 z-10">
                  <VideoOff className="w-3.5 h-3.5 text-[#9CD9E7] shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {cameraError || 'Optical scanner ready · waiting for camera or barcode input'}
                  </span>
                </div>
              )}

              {/* Smooth Pulsing Scanning Reticle / Capture Lock Frame */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  data-testid="qr-scanner-frame"
                  data-scan-state={scanState}
                  className={`relative w-40 h-40 rounded-xl border-2 transition-colors duration-200 flex items-center justify-center ${
                    scanState === 'captured'
                      ? 'border-emerald-400 bg-emerald-500/15 mm-scan-capture-burst'
                      : 'border-[#9CD9E7]/85 mm-scan-frame-pulse'
                  }`}
                >
                  {/* Crisp Optical Corner Brackets */}
                  <span className={`absolute -top-1 -left-1 w-4 h-4 border-t-3 border-l-3 rounded-tl ${scanState === 'captured' ? 'border-emerald-400' : 'border-[#9CD9E7]'}`} />
                  <span className={`absolute -top-1 -right-1 w-4 h-4 border-t-3 border-r-3 rounded-tr ${scanState === 'captured' ? 'border-emerald-400' : 'border-[#9CD9E7]'}`} />
                  <span className={`absolute -bottom-1 -left-1 w-4 h-4 border-b-3 border-l-3 rounded-bl ${scanState === 'captured' ? 'border-emerald-400' : 'border-[#9CD9E7]'}`} />
                  <span className={`absolute -bottom-1 -right-1 w-4 h-4 border-b-3 border-r-3 rounded-br ${scanState === 'captured' ? 'border-emerald-400' : 'border-[#9CD9E7]'}`} />

                  {scanState === 'scanning' ? (
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-gradient-to-r from-transparent via-[#9CD9E7] to-transparent mm-scan-laser"
                    />
                  ) : (
                    <div
                      data-testid="qr-scanner-verified-badge"
                      className="flex flex-col items-center gap-1 text-emerald-300 px-2 text-center mm-badge-pop"
                    >
                      <div className="relative mm-badge-ripple rounded-full p-2 bg-emerald-500/25 border border-emerald-400/70">
                        <span aria-hidden="true" className="mm-ripple-wave-1" />
                        <span aria-hidden="true" className="mm-ripple-wave-2" />
                        <CheckCircle2 className="w-7 h-7 text-emerald-300 relative z-10" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] font-display font-bold tracking-wide uppercase">
                        Verified &amp; Captured
                      </span>
                      {capturedCodePreview && (
                        <span className="font-mono text-[10px] text-white/90 truncate max-w-[136px]">
                          {capturedCodePreview}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {mode === 'camera' && (
              <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-md border border-dashed border-[var(--brand-primary)] bg-[var(--surface-elevated)] text-xs font-semibold cursor-pointer hover:opacity-90">
                <Upload className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Scan QR / Barcode From Camera Snapshot</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageFileUpload}
                  className="sr-only"
                />
              </label>
            )}
            {decodeFeedback && (
              <div className="text-xs text-rose-500 font-medium">{decodeFeedback}</div>
            )}
          </div>
        )}

        {/* Always-accessible Manual Input & Quick Floor Tags */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualInput.trim()) {
              handleSuccessCapture(manualInput.trim());
            }
          }}
          className="space-y-2 text-xs pt-1 border-t border-[var(--border-subtle)]"
        >
          <label className="block font-semibold text-[var(--text-secondary)]">
            Or Enter QR Code ID / Rack SKU / Scanned Barcode
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="e.g. QR-PR-401 or MM-UPR-90X70-6000"
              className="flex-1 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
            />
            <button
              type="submit"
              disabled={scanState === 'captured'}
              className="px-4 py-2 rounded-md text-white font-semibold shrink-0 disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Load QR
            </button>
          </div>
        </form>

        {quickPicks.length > 0 && (
          <div className="space-y-1.5 text-xs">
            <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Quick Scan Floor Tags
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {quickPicks.slice(0, 6).map((pick) => (
                <button
                  key={pick.qrCodeId}
                  type="button"
                  disabled={scanState === 'captured'}
                  onClick={() => handleSuccessCapture(pick.qrPayload)}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] hover:border-[var(--brand-primary)] text-left disabled:opacity-60"
                >
                  <span className="truncate font-medium">{pick.label}</span>
                  <span className="font-mono text-[10px] text-[var(--brand-interactive)] shrink-0">
                    {pick.qrCodeId}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export { CheckCircle2 };
