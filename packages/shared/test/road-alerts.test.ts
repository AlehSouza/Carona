import { describe, expect, it } from 'vitest';
import { nextRoadAlert } from '../src/index.js';

const at = (lng: number, lat = -23.56) => ({ lat, lng });
// Neste ponto, 0,001 grau de longitude tem cerca de 102 m.
const route = [at(-46.66), at(-46.65)];

describe('próximo alerta', () => {
  it('avisa do mais perto à frente e ignora o que ficou para trás', () => {
    const next = nextRoadAlert([at(-46.6585), at(-46.65), at(-46.654)], at(-46.657), route);
    expect(next?.alert.lng).toBe(-46.654);
    expect(next?.distanceM).toBeGreaterThan(280);
    expect(next?.distanceM).toBeLessThan(330);
  });
  it('ignora alerta em outra rua e longe demais', () => {
    expect(nextRoadAlert([at(-46.655, -23.561)], at(-46.657), route)).toBeNull();
    expect(nextRoadAlert([at(-46.65)], at(-46.66), route)).toBeNull();
  });
  it('sem rota, considera só o que está em volta', () => {
    expect(nextRoadAlert([at(-46.658)], at(-46.66))?.distanceM).toBeLessThan(400);
    expect(nextRoadAlert([at(-46.655)], at(-46.66))).toBeNull();
  });
});
