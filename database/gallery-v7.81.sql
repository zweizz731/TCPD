-- TCPD V7.81: PNG originals; remove the daily count limit, retain storage cap.
begin;
create or replace function public.tcpd_gallery_reserve(p_mime text,p_bytes bigint,p_thumb_bytes bigint,p_width integer,p_height integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid; n bigint; used bigint; begin
perform pg_catalog.pg_advisory_xact_lock(7911085);
if p_mime is distinct from 'image/png' or p_bytes is null or p_bytes not between 1 and 10000000 or p_thumb_bytes is null or p_thumb_bytes not between 1 and 200000 or p_width is null or p_height is null or p_width not between 1 and 12000 or p_height not between 1 and 12000 or p_width::bigint*p_height>40000000 then raise exception 'Invalid image';end if;
select count(*),coalesce(sum(bytes+thumb_bytes),0) into n,used from tcpd_private.gallery_photos;
if n>=2500 or used+p_bytes+p_thumb_bytes>900000000 then raise exception 'GALLERY_CAPACITY';end if;
insert into tcpd_private.gallery_photos(mime,bytes,thumb_bytes,width,height) values(p_mime,p_bytes,p_thumb_bytes,p_width,p_height) returning id into v_id;return v_id;
end $$;
revoke all on function public.tcpd_gallery_reserve(text,bigint,bigint,integer,integer) from public,anon,authenticated;
grant execute on function public.tcpd_gallery_reserve(text,bigint,bigint,integer,integer) to service_role;
update storage.buckets set allowed_mime_types=array['image/png','image/jpeg'] where id='tcpd-gallery';
commit;
