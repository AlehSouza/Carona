'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { decodePolyline, type LatLng, type PublicConfigView, ROAD_ALERT_SVG, ROAD_ALERT_TONE, type RoadAlertType, themeColors, type ThemeMode } from '@carona/shared';
import maplibregl, { type StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { useAppearance } from './providers';

export interface MapPoint { id: string; kind: 'free' | 'busy' | 'origin' | 'destination' | 'alert'; alert?: RoadAlertType; at: LatLng; label: string; heading?: number | null }
const CAR = '<svg viewBox="0 0 24 44" width="16" height="30"><rect x="1.5" y="1.5" width="21" height="41" rx="8" fill="FILL" stroke="var(--color-surface)" stroke-width="2.5"/><path d="M5 13q7-4 14 0l-1.5 6h-11z" fill="var(--color-surface)" opacity=".9"/></svg>';

function mapStyle(map: PublicConfigView['map'], mode: ThemeMode): string | StyleSpecification {
  if (map.styleUrl) return map.styleUrl.replace('{theme}', mode);
  if (map.provider !== 'mapbox') return `https://tiles.openfreemap.org/styles/${mode === 'dark' ? 'dark' : 'positron'}`;
  return { version: 8, sources: { base: { type: 'raster', tileSize: 512, tiles: [`https://api.mapbox.com/styles/v1/mapbox/${mode}-v11/tiles/512/{z}/{x}/{y}@2x?access_token=${encodeURIComponent(map.mapboxToken ?? '')}`], attribution: '© Mapbox © OpenStreetMap' } }, layers: [{ id: 'base', type: 'raster', source: 'base' }] };
}

interface Props { config: PublicConfigView; points: MapPoint[]; route?: string | null; selected?: string | null; onSelect?: (id: string) => void; className?: string }
/** Trocar de tema recria o mapa com as ruas e a rota nas cores certas. */
export function LiveMap(props: Props) {
  const { mode, colorBlind } = useAppearance().appearance;
  return <ThemedMap key={`${mode}-${colorBlind}`} mode={mode} routeColor={themeColors({ mode, colorBlind }).route} {...props} />;
}

function ThemedMap({ mode, routeColor, config, points, route, selected, onSelect, className }: Props & { mode: ThemeMode; routeColor: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map>(null);
  const markers = useRef(new Map<string, maplibregl.Marker>());
  const select = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { select.current = onSelect; });

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: mapStyle(config.map, mode), center: [-46.6559, -23.5614], zoom: 12.5, dragRotate: false, attributionControl: { compact: false } });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('error', () => { if (!m.isStyleLoaded()) setFailed(true); });
    m.on('load', () => {
      // O estilo escuro público escreve os nomes de rua em cinza quase preto.
      if (mode === 'dark') for (const l of m.getStyle().layers) if (l.type === 'symbol') { m.setPaintProperty(l.id, 'text-color', '#A8A8A8'); m.setPaintProperty(l.id, 'text-halo-color', '#000000'); }
      m.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': routeColor, 'line-width': 4.5 } });
      setFailed(false); setReady(true);
    });
    const all = markers.current;
    return () => { all.clear(); m.remove(); };
  }, [config, mode, routeColor]);

  useEffect(() => {
    const seen = new Set(points.map((p) => p.id));
    for (const [id, m] of markers.current) if (!seen.has(id)) { m.remove(); markers.current.delete(id); }
    for (const p of points) {
      let marker = markers.current.get(p.id);
      if (!marker) {
        const el = document.createElement(onSelect ? 'button' : 'div');
        el.addEventListener('click', () => select.current?.(p.id));
        marker = new maplibregl.Marker({ element: el, rotationAlignment: 'map', subpixelPositioning: true }).setLngLat([p.at.lng, p.at.lat]).addTo(map.current!);
        markers.current.set(p.id, marker);
      }
      const el = marker.getElement();
      el.title = p.label; el.setAttribute('aria-label', p.label);
      if (el.dataset.kind !== p.kind) {
        el.dataset.kind = p.kind;
        if (p.kind === 'alert') { const tone = ROAD_ALERT_TONE[p.alert!]; el.innerHTML = `<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:var(--color-${tone}-fill);color:var(--color-on-${tone});border:2px solid var(--color-background)"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ROAD_ALERT_SVG[p.alert!]}</svg></span>`; } else el.innerHTML = p.kind === 'free' || p.kind === 'busy' ? CAR.replace('FILL', p.kind === 'busy' ? 'var(--color-primary)' : 'var(--color-muted)') : `<span style="display:block;width:16px;height:16px;border-radius:9px;background:var(--color-surface);border:5px solid ${p.kind === 'origin' ? 'var(--color-primary)' : 'var(--color-route)'};box-shadow:0 1px 4px rgba(14,35,40,.35)"></span>`;
      }
      marker.setLngLat([p.at.lng, p.at.lat]).setRotation(p.heading ?? 0);
    }
  }, [points, onSelect]);

  useEffect(() => {
    if (!ready) return;
    const line = route ? decodePolyline(route).map((p): [number, number] => [p.lng, p.lat]) : [];
    map.current!.getSource<maplibregl.GeoJSONSource>('route')?.setData(line.length > 1 ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } : { type: 'FeatureCollection', features: [] });
  }, [route, ready]);

  // Enquadra ao abrir e ao trocar a seleção, sem brigar com quem está movendo o mapa.
  const framed = useRef<string | null>(null);
  useEffect(() => {
    const key = selected ?? 'all';
    const focus = selected ? points.filter((p) => p.id.startsWith(selected)) : points;
    if (!ready || framed.current === key || focus.length === 0) return;
    framed.current = key;
    const bounds = new maplibregl.LngLatBounds();
    for (const p of focus) bounds.extend([p.at.lng, p.at.lat]);
    map.current!.fitBounds(bounds, { padding: 70, maxZoom: 14.5, duration: 600 });
  }, [points, selected, ready]);

  return <div className={className}><div ref={box} className="size-full" />{failed && <p role="alert" className="absolute inset-x-4 top-4 mx-auto w-fit rounded-xl bg-warning-soft px-4 py-2 text-sm text-warning">O desenho do mapa não carregou. As posições continuam corretas.</p>}</div>;
}
