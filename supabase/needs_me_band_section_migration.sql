-- Job 211: My tasks / Needs me missed tasks for invited Artists.
--
-- get_needs_me works out which board sections are "yours" on each event.
-- For an accepted invite it used the invited role as the section, changing
-- only 'lighting' to 'engineer'. An invited Artist ('band') got section
-- 'band', but Manager / Artist tasks are stored under 'manager', so they
-- never showed in that person's My tasks, Needs me or the Needs me count.
-- The app already maps band -> manager everywhere (eventRoles.js,
-- needsMe.js, myTasks.js); this makes the database do the same.
--
-- Patches that one line of the live function and leaves the rest as it is,
-- so changes made to get_needs_me elsewhere are kept. Safe to run twice.
-- Stops with an error, changing nothing, if the line isn't there as expected.
do $$
declare
  d text;
  old_line constant text := 'case when gi.invited_role = ''lighting'' then ''engineer'' else gi.invited_role end';
  new_line constant text := 'case gi.invited_role when ''lighting'' then ''engineer'' when ''band'' then ''manager'' else gi.invited_role end';
begin
  d := pg_get_functiondef('public.get_needs_me()'::regprocedure);
  if position(new_line in d) > 0 then
    raise notice 'get_needs_me already maps band to manager; nothing to do.';
    return;
  end if;
  if position(old_line in d) = 0 then
    raise exception 'get_needs_me has changed since job 211 was written; fix not applied.';
  end if;
  execute replace(d, old_line, new_line);
end $$;

-- Check: should return true.
select position('when ''band'' then ''manager''' in pg_get_functiondef('public.get_needs_me()'::regprocedure)) > 0 as band_maps_to_manager;
