import { useEffect, useMemo, useRef, useState } from 'react';
import { mapHtml } from './map-html';
import type { MapFrameProps, MapMessage } from './types';

/** Navegador: a mesma página, dentro de um iframe. */
export function MapFrame({ background, config, scene, onMessage }: MapFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onMessage);
  const [booted, setBooted] = useState(false);
  const html = useMemo(() => mapHtml(background), [background]);
  const post = (data: unknown) => frame.current?.contentWindow?.postMessage({ caronaMapIn: data }, '*');
  useEffect(() => { handler.current = onMessage; });
  useEffect(() => {
    const listener = (e: MessageEvent<{ caronaMap?: string } | undefined>) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.caronaMap) return;
      const m = JSON.parse(e.data.caronaMap) as MapMessage;
      if (m.type === 'boot') setBooted(true);
      handler.current(m);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, []);
  const configKey = config && JSON.stringify(config.styleUrl ?? config.provider);
  useEffect(() => { if (booted && config) post({ type: 'init', config }); }, [booted, configKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (booted) post({ type: 'scene', scene }); }, [booted, scene]);
  return <iframe ref={frame} title="Mapa" srcDoc={html} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />;
}
