import { timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { config } from '../config.js';
import { listOnSale } from '../events/repository.js';
import { formatIsoSaoPaulo } from '../lib/format.js';
import { CARD_NUMBER_PATTERN } from '../tickets/gateway.js';
import { purchaseTicket } from '../tickets/purchase.js';
import { findTicketById } from '../tickets/repository.js';
import { seatSummaries } from '../tickets/seats.js';

/** Erros do contrato fixo da API de parceiros (brief). */
export type PartnerError =
  | 'unauthorized'
  | 'invalid_request'
  | 'event_not_available'
  | 'sold_out'
  | 'ticket_not_found'
  | 'not_found'
  | 'internal_error';

export function sendPartnerError(reply: FastifyReply, status: number, error: PartnerError): FastifyReply {
  return reply.code(status).type('application/json; charset=utf-8').send({ error });
}

/** Compara a chave recebida com a configurada em tempo constante; tamanhos diferentes → inválida. */
export function isValidApiKey(received: unknown, expected: string = config.partnerApiKey): boolean {
  if (typeof received !== 'string' || received === '') return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PurchaseBody {
  buyerEmail: string;
  cardNumber: string;
}

/** Valida o corpo da compra (422 invalid_request do brief). `null` se inválido. */
export function parsePurchaseBody(body: unknown): PurchaseBody | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { buyerEmail, cardNumber } = body as Record<string, unknown>;
  if (typeof buyerEmail !== 'string' || !EMAIL_PATTERN.test(buyerEmail)) return null;
  if (typeof cardNumber !== 'string' || !CARD_NUMBER_PATTERN.test(cardNumber)) return null;
  return { buyerEmail, cardNumber };
}

/** Corpo JSON tolerante: JSON inválido, vazio ou de outro content-type vira `undefined` (→ 422). */
function parseBodyLeniently(raw: string): unknown {
  if (raw.trim() === '') return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * API de parceiros (F04), registrada com prefixo `/api/partner` em escopo encapsulado.
 * A chave é verificada no `onRequest`, antes do parse do corpo e de qualquer validação.
 * Toda resposta é JSON, inclusive 404 de rota desconhecida e erros internos.
 */
export const partnerRoutes: FastifyPluginAsync = async (app) => {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'string' }, (_request, body, done) => {
    done(null, parseBodyLeniently(body as string));
  });

  app.addHook('onRequest', async (request, reply) => {
    if (!isValidApiKey(request.headers['x-api-key'])) return sendPartnerError(reply, 401, 'unauthorized');
  });

  // Publicados e não cancelados, com vagas disponíveis (R02, R05).
  app.get('/events', async () => {
    const events = await listOnSale();
    const seats = await seatSummaries(events);
    return events.map((event) => ({
      id: event.id,
      name: event.name,
      startsAt: formatIsoSaoPaulo(event.startsAt),
      priceCents: event.priceCents,
      availableSeats: seats.get(event.id)?.available ?? 0,
    }));
  });

  // Ordem do brief depois da chave: 422 invalid_request → 404 event_not_available → 409 sold_out.
  app.post<{ Params: { eventId: string } }>('/events/:eventId/purchases', async (request, reply) => {
    const body = parsePurchaseBody(request.body);
    if (!body) return sendPartnerError(reply, 422, 'invalid_request');

    const result = await purchaseTicket({
      eventId: request.params.eventId,
      buyerEmail: body.buyerEmail,
      cardNumber: body.cardNumber,
      userId: null,
      channel: 'partner',
    });
    if (!result.ok) {
      if (result.error === 'event_not_available') return sendPartnerError(reply, 404, 'event_not_available');
      if (result.error === 'sold_out') return sendPartnerError(reply, 409, 'sold_out');
      return sendPartnerError(reply, 422, 'invalid_request');
    }
    const { ticket } = result;
    return reply.code(202).send({ ticketId: ticket.id, code: ticket.code, status: ticket.status });
  });

  // Ingresso de qualquer canal (vitrine ou API).
  app.get<{ Params: { ticketId: string } }>('/tickets/:ticketId', async (request, reply) => {
    const ticket = await findTicketById(request.params.ticketId);
    if (!ticket) return sendPartnerError(reply, 404, 'ticket_not_found');
    return {
      ticketId: ticket.id,
      code: ticket.code,
      eventId: ticket.eventId,
      status: ticket.status,
      checkedIn: ticket.checkedInAt !== null,
    };
  });

  app.setNotFoundHandler((_request, reply) => sendPartnerError(reply, 404, 'not_found'));
  app.setErrorHandler((error: { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    // Erros do próprio Fastify na leitura do pedido (corpo grande demais etc.) são pedido inválido.
    if (status >= 400 && status < 500) return sendPartnerError(reply, 422, 'invalid_request');
    request.log.error(error);
    return sendPartnerError(reply, 500, 'internal_error');
  });
};
