import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Shell, SignInPrompt, PageTitle, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { pageHead } from '@/lib/head';
type Metrics = { offers: number; claims: number; completed: number; average_seconds: number | null; days: { day: string; count: number }[] | null };
export const Route = createFileRoute('/admin')({ head: () => pageHead('Admin dashboard', 'Live Swipe Drop marketplace statistics.'), component: Admin });
function Admin() {
  const { user } = useStudent();
  const { data, error } = useQuery({ queryKey: ['metrics', user?.id], enabled: !!user, queryFn: async () => { const r = await supabase.rpc('admin_metrics'); if (r.error) throw r.error; return r.data as unknown as Metrics; } });
  if (!user) return <Shell><SignInPrompt action="view the dashboard" /></Shell>;
  if (error) return <Shell><div className="empty-state"><h2>Admins only</h2></div></Shell>;
  if (!data) return <Shell><p>Loading…</p></Shell>;
  const rate = data.claims ? Math.round(data.completed / data.claims * 100) : 0; const avg = data.average_seconds; const max = Math.max(1, ...(data.days ?? []).map(d => d.count));
  return <Shell><PageTitle title="Dashboard" subtitle="Live from real marketplace data." /><div className="metrics-grid"><div className="metric"><span>Total offers</span><strong>{data.offers}</strong></div><div className="metric"><span>Claims</span><strong>{data.claims}</strong></div><div className="metric"><span>Completed handoffs</span><strong>{data.completed}</strong><small>{rate}% completion rate</small></div><div className="metric highlight"><span>Avg claim to completion</span><strong>{avg == null ? '—' : `${Math.floor(avg / 60)}m ${Math.round(avg % 60)}s`}</strong></div></div><section className="chart-band"><h2>Completed handoffs this week</h2><div className="week-chart">{(data.days ?? []).map(d => <div className="chart-column" key={d.day}><strong>{d.count}</strong><div className="chart-bar" style={{ height: `${d.count / max * 100}%` }} /><span>{new Date(d.day + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' })}</span></div>)}</div></section><section className="chart-band"><h2>Disputes to review</h2><p className="fine-print">No disputes yet.</p></section></Shell>;
}
