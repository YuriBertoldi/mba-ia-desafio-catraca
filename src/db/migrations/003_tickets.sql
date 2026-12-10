CREATE TABLE tickets (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  user_id text REFERENCES users (id),
  buyer_email text NOT NULL,
  code text NOT NULL UNIQUE,
  channel text NOT NULL CHECK (channel IN ('web', 'partner')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  -- Preço vigente no momento da compra (R03): mudanças de preço do evento não alteram compras anteriores.
  price_cents integer NOT NULL CHECK (price_cents > 0),
  -- Check-in não é status (brief): informação à parte, escrita por F05.
  checked_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_event_status ON tickets (event_id, status);
CREATE INDEX tickets_user ON tickets (user_id) WHERE user_id IS NOT NULL;

-- Resposta agendada do gateway simulado: persistida para sobreviver a reinícios do app.
CREATE TABLE payment_attempts (
  id bigserial PRIMARY KEY,
  ticket_id text NOT NULL UNIQUE REFERENCES tickets (id),
  card_last4 text NOT NULL,
  result text NOT NULL CHECK (result IN ('approved', 'declined')),
  respond_at timestamptz NOT NULL,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payment_attempts_due ON payment_attempts (respond_at) WHERE processed_at IS NULL;
