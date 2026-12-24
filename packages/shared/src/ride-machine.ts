import type { RideStatus } from './enums.js';

export type RideAction =
  | 'ACCEPT'
  | 'ARRIVE'
  | 'START'
  | 'COMPLETE'
  | 'CANCEL'
  /** O motorista desiste antes do embarque e a corrida volta para a busca. */
  | 'RELEASE'
  | 'EXHAUST';

export type RideActor = 'PASSENGER' | 'DRIVER' | 'ADMIN' | 'SYSTEM';

interface Transition {
  from: readonly RideStatus[];
  to: RideStatus;
  actors: readonly RideActor[];
}

/** Única fonte de verdade do ciclo de vida da corrida (API e apps usam a mesma tabela). */
export const RIDE_TRANSITIONS: Record<RideAction, Transition> = {
  ACCEPT: { from: ['SEARCHING'], to: 'ACCEPTED', actors: ['DRIVER'] },
  ARRIVE: { from: ['ACCEPTED'], to: 'ARRIVED', actors: ['DRIVER'] },
  START: { from: ['ARRIVED'], to: 'IN_PROGRESS', actors: ['DRIVER'] },
  COMPLETE: { from: ['IN_PROGRESS'], to: 'COMPLETED', actors: ['DRIVER', 'ADMIN'] },
  CANCEL: {
    from: ['SEARCHING', 'ACCEPTED', 'ARRIVED'],
    to: 'CANCELLED',
    actors: ['PASSENGER', 'ADMIN', 'SYSTEM'],
  },
  RELEASE: { from: ['ACCEPTED', 'ARRIVED'], to: 'SEARCHING', actors: ['DRIVER'] },
  EXHAUST: { from: ['SEARCHING'], to: 'NO_DRIVERS', actors: ['SYSTEM'] },
};

export const ACTIVE_RIDE_STATUSES = [
  'SEARCHING',
  'ACCEPTED',
  'ARRIVED',
  'IN_PROGRESS',
] as const satisfies readonly RideStatus[];

/** Estados em que há um motorista vinculado e em serviço. */
export const DRIVER_BUSY_STATUSES = [
  'ACCEPTED',
  'ARRIVED',
  'IN_PROGRESS',
] as const satisfies readonly RideStatus[];

export function canTransition(status: RideStatus, action: RideAction, actor: RideActor): boolean {
  const t = RIDE_TRANSITIONS[action];
  return t.from.includes(status) && t.actors.includes(actor);
}

export function isActiveRide(status: RideStatus): boolean {
  return (ACTIVE_RIDE_STATUSES as readonly RideStatus[]).includes(status);
}
