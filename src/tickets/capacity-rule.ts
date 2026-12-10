import { registerBeforeEventUpdate } from '../events/hooks.js';
import { occupiedSeats } from './seats.js';

export function capacityMessage(occupied: number): string {
  return `A lotação não pode ser menor que as vagas ocupadas (${occupied})`;
}

/** R03: a lotação nunca fica menor que as vagas ocupadas. Roda com o evento travado (gancho de F02). */
export function registerCapacityRule(): void {
  registerBeforeEventUpdate(async ({ client, event, input }) => {
    if (input.capacity >= event.capacity) return null;
    const occupied = await occupiedSeats(client, event.id);
    return input.capacity < occupied ? capacityMessage(occupied) : null;
  });
}
