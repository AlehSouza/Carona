// Embute o MapLibre no app: o mapa abre sem depender de CDN dentro da WebView.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const dist = path.dirname(require.resolve('maplibre-gl/package.json')) + '/dist';
const js = readFileSync(`${dist}/maplibre-gl.js`, 'utf8').replace(/<\/script/gi, '<\\/script').replace(/\/\/# sourceMappingURL.*$/m, '');
const css = readFileSync(`${dist}/maplibre-gl.css`, 'utf8').replace(/<\/style/gi, '<\\/style');
writeFileSync(
  new URL('../src/map/map-assets.generated.ts', import.meta.url),
  `// Gerado por scripts/build-map.mjs. Não edite.\nexport const maplibreJs: string = ${JSON.stringify(js)};\nexport const maplibreCss: string = ${JSON.stringify(css)};\n`,
);
