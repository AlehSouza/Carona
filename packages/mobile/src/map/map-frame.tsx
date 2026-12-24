import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { mapHtml } from './map-html';
import type { MapFrameProps, MapMessage } from './types';

/** iOS e Android: a página do mapa roda em uma WebView. */
export function MapFrame({ background, config, scene, onMessage }: MapFrameProps) {
  const view = useRef<WebView<object>>(null);
  const [booted, setBooted] = useState(false);
  const source = useMemo(() => ({ html: mapHtml(background), baseUrl: 'https://localhost' }), [background]);
  const post = (data: unknown) => view.current?.injectJavaScript(`window.caronaReceive(${JSON.stringify(data).replace(/\u2028|\u2029/g, ' ')});true;`);
  const configKey = config && JSON.stringify(config.styleUrl ?? config.provider);
  useEffect(() => { if (booted && config) post({ type: 'init', config }); }, [booted, configKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (booted) post({ type: 'scene', scene }); }, [booted, scene]);
  return (
    <WebView<object>
      ref={view} source={source} originWhitelist={['*']} style={[StyleSheet.absoluteFill, { backgroundColor: background }]} scrollEnabled={false} bounces={false} overScrollMode="never" javaScriptEnabled domStorageEnabled
      // Links de atribuição abrem fora do app; a WebView nunca sai da página do mapa.
      onShouldStartLoadWithRequest={(r) => r.url.startsWith('https://localhost') || r.url.startsWith('about:')}
      onContentProcessDidTerminate={() => { setBooted(false); view.current?.reload(); }}
      onMessage={(e) => { const m = JSON.parse(e.nativeEvent.data) as MapMessage; if (m.type === 'boot') setBooted(true); onMessage(m); }}
    />
  );
}
