import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Shell, SignInPrompt, PageTitle, SignOutButton, Notice, useStudent } from '@/components/swipe-shell';
import { supabase } from '@/integrations/supabase/client';
import { validPhone } from '@/lib/marketplace';
import { pageHead } from '@/lib/head';
export const Route = createFileRoute('/account')({ head: () => pageHead('My account', 'Your Swipe Drop account.'), component: Account });
function Account() {
  const { user } = useStudent(); const qc = useQueryClient();
  const { data: profile, isPending } = useQuery({ queryKey: ['profile', user?.id], enabled: !!user, queryFn: async () => { const { data, error } = await supabase.from('profiles').select('display_name, phone').eq('id', user!.id).single(); if (error) throw error; return data; } });
  const [name, setName] = useState(''), [phone, setPhone] = useState(''), [err, setErr] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (profile) { setName(profile.display_name); setPhone(profile.phone ?? ''); } }, [profile]);
  if (!user) return <Shell><SignInPrompt action="see your account" /></Shell>;
  async function save() {
    setErr(''); setMsg('');
    const n = name.trim(), p = phone.trim();
    if (n.length < 1 || n.length > 60) { setErr('Name must be 1–60 characters.'); return; }
    if (!validPhone(p)) { setErr('Enter a valid phone number, e.g. 479-555-0123.'); return; }
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ display_name: n, phone: p }).eq('id', user!.id);
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setMsg('Saved.'); await qc.invalidateQueries({ queryKey: ['profile', user!.id] });
  }
  return <Shell><div className="narrow-page"><PageTitle title={profile?.display_name ?? 'My account'} subtitle={user.email ?? ''} />
    {!isPending && !profile?.phone && <Notice><strong>Add your phone number</strong>You need one to claim a meal or accept a claim. It’s shared only with the other student once a handoff is accepted.</Notice>}
    <label className="field">Name<input value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="name" /><small>Your first name is shown to the other student on accepted handoffs.</small></label>
    <label className="field">Phone<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} autoComplete="tel" placeholder="479-555-0123" /></label>
    {err && <p className="form-error" role="alert">{err}</p>}{msg && <p className="form-success" role="status">{msg}</p>}
    <Button className="full-button" disabled={busy || isPending} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
    <div style={{ marginTop: 24 }}><SignOutButton /></div></div></Shell>;
}
