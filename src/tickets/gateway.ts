import { randomInt } from 'node:crypto';
import { config } from '../config.js';

export type GatewayResult = 'approved' | 'declined';

export interface GatewayDecision {
  result: GatewayResult;
  delayMs: number;
}

/** Gateway de pagamento. A resposta é assíncrona: `decide` diz o resultado e quando ele chega. */
export interface PaymentGateway {
  decide(cardNumber: string): GatewayDecision;
}

// Faixa rápida sorteada em 2,0–4,5 s (dentro dos 2–5 s do brief) para que o ingresso esteja confirmado
// em até 5 s da compra mesmo somando o intervalo do worker.
const FAST: [number, number] = [2_000, 4_500];
const SLOW: [number, number] = [30_000, 40_000];

/** Tabela do brief, pelo final do cartão. */
export function simulatedRule(cardNumber: string): { result: GatewayResult; range: [number, number] } {
  switch (cardNumber.slice(-4)) {
    case '0001':
      return { result: 'approved', range: FAST };
    case '0002':
      return { result: 'declined', range: FAST };
    case '0003':
      return { result: 'approved', range: SLOW };
    case '0004':
      return { result: 'declined', range: SLOW };
    default:
      return { result: 'declined', range: FAST };
  }
}

/** Gateway simulado do modo padrão. `scale` (GATEWAY_DELAY_SCALE) só é diferente de 1 em testes. */
export function createSimulatedGateway(scale: number = config.gatewayDelayScale): PaymentGateway {
  return {
    decide(cardNumber) {
      const { result, range } = simulatedRule(cardNumber);
      const base = randomInt(range[0], range[1] + 1);
      return { result, delayMs: Math.round(base * scale) };
    },
  };
}

export const CARD_NUMBER_PATTERN = /^\d{16}$/;
