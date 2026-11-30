import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { Shell, SignInPrompt, PageTitle, Notice, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { createOffer } from '@/lib/marketplace.functions';
import { locations, meetingSpots, money, campusParts, hoursFor, PILOT_NOTICE, SERVICE_FEE_CENTS } from '@/lib/marketplace';
import { usePaymentsMode } from '@/hooks/use-payments-mode';
import { pageHead } from '@/lib/head';
export const Route = createFileRoute('/sell')({ head: () => pageHead('Sell a meal', 'Post a spare campus meal swipe for another student.'), component: Sell });
function Sell() {
  const { user } = useStudent(); const post = useServerFn(createOffer); const { payAtHandoff, safetyCopy } = usePaymentsMode();
  const [loc, setLoc] = useState(locations[0]?.location ?? ''), [spot, setSpot] = useState<string>(meetingSpots[0]), [date, setDate] = useState(''), [start, setStart] = useState(''), [end, setEnd] = useState(''), [price, setPrice] = useState(600), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const { data: seller } = useQuery({ queryKey: ['seller', user?.id], enabled: !!user && !payAtHandoff, queryFn: async () => (await supabase.from('seller_accounts').select('payouts_ready').maybeSingle()).data });
  if (!user) return <Shell><SignInPrompt action="sell a meal" /></Shell>;
  const day = campusParts(new Date()).day;
  // Pilot mode needs no payout account; Stripe mode keeps posting locked until payouts are ready.
  const canPost = payAtHandoff || !!seller?.payouts_ready;
  async function submit() { setErr(''); setMsg(''); try { await post({ data: { location: loc, meeting_spot: spot as typeof meetingSpots[number], starts_at: new Date(`${date}T${start}:00-06:00`).toISOString(), ends_at: new Date(`${date}T${end}:00-06:00`).toISOString(), price_cents: price } }); setMsg('Your offer is live.'); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not post.'); } }
  return <Shell><div className="narrow-page"><PageTitle title="New offer" subtitle="Share a spare swipe with another student." />
    {payAtHandoff ? <Notice><strong>{PILOT_NOTICE}</strong>You’ll collect the price in person when you meet. Add your phone on the Account page so the buyer can reach you.</Notice> : !seller?.payouts_ready && <Notice><strong>Payouts not connected yet</strong>Seller payout setup isn’t available yet, so posting stays locked.</Notice>}
    <label className="field">Dining location<select value={loc} onChange={e => setLoc(e.target.value)}>{locations.map(l => <option key={l.location} value={l.location}>{l.location} — today {hoursFor(l, day)}</option>)}</select></label>
    <label className="field">Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
    <div className="field-row"><label className="field">Start<input type="time" value={start} onChange={e => setStart(e.target.value)} /></label><label className="field">End<input type="time" value={end} onChange={e => setEnd(e.target.value)} /></label></div>
    <label className="field">Meeting spot<select value={spot} onChange={e => setSpot(e.target.value)}>{meetingSpots.map(s => <option key={s}>{s}</option>)}</select></label>
    <label className="field">Price<div className="price-stepper"><Button type="button" variant="outline" onClick={() => setPrice(p => Math.max(100, p - 50))}>−</Button><strong>{money(price)}</strong><Button type="button" variant="outline" onClick={() => setPrice(p => Math.min(5000, p + 50))}>+</Button></div><small>{payAtHandoff ? `The buyer pays you ${money(price)} at the handoff.` : `You receive the full ${money(price)}. Buyer pays ${money(SERVICE_FEE_CENTS)} service fee.`}</small></label>
    {err && <p className="form-error" role="alert">{err}</p>}{msg && <p className="form-success">{msg}</p>}
    <Button className="full-button" disabled={!canPost || !date || !start || !end} onClick={submit}>Post offer</Button><p className="fine-print">{safetyCopy}</p></div></Shell>;
}
