-- A private bucket alone does not override existing permissive storage policies.
-- Keep app-images behind the server's published-app/admin checks, even on projects
-- that previously granted browser users broad storage access. Other buckets retain
-- their existing policies. service_role bypasses RLS for authorized server requests.
drop policy if exists find_images_server_only on storage.objects;
create policy find_images_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'app-images')
  with check (bucket_id <> 'app-images');
