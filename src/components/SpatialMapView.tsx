import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type * as GeoJSON from 'geojson';
import { X, ArrowRight, Radio, Trash2, Ruler, AlertTriangle, RefreshCw } from 'lucide-react';
import type {
  BasemapMode,
  CallRecord,
  CallerMarkerGroup,
  LabelMode,
  MapCaptureBridge,
  PoiLayerState,
  SpatialVisLayer,
} from '../types/callRecord';
import { REFERENCE_POIS, SOUTH_KOREA_FALLBACK_GEOJSON } from '../data/southKoreaGeo';
import {
  formatDuration,
  formatKoreanClock,
  haversineKm,
} from '../utils/callDataParser';

// Ensure MapLibre resolves its Web Worker reliably under Vite pre-bundling and production builds.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface SpatialMapViewProps {
  groups: CallerMarkerGroup[];
  allRecords: CallRecord[];
  visibleRecords: CallRecord[];
  basemap: BasemapMode;
  labelMode: LabelMode;
  poiState: PoiLayerState;
  showRouteLine: boolean;
  showIpLinks: boolean;
  visLayers: SpatialVisLayer[];
  measureActive: boolean;
  selectedCallerNumber: string | null;
  focusTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  cameraFollow: boolean;
  isPlaying: boolean;
  onSelectCaller: (group: CallerMarkerGroup) => void;
  onExitMeasure: () => void;
  onMapReady?: (getCanvasDataUrl: () => string | null) => void;
  onCaptureBridgeReady?: (bridge: MapCaptureBridge) => void;
}

const NORMAL_TILES = 'https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

const POI_META: Record<keyof PoiLayerState, { label: string; color: string; short: string }> = {
  police: { label: '경찰서', color: '#003478', short: '警' },
  bank: { label: '은행', color: '#0f766e', short: '銀' },
  cctv: { label: 'CCTV', color: '#b45309', short: 'C' },
  wifi: { label: '공공WiFi', color: '#6d28d9', short: 'W' },
};

function buildCirclePolygon(
  lng: number,
  lat: number,
  radiusKm: number,
  steps = 36,
): GeoJSON.Position[] {
  const coords: GeoJSON.Position[] = [];
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    coords.push([lng + Math.cos(angle) * dLng, lat + Math.sin(angle) * dLat]);
  }
  return coords;
}

function buildSquarePolygon(lng: number, lat: number, halfDeg: number): GeoJSON.Position[] {
  return [
    [lng - halfDeg, lat - halfDeg],
    [lng + halfDeg, lat - halfDeg],
    [lng + halfDeg, lat + halfDeg],
    [lng - halfDeg, lat + halfDeg],
    [lng - halfDeg, lat - halfDeg],
  ];
}

function filterRecordsForLayer(records: CallRecord[], layer: SpatialVisLayer): CallRecord[] {
  return records.filter((r) => {
    if (layer.filterCaller && r.callerNumber !== layer.filterCaller) return false;
    if (layer.filterCallee && r.calleeNumber !== layer.filterCallee) return false;
    if (layer.filterCarrier && r.carrier !== layer.filterCarrier) return false;
    if (layer.filterExtractType && r.extractType !== layer.filterExtractType) return false;
    if (layer.filterRegion && r.region !== layer.filterRegion) return false;
    return true;
  });
}

function buildPhoneSvg(): string {
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
}

export const SpatialMapView: React.FC<SpatialMapViewProps> = ({
  groups,
  visibleRecords,
  basemap,
  labelMode,
  poiState,
  showRouteLine,
  showIpLinks,
  visLayers,
  measureActive,
  selectedCallerNumber,
  focusTarget,
  cameraFollow,
  isPlaying,
  onSelectCaller,
  onExitMeasure,
  onMapReady,
  onCaptureBridgeReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const markerSigRef = useRef<Map<string, string>>(new Map());
  const routeArrowMarkersRef = useRef<maplibregl.Marker[]>([]);
  const poiMarkersRef = useRef<maplibregl.Marker[]>([]);
  const measureMarkersRef = useRef<maplibregl.Marker[]>([]);
  const visLayerIdsRef = useRef<string[]>([]);

  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [popupGroup, setPopupGroup] = useState<CallerMarkerGroup | null>(null);
  const [popupAnchor, setPopupAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [styleLoaded, setStyleLoaded] = useState(false);
  const [mapInitError, setMapInitError] = useState<string | null>(null);
  const [webglLost, setWebglLost] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const measureActiveRef = useRef(measureActive);

  useEffect(() => {
    measureActiveRef.current = measureActive;
  }, [measureActive]);

  // Keep popupGroup synced with latest visibleRecords during playback
  useEffect(() => {
    if (!popupGroup) return;
    const updated = groups.find((g) => g.callerNumber === popupGroup.callerNumber);
    if (updated) {
      setPopupGroup(updated);
    } else {
      setPopupGroup(null);
    }
  }, [groups, popupGroup?.callerNumber]);

  // Initialize MapLibre GL map once with defensive WebGL/worker/tile exception handling
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        center: [127.45, 36.85],
        zoom: 7.2,
      attributionControl: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      style: {
        version: 8,
        sources: {
          'sk-fallback': {
            type: 'geojson',
            data: SOUTH_KOREA_FALLBACK_GEOJSON,
          },
          'basemap-normal': {
            type: 'raster',
            tiles: [NORMAL_TILES],
            tileSize: 256,
            attribution: '© OpenStreetMap · CARTO',
          },
          'basemap-satellite': {
            type: 'raster',
            tiles: [SATELLITE_TILES],
            tileSize: 256,
            attribution: '© Esri World Imagery',
          },
          'route-path-source': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'ip-links-source': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          'measure-line-source': {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          {
            id: 'bg-water',
            type: 'background',
            paint: { 'background-color': '#dbe7f3' },
          },
          {
            id: 'sk-fallback-fill',
            type: 'fill',
            source: 'sk-fallback',
            paint: {
              'fill-color': '#f3f5f8',
              'fill-outline-color': '#94a3b8',
            },
          },
          {
            id: 'sk-fallback-line',
            type: 'line',
            source: 'sk-fallback',
            paint: {
              'line-color': '#94a3b8',
              'line-width': 1.2,
            },
          },
          {
            id: 'basemap-normal-layer',
            type: 'raster',
            source: 'basemap-normal',
            layout: { visibility: 'visible' },
            paint: { 'raster-opacity': 0.96 },
          },
          {
            id: 'basemap-satellite-layer',
            type: 'raster',
            source: 'basemap-satellite',
            layout: { visibility: 'none' },
            paint: { 'raster-opacity': 1 },
          },
          {
            id: 'route-path-casing',
            type: 'line',
            source: 'route-path-source',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ffffff',
              'line-width': 5.4,
              'line-opacity': 0.9,
            },
          },
          {
            id: 'route-path-layer',
            type: 'line',
            source: 'route-path-source',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#003478',
              'line-width': 3.0,
              'line-opacity': 0.92,
            },
          },
          {
            id: 'ip-links-layer',
            type: 'line',
            source: 'ip-links-source',
            paint: {
              'line-color': '#c2410c',
              'line-width': 2.4,
              'line-dasharray': [3, 2],
              'line-opacity': 0.85,
            },
          },
          {
            id: 'measure-line-layer',
            type: 'line',
            source: 'measure-line-source',
            paint: {
              'line-color': '#062864',
              'line-width': 2.5,
              'line-dasharray': [2, 2],
            },
          },
        ],
      },
      });
    } catch (err) {
      setMapInitError(
        err instanceof Error
          ? err.message
          : 'WebGL 지도 엔진을 초기화하지 못했습니다. 브라우저의 하드웨어 가속 설정을 확인해 주세요.',
      );
      return;
    }

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-left');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-left');
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    let bridgesRegistered = false;

    const registerBridges = () => {
      if (bridgesRegistered) return;
      bridgesRegistered = true;
      onMapReady?.(() => {
        try {
          return map.getCanvas().toDataURL('image/png');
        } catch {
          return null;
        }
      });
      onCaptureBridgeReady?.({
        getCanvas: () => map.getCanvas(),
        project: (lng: number, lat: number) => {
          if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
          try {
            const p = map.project([lng, lat]);
            return Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
          } catch {
            return null;
          }
        },
        getSize: () => {
          const el = map.getContainer();
          return { width: el.clientWidth, height: el.clientHeight };
        },
      });
    };

    const markStyleReady = () => {
      if (styleReadyRef.current) return;
      if (map.getSource('route-path-source')) {
        styleReadyRef.current = true;
        setStyleLoaded(true);
        registerBridges();
      }
    };

    map.on('styledata', markStyleReady);

    map.on('load', () => {
      styleReadyRef.current = true;
      setStyleLoaded(true);
      registerBridges();
    });

    map.on('error', (ev: { error?: { message?: string } }) => {
      const msg = ev?.error?.message ?? '';
      if (/worker/i.test(msg)) {
        setMapNotice('지도 워커 로딩 중 오류가 감지되었습니다. 새로고침 후 다시 시도해 주세요.');
      } else if (/webgl/i.test(msg)) {
        setMapInitError('WebGL 렌더링 오류가 발생했습니다. 브라우저를 새로고침해 주세요.');
      } else {
        // Non-fatal tile/network failure: keep built-in South Korea vector fallback, markers, and route lines running.
        setMapNotice('배경 지도 타일을 불러오지 못해 내장 벡터 지도로 표시 중입니다.');
      }
      // Ensure style-ready state still advances if external raster tiles fail.
      markStyleReady();
    });

    const canvas = map.getCanvas();
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (!measureActiveRef.current) {
        setPopupGroup(null);
        return;
      }
      if (!Number.isFinite(e.lngLat.lng) || !Number.isFinite(e.lngLat.lat)) return;
      setMeasurePoints((prev) => [...prev, [e.lngLat.lng, e.lngLat.lat]]);
    });

    mapRef.current = map;

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      markerSigRef.current.clear();
      routeArrowMarkersRef.current.forEach((m) => m.remove());
      routeArrowMarkersRef.current = [];
      poiMarkersRef.current.forEach((m) => m.remove());
      poiMarkersRef.current = [];
      measureMarkersRef.current.forEach((m) => m.remove());
      measureMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
  }, []);

  // Update cursor style during measure mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = measureActive ? 'crosshair' : '';
  }, [measureActive]);

  // Switch basemap visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    if (map.getLayer('basemap-normal-layer')) {
      map.setLayoutProperty(
        'basemap-normal-layer',
        'visibility',
        basemap === 'normal' ? 'visible' : 'none',
      );
    }
    if (map.getLayer('basemap-satellite-layer')) {
      map.setLayoutProperty(
        'basemap-satellite-layer',
        'visibility',
        basemap === 'satellite' ? 'visible' : 'none',
      );
    }
  }, [basemap, styleLoaded]);

  // Update shared-IP connection lines (e.g. 59.18.56.6)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const src = map.getSource('ip-links-source') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (!showIpLinks) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    const byIp = new Map<string, CallerMarkerGroup[]>();
    for (const g of groups) {
      if (!g.ipAddress) continue;
      const list = byIp.get(g.ipAddress) ?? [];
      list.push(g);
      byIp.set(g.ipAddress, list);
    }

    const features: GeoJSON.Feature[] = [];
    for (const [ip, list] of byIp.entries()) {
      if (list.length < 2) continue;
      // Chain callers sharing an IP chronologically to avoid O(n^2) crisscrossing meshes on large datasets
      for (let i = 0; i < list.length - 1; i += 1) {
        features.push({
          type: 'Feature',
          properties: { ip },
          geometry: {
            type: 'LineString',
            coordinates: [
              [list[i].lng, list[i].lat],
              [list[i + 1].lng, list[i + 1].lat],
            ],
          },
        });
      }
    }

    src.setData({ type: 'FeatureCollection', features });
  }, [groups, showIpLinks, styleLoaded]);

  // Update chronological route path connecting phone icon markers + directional arrows
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    routeArrowMarkersRef.current.forEach((m) => m.remove());
    routeArrowMarkersRef.current = [];

    const src = map.getSource('route-path-source') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (!showRouteLine || visibleRecords.length < 2) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    // Build sequential path skipping invalid or consecutive duplicate coordinates
    const coords: [number, number][] = [];
    for (const rec of visibleRecords) {
      if (!Number.isFinite(rec.lng) || !Number.isFinite(rec.lat)) continue;
      const prev = coords[coords.length - 1];
      if (!prev || Math.abs(prev[0] - rec.lng) > 1e-5 || Math.abs(prev[1] - rec.lat) > 1e-5) {
        coords.push([rec.lng, rec.lat]);
      }
    }

    if (coords.length < 2) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    src.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: coords },
        },
      ],
    });

    // Add directional chevrons evenly spaced along the route (capped at 36 for smooth rendering on large datasets)
    const totalSegments = coords.length - 1;
    const arrowStep = Math.max(1, Math.ceil(totalSegments / 36));
    for (let i = 0; i < totalSegments; i += arrowStep) {
      const [lng1, lat1] = coords[i];
      const [lng2, lat2] = coords[i + 1];
      const midLng = (lng1 + lng2) / 2;
      const midLat = (lat1 + lat2) / 2;
      // Approximate screen angle in degrees (north-up mercator approximation)
      const dx = (lng2 - lng1) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
      const dy = lat2 - lat1;
      const angleDeg = (Math.atan2(dx, dy) * 180) / Math.PI;

      const el = document.createElement('div');
      el.className = 'pointer-events-none flex h-4 w-4 items-center justify-center rounded-full border border-white bg-[#003478] text-white shadow-sm';
      el.style.transform = `rotate(${angleDeg}deg)`;
      el.innerHTML = `<svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8L6 3.5L9.5 8"/></svg>`;
      const arrowMarker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([midLng, midLat])
        .addTo(map);
      routeArrowMarkersRef.current.push(arrowMarker);
    }
  }, [visibleRecords, showRouteLine, styleLoaded]);

  // Track screen coordinates of clicked marker so mini popup stays directly below it
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !popupGroup) {
      setPopupAnchor(null);
      return;
    }

    const syncPos = () => {
      const container = containerRef.current;
      if (!container || !Number.isFinite(popupGroup.lng) || !Number.isFinite(popupGroup.lat)) return;
      try {
        const pt = map.project([popupGroup.lng, popupGroup.lat]);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return;
        setPopupAnchor({
          x: pt.x,
          y: pt.y,
          w: container.clientWidth,
          h: container.clientHeight,
        });
      } catch {
        setPopupAnchor(null);
      }
    };

    syncPos();
    map.on('move', syncPos);
    map.on('zoom', syncPos);
    map.on('resize', syncPos);
    return () => {
      map.off('move', syncPos);
      map.off('zoom', syncPos);
      map.off('resize', syncPos);
    };
  }, [popupGroup]);

  // Update distance measurement line + vertex dots
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const src = map.getSource('measure-line-source') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      const features: GeoJSON.Feature[] =
        measurePoints.length >= 2
          ? [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: measurePoints },
              },
            ]
          : [];
      src.setData({ type: 'FeatureCollection', features });
    }

    measureMarkersRef.current.forEach((m) => m.remove());
    measureMarkersRef.current = measurePoints.map(([lng, lat], idx) => {
      const el = document.createElement('div');
      el.className =
        'flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#062864] font-mono text-[10px] font-bold text-white shadow';
      el.textContent = String(idx + 1);
      return new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    });
  }, [measurePoints, styleLoaded]);

  // Render dynamic SpatialVisLayer overlays (heatmap / buffer / grid / cluster)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    // Clean up previous dynamic layers/sources
    for (const id of visLayerIdsRef.current) {
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getLayer(`${id}-stroke`)) map.removeLayer(`${id}-stroke`);
      if (map.getLayer(`${id}-label`)) map.removeLayer(`${id}-label`);
      if (map.getSource(id)) map.removeSource(id);
    }
    visLayerIdsRef.current = [];

    for (const layer of visLayers) {
      if (!layer.visible) continue;
      const filtered = filterRecordsForLayer(visibleRecords, layer);
      if (filtered.length === 0) continue;

      const sourceId = `vis-${layer.id}`;
      const alpha = Math.max(0.1, Math.min(1, layer.opacity / 100));
      visLayerIdsRef.current.push(sourceId);

      if (layer.type === 'heatmap') {
        const fc: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: filtered.map((r) => ({
            type: 'Feature',
            properties: {
              weight: layer.weightByDuration ? Math.max(0.4, r.durationSec / 120) : 1,
            },
            geometry: { type: 'Point', coordinates: [r.lng, r.lat] },
          })),
        };
        map.addSource(sourceId, { type: 'geojson', data: fc });
        map.addLayer(
          {
            id: sourceId,
            type: 'heatmap',
            source: sourceId,
            paint: {
              'heatmap-weight': ['get', 'weight'],
              'heatmap-intensity': 1.2,
              'heatmap-radius': 40,
              'heatmap-opacity': alpha,
              'heatmap-color': [
                'interpolate',
                ['linear'],
                ['heatmap-density'],
                0,
                'rgba(255,255,255,0)',
                0.25,
                '#9ec0f5',
                0.55,
                layer.color,
                0.85,
                '#c2410c',
                1,
                '#7f1d1d',
              ],
            },
          },
          'ip-links-layer',
        );
      } else if (layer.type === 'buffer') {
        const fc: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: filtered.map((r) => {
            const radiusKm = layer.weightByDuration
              ? Math.max(3, Math.min(18, r.durationSec / 28))
              : 6;
            return {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [buildCirclePolygon(r.lng, r.lat, radiusKm)],
              },
            };
          }),
        };
        map.addSource(sourceId, { type: 'geojson', data: fc });
        map.addLayer(
          {
            id: sourceId,
            type: 'fill',
            source: sourceId,
            paint: { 'fill-color': layer.color, 'fill-opacity': alpha * 0.28 },
          },
          'ip-links-layer',
        );
        map.addLayer(
          {
            id: `${sourceId}-stroke`,
            type: 'line',
            source: sourceId,
            paint: { 'line-color': layer.color, 'line-width': 1.6, 'line-opacity': alpha },
          },
          'ip-links-layer',
        );
      } else if (layer.type === 'grid') {
        const cellSize = 0.14;
        const cells = new Map<string, { lng: number; lat: number; count: number }>();
        for (const r of filtered) {
          const cx = Math.floor(r.lng / cellSize) * cellSize + cellSize / 2;
          const cy = Math.floor(r.lat / cellSize) * cellSize + cellSize / 2;
          const key = `${cx.toFixed(3)}:${cy.toFixed(3)}`;
          const entry = cells.get(key) ?? { lng: cx, lat: cy, count: 0 };
          entry.count += layer.weightByDuration ? Math.max(1, r.durationSec / 120) : 1;
          cells.set(key, entry);
        }
        const maxVal = Math.max(...Array.from(cells.values()).map((c) => c.count), 1);
        const fc: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: Array.from(cells.values()).map((c) => ({
            type: 'Feature',
            properties: { ratio: c.count / maxVal },
            geometry: {
              type: 'Polygon',
              coordinates: [buildSquarePolygon(c.lng, c.lat, cellSize / 2)],
            },
          })),
        };
        map.addSource(sourceId, { type: 'geojson', data: fc });
        map.addLayer(
          {
            id: sourceId,
            type: 'fill',
            source: sourceId,
            paint: {
              'fill-color': layer.color,
              'fill-opacity': ['*', ['get', 'ratio'], alpha * 0.72],
            },
          },
          'ip-links-layer',
        );
        map.addLayer(
          {
            id: `${sourceId}-stroke`,
            type: 'line',
            source: sourceId,
            paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-opacity': 0.8 },
          },
          'ip-links-layer',
        );
      } else if (layer.type === 'cluster') {
        const grouped = new Map<string, { lng: number; lat: number; count: number }>();
        for (const r of filtered) {
          const key = `${r.lat.toFixed(2)}:${r.lng.toFixed(2)}`;
          const entry = grouped.get(key) ?? { lng: r.lng, lat: r.lat, count: 0 };
          entry.count += 1;
          grouped.set(key, entry);
        }
        const fc: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: Array.from(grouped.values()).map((c) => ({
            type: 'Feature',
            properties: { count: c.count },
            geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
          })),
        };
        map.addSource(sourceId, { type: 'geojson', data: fc });
        map.addLayer(
          {
            id: sourceId,
            type: 'circle',
            source: sourceId,
            paint: {
              'circle-color': layer.color,
              'circle-opacity': alpha * 0.45,
              'circle-stroke-color': layer.color,
              'circle-stroke-width': 2,
              'circle-radius': ['+', 14, ['*', ['get', 'count'], 6]],
            },
          },
          'ip-links-layer',
        );
      }
    }
  }, [visLayers, visibleRecords, styleLoaded]);

  // Render reference POI markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    poiMarkersRef.current.forEach((m) => m.remove());
    poiMarkersRef.current = [];

    const activePois = REFERENCE_POIS.filter((p) => poiState[p.kind]);
    poiMarkersRef.current = activePois.map((poi) => {
      const meta = POI_META[poi.kind];
      const el = document.createElement('div');
      el.className =
        'flex h-5 w-5 items-center justify-center rounded-[4px] border border-white text-[10px] font-bold text-white shadow-sm';
      el.style.backgroundColor = meta.color;
      el.title = `[${meta.label}] ${poi.name} (${poi.address})`;
      el.textContent = meta.short;
      return new maplibregl.Marker({ element: el }).setLngLat([poi.lng, poi.lat]).addTo(map);
    });
  }, [poiState]);

  // Sync CallerMarkerGroup HTML markers cleanly with signature diffing for smooth 1,000+ row rendering
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentKeys = new Set(groups.map((g) => g.callerNumber));
    const isDense = groups.length > 60;

    // Remove markers that are no longer visible at this timestamp
    for (const [caller, marker] of markersRef.current.entries()) {
      if (!currentKeys.has(caller)) {
        marker.remove();
        markersRef.current.delete(caller);
        markerSigRef.current.delete(caller);
      }
    }

    for (const group of groups) {
      if (!Number.isFinite(group.lat) || !Number.isFinite(group.lng)) continue;
      const isVoip = group.extractType === '지능망' || Boolean(group.ipAddress);
      const isSelected = selectedCallerNumber === group.callerNumber;
      const showLabel =
        labelMode !== 'off' && (!isDense || group.isActiveNow || isSelected);
      const sig = `${group.lat.toFixed(5)}|${group.lng.toFixed(5)}|${group.visibleRecords.length}|${group.latestRecord.timestamp}|${isVoip ? 1 : 0}|${group.isActiveNow ? 1 : 0}|${isSelected ? 1 : 0}|${showLabel ? labelMode : 'off'}`;

      if (markerSigRef.current.get(group.callerNumber) === sig) {
        continue;
      }

      const existing = markersRef.current.get(group.callerNumber);
      if (existing) {
        existing.remove();
        markersRef.current.delete(group.callerNumber);
      }

      const wrapper = document.createElement('div');
      wrapper.className = 'relative flex flex-col items-center';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute(
        'aria-label',
        `발신번호 ${group.callerNumber} (${group.visibleRecords.length}건, ${group.locationLabel})`,
      );
      btn.className = [
        'evt-marker-btn',
        isVoip ? 'evt-marker-btn--voip' : 'evt-marker-btn--general',
        group.isActiveNow ? 'evt-marker-btn--active' : '',
        isSelected ? 'evt-marker-btn--selected' : '',
      ]
        .filter(Boolean)
        .join(' ');
      btn.innerHTML = buildPhoneSvg();

      if (group.isActiveNow) {
        const ripple = document.createElement('span');
        ripple.className = `evt-marker-ripple ${
          isVoip ? 'evt-marker-ripple--voip' : 'evt-marker-ripple--general'
        }`;
        btn.appendChild(ripple);
      }

      if (group.visibleRecords.length > 1) {
        const countBadge = document.createElement('span');
        countBadge.className = 'evt-marker-count';
        countBadge.textContent = String(group.visibleRecords.length);
        btn.appendChild(countBadge);
      }

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (measureActiveRef.current) return;
        setPopupGroup(group);
        onSelectCaller(group);
      });

      wrapper.appendChild(btn);

      // Label mode overlay (auto-scoped to active/selected when >60 markers for legibility)
      if (showLabel) {
        const label = document.createElement('div');
        label.className =
          'pointer-events-none mt-1 whitespace-nowrap rounded border border-[#d1d4da] bg-white/95 px-1.5 py-0.5 text-[10.5px] font-medium text-[#1f242d] shadow-sm';
        if (labelMode === 'time') {
          label.innerHTML = `<span class="font-mono tabular-nums">${group.callerNumber}</span> <span class="text-[#64748b] font-mono tabular-nums">${formatKoreanClock(group.latestRecord.timestamp, false)}</span>`;
        } else {
          label.innerHTML = `<div class="font-mono font-semibold tabular-nums ${isVoip ? 'text-[#c2410c]' : 'text-[#062864]'}">${group.callerNumber}</div><div class="text-[10px] text-[#5a6270]">${group.locationLabel}</div>`;
        }
        wrapper.appendChild(label);
      }

      const marker = new maplibregl.Marker({ element: wrapper, anchor: 'center' })
        .setLngLat([group.lng, group.lat])
        .addTo(map);

      markersRef.current.set(group.callerNumber, marker);
      markerSigRef.current.set(group.callerNumber, sig);
    }
  }, [groups, labelMode, selectedCallerNumber, onSelectCaller]);

  // Smooth flyTo when user selects a record/finding or when camera follow tracks active call
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    if (!Number.isFinite(focusTarget.lng) || !Number.isFinite(focusTarget.lat)) return;
    try {
      map.flyTo({
        center: [focusTarget.lng, focusTarget.lat],
        zoom: focusTarget.zoom ?? Math.max(map.getZoom(), 9.2),
        duration: 650,
        essential: true,
      });
    } catch {
      // Ignore camera transition error if map is transitioning/disposed
    }
  }, [focusTarget]);

  // Follow active call during live playback when cameraFollow is enabled
  useEffect(() => {
    if (!isPlaying || !cameraFollow) return;
    const map = mapRef.current;
    if (!map) return;
    const active = groups.find(
      (g) => g.isActiveNow && Number.isFinite(g.lng) && Number.isFinite(g.lat),
    );
    if (!active) return;
    try {
      map.easeTo({
        center: [active.lng, active.lat],
        duration: 500,
        essential: true,
      });
    } catch {
      // Ignore camera ease error if map is busy
    }
  }, [groups, isPlaying, cameraFollow]);

  // Measure distance total calculation
  const totalMeasureKm = measurePoints.reduce((sum, pt, idx) => {
    if (idx === 0) return 0;
    const prev = measurePoints[idx - 1];
    return sum + haversineKm(prev[1], prev[0], pt[1], pt[0]);
  }, 0);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" aria-label="통화 발신 위치 지도" />

      {/* Fatal Map / WebGL Init Fallback */}
      {mapInitError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#eef2f7]/95 p-6 text-center">
          <div className="max-w-sm rounded-[8px] border border-[#cbd5e1] bg-white p-5 shadow-md">
            <AlertTriangle className="mx-auto h-7 w-7 text-[#c2410c]" />
            <p className="mt-2.5 text-[14px] font-semibold text-[#1f242d]">
              지도 엔진을 초기화하지 못했습니다
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[#5a6270]">{mapInitError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[5px] bg-[#062864] px-3 text-[12px] font-medium text-white hover:bg-[#0a3a8f]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              새로고침
            </button>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Recovery Overlay */}
      {webglLost && !mapInitError && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/75 backdrop-blur-[2px]">
          <div className="flex items-center gap-2 rounded-[6px] border border-[#fde047] bg-[#fef9c3] px-4 py-2.5 text-[12.5px] font-medium text-[#713f12] shadow">
            <AlertTriangle className="h-4 w-4 text-[#a16207]" />
            지도 그래픽 컨텍스트를 복구하는 중입니다...
          </div>
        </div>
      )}

      {/* Non-fatal Tile / Worker Notice */}
      {mapNotice && !mapInitError && !webglLost && (
        <div className="pointer-events-auto absolute left-1/2 top-[60px] z-20 flex -translate-x-1/2 items-center gap-2 rounded-[6px] border border-[#fde047] bg-[#fef9c3]/95 px-3 py-1.5 text-[11.5px] font-medium text-[#713f12] shadow-sm">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#a16207]" />
          <span className="whitespace-nowrap">{mapNotice}</span>
          <button
            type="button"
            onClick={() => setMapNotice(null)}
            aria-label="안내 닫기"
            className="flex h-4 w-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#854d0e] hover:bg-[#fef08a]"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Distance Measure HUD */}
      {measureActive && (
        <div className="pointer-events-auto absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-3 rounded-[6px] border border-[#062864] bg-white/95 px-3.5 py-2 text-[12px] shadow-lg backdrop-blur">
          <Ruler className="h-4 w-4 text-[#062864]" />
          <span className="font-medium text-[#1f242d]">
            거리 측정 중 ·{' '}
            <strong className="font-mono tabular-nums text-[#062864]">
              {totalMeasureKm < 1
                ? `${Math.round(totalMeasureKm * 1000)} m`
                : `${totalMeasureKm.toFixed(2)} km`}
            </strong>{' '}
            <span className="text-[#64748b]">({measurePoints.length}개 지점)</span>
          </span>
          <button
            type="button"
            onClick={() => setMeasurePoints([])}
            className="flex cursor-pointer items-center gap-1 rounded border border-[#d1d4da] bg-white px-2 py-0.5 text-[11px] text-[#475569] hover:bg-[#f1f5f9]"
          >
            <Trash2 className="h-3 w-3" />
            초기화
          </button>
          <button
            type="button"
            onClick={() => {
              setMeasurePoints([]);
              onExitMeasure();
            }}
            className="cursor-pointer rounded bg-[#062864] px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-[#0a3a8f]"
          >
            종료
          </button>
        </div>
      )}

      {/* Selected Caller Mini Popup anchored directly BELOW the clicked phone icon */}
      {popupGroup && popupAnchor && !measureActive && (() => {
        const popupW = 276;
        const clampedLeft = Math.max(
          12,
          Math.min(popupAnchor.w - popupW - 12, popupAnchor.x - popupW / 2),
        );
        const arrowOffsetX = Math.max(
          18,
          Math.min(popupW - 18, popupAnchor.x - clampedLeft),
        );
        const placeAbove = popupAnchor.y + 230 > popupAnchor.h && popupAnchor.y > 220;

        return (
          <div
            style={
              placeAbove
                ? {
                    left: `${clampedLeft}px`,
                    bottom: `${Math.max(12, popupAnchor.h - popupAnchor.y + 26)}px`,
                    width: `${popupW}px`,
                  }
                : {
                    left: `${clampedLeft}px`,
                    top: `${Math.max(12, popupAnchor.y + 26)}px`,
                    width: `${popupW}px`,
                  }
            }
            className="absolute z-30 rounded-[6px] border border-[#cbd5e1] bg-white/98 p-3 shadow-[0_10px_28px_rgba(6,40,100,0.2)]"
            role="dialog"
            aria-label={`${popupGroup.callerNumber} 발신 정보`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pointer arrow pointing straight to the clicked phone marker */}
            <span
              aria-hidden="true"
              style={{ left: `${arrowOffsetX}px` }}
              className={`absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-[#cbd5e1] bg-white ${
                placeAbove
                  ? '-bottom-[6px] border-b border-r'
                  : '-top-[6px] border-l border-t'
              }`}
            />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px]">
                  <Radio
                    className={`h-3 w-3 shrink-0 ${
                      popupGroup.extractType === '지능망'
                        ? 'text-[#c2410c]'
                        : 'text-[#246beb]'
                    }`}
                  />
                  <span
                    className={`font-semibold ${
                      popupGroup.extractType === '지능망'
                        ? 'text-[#c2410c]'
                        : 'text-[#003478]'
                    }`}
                  >
                    {popupGroup.extractType}
                  </span>
                  <span aria-hidden="true" className="text-[#cbd2dd]">·</span>
                  <span className="tabular-nums text-[#5a6270]">
                    누적 {popupGroup.visibleRecords.length}건
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[#1f242d]">
                  {popupGroup.callerNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopupGroup(null)}
                aria-label="정보 팝업 닫기"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#1f242d]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-1.5 space-y-0.5 border-t border-[#e5e7eb] pt-1.5 text-[11px]">
              <div className="font-medium text-[#1f242d]">{popupGroup.locationLabel}</div>
              <div className="text-[10px] text-[#64748b]">{popupGroup.locationSource}</div>
              {popupGroup.ipAddress && (
                <div className="font-mono text-[10.5px] tabular-nums text-[#c2410c]">
                  발신 IP: {popupGroup.ipAddress}
                </div>
              )}
            </div>

            <div className="ccop-scroll mt-2 max-h-[112px] space-y-1 overflow-y-auto border-t border-[#e5e7eb] pt-1.5">
              {popupGroup.visibleRecords.map((rec) => (
                <div key={rec.id} className="rounded bg-[#f8fafc] px-2 py-1 text-[10.5px]">
                  <div className="flex items-center justify-between font-mono tabular-nums text-[#475569]">
                    <span>{rec.callDate} {rec.callTime}</span>
                    <span>{formatDuration(rec.durationSec)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 font-mono tabular-nums text-[#1f242d]">
                    <ArrowRight className="h-2.5 w-2.5 shrink-0 text-[#94a3b8]" />
                    <span>{rec.calleeNumber}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Map Legend (compact top-left under toolbar) */}
      <div className="pointer-events-none absolute left-3 top-[60px] z-10 hidden items-center gap-3 rounded-[5px] border border-[#d1d4da] bg-white/92 px-2.5 py-1 text-[11px] text-[#475569] shadow-sm sm:flex">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2.5 w-2.5 rounded-full bg-[#246beb]" />
          일반전화 발신
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2.5 w-2.5 rounded-full bg-[#c2410c]" />
          지능망 / IP
        </span>
        {showRouteLine && (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-0 w-4 border-t-[2.5px] border-[#003478]" />
            통화 경로선
          </span>
        )}
        {showIpLinks && (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-0 w-4 border-t-2 border-dashed border-[#c2410c]" />
            동일 IP 연결
          </span>
        )}
      </div>
    </div>
  );
};
