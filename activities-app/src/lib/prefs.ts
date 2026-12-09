// Small per-browser conveniences (the year picked, a guest's registration code). Never relied on: storage can be blocked.
export function recall(key: string): string | null {
  try { return localStorage.getItem('activities_' + key); } catch { return null; }
}
export function remember(key: string, value: string) {
  try { localStorage.setItem('activities_' + key, value); } catch { /* private window */ }
}
export function forget(key: string) {
  try { localStorage.removeItem('activities_' + key); } catch { /* ignore */ }
}
