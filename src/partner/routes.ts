import { timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { config } from '../config.js';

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

  app.setNotFoundHandler((_request, reply) => sendPartnerError(reply, 404, 'not_found'));
  app.setErrorHandler((error: { statusCode?: number }, request, reply) => {
    const status = error.statusCode ?? 500;
    // Erros do próprio Fastify na leitura do pedido (corpo grande demais etc.) são pedido inválido.
    if (status >= 400 && status < 500) return sendPartnerError(reply, 422, 'invalid_request');
    request.log.error(error);
    return sendPartnerError(reply, 500, 'internal_error');
  });
};
