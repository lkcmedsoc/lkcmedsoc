'use client';
import { useState } from 'react';
import { LogIn } from 'lucide-react';
import { useSession } from '@/lib/useSession';
import SignInDialog, { type SignInWords } from './SignInDialog';

// The header's account control. Signed out: a "Sign in" button that opens the lightbox. Signed in: the person's initials, with a link to the Accounts section of Records.
// Used in the site header (desktop). The phone menu has its own row (MobileMenu) that opens the same lightbox.
export default function AccountButton({ label = 'Sign in', words, className = '' }: { label?: string; words?: SignInWords; className?: string }) {
  const user = useSession();
  const [open, setOpen] = useState(false);
  if (user === undefined) return <span aria-hidden className={`h-10 w-16 ${className}`} />; // keeps the bar from jumping while the session is checked
  if (!user) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className={`press h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-sm font-bold text-p950 transition-colors hover:bg-mist focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-pink/50 ${className}`}><LogIn aria-hidden className="h-4 w-4" />{label}</button>
        <SignInDialog open={open} onClose={() => setOpen(false)} words={words} />
      </>
    );
  }
  const email = user.email ?? '';
  // The profile button opens the Accounts section of Records (email, password, other sign-in emails). Records is the one place those live.
  return (
    <div className={className}>
    <a href="https://records.lkcmedsoc.com/#/account" target="_top" aria-label={`Account: ${email}. Open your account settings`} title={email} className={`press grid h-10 w-10 place-items-center rounded-full bg-p900 text-sm font-bold uppercase text-white`}>{email.slice(0, 1) || '?'}</a>
    </div>
  );
}
