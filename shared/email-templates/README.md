# Email templates (Supabase)

The sign-in lightbox asks for a 6-digit code, so the two emails below must contain `{{ .Token }}`.
Paste each file into Supabase: Authentication > Emails > Templates, then save. Keep them bare: a few plain sentences, no styling,
boxes, hidden preview text, images or links. The earlier styled versions (Dec 2026) were accepted by NTU's Microsoft 365 and then
silently discarded, while a one-line plain version arrived. Test with an @e.ntu.edu.sg address after any change.
One Supabase project serves every LKCMedSoc site, so these emails are the same for all of them.

| File | Template in Supabase | Suggested subject |
|---|---|---|
| `confirm-signup.html` | Confirm signup | `Your LKCMedSoc code` |
| `reset-password.html` | Reset Password | `Your LKCMedSoc password reset code` |
