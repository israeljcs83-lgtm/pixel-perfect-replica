import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PAYMENTS_MODE, isPaymentsMode, safetyCopyFor, type PaymentsMode } from '@/lib/marketplace';

// Reads the live payments mode from public.app_settings (public-readable), the same setting the
// database functions enforce. PAYMENTS_MODE is used only while loading or if the read fails.
async function fetchPaymentsMode(): Promise<PaymentsMode> {
  const { data, error } = await supabase.from('app_settings').select('payments_mode').eq('id', true).maybeSingle();
  if (error) throw error;
  // No row: the database's payments_mode() treats that as 'stripe' (payments blocked), so match it.
  if (!data) return 'stripe';
  return isPaymentsMode(data.payments_mode) ? data.payments_mode : PAYMENTS_MODE;
}

export function usePaymentsMode() {
  const { data } = useQuery({ queryKey: ['payments-mode'], queryFn: fetchPaymentsMode, staleTime: 5 * 60_000, retry: 1 });
  const mode: PaymentsMode = data ?? PAYMENTS_MODE;
  return { mode, payAtHandoff: mode === 'pay_at_handoff', safetyCopy: safetyCopyFor(mode) };
}
