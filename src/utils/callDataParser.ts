import type { BurnerFinding, CallRecord } from '../types/callRecord';

interface GeoLookupEntry {
  lat: number;
  lng: number;
  label: string;
  source: string;
}

/**
 * Known Korean exchange prefix / caller number estimates derived from
 * regional KT area code + exchange numbering plans.
 */
const EXACT_CALLER_GEO: Record<string, GeoLookupEntry> = {
  '02-2050-0615': {
    lat: 37.5013,
    lng: 127.0397,
    label: '서울 강남구 역삼동 (지능망)',
    source: '국번 02-2050 · IP 59.18.56.6 추정',
  },
  '02-525-0049': {
    lat: 37.4813,
    lng: 126.9977,
    label: '서울 서초구 방배동',
    source: '추출지역 서울 · 국번 02-525 추정',
  },
  '031-859-0782': {
    lat: 37.826,
    lng: 127.058,
    label: '경기 양주시 덕정동 일대',
    source: '추출지역 경기/강원 · 국번 031-859 추정',
  },
  '033-332-0083': {
    lat: 37.3705,
    lng: 128.39,
    label: '강원 평창군 평창읍',
    source: '추출지역 경기/강원 · 국번 033-332 추정',
  },
  '051-647-0980': {
    lat: 35.1294,
    lng: 129.0454,
    label: '부산 동구 범일동',
    source: '추출지역 부산/경남 · 국번 051-647 추정',
  },
  '02-774-0232': {
    lat: 37.5625,
    lng: 126.9822,
    label: '서울 중구 명동·을지로',
    source: '추출지역 서울 · 국번 02-774 추정',
  },
  '02-774-0478': {
    lat: 37.5582,
    lng: 126.9768,
    label: '서울 중구 남창동',
    source: '추출지역 서울 · 국번 02-774 추정',
  },
  '02-774-0999': {
    lat: 37.5608,
    lng: 126.9721,
    label: '서울 중구 회현동',
    source: '추출지역 서울 · 국번 02-774 추정',
  },
  '031-217-0505': {
    lat: 37.274,
    lng: 127.039,
    label: '경기 수원시 영통·팔달구',
    source: '추출지역 서울(시내) · 국번 031-217 추정',
  },
  '031-584-0884': {
    lat: 37.7376,
    lng: 127.4191,
    label: '경기 가평군 청평면',
    source: '추출지역 서울(시내) · 국번 031-584 추정',
  },
  '070-4291-0444': {
    lat: 37.5665,
    lng: 126.978,
    label: '서울 중구 (지능망 VoIP)',
    source: '지능망 IP 59.18.56.6 · 발신번호 기준 추정',
  },
};

const AREA_CODE_FALLBACK: Record<string, { lat: number; lng: number; label: string }> = {
  '02': { lat: 37.5665, lng: 126.978, label: '서울특별시' },
  '031': { lat: 37.2636, lng: 127.0286, label: '경기도' },
  '032': { lat: 37.4563, lng: 126.7052, label: '인천광역시' },
  '033': { lat: 37.8813, lng: 127.7298, label: '강원도' },
  '041': { lat: 36.8151, lng: 127.1139, label: '충청남도' },
  '042': { lat: 36.3504, lng: 127.3845, label: '대전광역시' },
  '043': { lat: 36.6424, lng: 127.489, label: '충청북도' },
  '044': { lat: 36.48, lng: 127.289, label: '세종특별자치시' },
  '051': { lat: 35.1796, lng: 129.0756, label: '부산광역시' },
  '052': { lat: 35.5384, lng: 129.3114, label: '울산광역시' },
  '053': { lat: 35.8714, lng: 128.6014, label: '대구광역시' },
  '054': { lat: 36.5684, lng: 128.7294, label: '경상북도' },
  '055': { lat: 35.2279, lng: 128.6811, label: '경상남도' },
  '061': { lat: 34.8118, lng: 126.3922, label: '전라남도' },
  '062': { lat: 35.1595, lng: 126.8526, label: '광주광역시' },
  '063': { lat: 35.8242, lng: 127.148, label: '전라북도' },
  '064': { lat: 33.4996, lng: 126.5312, label: '제주특별자치도' },
  '070': { lat: 37.541, lng: 126.9882, label: '인터넷전화(VoIP)' },
};

function deterministicOffset(seed: string): [number, number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const latOff = (((hash & 0xff) / 255) - 0.5) * 0.08;
  const lngOff = ((((hash >> 8) & 0xff) / 255) - 0.5) * 0.08;
  return [latOff, lngOff];
}

export function resolveCallerGeo(callerNumber: string, region: string, ipAddress: string): GeoLookupEntry {
  const exact = EXACT_CALLER_GEO[callerNumber];
  if (exact) return exact;

  const prefix3 = callerNumber.split('-')[0] || '';
  const area = AREA_CODE_FALLBACK[prefix3] ?? { lat: 36.5, lng: 127.8, label: region || '위치 미상' };
  const [dLat, dLng] = deterministicOffset(callerNumber);
  return {
    lat: area.lat + dLat,
    lng: area.lng + dLng,
    label: region ? `${region} (${area.label})` : area.label,
    source: ipAddress ? `지역번호 ${prefix3} · IP ${ipAddress} 추정` : `지역번호 ${prefix3} 기준 추정`,
  };
}

function cleanCell(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/^['"\s]+/, '').replace(/['"\s]+$/, '').trim();
}

function parseTimestampMs(dateStr: string, timeStr: string): number {
  const cleanDate = dateStr.replace(/\./g, '-');
  const iso = `${cleanDate}T${timeStr || '00:00:00'}+09:00`;
  const parsed = Date.parse(iso);
  if (!Number.isNaN(parsed)) return parsed;
  const fallback = Date.parse(`${cleanDate} ${timeStr || '00:00:00'}`);
  return Number.isNaN(fallback) ? Date.now() : fallback;
}

/**
 * Decode raw ArrayBuffer supporting both EUC-KR/CP949 (Korean telecom standard)
 * and UTF-8 (with or without BOM).
 */
export function decodeKoreanCsv(buffer: ArrayBuffer): string {
  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  const utf8Text = utf8Decoder.decode(buffer);
  const replacementCount = (utf8Text.match(/\uFFFD/g) || []).length;

  if (replacementCount === 0 && (utf8Text.includes('발신번호') || utf8Text.includes('업체명'))) {
    return utf8Text.replace(/^\uFEFF/, '');
  }

  try {
    const euckrDecoder = new TextDecoder('euc-kr');
    const euckrText = euckrDecoder.decode(buffer);
    if (euckrText.includes('발신번호') || euckrText.includes('업체명') || euckrText.includes('통화')) {
      return euckrText;
    }
    return utf8Text.replace(/^\uFEFF/, '');
  } catch {
    return utf8Text.replace(/^\uFEFF/, '');
  }
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

/**
 * Note: The attached CSV file uses CR/LF or concatenated rows. Split robustly on
 * both standard newlines and edge-case concatenated records (`KT유선,` / header).
 */
function splitCsvRows(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) return lines;

  // Fallback for single-line files where line breaks were stripped
  const parts = normalized.split(/(?=KT유선,|SKT,|LGU\+,|KT,|SKB,|LG유플러스,)/g).map((s) => s.trim()).filter(Boolean);
  return parts;
}

export function parseCallCsvText(text: string): CallRecord[] {
  const lines = splitCsvRows(text);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => cleanCell(h));
  const idx = (names: string[], fallbackIndex: number) => {
    const found = headers.findIndex((h) => names.some((n) => h.includes(n)));
    return found >= 0 ? found : fallbackIndex;
  };

  const colCarrier = idx(['업체명', '통신사'], 0);
  const colSeq = idx(['순번'], 1);
  const colExtract = idx(['추출구분'], 2);
  const colRegion = idx(['추출지역'], 3);
  const colScope = idx(['제공범위'], 4);
  const colDir = idx(['발착구분'], 5);
  const colCaller = idx(['발신번호'], 6);
  const colDate = idx(['통화월일', '일자'], 7);
  const colTime = idx(['통화시분초', '시각', '시간'], 8);
  const colCallee = idx(['착신번호'], 9);
  const colDur = idx(['통화초'], 10);
  const colCountry = idx(['국가명'], 11);
  const colIntel = idx(['지능망번호'], 12);
  const colBilling = idx(['과금번호'], 13);
  const colIp = idx(['IP번호', 'IP'], 14);

  const records: CallRecord[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const row = parseCsvLine(lines[i]);
    if (row.length < 10) continue;

    const carrier = cleanCell(row[colCarrier]);
    const seq = Number.parseInt(cleanCell(row[colSeq]), 10) || i;
    const extractType = cleanCell(row[colExtract]) || '일반전화';
    const region = cleanCell(row[colRegion]);
    const scope = cleanCell(row[colScope]);
    const direction = cleanCell(row[colDir]) || '착신';
    const callerNumber = cleanCell(row[colCaller]);
    const callDate = cleanCell(row[colDate]);
    const callTime = cleanCell(row[colTime]);
    const calleeNumber = cleanCell(row[colCallee]);
    const durationSec = Number.parseFloat(cleanCell(row[colDur])) || 0;
    const country = cleanCell(row[colCountry]);
    const intelligentNumber = cleanCell(row[colIntel]);
    const billingNumber = cleanCell(row[colBilling]);
    const ipAddress = cleanCell(row[colIp]);

    if (!callerNumber || !callDate) continue;

    const timestamp = parseTimestampMs(callDate, callTime);
    const geo = resolveCallerGeo(callerNumber, region, ipAddress);

    records.push({
      id: `call-${seq}-${timestamp}-${callerNumber}`,
      carrier,
      seq,
      extractType,
      region,
      scope,
      direction,
      callerNumber,
      callDate,
      callTime,
      timestamp,
      calleeNumber,
      durationSec,
      country,
      intelligentNumber,
      billingNumber,
      ipAddress,
      lat: geo.lat,
      lng: geo.lng,
      locationLabel: geo.label,
      locationSource: geo.source,
      coordStatus: 'inferred',
      rawLat: '',
      rawLng: '',
      rawCoordError: '원본 위경도 컬럼 없음',
      extraFields: {},
    });
  }

  return records.sort((a, b) => a.timestamp - b.timestamp || a.seq - b.seq);
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

export function formatKoreanDateWithDay(ms: number): string {
  // Format in KST (+09:00) so timestamps always match the CSV verbatim
  const kst = new Date(ms + 9 * 3600 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  const day = WEEKDAYS_KO[kst.getUTCDay()];
  return `${y}.${m}.${d} (${day})`;
}

export function formatKoreanClock(ms: number, withSeconds = true): string {
  const kst = new Date(ms + 9 * 3600 * 1000);
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  if (!withSeconds) return `${hh}:${mm}`;
  const ss = String(kst.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatCompactTimestamp(ms: number): string {
  const kst = new Date(ms + 9 * 3600 * 1000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm}`;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, seconds);
  const mins = Math.floor(total / 60);
  const rem = total - mins * 60;
  const remFormatted = Number.isInteger(rem) ? String(rem) : rem.toFixed(1);
  if (mins === 0) return `${remFormatted}초`;
  return `${mins}분 ${remFormatted}초`;
}

export function buildDensityBuckets(records: CallRecord[], minMs: number, maxMs: number, bucketCount = 56): number[] {
  const counts = new Array<number>(bucketCount).fill(0);
  if (records.length === 0 || maxMs <= minMs) return counts;
  const span = maxMs - minMs;

  for (const r of records) {
    const ratio = (r.timestamp - minMs) / span;
    const idx = Math.min(bucketCount - 1, Math.max(0, Math.floor(ratio * bucketCount)));
    counts[idx] += 1;
  }

  const maxCount = Math.max(...counts, 1);
  return counts.map((c) => c / maxCount);
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function analyzeBurnerPatterns(records: CallRecord[]): BurnerFinding[] {
  const findings: BurnerFinding[] = [];

  // 1. Shared IP address across records / multiple caller numbers
  const byIp = new Map<string, CallRecord[]>();
  for (const r of records) {
    if (!r.ipAddress) continue;
    const list = byIp.get(r.ipAddress) ?? [];
    list.push(r);
    byIp.set(r.ipAddress, list);
  }
  for (const [ip, list] of byIp.entries()) {
    const callers = Array.from(new Set(list.map((r) => r.callerNumber)));
    if (list.length >= 2) {
      findings.push({
        id: `ip-${ip}`,
        category: '동일 IP 공유',
        severity: callers.length >= 2 ? 'high' : 'medium',
        title: `동일 발신 IP(${ip})에서 ${list.length}건 발생`,
        description:
          callers.length >= 2
            ? `${callers.join(', ')} 등 서로 다른 ${callers.length}개 발신번호가 동일 IP(${ip}) 지능망을 공유하여 통화를 시도했습니다.`
            : `${callers[0]} 번호가 IP(${ip}) 지능망을 통해 반복 발신되었습니다.`,
        keyIdentifier: ip,
        recordCount: list.length,
        records: list,
        lat: list[0].lat,
        lng: list[0].lng,
      });
    }
  }

  // 2. Repeated caller numbers
  const byCaller = new Map<string, CallRecord[]>();
  for (const r of records) {
    const list = byCaller.get(r.callerNumber) ?? [];
    list.push(r);
    byCaller.set(r.callerNumber, list);
  }
  for (const [caller, list] of byCaller.entries()) {
    if (list.length >= 2) {
      const callees = Array.from(new Set(list.map((r) => r.calleeNumber)));
      findings.push({
        id: `caller-${caller}`,
        category: '반복 발신',
        severity: list.length >= 3 ? 'high' : 'medium',
        title: `발신번호 ${caller} · ${list.length}회 반복 통화`,
        description: `착신번호 ${callees.join(', ')} 대상으로 총 ${formatDuration(
          list.reduce((s, x) => s + x.durationSec, 0),
        )} 통화가 집중 기록되었습니다.`,
        keyIdentifier: caller,
        recordCount: list.length,
        records: list,
        lat: list[0].lat,
        lng: list[0].lng,
      });
    }
  }

  // 3. Short-interval burst calls targeting same callee within 60 min
  const byCallee = new Map<string, CallRecord[]>();
  for (const r of records) {
    const list = byCallee.get(r.calleeNumber) ?? [];
    list.push(r);
    byCallee.set(r.calleeNumber, list);
  }
  for (const [callee, list] of byCallee.entries()) {
    const sorted = [...list].sort((a, b) => a.timestamp - b.timestamp);
    let cluster: CallRecord[] = [];
    for (let i = 0; i < sorted.length; i += 1) {
      if (cluster.length === 0) {
        cluster = [sorted[i]];
      } else {
        const prev = cluster[cluster.length - 1];
        if (sorted[i].timestamp - prev.timestamp <= 60 * 60 * 1000) {
          cluster.push(sorted[i]);
        } else {
          if (cluster.length >= 3) {
            findings.push({
              id: `burst-${callee}-${cluster[0].seq}`,
              category: '단시간 연속 발신',
              severity: 'high',
              title: `착신 ${callee} 대상 단시간 연속 ${cluster.length}건`,
              description: `${cluster[0].callDate} ${cluster[0].callTime} ~ ${cluster[cluster.length - 1].callTime} 구간 내 1시간 이내 연속 발신이 감지되었습니다.`,
              keyIdentifier: callee,
              recordCount: cluster.length,
              records: [...cluster],
              lat: cluster[0].lat,
              lng: cluster[0].lng,
            });
          }
          cluster = [sorted[i]];
        }
      }
    }
    if (cluster.length >= 3) {
      findings.push({
        id: `burst-${callee}-${cluster[0].seq}`,
        category: '단시간 연속 발신',
        severity: 'high',
        title: `착신 ${callee} 대상 단시간 연속 ${cluster.length}건`,
        description: `${cluster[0].callDate} ${cluster[0].callTime} ~ ${cluster[cluster.length - 1].callTime} 구간 내 1시간 이내 연속 발신이 감지되었습니다.`,
        keyIdentifier: callee,
        recordCount: cluster.length,
        records: [...cluster],
        lat: cluster[0].lat,
        lng: cluster[0].lng,
      });
    }
  }

  return findings;
}

export function exportRecordsToCsv(records: CallRecord[], filename: string): void {
  const headers = [
    '업체명',
    '순번',
    '추출구분',
    '추출지역',
    '제공범위',
    '발착구분',
    '발신번호',
    '통화월일',
    '통화시분초',
    '착신번호',
    '통화초(1/10)',
    '국가명',
    '지능망번호',
    '과금번호',
    'IP번호',
    '추정위치',
  ];

  const escape = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) =>
    [
      r.carrier,
      r.seq,
      r.extractType,
      r.region,
      r.scope,
      r.direction,
      r.callerNumber,
      r.callDate,
      r.callTime,
      r.calleeNumber,
      r.durationSec,
      r.country,
      r.intelligentNumber,
      r.billingNumber,
      r.ipAddress,
      r.locationLabel,
    ]
      .map(escape)
      .join(','),
  );

  const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
