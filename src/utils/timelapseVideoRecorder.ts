import type { CallRecord, MapCaptureBridge } from '../types/callRecord';
import { formatKoreanClock, formatKoreanDateWithDay } from './callDataParser';

export interface RecordTimelapseOptions {
  bridge: MapCaptureBridge;
  records: CallRecord[];
  startMs: number;
  endMs: number;
  isFiltered: boolean;
  showRouteLine: boolean;
  showIpLinks: boolean;
  durationSec?: number;
  onProgress?: (ratio: number, currentMs: number) => void;
  signal?: AbortSignal;
}

function chooseMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function drawPhoneIcon(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x - 6, y - 6);
  ctx.scale(0.5, 0.5);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = new Path2D(
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
  );
  ctx.stroke(path);
  ctx.restore();
}

function drawChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(-4, -3.5);
  ctx.lineTo(3, 0);
  ctx.lineTo(-4, 3.5);
  ctx.fillStyle = '#003478';
  ctx.fill();
  ctx.restore();
}

/**
 * Composites the live MapLibre canvas with route lines, IP links, active phone markers,
 * ripples, and timestamp/filter HUD into a downloadable WebM video.
 */
export async function recordTimelapseToWebM({
  bridge,
  records,
  startMs,
  endMs,
  isFiltered,
  showRouteLine,
  showIpLinks,
  durationSec = 6,
  onProgress,
  signal,
}: RecordTimelapseOptions): Promise<{ blob: Blob; filename: string; aborted: boolean }> {
  const mapCanvas = bridge.getCanvas();
  if (!mapCanvas) {
    throw new Error('지도 캔버스를 찾을 수 없습니다.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('현재 브라우저에서 비디오 녹화(MediaRecorder)를 지원하지 않습니다.');
  }

  const size = bridge.getSize();
  const outW = Math.max(640, Math.round(Number.isFinite(size.width) ? size.width : 640));
  const outH = Math.max(360, Math.round(Number.isFinite(size.height) ? size.height : 360));

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  if (typeof offscreen.captureStream !== 'function') {
    throw new Error('현재 브라우저에서 캔버스 스트림 캡처(captureStream)를 지원하지 않습니다.');
  }
  const ctx = offscreen.getContext('2d');
  if (!ctx) throw new Error('오프스크린 캔버스 초기화에 실패했습니다.');

  const safeStartMs = Number.isFinite(startMs) ? startMs : 0;
  const safeEndMs = Number.isFinite(endMs) ? Math.max(safeStartMs, endMs) : safeStartMs;

  const validRecords = [...records]
    .filter(
      (r) =>
        Number.isFinite(r.lat) &&
        Number.isFinite(r.lng) &&
        Number.isFinite(r.timestamp) &&
        r.timestamp >= safeStartMs &&
        r.timestamp <= safeEndMs,
    )
    .sort((a, b) => a.timestamp - b.timestamp || a.seq - b.seq);

  if (validRecords.length === 0) {
    throw new Error('선택한 구간에 유효한 좌표 레코드가 없어 비디오를 생성할 수 없습니다.');
  }

  const stream = offscreen.captureStream(30);
  const mimeType = chooseMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000 })
      : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('비디오 인코더 초기화에 실패했습니다. 다른 브라우저로 시도해 주세요.');
  }

  const chunks: BlobPart[] = [];
  let recorderError: Error | null = null;
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.onerror = () => {
    recorderError = new Error('비디오 녹화 중 인코딩 오류가 발생했습니다.');
  };

  const stopPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(150);

  const totalFrames = Math.max(30, Math.round(durationSec * 30));
  const frameIntervalMs = 1000 / 30;
  const span = Math.max(1, safeEndMs - safeStartMs);
  let aborted = false;

  const drawFrame = (progress: number, nowMs: number) => {
    ctx.clearRect(0, 0, outW, outH);

    // 1. Draw live map base image (handles Retina DPR cleanly)
    try {
      ctx.drawImage(mapCanvas, 0, 0, outW, outH);
    } catch {
      ctx.fillStyle = '#e8edf5';
      ctx.fillRect(0, 0, outW, outH);
    }

    const activeRecords = validRecords.filter((r) => r.timestamp <= nowMs);

    // 2. Route path line + directional chevrons
    if (showRouteLine && activeRecords.length >= 2) {
      const pts: { x: number; y: number }[] = [];
      for (const r of activeRecords) {
        const p = bridge.project(r.lng, r.lat);
        if (!p) continue;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 2) pts.push(p);
      }
      if (pts.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0,52,120,0.9)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();

        for (let i = 1; i < pts.length; i += 1) {
          const a = pts[i - 1];
          const b = pts[i];
          if (Math.hypot(b.x - a.x, b.y - a.y) > 28) {
            drawChevron(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x));
          }
        }
      }
    }

    // 3. Same-IP dashed links
    if (showIpLinks && activeRecords.length >= 2) {
      const byIp = new Map<string, { x: number; y: number }[]>();
      for (const r of activeRecords) {
        if (!r.ipAddress) continue;
        const p = bridge.project(r.lng, r.lat);
        if (!p) continue;
        const list = byIp.get(r.ipAddress) ?? [];
        list.push(p);
        byIp.set(r.ipAddress, list);
      }
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = 'rgba(194,65,12,0.85)';
      ctx.lineWidth = 2.2;
      for (const pts of byIp.values()) {
        if (pts.length < 2) continue;
        for (let i = 1; i < pts.length; i += 1) {
          ctx.beginPath();
          ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. Phone icon markers grouped by caller
    const byCaller = new Map<string, CallRecord[]>();
    for (const r of activeRecords) {
      const arr = byCaller.get(r.callerNumber) ?? [];
      arr.push(r);
      byCaller.set(r.callerNumber, arr);
    }
    const latestRec = activeRecords[activeRecords.length - 1] ?? null;

    for (const [caller, list] of byCaller.entries()) {
      const last = list[list.length - 1];
      const p = bridge.project(last.lng, last.lat);
      if (!p) continue;
      const isVoip = last.extractType === '지능망' || Boolean(last.ipAddress);
      const isLatest = latestRec !== null && last.id === latestRec.id;

      // Expanding pulse ring for latest triggered call
      if (isLatest) {
        const pulse = (progress * 10) % 1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13 + pulse * 20, 0, Math.PI * 2);
        ctx.strokeStyle = isVoip
          ? `rgba(194,65,12,${(1 - pulse) * 0.75})`
          : `rgba(36,107,235,${(1 - pulse) * 0.75})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // Marker circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, isLatest ? 15 : 13, 0, Math.PI * 2);
      ctx.fillStyle = isVoip ? '#c2410c' : '#246beb';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();

      drawPhoneIcon(ctx, p.x, p.y);

      if (list.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x + 11, p.y - 11, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = '#062864';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(list.length), p.x + 11, p.y - 10.5);
        ctx.restore();
      }

      // Compact caller label
      ctx.save();
      ctx.font = '600 10px monospace';
      const label = caller;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      const bx = p.x - tw / 2 - 4;
      const by = p.y + 18;
      ctx.fillRect(bx, by, tw + 8, 15);
      ctx.strokeRect(bx, by, tw + 8, 15);
      ctx.fillStyle = '#1f242d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, p.x, by + 7.5);
      ctx.restore();
    }

    // 5. Clean HUD overlay (timestamp + cumulative count + filter scope)
    const hudX = 16;
    const hudY = 16;
    const hudW = 318;
    const hudH = 54;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.fillRect(hudX, hudY, hudW, hudH);
    ctx.strokeRect(hudX, hudY, hudW, hudH);

    ctx.fillStyle = '#062864';
    ctx.font = '700 14px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `${formatKoreanDateWithDay(nowMs)} ${formatKoreanClock(nowMs)}`,
      hudX + 12,
      hudY + 10,
    );

    ctx.fillStyle = '#475569';
    ctx.font = '500 11px sans-serif';
    ctx.fillText(
      `${isFiltered ? '필터 구간' : '전체 구간'} · 누적 ${activeRecords.length} / ${validRecords.length}건`,
      hudX + 12,
      hudY + 32,
    );
    ctx.restore();

    // Bottom progress hairline
    ctx.save();
    ctx.fillStyle = 'rgba(6,40,100,0.15)';
    ctx.fillRect(0, outH - 4, outW, 4);
    ctx.fillStyle = '#062864';
    ctx.fillRect(0, outH - 4, outW * progress, 4);
    ctx.restore();
  };

  try {
    for (let frame = 0; frame <= totalFrames; frame += 1) {
      if (recorderError) throw recorderError;
      if (signal?.aborted) {
        aborted = true;
        break;
      }
      const progress = frame / totalFrames;
      const nowMs = safeStartMs + span * progress;
      drawFrame(progress, nowMs);
      onProgress?.(progress, nowMs);
      await new Promise((r) => window.setTimeout(r, frameIntervalMs));
    }

    // Hold final frame slightly so viewer sees complete route
    if (!aborted && !recorderError) {
      drawFrame(1, safeEndMs);
      await new Promise((r) => window.setTimeout(r, 320));
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
      await stopPromise;
    }
    stream.getTracks().forEach((t) => t.stop());
  }

  if (recorderError) {
    throw recorderError;
  }

  const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
  if (blob.size === 0) {
    throw new Error('녹화된 비디오 데이터가 비어 있습니다. 다시 시도해 주세요.');
  }
  const dateTag = new Date().toISOString().slice(0, 10);
  const scopeTag = isFiltered ? '필터구간' : '전체구간';
  const filename = `CCOP_타임랩스_${scopeTag}_${dateTag}.webm`;
  return { blob, filename, aborted };
}
