import type * as GeoJSON from 'geojson';
import type { PoiLayerState } from '../types/callRecord';

export interface PoiPoint {
  id: string;
  kind: keyof PoiLayerState;
  name: string;
  lat: number;
  lng: number;
  address: string;
}

/**
 * Fallback simplified South Korea coastline & major islands GeoJSON
 * so the map remains legible even if external raster tiles are blocked or slow.
 */
export const SOUTH_KOREA_FALLBACK_GEOJSON: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: '대한민국' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [126.15, 37.98],
            [126.68, 38.28],
            [127.45, 38.26],
            [128.35, 38.58],
            [128.65, 38.05],
            [129.02, 37.55],
            [129.38, 37.06],
            [129.45, 36.45],
            [129.58, 36.02],
            [129.42, 35.51],
            [129.24, 35.15],
            [128.98, 35.06],
            [128.56, 35.09],
            [128.12, 34.86],
            [127.72, 34.72],
            [127.25, 34.58],
            [126.78, 34.34],
            [126.25, 34.48],
            [126.18, 35.12],
            [126.35, 35.62],
            [126.52, 36.05],
            [126.48, 36.48],
            [126.18, 36.82],
            [126.65, 37.04],
            [126.68, 37.42],
            [126.44, 37.65],
            [126.15, 37.98],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: '제주도' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [126.18, 33.36],
            [126.55, 33.56],
            [126.95, 33.48],
            [126.92, 33.28],
            [126.52, 33.21],
            [126.18, 33.36],
          ],
        ],
      },
    },
  ],
};

/**
 * Sample regional reference POIs around the caller coordinates for the left Layer panel toggles.
 */
export const REFERENCE_POIS: PoiPoint[] = [
  // 경찰서
  { id: 'pol-1', kind: 'police', name: '서울남대문경찰서', lat: 37.5547, lng: 126.9735, address: '서울 중구 한강대로 410' },
  { id: 'pol-2', kind: 'police', name: '서울서초경찰서', lat: 37.4956, lng: 127.0052, address: '서울 서초구 반포대로 179' },
  { id: 'pol-3', kind: 'police', name: '서울강남경찰서', lat: 37.5094, lng: 127.0670, address: '서울 강남구 테헤란로114길 11' },
  { id: 'pol-4', kind: 'police', name: '수원남부경찰서', lat: 37.2720, lng: 127.0545, address: '경기 수원시 영통구 매봉로 52' },
  { id: 'pol-5', kind: 'police', name: '양주경찰서', lat: 37.8295, lng: 127.0432, address: '경기 양주시 평화로 1699' },
  { id: 'pol-6', kind: 'police', name: '가평경찰서', lat: 37.8315, lng: 127.5105, address: '경기 가평군 가평읍 석봉로 187' },
  { id: 'pol-7', kind: 'police', name: '평창경찰서', lat: 37.3672, lng: 128.3932, address: '강원 평창군 평창읍 하리 10' },
  { id: 'pol-8', kind: 'police', name: '부산동부경찰서', lat: 35.1268, lng: 129.0468, address: '부산 동구 중앙대로 387' },
  // 은행
  { id: 'bnk-1', kind: 'bank', name: 'KB국민은행 명동영업부', lat: 37.5638, lng: 126.9825, address: '서울 중구 남대문로 84' },
  { id: 'bnk-2', kind: 'bank', name: '신한은행 서초중앙지점', lat: 37.4882, lng: 127.0091, address: '서울 서초구 반포대로 122' },
  { id: 'bnk-3', kind: 'bank', name: '우리은행 역삼역지점', lat: 37.5008, lng: 127.0365, address: '서울 강남구 테헤란로 152' },
  { id: 'bnk-4', kind: 'bank', name: '하나은행 영통금융센터', lat: 37.2562, lng: 127.0718, address: '경기 수원시 영통구 봉영로 1605' },
  { id: 'bnk-5', kind: 'bank', name: '부산은행 범일동지점', lat: 35.1370, lng: 129.0598, address: '부산 동구 범일로 96' },
  // CCTV
  { id: 'cctv-1', kind: 'cctv', name: '남대문시장 방범 CCTV #04', lat: 37.5594, lng: 126.9776, address: '서울 중구 남창동' },
  { id: 'cctv-2', kind: 'cctv', name: '회현사거리 교통 CCTV #12', lat: 37.5582, lng: 126.9799, address: '서울 중구 회현동' },
  { id: 'cctv-3', kind: 'cctv', name: '방배역 출입구 CCTV #02', lat: 37.4819, lng: 126.9968, address: '서울 서초구 방배동' },
  { id: 'cctv-4', kind: 'cctv', name: '역삼테헤란로 CCTV #18', lat: 37.5021, lng: 127.0412, address: '서울 강남구 역삼동' },
  { id: 'cctv-5', kind: 'cctv', name: '부산역 광장 방범 CCTV #07', lat: 35.1155, lng: 129.0414, address: '부산 동구 초량동' },
  // 공공 와이파이
  { id: 'wifi-1', kind: 'wifi', name: '명동관광특구 공공WiFi', lat: 37.5625, lng: 126.9852, address: '서울 중구 명동길' },
  { id: 'wifi-2', kind: 'wifi', name: '강남역 지하상가 공공WiFi', lat: 37.4981, lng: 127.0276, address: '서울 강남구 강남대로' },
  { id: 'wifi-3', kind: 'wifi', name: '수원월드컵경기장 공공WiFi', lat: 37.2862, lng: 127.0369, address: '경기 수원시 팔달구' },
  { id: 'wifi-4', kind: 'wifi', name: '부산항여객터미널 공공WiFi', lat: 35.1149, lng: 129.0493, address: '부산 동구 충장대로' },
];
