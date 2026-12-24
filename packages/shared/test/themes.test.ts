import { describe, expect, it } from 'vitest';
import { DEFAULT_APPEARANCE, parseAppearance, THEME_MODES, themeColors } from '../src/index.js';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const luminance = (hex: string) => { const [r, g, b] = channels(hex) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]; return (hi + 0.05) / (lo + 0.05); };

describe('temas', () => {
  for (const mode of THEME_MODES) for (const colorBlind of [false, true]) {
    it(`${mode}${colorBlind ? ' daltonismo' : ''}: todo texto tem contraste AA`, () => {
      const c = themeColors({ mode, colorBlind });
      const pairs = [
        [c.ink, c.background], [c.ink, c.surface], [c.ink, c.sunken], [c.muted, c.background], [c.muted, c.surface], [c.muted, c.sunken], [c.primary, c.surface], [c.primary, c.background], [c.onPrimary, c.primary],
        [c.primary, c.primarySoft], [c.success, c.successSoft], [c.danger, c.dangerSoft], [c.warning, c.warningSoft], [c.danger, c.surface], [c.info, c.infoSoft], [c.onDanger, c.dangerFill], [c.onSuccess, c.successFill], [c.onWarning, c.warningFill], [c.onInfo, c.infoFill],
      ] as const;
      for (const [fg, bg] of pairs) expect(contrast(fg, bg), `${fg} em ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.route, c.map)).toBeGreaterThanOrEqual(2.6);
    });
  }
  it('começa no escuro e ignora preferências inválidas', () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"mode":"rosa","fontScale":9,"colorBlind":"sim"}')).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"mode":"light","fontScale":1.3,"colorBlind":true}')).toEqual({ ...DEFAULT_APPEARANCE, mode: 'light', fontScale: 1.3, colorBlind: true });
    expect(parseAppearance('x')).toEqual(DEFAULT_APPEARANCE);
  });
});
