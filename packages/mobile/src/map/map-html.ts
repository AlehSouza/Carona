import { ROAD_ALERT_LABEL, ROAD_ALERT_SVG, ROAD_ALERT_TONE } from '@carona/shared';
import { maplibreCss, maplibreJs } from './map-assets.generated';

/**
 * Página do mapa, a mesma no iOS, no Android e no navegador. Conversa com o app por postMessage:
 * recebe a cena inteira a cada mudança e devolve toques e movimentos.
 */
const script = `
(function () {
  var map, scene = {}, markers = {}, lastCamera = null, programmatic = false, blank = false;
  function send(message) {
    var data = JSON.stringify(message);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(data);
    else window.parent.postMessage({ caronaMap: data }, '*');
  }
  var BLANK = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#000000' } }] };
  function mapboxStyle(cfg, dark) {
    var id = dark ? 'dark-v11' : 'light-v11';
    return { version: 8, sources: { base: { type: 'raster', tileSize: 512, tiles: ['https://api.mapbox.com/styles/v1/mapbox/' + id + '/tiles/512/{z}/{x}/{y}@2x?access_token=' + encodeURIComponent(cfg.mapboxToken)], attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } }, layers: [{ id: 'base', type: 'raster', source: 'base' }] };
  }
  function blankStyle(cfg) { var s = JSON.parse(JSON.stringify(BLANK)); s.layers[0].paint['background-color'] = cfg.colors.background; return s; }
  // O estilo escuro público escreve os nomes de rua em cinza quase preto.
  function readable(style) { style.layers.forEach(function (l) { if (l.type === 'symbol') { l.paint = l.paint || {}; l.paint['text-color'] = '#A8A8A8'; l.paint['text-halo-color'] = '#000000'; l.paint['text-halo-width'] = 1.2; } }); return style; }
  function loadStyle(cfg, dark) {
    if (cfg.styleUrl === null && cfg.provider === 'mapbox') return Promise.resolve(mapboxStyle(cfg, dark));
    var url = cfg.styleUrl ? cfg.styleUrl.replace('{theme}', dark ? 'dark' : 'light') : 'https://tiles.openfreemap.org/styles/' + (dark ? 'dark' : 'positron');
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (s) { return dark ? readable(s) : s; }).catch(function () { blank = true; send({ type: 'offline' }); return blankStyle(cfg); });
  }
  var EMPTY = { type: 'FeatureCollection', features: [] };
  function init(cfg) {
    loadStyle(cfg, cfg.dark).then(function (style) {
      map = new maplibregl.Map({ container: 'map', style: style, center: [cfg.center.lng, cfg.center.lat], zoom: 14.5, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxZoom: 19, minZoom: 3 });
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right');
      map.on('load', function () {
        map.addSource('route', { type: 'geojson', data: EMPTY });
        map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cfg.colors.casing, 'line-width': 9 } });
        map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': cfg.colors.route, 'line-width': 5 } });
        send({ type: 'ready', blank: blank });
        draw();
      });
      map.on('click', function (e) { send({ type: 'press', lat: e.lngLat.lat, lng: e.lngLat.lng }); });
      map.on('movestart', function (e) { if (e.originalEvent) send({ type: 'dragstart' }); });
      map.on('moveend', function () {
        if (programmatic) { programmatic = false; if (!scene.reportCenter) return; }
        var pad = scene.padding || {}; var s = map.getContainer();
        var x = ((pad.left || 0) + s.clientWidth - (pad.right || 0)) / 2, y = ((pad.top || 0) + s.clientHeight - (pad.bottom || 0)) / 2;
        var c = map.unproject([x, y]);
        send({ type: 'move', lat: c.lat, lng: c.lng });
      });
      map.on('error', function () {});
    }).catch(function (e) { send({ type: 'error', message: String(e && e.message) }); });
  }
  var CAR = '<svg viewBox="0 0 24 44" width="22" height="40"><rect x="1.5" y="1.5" width="21" height="41" rx="8" fill="VAR_FILL" stroke="VAR_EDGE" stroke-width="2"/><path d="M5 13q7-4 14 0l-1.5 6h-11z" fill="VAR_EDGE" opacity=".9"/><path d="M6.5 32h11l1 5q-6.5 2-13 0z" fill="VAR_EDGE" opacity=".65"/></svg>';
  var MOTO = '<svg viewBox="0 0 20 40" width="18" height="36"><rect x="7" y="1.5" width="6" height="11" rx="3" fill="VAR_FILL" stroke="VAR_EDGE" stroke-width="1.5"/><rect x="7" y="27" width="6" height="11" rx="3" fill="VAR_FILL" stroke="VAR_EDGE" stroke-width="1.5"/><path d="M2.5 13h15" stroke="VAR_FILL" stroke-width="3" stroke-linecap="round"/><ellipse cx="10" cy="20" rx="5.5" ry="8" fill="VAR_FILL" stroke="VAR_EDGE" stroke-width="1.5"/></svg>';
  var ALERT_SVG = ${JSON.stringify(ROAD_ALERT_SVG)}, ALERT_TONE = ${JSON.stringify(ROAD_ALERT_TONE)}, ALERT_LABEL = ${JSON.stringify(ROAD_ALERT_LABEL)};
  function vehicle(svg) { return svg.replace(/VAR_FILL/g, 'var(--accent)').replace(/VAR_EDGE/g, 'var(--on-accent)'); }
  function element(m) {
    var el = document.createElement('div'); el.className = 'mk mk-' + m.kind;
    if (m.kind === 'car' || m.kind === 'moto') el.innerHTML = vehicle(m.kind === 'car' ? CAR : MOTO);
    if (m.kind === 'alert') {
      el.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + ALERT_SVG[m.alert] + '</svg>';
      el.style.background = 'var(--' + ALERT_TONE[m.alert] + ')'; el.style.color = 'var(--on-' + ALERT_TONE[m.alert] + ')';
      el.setAttribute('role', 'button'); el.setAttribute('aria-label', ALERT_LABEL[m.alert]); el.tabIndex = 0;
      el.addEventListener('click', function (e) { e.stopPropagation(); send({ type: 'marker', id: m.id }); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') send({ type: 'marker', id: m.id }); });
    }
    if (m.label) { var l = document.createElement('span'); l.className = 'mk-label'; l.textContent = m.label; el.appendChild(l); }
    return el;
  }
  function glide(entry, to) {
    // Parte de onde o carro está na tela, não do último destino, e dura o intervalo real entre posições.
    var from = entry.marker.getLngLat(), start = performance.now(), far = Math.abs(from.lat - to.lat) + Math.abs(from.lng - to.lng) > 0.02;
    var time = Math.max(400, Math.min(9000, (start - entry.last) * 1.08)), turn = entry.turn, spin = ((to.heading - turn) % 360 + 540) % 360 - 180;
    cancelAnimationFrame(entry.raf); entry.at = to; entry.last = start;
    if (far || matchMedia('(prefers-reduced-motion: reduce)').matches) { entry.turn = to.heading; entry.marker.setLngLat([to.lng, to.lat]).setRotation(to.heading); return; }
    (function step(now) {
      var k = Math.max(0, Math.min(1, (now - start) / time)), r = Math.max(0, Math.min(1, (now - start) / Math.min(time, 700)));
      entry.turn = turn + spin * r;
      entry.marker.setLngLat([from.lng + (to.lng - from.lng) * k, from.lat + (to.lat - from.lat) * k]).setRotation(entry.turn);
      if (k < 1) entry.raf = requestAnimationFrame(step);
    })(start);
  }
  function draw() {
    if (!map || !map.getSource('route')) return;
    var seen = {};
    (scene.markers || []).forEach(function (m) {
      var signature = m.kind + '|' + (m.label || '') + '|' + (m.alert || '');
      var e = markers[m.id];
      if (e && e.signature !== signature) { cancelAnimationFrame(e.raf); e.marker.remove(); e = null; }
      var moves = m.kind === 'car' || m.kind === 'moto' || m.kind === 'me', heading = typeof m.heading === 'number' ? m.heading : e ? e.at.heading : 0;
      if (!e) {
        e = markers[m.id] = { signature: signature, at: { lat: m.lat, lng: m.lng, heading: heading }, turn: heading, last: performance.now() - 1000, raf: 0, marker: new maplibregl.Marker({ element: element(m), anchor: m.kind === 'alert' ? 'bottom' : 'center', offset: m.kind === 'alert' ? [0, -14] : [0, 0], rotationAlignment: 'map', subpixelPositioning: moves }).setLngLat([m.lng, m.lat]).setRotation(heading).addTo(map) };
      } else if (e.at.lat !== m.lat || e.at.lng !== m.lng || (moves && e.at.heading !== heading)) {
        if (moves) glide(e, { lat: m.lat, lng: m.lng, heading: heading }); else { e.at = { lat: m.lat, lng: m.lng, heading: 0 }; e.marker.setLngLat([m.lng, m.lat]); }
      }
      seen[m.id] = true;
    });
    Object.keys(markers).forEach(function (id) { if (!seen[id]) { cancelAnimationFrame(markers[id].raf); markers[id].marker.remove(); delete markers[id]; } });
    // A atribuição do OpenStreetMap é obrigatória: sobe junto com o painel para nunca ficar coberta.
    document.querySelector('.maplibregl-ctrl-bottom-right').style.bottom = ((scene.padding || {}).bottom || 0) + 'px';
    var line = scene.route || [];
    map.getSource('route').setData(line.length < 2 ? EMPTY : { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line.map(function (p) { return [p.lng, p.lat]; }) } });
    var c = scene.camera;
    if (c && c.key !== lastCamera) {
      lastCamera = c.key;
      var pad = scene.padding || { top: 0, bottom: 0, left: 0, right: 0 }, first = !map._placed; map._placed = true;
      programmatic = true;
      if (c.points.length === 1) map.easeTo({ center: [c.points[0].lng, c.points[0].lat], zoom: c.zoom || 15.5, offset: [((pad.left || 0) - (pad.right || 0)) / 2, ((pad.top || 0) - (pad.bottom || 0)) / 2], duration: first ? 0 : 700 });
      else if (c.points.length > 1) {
        var b = new maplibregl.LngLatBounds(); c.points.forEach(function (p) { b.extend([p.lng, p.lat]); });
        var box = map.getContainer(), h = box.clientHeight, w = box.clientWidth, top = (pad.top || 0) + 56, bottom = (pad.bottom || 0) + 40, left = (pad.left || 0) + 48, right = (pad.right || 0) + 48;
        if (top + bottom > h - 60) { var kv = (h - 60) / (top + bottom); top *= kv; bottom *= kv; }
        if (left + right > w - 60) { var kh = (w - 60) / (left + right); left *= kh; right *= kh; }
        map.fitBounds(b, { padding: { top: top, bottom: bottom, left: left, right: right }, maxZoom: 16.5, duration: first ? 0 : 700 });
      }
    }
  }
  window.caronaReceive = function (raw) {
    var m = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (m.type === 'init') { var c = m.config.colors, root = document.documentElement.style; root.setProperty('--accent', c.accent); root.setProperty('--on-accent', c.onAccent); root.setProperty('--route', c.route); root.setProperty('--casing', c.casing); Object.keys(c.tones).forEach(function (k) { root.setProperty('--' + k, c.tones[k][0]); root.setProperty('--on-' + k, c.tones[k][1]); }); document.body.classList.toggle('dark', !!m.config.dark); init(m.config); }
    if (m.type === 'scene') { scene = m.scene; draw(); }
  };
  window.addEventListener('message', function (e) { if (e.source === window.parent && e.data && e.data.caronaMapIn) window.caronaReceive(e.data.caronaMapIn); });
  send({ type: 'boot' });
})();`;

const css = `
html,body,#map{margin:0;height:100%;width:100%;overflow:hidden;background:var(--bg);font-family:system-ui,sans-serif}
.mk{position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center}
.mk svg{filter:drop-shadow(0 3px 5px rgba(6,24,28,.35))}
.mk-me{width:18px;height:18px;border-radius:50%;background:var(--accent);border:3px solid #fff;box-shadow:0 0 0 9px color-mix(in srgb,var(--accent) 22%,transparent),0 2px 6px rgba(6,24,28,.35)}
.mk-origin{width:12px;height:12px;border-radius:50%;background:var(--on-accent);border:5px solid var(--accent);box-shadow:0 2px 6px rgba(6,24,28,.35)}
.mk-destination{width:12px;height:12px;border-radius:50%;background:var(--casing);border:5px solid var(--route);box-shadow:0 2px 6px rgba(6,24,28,.35)}
.mk-alert{width:34px;height:34px;border-radius:11px;border:2px solid var(--casing);box-sizing:border-box;box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer}
.mk-alert::after{content:'';position:absolute;top:100%;width:3px;height:12px;border-radius:0 0 2px 2px;background:var(--casing)}
.mk-alert::before{content:'';position:absolute;top:100%;margin-top:9px;width:7px;height:7px;border-radius:50%;background:inherit;border:2px solid var(--casing);box-sizing:content-box}
.mk-alert svg{filter:none}
.mk-origin,.mk-destination{z-index:1}
.mk-me,.mk-car,.mk-moto{z-index:2}
.mk:not(.mk-alert){pointer-events:none}
.mk-label{position:absolute;bottom:calc(100% + 9px);white-space:nowrap;max-width:190px;overflow:hidden;text-overflow:ellipsis;background:#141414;color:#fff;font-size:13px;font-weight:600;padding:6px 10px;border-radius:9px;box-shadow:0 3px 10px rgba(6,24,28,.25)}
.maplibregl-ctrl.maplibregl-ctrl-attrib{font-size:10px;background:rgba(255,255,255,.6);border-radius:6px 0 0 0;padding:1px 6px}
.dark .maplibregl-ctrl.maplibregl-ctrl-attrib,.dark .maplibregl-ctrl-attrib a{background:rgba(0,0,0,.6);color:#A8A8A8}
.mk-tag{z-index:3}
.mk-tag .mk-label{position:static;display:block}
.dark .mk-label{background:#F5F5F5;color:#121212}
`;

export function mapHtml(background: string): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><title>Mapa</title><style>${maplibreCss}</style><style>:root{--bg:${background}}${css}</style></head><body><div id="map"></div><script>${maplibreJs}</script><script>${script}</script></body></html>`;
}
