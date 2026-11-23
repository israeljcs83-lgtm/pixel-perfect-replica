import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Shell, SignInPrompt, PageTitle, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { formatTime, money, safetyCopy } from '@/lib/marketplace';
import { pageHead } from '@/lib/head';
export const Route = createFileRoute('/handoffs')({ head: () => pageHead('Handoffs', 'Your Swipe Drop meal claims and handoffs.'), component: Handoffs });
function Handoffs() {
  const { user } = useStudent(); const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ['handoffs', user?.id], enabled: !!user, queryFn: async () => (await supabase.from('claims').select('*, offers(*)').order('requested_at', { ascending: false })).data ?? [] });
  if (!user) return <Shell><SignInPrompt action="see your handoffs" /></Shell>;
  return <Shell><PageTitle title="Handoffs" subtitle="Claims you made and requests on your offers." />
    {data.length ? <div className="handoff-list">{data.map(c => { const o = c.offers; if (!o) return null; const seller = o.seller_id === user.id; return <article className="handoff-card" key={c.id}><div className="handoff-top"><span>{seller ? 'Your offer' : `From ${o.seller_name}`}</span><span className="status-pill">{c.status}</span></div><h2>{o.location}</h2><div className="meeting-card"><span>MEETING SPOT</span><h3>{o.meeting_spot}</h3><p>{formatTime(o.starts_at)} – {formatTime(o.ends_at)} · {money(o.price_cents)}</p></div>{c.order_note && <p className="order-note">“{c.order_note}”</p>}{seller && c.status === 'requested' && <div className="handoff-actions"><Button variant="outline" onClick={async () => { await supabase.rpc('decline_claim', { _claim: c.id }); await qc.invalidateQueries(); }}>Decline</Button><Button disabled>Accept (payments not set up)</Button></div>}<p className="fine-print">{safetyCopy}</p></article>; })}</div> : <div className="empty-state"><h2>No handoffs yet</h2><p>Claims will show up here.</p></div>}
  </Shell>;
}
