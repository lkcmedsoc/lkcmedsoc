-- The public views were readable only while signed out (anon). Signed-in visitors got "permission denied", so the site's browser-side
-- hubs lost committee names and colours (Events filters, group pages) for anyone signed in. Same public data, so signed-in users get it too.
grant select on records.public_bodies to authenticated;
grant select on records.public_leadership to authenticated;
