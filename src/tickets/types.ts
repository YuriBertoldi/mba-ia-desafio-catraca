export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';
export type Channel = 'web' | 'partner';

export interface Ticket {
  id: string;
  eventId: string;
  userId: string | null;
  buyerEmail: string;
  code: string;
  channel: Channel;
  status: TicketStatus;
  priceCents: number;
  checkedInAt: Date | null;
  createdAt: Date;
}

export const TICKET_COLUMNS = `id, event_id AS "eventId", user_id AS "userId", buyer_email AS "buyerEmail", code,
  channel, status, price_cents AS "priceCents", checked_in_at AS "checkedInAt", created_at AS "createdAt"`;

/** Rótulos da interface (brief). */
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
};

/** Status que ocupam vaga (R05). */
export const OCCUPYING_STATUSES: readonly TicketStatus[] = ['pending', 'confirmed'];
