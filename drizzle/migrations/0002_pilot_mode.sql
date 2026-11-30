-- 0002_pilot_mode: pay-at-handoff pilot (no Stripe). Applied to live DB 2026-11-24.
BEGIN;

-- 1. Profiles: phone number (users edit their own row; existing UPDATE policy applies)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text
  CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ().-]{7,20}$');

-- 2. Claims: extra timestamps for the pilot flow
ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS seller_failed_at timestamptz;
ALTER TABLE public.claims ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

-- 3. App settings: single row holding the payments mode
--    'pay_at_handoff' = pilot, buyer pays seller in person
--    'stripe'         = in-app payments (not built yet; accepting stays blocked)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  payments_mode text NOT NULL DEFAULT 'pay_at_handoff'
    CHECK (payments_mode IN ('pay_at_handoff', 'stripe')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.app_settings (id, payments_mode) VALUES (true, 'pay_at_handoff')
  ON CONFLICT (id) DO NOTHING;
REVOKE ALL ON public.app_settings FROM anon, authenticated;
GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS read_settings ON public.app_settings;
CREATE POLICY read_settings ON public.app_settings FOR SELECT TO anon, authenticated USING (true);

-- Missing row falls back to 'stripe', which keeps money-moving actions blocked.
CREATE OR REPLACE FUNCTION public.payments_mode() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT payments_mode FROM public.app_settings WHERE id), 'stripe')
$$;
REVOKE ALL ON FUNCTION public.payments_mode() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.payments_mode() TO anon, authenticated;

-- 4. Status history: reuse the existing public.status_history table
--    (already filled by the claim_history / offer_history triggers).
--    Add who made each change, and let the buyer/seller of a claim read its rows.
ALTER TABLE public.status_history ADD COLUMN IF NOT EXISTS changed_by uuid;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.status_history FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_claim_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.status_history (offer_id, claim_id, status, changed_by)
    VALUES (NEW.offer_id, NEW.id, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.log_offer_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.status_history (offer_id, status, changed_by)
    VALUES (NEW.id, NEW.status, auth.uid());
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.is_claim_party(_claim uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.claims c JOIN public.offers o ON o.id = c.offer_id
    WHERE c.id = _claim AND (c.buyer_id = auth.uid() OR o.seller_id = auth.uid())
  )
$$;
REVOKE ALL ON FUNCTION public.is_claim_party(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_claim_party(uuid) TO authenticated;

DROP POLICY IF EXISTS party_history ON public.status_history;
CREATE POLICY party_history ON public.status_history FOR SELECT TO authenticated
  USING (claim_id IS NOT NULL AND public.is_claim_party(claim_id));

-- 5. Posting: skip the payout-account requirement in pay_at_handoff mode
CREATE OR REPLACE FUNCTION public.validate_offer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.seller_id::text));
  IF public.payments_mode() <> 'pay_at_handoff'
     AND NOT EXISTS (SELECT 1 FROM public.seller_accounts WHERE user_id = NEW.seller_id AND payouts_ready) THEN
    RAISE EXCEPTION 'Connect your seller payout account before posting.';
  END IF;
  IF (SELECT count(*) FROM public.offers
      WHERE seller_id = NEW.seller_id AND status IN ('open','claimed','awaiting_payment','held','disputed')) >= 2 THEN
    RAISE EXCEPTION 'You can have at most 2 open offers.';
  END IF;
  IF NEW.starts_at < now() THEN RAISE EXCEPTION 'Choose a future time window.'; END IF;
  NEW.seller_name = (SELECT display_name FROM public.profiles WHERE id = NEW.seller_id);
  RETURN NEW;
END $$;

-- 6. Claiming: buyer must have a phone on file (needed for the handoff)
CREATE OR REPLACE FUNCTION public.request_claim(_offer uuid, _note text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.offers; result uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to claim a meal.'; END IF;
  IF char_length(_note) > 300 THEN RAISE EXCEPTION 'Order note is too long.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND phone IS NOT NULL) THEN
    RAISE EXCEPTION 'Add your phone number on the Account page before claiming.';
  END IF;
  SELECT * INTO o FROM public.offers WHERE id = _offer FOR UPDATE;
  IF o.id IS NULL OR o.status <> 'open' OR o.ends_at <= now() THEN RAISE EXCEPTION 'This offer is no longer available.'; END IF;
  IF o.seller_id = auth.uid() THEN RAISE EXCEPTION 'You cannot claim your own offer.'; END IF;
  INSERT INTO public.claims (offer_id, buyer_id, order_note) VALUES (_offer, auth.uid(), _note) RETURNING id INTO result;
  UPDATE public.offers SET status = 'claimed' WHERE id = _offer;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.request_claim(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_claim(uuid, text) TO authenticated;

-- 7. accept_claim: seller accepts a requested claim (pilot mode only)
CREATE OR REPLACE FUNCTION public.accept_claim(_claim uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.claims; o public.offers;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF public.payments_mode() <> 'pay_at_handoff' THEN
    RAISE EXCEPTION 'In-app payments are not set up yet.';
  END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  SELECT * INTO o FROM public.offers WHERE id = c.offer_id FOR UPDATE;
  IF o.seller_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  IF c.status <> 'requested' THEN RAISE EXCEPTION 'This claim can no longer be accepted.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND phone IS NOT NULL) THEN
    RAISE EXCEPTION 'Add your phone number on the Account page before accepting.';
  END IF;
  UPDATE public.claims SET status = 'accepted', accepted_at = now() WHERE id = c.id;
END $$;
REVOKE ALL ON FUNCTION public.accept_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_claim(uuid) TO authenticated;

-- 8. seller_cancel_claim: seller "Can't make it" on an accepted claim
--    -> claim cancelled, offer closed
CREATE OR REPLACE FUNCTION public.seller_cancel_claim(_claim uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.claims; o public.offers;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  SELECT * INTO o FROM public.offers WHERE id = c.offer_id FOR UPDATE;
  IF o.seller_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  IF c.status <> 'accepted' THEN RAISE EXCEPTION 'Only accepted handoffs can be cancelled.'; END IF;
  UPDATE public.claims SET status = 'cancelled', cancelled_at = now() WHERE id = c.id;
  UPDATE public.offers SET status = 'cancelled' WHERE id = o.id;
END $$;
REVOKE ALL ON FUNCTION public.seller_cancel_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seller_cancel_claim(uuid) TO authenticated;

-- 9. confirm_handoff: each side answers once, "Completed" (true) or "Didn't happen" (false)
--    both Completed      -> completed
--    both Didn't happen  -> cancelled
--    they disagree       -> disputed
--    only one answered   -> stays accepted
--    Returns the claim's resulting status.
CREATE OR REPLACE FUNCTION public.confirm_handoff(_claim uuid, _happened boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.claims; o public.offers; seller_says boolean; buyer_says boolean; next_status text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first.'; END IF;
  IF _happened IS NULL THEN RAISE EXCEPTION 'Choose Completed or Didn''t happen.'; END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  SELECT * INTO o FROM public.offers WHERE id = c.offer_id FOR UPDATE;
  IF auth.uid() <> o.seller_id AND auth.uid() <> c.buyer_id THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  IF c.status <> 'accepted' THEN RAISE EXCEPTION 'This handoff is not waiting for confirmation.'; END IF;

  IF auth.uid() = o.seller_id THEN
    IF c.seller_completed_at IS NOT NULL OR c.seller_failed_at IS NOT NULL THEN RAISE EXCEPTION 'You already responded.'; END IF;
    IF _happened THEN c.seller_completed_at := now(); ELSE c.seller_failed_at := now(); END IF;
  ELSE
    IF c.buyer_completed_at IS NOT NULL OR c.buyer_failed_at IS NOT NULL THEN RAISE EXCEPTION 'You already responded.'; END IF;
    IF _happened THEN c.buyer_completed_at := now(); ELSE c.buyer_failed_at := now(); END IF;
  END IF;

  seller_says := CASE WHEN c.seller_completed_at IS NOT NULL THEN true WHEN c.seller_failed_at IS NOT NULL THEN false END;
  buyer_says  := CASE WHEN c.buyer_completed_at  IS NOT NULL THEN true WHEN c.buyer_failed_at  IS NOT NULL THEN false END;
  next_status := CASE
    WHEN seller_says IS NULL OR buyer_says IS NULL THEN 'accepted'
    WHEN seller_says AND buyer_says THEN 'completed'
    WHEN NOT seller_says AND NOT buyer_says THEN 'cancelled'
    ELSE 'disputed'
  END;

  UPDATE public.claims SET
    seller_completed_at = c.seller_completed_at,
    seller_failed_at    = c.seller_failed_at,
    buyer_completed_at  = c.buyer_completed_at,
    buyer_failed_at     = c.buyer_failed_at,
    status       = next_status,
    completed_at = CASE WHEN next_status = 'completed' THEN now() ELSE completed_at END,
    cancelled_at = CASE WHEN next_status = 'cancelled' THEN now() ELSE cancelled_at END
  WHERE id = c.id;

  IF next_status <> 'accepted' THEN
    UPDATE public.offers SET status = next_status WHERE id = o.id;
  END IF;
  RETURN next_status;
END $$;
REVOKE ALL ON FUNCTION public.confirm_handoff(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_handoff(uuid, boolean) TO authenticated;

-- 10. handoff_contacts: first names + phones of both parties, only for the
--     buyer/seller of a claim once it is accepted (or later completed/disputed)
CREATE OR REPLACE FUNCTION public.handoff_contacts(_claim uuid)
RETURNS TABLE (party text, first_name text, phone text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.claims; o public.offers;
BEGIN
  SELECT * INTO c FROM public.claims WHERE id = _claim;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  SELECT * INTO o FROM public.offers WHERE id = c.offer_id;
  IF auth.uid() IS NULL OR (auth.uid() <> o.seller_id AND auth.uid() <> c.buyer_id) THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  IF c.status NOT IN ('accepted', 'completed', 'disputed') THEN RETURN; END IF;
  RETURN QUERY
    SELECT 'seller'::text, split_part(p.display_name, ' ', 1), p.phone FROM public.profiles p WHERE p.id = o.seller_id
    UNION ALL
    SELECT 'buyer'::text,  split_part(p.display_name, ' ', 1), p.phone FROM public.profiles p WHERE p.id = c.buyer_id;
END $$;
REVOKE ALL ON FUNCTION public.handoff_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handoff_contacts(uuid) TO authenticated;

-- 11. admin_metrics: admins only, all numbers computed from live tables
--     completion_rate = completed / claims that were ever accepted (percent)
CREATE OR REPLACE FUNCTION public.admin_metrics() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE result jsonb; n_accepted bigint; n_completed bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  SELECT count(*) FILTER (WHERE accepted_at IS NOT NULL), count(*) FILTER (WHERE status = 'completed')
    INTO n_accepted, n_completed FROM public.claims;
  SELECT jsonb_build_object(
    'offers',          (SELECT count(*) FROM public.offers),
    'claims',          (SELECT count(*) FROM public.claims),
    'accepted',        n_accepted,
    'completed',       n_completed,
    'disputed',        (SELECT count(*) FROM public.claims WHERE status = 'disputed'),
    'completion_rate', CASE WHEN n_accepted > 0 THEN round(100.0 * n_completed / n_accepted, 1) END,
    'average_seconds', (SELECT avg(extract(epoch FROM (completed_at - requested_at)))
                          FROM public.claims WHERE status = 'completed' AND completed_at IS NOT NULL),
    'days', (SELECT jsonb_agg(x ORDER BY x.day) FROM (
              SELECT d::date AS day,
                     (SELECT count(*) FROM public.claims c
                       WHERE c.status = 'completed'
                         AND (c.completed_at AT TIME ZONE 'America/Chicago')::date = d::date) AS count
              FROM generate_series(date_trunc('week', now() AT TIME ZONE 'America/Chicago'),
                                   date_trunc('week', now() AT TIME ZONE 'America/Chicago') + interval '6 days',
                                   interval '1 day') d) x),
    'disputes', (SELECT COALESCE(jsonb_agg(x ORDER BY x.disputed_at DESC NULLS LAST), '[]'::jsonb) FROM (
              SELECT c.id AS claim_id, o.id AS offer_id, o.location, o.meeting_spot, o.starts_at, o.price_cents,
                     sp.display_name AS seller_name, bp.display_name AS buyer_name,
                     c.requested_at, c.accepted_at,
                     c.seller_completed_at, c.seller_failed_at, c.buyer_completed_at, c.buyer_failed_at,
                     (SELECT max(h.changed_at) FROM public.status_history h
                       WHERE h.claim_id = c.id AND h.status = 'disputed') AS disputed_at
              FROM public.claims c
              JOIN public.offers o ON o.id = c.offer_id
              LEFT JOIN public.profiles sp ON sp.id = o.seller_id
              LEFT JOIN public.profiles bp ON bp.id = c.buyer_id
              WHERE c.status = 'disputed') x)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_metrics() TO authenticated;

-- 12. admin_resolve_claim: admin settles a disputed or stuck (accepted) handoff
CREATE OR REPLACE FUNCTION public.admin_resolve_claim(_claim uuid, _outcome text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.claims;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed.'; END IF;
  IF _outcome NOT IN ('completed', 'cancelled') THEN RAISE EXCEPTION 'Outcome must be completed or cancelled.'; END IF;
  SELECT * INTO c FROM public.claims WHERE id = _claim FOR UPDATE;
  IF c.id IS NULL OR c.status NOT IN ('accepted', 'disputed') THEN RAISE EXCEPTION 'This claim cannot be resolved.'; END IF;
  UPDATE public.claims SET status = _outcome,
    completed_at = CASE WHEN _outcome = 'completed' THEN now() ELSE completed_at END,
    cancelled_at = CASE WHEN _outcome = 'cancelled' THEN now() ELSE cancelled_at END
  WHERE id = c.id;
  UPDATE public.offers SET status = _outcome WHERE id = c.offer_id;
END $$;
REVOKE ALL ON FUNCTION public.admin_resolve_claim(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_claim(uuid, text) TO authenticated;

COMMIT;
