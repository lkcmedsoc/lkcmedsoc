'use client';
import { useEffect } from 'react';

/** Loads an address as a full page, for addresses the event dialog must not show (flagship pages and other folders under /events). */
export default function HardNav({ href }: { href: string }) {
  useEffect(() => { window.location.replace(href); }, [href]);
  return null;
}
