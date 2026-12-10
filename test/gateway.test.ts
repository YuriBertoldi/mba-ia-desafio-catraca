import { describe, expect, it } from 'vitest';
import { createSimulatedGateway, simulatedRule } from '../src/tickets/gateway.js';

describe('gateway simulado (tabela do brief)', () => {
  it.each([
    ['4000000000000001', 'approved', [2000, 5000]],
    ['4000000000000002', 'declined', [2000, 5000]],
    ['4000000000000003', 'approved', [30000, 40000]],
    ['4000000000000004', 'declined', [30000, 40000]],
    ['4000000000000009', 'declined', [2000, 5000]],
    ['4111111111111111', 'declined', [2000, 5000]],
  ])('cartão %s → %s em %o ms', (card, result, range) => {
    expect(simulatedRule(card)).toEqual({ result, range });
  });

  it('no modo padrão (escala 1) o atraso fica dentro da faixa', () => {
    const gateway = createSimulatedGateway(1);
    for (let i = 0; i < 200; i++) {
      const fast = gateway.decide('4000000000000001');
      expect(fast.delayMs).toBeGreaterThanOrEqual(2000);
      expect(fast.delayMs).toBeLessThanOrEqual(5000);
      const slow = gateway.decide('4000000000000004');
      expect(slow.delayMs).toBeGreaterThanOrEqual(30000);
      expect(slow.delayMs).toBeLessThanOrEqual(40000);
    }
  });

  it('a escala reduz o atraso (só para testes)', () => {
    const delay = createSimulatedGateway(0.01).decide('4000000000000003').delayMs;
    expect(delay).toBeGreaterThanOrEqual(300);
    expect(delay).toBeLessThanOrEqual(400);
  });
});
