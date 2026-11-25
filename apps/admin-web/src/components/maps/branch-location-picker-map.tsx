'use client';

import {
  buildMapStyleConfig,
  circlePolygonFeature,
  resolveMapStyleUrlFromEnv,
} from '@fastfood/maps';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';

import 'maplibre-gl/dist/maplibre-gl.css';

export type BranchLocationPickerMapProps = {
  latitude?: number | null;
  longitude?: number | null;
  focus?: { latitude: number; longitude: number } | null;
  onLocationSelected?: (latitude: number, longitude: number) => void;
  onReady?: () => void;
  className?: string;
};

function parseCoord(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value;
}

export function BranchLocationPickerMap(props: BranchLocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const readyRef = useRef(false);
  const onSelectRef = useRef(props.onLocationSelected);
  const onReadyRef = useRef(props.onReady);
  const setLocationRef = useRef<(lat: number, lng: number, emit: boolean) => void>(() => {});
  const initialLat = parseCoord(props.latitude);
  const initialLng = parseCoord(props.longitude);
  const initialHasPoint =
    initialLat != null && initialLng != null && (initialLat !== 0 || initialLng !== 0);
  const [badge, setBadge] = useState(
    initialHasPoint && initialLat != null && initialLng != null
      ? `Şube: ${initialLat.toFixed(6)}, ${initialLng.toFixed(6)} (10km Kapsama)`
      : 'Konum: Seçilmedi',
  );

  useEffect(() => {
    onSelectRef.current = props.onLocationSelected;
    onReadyRef.current = props.onReady;
  }, [props.onLocationSelected, props.onReady]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    setLocationRef.current = (latitude: number, longitude: number, emit: boolean) => {
      setBadge(`Şube: ${latitude.toFixed(6)}, ${longitude.toFixed(6)} (10km Kapsama)`);
      const map = mapRef.current;
      const source = map?.getSource('service-area-10km');
      if (source && 'setData' in source) {
        (source as maplibregl.GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: [circlePolygonFeature(latitude, longitude, 10)],
        });
      }
      if (!markerRef.current) {
        if (!map) return;
        markerRef.current = new maplibregl.Marker({
          color: '#ff9800',
          draggable: true,
        })
          .setLngLat([longitude, latitude])
          .addTo(map);
        markerRef.current.on('dragend', () => {
          const marker = markerRef.current;
          if (!marker) return;
          const lngLat = marker.getLngLat();
          const lat = Number(lngLat.lat.toFixed(6));
          const lng = Number(lngLat.lng.toFixed(6));
          setLocationRef.current(lat, lng, true);
        });
      } else {
        markerRef.current.setLngLat([longitude, latitude]);
      }
      if (emit) onSelectRef.current?.(latitude, longitude);
    };

    const lat = parseCoord(props.latitude);
    const lng = parseCoord(props.longitude);
    const hasPoint = lat != null && lng != null && (lat !== 0 || lng !== 0);
    const styleUrl = resolveMapStyleUrlFromEnv();
    const { attributionText } = buildMapStyleConfig(styleUrl);
    const centerLng = hasPoint && lng != null ? lng : 35.32;
    const centerLat = hasPoint && lat != null ? lat : 38.6;

    if (typeof maplibregl.setWorkerUrl === 'function') {
      maplibregl.setWorkerUrl('/vendor/maplibre-gl/maplibre-gl-worker.mjs');
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [centerLng, centerLat],
      zoom: hasPoint ? 14 : 6,
      attributionControl: { compact: true, customAttribution: attributionText },
    });
    mapRef.current = map;

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 180, unit: 'metric' }), 'bottom-left');

    map.once('load', () => {
      map.addSource('service-area-10km', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features:
            hasPoint && lat != null && lng != null ? [circlePolygonFeature(lat, lng, 10)] : [],
        },
      });
      map.addLayer({
        id: 'service-area-10km-fill',
        type: 'fill',
        source: 'service-area-10km',
        paint: { 'fill-color': '#ff9800', 'fill-opacity': 0.15 },
      });
      map.addLayer({
        id: 'service-area-10km-line',
        type: 'line',
        source: 'service-area-10km',
        paint: { 'line-color': '#ff9800', 'line-width': 2, 'line-dasharray': [3, 2] },
      });
      if (hasPoint && lat != null && lng != null) setLocationRef.current(lat, lng, false);
      readyRef.current = true;
      onReadyRef.current?.();
    });

    map.on('click', (event: maplibregl.MapMouseEvent) => {
      const latitude = Number(event.lngLat.lat.toFixed(6));
      const longitude = Number(event.lngLat.lng.toFixed(6));
      setLocationRef.current(latitude, longitude, true);
    });

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map mounts once
  }, []);

  useEffect(() => {
    if (!props.focus || !readyRef.current) return;
    const { latitude, longitude } = props.focus;
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return;
    }
    setLocationRef.current(latitude, longitude, false);
    mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 14 });
  }, [props.focus]);

  return (
    <div className={props.className ?? 'relative h-full w-full overflow-hidden bg-[#0d1117]'}>
      <div ref={containerRef} className="h-full w-full" aria-label="Şube konumu haritası" />
      <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex items-center gap-2 rounded-md border border-[#30363d] bg-[rgba(13,17,23,0.88)] px-3 py-1.5 text-xs text-[#e6edf3] shadow-md backdrop-blur-sm">
        <span className="h-2 w-2 rounded-full bg-[#ffb74d] shadow-[0_0_6px_rgba(255,183,77,0.8)]" />
        Konum belirlemek için haritada bir noktaya tıklayın veya pini sürükleyin
      </div>
      <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-md border border-[#30363d] bg-[rgba(13,17,23,0.92)] px-2.5 py-1 font-mono text-xs text-[#ffb74d] shadow-md backdrop-blur-sm">
        {badge}
      </div>
    </div>
  );
}