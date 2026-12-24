import type { LatLng, PublicConfigView, RoadAlertType } from '@carona/shared';

export interface MapMarker extends LatLng { id: string; kind: 'me' | 'origin' | 'destination' | 'car' | 'moto' | 'alert' | 'tag'; alert?: RoadAlertType; label?: string; heading?: number | null }
export interface MapCamera {
  /** A câmera só se move quando a chave muda, para não brigar com quem está arrastando o mapa. */
  key: string;
  points: LatLng[];
  zoom?: number;
}
export interface MapScene { markers: MapMarker[]; route?: LatLng[]; camera?: MapCamera; padding?: { top?: number; bottom?: number; left?: number; right?: number }; reportCenter?: boolean }
export type MapMessage =
  | { type: 'boot' } | { type: 'ready'; blank: boolean } | { type: 'offline' } | { type: 'error'; message: string } | { type: 'dragstart' } | ({ type: 'press' } & LatLng) | ({ type: 'move' } & LatLng) | { type: 'marker'; id: string };
export interface MapColors { route: string; casing: string; accent: string; onAccent: string; background: string; tones: Record<'danger' | 'warning' | 'info', [fill: string, ink: string]> }
export interface MapFrameProps { background: string; config: (PublicConfigView['map'] & { dark: boolean; center: LatLng; colors: MapColors }) | null; scene: MapScene; onMessage: (m: MapMessage) => void }
