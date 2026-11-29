CREATE TABLE IF NOT EXISTS public.training_activity_devices (
  user_id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  last_sync_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.training_activity_energy (
  user_id text NOT NULL,
  day date NOT NULL,
  kcal numeric(8,2) NOT NULL CHECK (kcal >= 0 AND kcal <= 30000),
  sampled_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, day)
);

ALTER TABLE public.training_activity_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_activity_energy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.training_activity_devices, public.training_activity_energy FROM PUBLIC;
