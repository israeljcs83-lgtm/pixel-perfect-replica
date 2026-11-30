import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Shell, SignInPrompt, PageTitle, Notice, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { formatTime, money, PILOT_NOTICE, statusLabel } from '@/lib/marketplace';
import { usePaymentsMode } from '@/hooks/use-payments-mode';
import { pageHead } from '@/lib/head';
import type { Database } from '@/integrations/supabase/types';
type Claim = Database['public']['Tables']['claims']['Row'] & { offers: Database['public']['Tables']['offers']['Row'] | null };
export const Route = createFileRoute('/handoffs')({ head: () => pageHead('Handoffs', 'Your Swipe Drop meal claims and handoffs.'), component: Handoffs });
function Handoffs() {
  const { user } = useStudent();
  const { data = [] } = useQuery({ queryKey: ['handoffs', user?.id], enabled: !!user, queryFn: async () => { const { data, error } = await supabase.from('claims').select('*, offers(*)').order('requested_at', { ascending: false }); if (error) throw error; return (data ?? []) as Claim[]; } });
  if (!user) return <Shell><SignInPrompt action="see your handoffs" /></Shell>;
  return <Shell><PageTitle title="Handoffs" subtitle="Claims you made and requests on your offers." />
    {data.length ? <div className="handoff-list">{data.map(c => c.offers ? <HandoffCard key={c.id} claim={c} offer={c.offers} userId={user.id} /> : null)}</div> : <div className="empty-state"><h2>No handoffs yet</h2><p>Claims will show up here.</p></div>}
  </Shell>;
}
const revealed = ['accepted', 'completed', 'disputed'];
function HandoffCard({ claim: c, offer: o, userId }: { claim: Claim; offer: NonNullable<Claim['offers']>; userId: string }) {
  const qc = useQueryClient(); const { payAtHandoff, safetyCopy } = usePaymentsMode(); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const seller = o.seller_id === userId;
  const { data: contacts = [] } = useQuery({ queryKey: ['contacts', c.id, c.status], enabled: revealed.includes(c.status), queryFn: async () => { const { data, error } = await supabase.rpc('handoff_contacts', { _claim: c.id }); if (error) throw error; return data ?? []; } });
  const { data: history = [] } = useQuery({ queryKey: ['history', c.id, c.status], queryFn: async () => { const { data, error } = await supabase.from('status_history').select('id, status, changed_at').eq('claim_id', c.id).order('changed_at'); if (error) throw error; return data ?? []; } });
  async function run(call: () => PromiseLike<{ error: { message: string } | null }>) {
    setError(''); setBusy(true); const { error } = await call(); setBusy(false);
    if (error) { setError(error.message); return; }
    await qc.invalidateQueries();
  }
  const myDone = seller ? c.seller_completed_at : c.buyer_completed_at, myFailed = seller ? c.seller_failed_at : c.buyer_failed_at;
  const theirDone = seller ? c.buyer_completed_at : c.seller_completed_at, theirFailed = seller ? c.buyer_failed_at : c.seller_failed_at;
  const other = seller ? 'the buyer' : 'the seller';
  return <article className="handoff-card"><div className="handoff-top"><span>{seller ? 'Your offer' : `From ${o.seller_name}`}</span><span className="status-pill">{statusLabel[c.status] ?? c.status}</span></div><h2>{o.location}</h2>
    <div className="meeting-card"><span>MEETING SPOT</span><h3>{o.meeting_spot}</h3><p>{formatTime(o.starts_at)} – {formatTime(o.ends_at)} · {money(o.price_cents)}</p></div>
    {c.order_note && <p className="order-note">“{c.order_note}”</p>}
    {payAtHandoff && (c.status === 'requested' || c.status === 'accepted') && <Notice><strong>{PILOT_NOTICE}</strong>{seller ? `Collect ${money(o.price_cents)} from the buyer when you meet.` : `Bring ${money(o.price_cents)} to pay the seller when you meet.`}</Notice>}
    {contacts.length > 0 && <div className="meeting-card"><span>CONTACTS</span>{contacts.map(p => <p key={p.party} style={{ margin: '8px 0' }}><strong>{p.party === 'seller' ? 'Seller' : 'Buyer'}{(p.party === 'seller') === seller ? ' (you)' : ''}:</strong> {p.first_name} · {p.phone ? <a href={`tel:${p.phone}`}><Phone size={12} style={{ display: 'inline' }} /> {p.phone}</a> : 'No phone on file'}</p>)}</div>}
    {seller && c.status === 'requested' && <div className="handoff-actions"><Button variant="outline" disabled={busy} onClick={() => run(() => supabase.rpc('decline_claim', { _claim: c.id }))}>Decline</Button><Button disabled={busy} onClick={() => run(() => supabase.rpc('accept_claim', { _claim: c.id }))}>Accept</Button></div>}
    {!seller && c.status === 'requested' && <p className="fine-print">Waiting for the seller to accept.</p>}
    {c.status === 'accepted' && (myDone || myFailed
      ? <p className="fine-print">You marked this {myDone ? 'Completed' : 'Didn’t happen'}. {theirDone || theirFailed ? '' : `Waiting for ${other} to confirm.`}</p>
      : <><p className="fine-print">After the meetup, tell us how it went. {theirDone ? `${seller ? 'The buyer' : 'The seller'} marked it Completed.` : theirFailed ? `${seller ? 'The buyer' : 'The seller'} said it didn’t happen.` : ''}</p>
        <div className="handoff-actions"><Button disabled={busy} onClick={() => run(() => supabase.rpc('confirm_handoff', { _claim: c.id, _happened: true }))}>Completed</Button><Button variant="outline" disabled={busy} onClick={() => run(() => supabase.rpc('confirm_handoff', { _claim: c.id, _happened: false }))}>Didn’t happen</Button>{seller && <Button variant="destructive" disabled={busy} onClick={() => { if (confirm('Cancel this handoff? The buyer will see it as cancelled and your offer will close.')) void run(() => supabase.rpc('seller_cancel_claim', { _claim: c.id })); }}>Can’t make it</Button>}</div></>)}
    {c.status === 'disputed' && <p className="fine-print">You and {other} disagreed about this handoff. An admin will review it.</p>}
    {error && <p className="form-error" role="alert">{error}{/phone/i.test(error) && <> <Link to="/account">Add your phone</Link></>}</p>}
    {history.length > 0 && <details className="fine-print"><summary>Status history</summary><ul>{history.map(h => <li key={h.id}>{statusLabel[h.status] ?? h.status} · {new Date(h.changed_at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</li>)}</ul></details>}
    <p className="fine-print">{safetyCopy}</p></article>;
}
