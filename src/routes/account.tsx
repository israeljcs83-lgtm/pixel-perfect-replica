import { createFileRoute } from '@tanstack/react-router';
import { Shell, SignInPrompt, PageTitle, SignOutButton, useStudent } from '@/components/swipe-shell';
import { pageHead } from '@/lib/head';
export const Route = createFileRoute('/account')({ head: () => pageHead('My account', 'Your Swipe Drop account.'), component: Account });
function Account() { const { user } = useStudent(); if (!user) return <Shell><SignInPrompt action="see your account" /></Shell>; return <Shell><div className="narrow-page"><PageTitle title={String(user.user_metadata['display_name'] ?? 'Student')} subtitle={user.email ?? ''} /><SignOutButton /></div></Shell>; }
