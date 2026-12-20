begin;

alter table public.form_submissions replica identity full;

alter table public.registrations replica identity full;

alter table public.public_registrations replica identity full;

do $$
declare
  target_table text;
begin
  foreach target_table in array array[
    'form_submissions',
    'registrations',
    'public_registrations'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = target_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        target_table
      );
    end if;
  end loop;
end;
$$;

commit;
