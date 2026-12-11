-- Activities Revision 2, step 1 (APPLIED LIVE 2026-12-11): additive and safe for the old site.
-- The website's New activity form replaces the MedSoc Google event form.
--
--  * new columns trimedsoc ('A','B','C') and remarks
--  * sao_type becomes the "To be submitted to" route. Old values are mapped to the new ones:
--      'Approval at Workplan Level'      -> 'SLS and SAO'
--      'Submission of Proposal Required' -> 'SLS and SAO, full proposal'
--    The check accepts BOTH sets for now (the old site may still write the old ones); sql/activities_slim.sql
--    narrows it to the three new values after the deploy.
--  * team_only events become RSVP, closed (takes_rsvp = true, rsvp_open = false). team_only and visibility stay in
--    place; the after-deploy script retires them.
--  * activities.is_event_team(b) is now just records.cap_events(b): the Records "events" permission, the group's
--    leaders and its contact email. The "anyone in this year's roster" part is gone. ExCo is unchanged (is_exco()).
--    (Checked first: all 77 active groups have a leader or a contact email; 0 have a role with the events switch on.)

begin;

alter table activities.activities add column if not exists trimedsoc text;
alter table activities.activities add column if not exists remarks text;

alter table activities.activities drop constraint if exists activities_trimedsoc_check;
alter table activities.activities add constraint activities_trimedsoc_check
  check (trimedsoc is null or trimedsoc in ('A', 'B', 'C'));

alter table activities.activities drop constraint if exists activities_sao_type_check;
update activities.activities set sao_type = 'SLS and SAO' where sao_type = 'Approval at Workplan Level';
update activities.activities set sao_type = 'SLS and SAO, full proposal' where sao_type = 'Submission of Proposal Required';
alter table activities.activities add constraint activities_sao_type_check
  check (sao_type is null or sao_type in ('SLS only', 'SLS and SAO', 'SLS and SAO, full proposal',
                                           'Approval at Workplan Level', 'Submission of Proposal Required'));

update activities.activities set takes_rsvp = true, rsvp_open = false where team_only and not takes_rsvp;

create or replace function activities.is_event_team(b uuid) returns boolean
language sql stable security definer set search_path = 'activities', 'public' as $$
  select records.cap_events(b)
$$;

-- the New activity / Edit details form writes these columns directly (status goes through set_activity_status,
-- takes_rsvp and the RSVP switches through set_event_page)
grant insert (when_text, guests_text, sao_type, trimedsoc, remarks), update (when_text, guests_text, sao_type, trimedsoc, remarks)
  on activities.activities to authenticated;

commit;
