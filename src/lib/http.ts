import type { FastifyReply } from 'fastify';
import type { SafeHtml } from './html.js';

export function sendHtml(reply: FastifyReply, page: SafeHtml | string, status = 200): FastifyReply {
  return reply.code(status).type('text/html; charset=utf-8').send(String(page));
}

/** Campo de formulário como string aparada (formbody pode entregar array em campos repetidos). */
export function field(body: unknown, name: string): string {
  if (!body || typeof body !== 'object') return '';
  const value = (body as Record<string, unknown>)[name];
  if (Array.isArray(value)) return String(value[0] ?? '').trim();
  return typeof value === 'string' ? value.trim() : '';
}
