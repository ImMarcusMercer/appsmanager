insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('app-images','app-images',false,3145728,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Private bucket: uploads/deletes and image serving go through authorized server endpoints.
