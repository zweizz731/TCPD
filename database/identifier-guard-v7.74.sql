-- TCPD V7.74: identifiers are unique among active officers; former officers release both.
begin;
create or replace function tcpd_private.validate_officer_identifiers(state jsonb)
returns void language plpgsql security invoker set search_path = pg_catalog, tcpd_private as $guard$
declare
  officer jsonb;
  badge text;
  locker text;
  departure text;
  departed boolean;
  badges text[] := array[]::text[];
  lockers text[] := array[]::text[];
  today date := (now() at time zone 'Asia/Taipei')::date;
begin
  if jsonb_typeof(state->'officers') is distinct from 'array' then
    raise exception 'TCPD_IDENTIFIER: 警員名冊格式無效。' using errcode='22023';
  end if;
  for officer in select value from jsonb_array_elements(state->'officers') loop
    if jsonb_typeof(officer) is distinct from 'object' then
      raise exception 'TCPD_IDENTIFIER: 警員資料格式無效。' using errcode='22023';
    end if;
    if coalesce(jsonb_typeof(officer->'number'),'null') not in ('string','null') or
       coalesce(jsonb_typeof(officer->'locker'),'null') not in ('string','null') then
      raise exception 'TCPD_IDENTIFIER: 警編與私人櫃號碼須為文字或空白。' using errcode='22023';
    end if;
    badge := regexp_replace(coalesce(officer->>'number',''),'^[[:space:]]+|[[:space:]]+$','','g');
    locker := regexp_replace(coalesce(officer->>'locker',''),'^[[:space:]]+|[[:space:]]+$','','g');
    if badge <> '' then
      if length(badge)>20 or badge !~ '^[0-9]+$' or ltrim(badge,'0') !~ '^[1-9][0-9]{2}$' then
        raise exception 'TCPD_IDENTIFIER: 警編須為 100 至 999 的整數，或留空。' using errcode='22023';
      end if;
      badge := ltrim(badge,'0');
    end if;
    departure := coalesce(officer->>'resignationDate','');
    departed := coalesce(officer->'former'='true'::jsonb,false);
    if departure <> '' then
      if departure !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';
      end if;
      begin
        if to_char(departure::date,'YYYY-MM-DD') <> departure then
          raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';
        end if;
        departed := departed or departure::date <= today;
      exception when datetime_field_overflow or invalid_datetime_format then
        raise exception 'TCPD_IDENTIFIER: 離職日期格式無效。' using errcode='22023';
      end;
    end if;
    if badge <> '' and not departed then
      if badge = any(badges) then
        raise exception 'TCPD_IDENTIFIER: 在職警編 % 重複。',badge using errcode='23505';
      end if;
      badges := array_append(badges,badge);
    end if;
    if locker <> '' then
      if length(locker)>80 or locker !~ '^[0-9]+$' or ltrim(locker,'0') !~ '^([1-9][0-9]?|100)$' then
        raise exception 'TCPD_IDENTIFIER: 私人櫃號碼須為 1 至 100 的整數，或留空。' using errcode='22023';
      end if;
      locker := ltrim(locker,'0');
      if not departed then
        if locker = any(lockers) then
          raise exception 'TCPD_IDENTIFIER: 在職私人櫃號碼 % 重複。',locker using errcode='23505';
        end if;
        lockers := array_append(lockers,locker);
      end if;
    end if;
  end loop;
end;
$guard$;
create or replace function tcpd_private.guard_officer_identifiers()
returns trigger language plpgsql security invoker set search_path = pg_catalog, tcpd_private as $guard$
begin
  perform tcpd_private.validate_officer_identifiers(new.body);
  return new;
end;
$guard$;
revoke all on function tcpd_private.validate_officer_identifiers(jsonb), tcpd_private.guard_officer_identifiers() from public,anon,authenticated;
-- Lock state during installation and validate existing rows without rewriting them.
lock table tcpd_private.site_state in share row exclusive mode;
select tcpd_private.validate_officer_identifiers(body) from tcpd_private.site_state;
drop trigger if exists tcpd_guard_officer_identifiers on tcpd_private.site_state;
create trigger tcpd_guard_officer_identifiers before insert or update of body on tcpd_private.site_state
for each row execute function tcpd_private.guard_officer_identifiers();
commit;
