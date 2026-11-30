import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Shell, SignInPrompt, PageTitle, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { formatTime, money } from '@/lib/marketplace';
import { pageHead } from '@/lib/head';
type Dispute = { claim_id: string; offer_id: string; location: string; meeting_spot: string; starts_at: string; price_cents: number; seller_name: string | null; buyer_name: string | null; requested_at: string; accepted_at: string | null; seller_completed_at: string | null; seller_failed_at: string | null; buyer_completed_at: string | null; buyer_failed_at: string | null; disputed_at: string | null };
type Metrics = { offers: number; claims: number; accepted: number; completed: number; disputed: number; completion_rate: number | null; average_seconds: number | null; days: { day: string; count: number }[] | null; disputes: Dispute[] };
export const Route = createFileRoute('/admin')({ head: () => pageHead('Admin dashboard', 'Live Swipe Drop marketplace statistics.'), component: Admin });
// Accepted handoffs whose meeting window ended this long ago without both confirmations count as stuck.
const STUCK_AFTER_MS = 2 * 3600000;
function duration(seconds: number) { const m = Math.floor(seconds / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${Math.round(seconds % 60)}s`; }
function when(t: string | null) { return t ? new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'; }
function answer(done: string | null, failed: string | null) { return done ? 'Completed' : failed ? 'Didn’t happen' : 'No answer'; }
function Admin() {
  const { user } = useStudent(); const qc = useQueryClient();
  const [error, setError] = useState(''); const [busy, setBusy] = useState('');
  // Role gate first: non-admins never call the admin RPCs (which also reject them server-side).
  const { data: isAdmin, isPending: rolePending } = useQuery({ queryKey: ['roles', user?.id, 'admin'], enabled: !!user, queryFn: async () => { const { data } = await supabase.from('user_roles').select('role').eq('role', 'admin'); return (data ?? []).length > 0; } });
  const { data, error: loadError } = useQuery({ queryKey: ['metrics', user?.id], enabled: !!isAdmin, queryFn: async () => { const r = await supabase.rpc('admin_metrics'); if (r.error) throw r.error; return r.data as unknown as Metrics; } });
  const { data: stuck = [] } = useQuery({ queryKey: ['stuck', user?.id], enabled: !!isAdmin, queryFn: async () => { const { data, error } = await supabase.from('claims').select('*, offers(*)').eq('status', 'accepted').order('accepted_at'); if (error) throw error; return (data ?? []).filter(c => c.offers && new Date(c.offers.ends_at).getTime() < Date.now() - STUCK_AFTER_MS); } });
  if (!user) return <Shell><SignInPrompt action="view the dashboard" /></Shell>;
  if (rolePending) return <Shell><p>Loading…</p></Shell>;
  if (!isAdmin || loadError) return <Shell><div className="empty-state"><h2>Admins only</h2></div></Shell>;
  if (!data) return <Shell><p>Loading…</p></Shell>;
  async function resolve(claim: string, outcome: 'completed' | 'cancelled') {
    if (!confirm(outcome === 'completed' ? 'Mark this handoff as completed?' : 'Cancel this handoff and close the offer?')) return;
    setError(''); setBusy(claim); const { error } = await supabase.rpc('admin_resolve_claim', { _claim: claim, _outcome: outcome }); setBusy('');
    if (error) { setError(error.message); return; }
    await qc.invalidateQueries();
  }
  const actions = (id: string) => <div className="handoff-actions"><Button disabled={busy === id} onClick={() => resolve(id, 'completed')}>Release (completed)</Button><Button variant="outline" disabled={busy === id} onClick={() => resolve(id, 'cancelled')}>Cancel</Button></div>;
  const max = Math.max(1, ...(data.days ?? []).map(d => d.count));
  return <Shell><PageTitle title="Dashboard" subtitle="Live from real marketplace data." />
    <div className="metrics-grid">
      <div className="metric"><span>Total offers</span><strong>{data.offers}</strong></div>
      <div className="metric"><span>Claims</span><strong>{data.claims}</strong><small>{data.accepted} accepted</small></div>
      <div className="metric"><span>Completed handoffs</span><strong>{data.completed}</strong><small>{data.completion_rate == null ? 'No accepted handoffs yet' : `${data.completion_rate}% of accepted handoffs`}</small></div>
      <div className="metric highlight"><span>Avg claim to completion</span><strong>{data.average_seconds == null ? '—' : duration(data.average_seconds)}</strong></div>
    </div>
    <section className="chart-band"><h2>Completed handoffs this week</h2><div className="week-chart">{(data.days ?? []).map(d => <div className="chart-column" key={d.day}><strong>{d.count}</strong><div className="chart-bar" style={{ height: `${d.count / max * 100}%` }} /><span>{new Date(d.day + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' })}</span></div>)}</div></section>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="chart-band"><h2>Disputes to review ({data.disputed})</h2>
      {data.disputes.length ? <div className="handoff-list">{data.disputes.map(d => <article className="handoff-card" key={d.claim_id}><div className="handoff-top"><span>Disputed {when(d.disputed_at)}</span><span className="status-pill">Disputed</span></div><h2>{d.location}</h2><p className="order-note">{d.meeting_spot} · {formatTime(d.starts_at)} · {money(d.price_cents)}</p><p className="order-note">Seller {d.seller_name ?? '—'}: <strong>{answer(d.seller_completed_at, d.seller_failed_at)}</strong> · Buyer {d.buyer_name ?? '—'}: <strong>{answer(d.buyer_completed_at, d.buyer_failed_at)}</strong></p><p className="fine-print">Requested {when(d.requested_at)} · Accepted {when(d.accepted_at)}</p>{actions(d.claim_id)}</article>)}</div> : <p className="fine-print">No disputes.</p>}
    </section>
    <section className="chart-band"><h2>Stuck handoffs ({stuck.length})</h2><p className="fine-print">Accepted handoffs whose meeting window ended over 2 hours ago without both confirmations.</p>
      {stuck.length ? <div className="handoff-list">{stuck.map(c => <article className="handoff-card" key={c.id}><div className="handoff-top"><span>Accepted {when(c.accepted_at)}</span><span className="status-pill">Accepted</span></div><h2>{c.offers!.location}</h2><p className="order-note">{c.offers!.seller_name} · {c.offers!.meeting_spot} · {formatTime(c.offers!.starts_at)}–{formatTime(c.offers!.ends_at)} · {money(c.offers!.price_cents)}</p><p className="order-note">Seller: <strong>{answer(c.seller_completed_at, c.seller_failed_at)}</strong> · Buyer: <strong>{answer(c.buyer_completed_at, c.buyer_failed_at)}</strong></p>{actions(c.id)}</article>)}</div> : null}
    </section></Shell>;
}
