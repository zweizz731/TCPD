-- TCPD V7.92: newest-created operation first; edits never change creation time.
begin;
alter table tcpd_private.signup_events add column if not exists created_at timestamptz;
update tcpd_private.signup_events e set created_at=coalesce(
 (select min(r.created_at) from tcpd_private.signup_create_requests r where r.event_id=e.id),
 (select to_timestamp(min((p->>'ms')::bigint)/1000.0) from jsonb_array_elements(e.entries) p where p->>'ms' ~ '^[0-9]+$'),
 e.settled_at,least(e.meeting,statement_timestamp())
) where e.created_at is null;
alter table tcpd_private.signup_events alter column created_at set default clock_timestamp(), alter column created_at set not null;
CREATE OR REPLACE FUNCTION tcpd_private.signups_api(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  started timestamptz := statement_timestamp();
  my_pid integer := pg_backend_pid();
  db_id oid;
  queue_tag text;
  prior record;
  arrived bigint := floor(extract(epoch FROM statement_timestamp())*1000)::bigint;
  ev tcpd_private.signup_events%ROWTYPE;
  item jsonb;
  person jsonb;
  ordered jsonb := '[]'::jsonb;
  capacity integer;
  n integer;
  meeting_time timestamptz;
  deadline_time timestamptz;
  main_count integer;
  wait_count integer;
  result jsonb;
  rank_no integer;
  entry_index integer;
  extra_rows jsonb;
  eligibility_time timestamptz;
  eligibility_person jsonb;
  extra_index integer;
  duplicate_key text;
  request_id uuid;
  created_id uuid;
  saved_request tcpd_private.signup_create_requests%ROWTYPE;
  can_manage boolean := auth.uid() IS NOT NULL AND tcpd_private.is_admin() IS TRUE;
BEGIN
  IF op IS NULL OR op NOT IN ('list','join','create','edit','delete','attendance','settle','unsettle','eligibility','resumeEligibility') OR
     jsonb_typeof(args) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION '無效操作。'; END IF;
  IF op NOT IN ('list','join') AND NOT can_manage THEN
    RAISE EXCEPTION '請重新登入。' USING ERRCODE='42501';
  END IF;
  IF op='eligibility' THEN
    RETURN jsonb_build_object('eligibility',tcpd_private.signup_eligibility_list(clock_timestamp()));
  ELSIF op='resumeEligibility' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(7911086);
    SELECT x INTO eligibility_person FROM jsonb_array_elements(tcpd_private.signup_eligibility_list(clock_timestamp())) x WHERE x->>'id'=args->>'officerId';
    IF NOT FOUND OR NOT tcpd_private.signup_is_paused(args->>'officerId',clock_timestamp()) THEN RAISE EXCEPTION '此警員目前未暫停抽選，請重新讀取。';END IF;
    INSERT INTO tcpd_private.signup_eligibility_log(officer_id,kind,occurred_at) VALUES(args->>'officerId','resume',clock_timestamp());
    UPDATE public.tcpd_signup_signal SET revision=revision+1 WHERE id=1;
    RETURN jsonb_build_object('eligibility',tcpd_private.signup_eligibility_list(clock_timestamp()));
  END IF;
  IF op='create' THEN
    IF coalesce(args->>'requestId','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN RAISE EXCEPTION '請更新網頁後重新建立行動。'; END IF;
    request_id:=(args->>'requestId')::uuid;
    PERFORM pg_advisory_xact_lock(hashtextextended(request_id::text,7911089));
    SELECT * INTO saved_request FROM tcpd_private.signup_create_requests WHERE id=request_id;
    IF FOUND THEN
      IF saved_request.actor IS DISTINCT FROM auth.uid() OR saved_request.payload IS DISTINCT FROM (args-'requestId') THEN RAISE EXCEPTION '建立識別碼已使用，請重新開啟新增行動。';END IF;
      RETURN tcpd_private.signups_api('list','{}'::jsonb)||jsonb_build_object('createdId',saved_request.event_id,'replayed',true,'creationExists',exists(select 1 from tcpd_private.signup_events where id=saved_request.event_id));
    END IF;
  END IF;
  IF op='unsettle' AND tcpd_private.archive_full_admin() IS NOT TRUE THEN
    RAISE EXCEPTION '只有完整管理員可以解除結算。' USING ERRCODE='42501';
  END IF;
  IF op = 'join' THEN
    -- 排隊時不鎖名單。每次請求的交易鎖與行動標記都會在交易結束時釋放。
    queue_tag := 'tcpd:signup:' || (args->>'id')::uuid::text;
    IF queue_tag IS NULL THEN RAISE EXCEPTION '請選擇行動。'; END IF;
    IF current_setting('track_activities') <> 'on' THEN
      RAISE EXCEPTION '暫時無法確認報名順序，請稍後重試。';
    END IF;
    SELECT oid INTO db_id FROM pg_catalog.pg_database WHERE datname=current_database();
    PERFORM pg_advisory_xact_lock(hashtextextended(my_pid::text,(extract(epoch FROM started)*1000000)::bigint));
    PERFORM set_config('application_name',queue_tag,true);
    LOOP
      PERFORM pg_stat_clear_snapshot();
      -- 較早的 RPC 可能尚未進入函式。只在同一資料庫內判斷，不儲存或回傳其他查詢。
      SELECT a.pid, a.query_start, a.application_name INTO prior
      FROM pg_catalog.pg_stat_get_activity(NULL) AS a
      WHERE a.datid = db_id AND a.state = 'active' AND a.backend_type = 'client backend'
        AND a.pid <> my_pid AND (a.query_start, a.pid) < (started, my_pid)
        AND (a.application_name = queue_tag OR
          (coalesce(a.application_name,'') NOT LIKE 'tcpd:signup:%' AND strpos(a.query,'tcpd_signups') > 0))
      ORDER BY a.query_start DESC, a.pid DESC LIMIT 1;
      EXIT WHEN NOT FOUND;
      IF clock_timestamp() - started > interval '2.4 seconds' THEN
        RAISE EXCEPTION '報名請求較多，請重新送出。';
      END IF;
      IF prior.application_name = queue_tag THEN
        -- 只等待較早的請求，不讓後送達者靠搶先取得資料列鎖插隊。
        PERFORM pg_advisory_xact_lock_shared(hashtextextended(prior.pid::text,
          (extract(epoch FROM prior.query_start)*1000000)::bigint));
      ELSE
        PERFORM pg_sleep(0.002);
      END IF;
    END LOOP;
  END IF;
  -- Serialize all changes to pending membership, including ordinary registration and edits.
  IF op IN ('join','create','edit','delete','settle','unsettle') THEN PERFORM pg_catalog.pg_advisory_xact_lock(7911086); END IF;
  IF op IN ('join','edit','delete','attendance','settle','unsettle') THEN
    -- 每場分別鎖定。排隊等待鎖不會改變伺服器收到請求的毫秒。
    SELECT * INTO ev FROM tcpd_private.signup_events WHERE id=(args->>'id')::uuid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION '行動已刪除，請重新整理。'; END IF;
    IF op IN ('edit','delete','settle','unsettle') AND ev.version IS DISTINCT FROM (args->>'version')::bigint THEN
      RAISE EXCEPTION '名單已有變動，請關閉視窗後重新開啟。';
    END IF;
    IF ev.settled AND op IN ('join','edit','attendance') THEN RAISE EXCEPTION '行動已結算，請先解除結算。'; END IF;
    capacity := ev.slots + ev.reserve;
    n := jsonb_array_length(ev.entries);
  END IF;
  IF op = 'join' THEN
    IF ev.mode='draw' THEN RAISE EXCEPTION '此行動為抽選名單，不開放自行報名。'; END IF;
    -- 依資料庫收到報名請求的時間判定。排隊等待鎖時跨過截止點，仍採原到達時間。
    IF ev.deadline IS NOT NULL AND started >= ev.deadline THEN
      RAISE EXCEPTION '報名已截止。';
    END IF;
    IF n >= capacity THEN RAISE EXCEPTION '報名已滿'; END IF;
    person := tcpd_private.signup_officer(args->>'number',arrived);
    IF EXISTS (SELECT FROM jsonb_array_elements(ev.entries||ev.extra_entries) p
               WHERE ltrim(btrim(p->>'number'),'0')=person->>'number' OR p->>'id'=person->>'id') THEN
      RAISE EXCEPTION '這個警編已報名。';
    END IF;
    rank_no := n+1;
    UPDATE tcpd_private.signup_events SET entries=entries||jsonb_build_array(person),
      full_ms=CASE WHEN n+1 >= capacity THEN arrived END, version=version+1 WHERE id=ev.id;
  ELSIF op = 'attendance' THEN
    -- 鎖定後依報名者查找最新位置，允許同時勾選多人，不覆寫其他報名或滿額時間。
    IF jsonb_typeof(args->'present') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION '請確認出席狀態。';
    END IF;
    SELECT (p.ord - 1)::integer INTO entry_index
      FROM jsonb_array_elements(ev.entries) WITH ORDINALITY AS p(entry,ord)
      WHERE p.entry->>'id'=args->>'officerId' AND p.entry->'ms'=args->'ms';
    IF FOUND THEN
      UPDATE tcpd_private.signup_events SET entries=jsonb_set(entries,ARRAY[entry_index::text,'present'],args->'present'),version=version+1 WHERE id=ev.id;
    ELSE
      SELECT (p.ord-1)::integer INTO extra_index FROM jsonb_array_elements(ev.extra_entries) WITH ORDINALITY p(entry,ord) WHERE p.entry->>'id'=args->>'officerId' AND p.entry->'ms'=args->'ms';
      IF NOT FOUND THEN RAISE EXCEPTION '報名紀錄已變動，請核對最新名單。';END IF;
      UPDATE tcpd_private.signup_events SET extra_entries=jsonb_set(extra_entries,ARRAY[extra_index::text,'present'],args->'present'),version=version+1 WHERE id=ev.id;
    END IF;
  ELSIF op = 'settle' THEN
    IF ev.settled THEN RAISE EXCEPTION '行動已結算，請先解除結算。'; END IF;
    IF started<ev.meeting THEN RAISE EXCEPTION '尚未到集合時間，不能結算行動。';END IF;
    IF coalesce(args->'extraBadges','[]'::jsonb) IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION '請先在編輯功能補入警員，再進行結算。';END IF;
    ordered:=tcpd_private.signup_actual_roster(ev.entries||ev.extra_entries,'[]'::jsonb,args->'actualIds','[]'::jsonb,arrived);
    PERFORM tcpd_private.signup_actual_adjust(ordered,1);
    eligibility_time:=coalesce(ev.eligibility_at,clock_timestamp());
    PERFORM tcpd_private.signup_eligibility_record(ev.id,ev.mode,ev.entries,ordered,ev.slots,eligibility_time,ev.meeting);
    UPDATE tcpd_private.signup_events SET actual_entries=ordered,settlement_prepared=true,settled=true,settled_at=clock_timestamp(),eligibility_at=eligibility_time,version=version+1 WHERE id=ev.id;
  ELSIF op = 'unsettle' THEN
    IF NOT ev.settled THEN RAISE EXCEPTION '行動尚未結算。'; END IF;
    PERFORM tcpd_private.signup_actual_adjust(ev.actual_entries,-1);
    DELETE FROM tcpd_private.signup_eligibility_log WHERE event_id=ev.id;
    UPDATE tcpd_private.signup_events SET settled=false,settled_at=NULL,version=version+1 WHERE id=ev.id;
  ELSIF op = 'delete' THEN
    IF ev.settled AND tcpd_private.archive_full_admin() IS NOT TRUE THEN
      RAISE EXCEPTION '只有完整管理員可以刪除已結算表單。' USING ERRCODE='42501';
    END IF;
    IF ev.mode='draw' AND NOT ev.settled THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(7911086);
      FOR person IN SELECT x FROM jsonb_array_elements(ev.entries) x WHERE ltrim(btrim(x->>'number'),'0') NOT IN ('121','420','999','250') LOOP
        UPDATE tcpd_private.signup_draw_counts SET draw_count=draw_count-1 WHERE officer_id=person->>'id' AND draw_count>0;
        IF NOT FOUND THEN RAISE EXCEPTION '抽選計數不一致，未刪除表單。'; END IF;
      END LOOP;
    END IF;
    DELETE FROM tcpd_private.signup_events WHERE id=ev.id;
  ELSIF op IN ('create','edit') THEN
    IF jsonb_typeof(args->'title') IS DISTINCT FROM 'string' OR
       length(btrim(args->>'title')) NOT BETWEEN 1 AND 100 OR
       jsonb_typeof(args->'place') IS DISTINCT FROM 'string' OR
       length(btrim(args->>'place')) NOT BETWEEN 1 AND 160 OR
       coalesce(args->>'slots','') !~ '^[1-9][0-9]{0,2}$' OR
       coalesce(args->>'reserve','') !~ '^(0|[1-9][0-9]{0,2})$' OR
       coalesce(args->>'meeting','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
    THEN RAISE EXCEPTION '請檢查標題、集合時間、地點和名額。'; END IF;
    meeting_time := (args->>'meeting')::timestamp AT TIME ZONE 'Asia/Taipei';
    -- 舊版編輯未帶 deadline 時保留原值。明確傳入 null 才解除截止時間。
    IF NOT (args ? 'deadline') THEN
      deadline_time := ev.deadline;
    ELSIF args->'deadline' <> 'null'::jsonb THEN
      IF jsonb_typeof(args->'deadline') <> 'string' OR
         args->>'deadline' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
        RAISE EXCEPTION '請確認報名截止日期與時間。';
      END IF;
      BEGIN
        deadline_time := (args->>'deadline')::timestamp AT TIME ZONE 'Asia/Taipei';
      EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
        RAISE EXCEPTION '請確認報名截止日期與時間。';
      END;
    END IF;
    main_count := (args->>'slots')::integer;
    wait_count := (args->>'reserve')::integer;
    IF EXISTS(select 1 from tcpd_private.signup_events e where e.meeting=meeting_time and lower(regexp_replace(btrim(e.title),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(args->>'title'),'[[:space:]]+',' ','g')) and lower(regexp_replace(btrim(e.place),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(args->>'place'),'[[:space:]]+',' ','g')) and (op='create' or e.id<>ev.id)) THEN RAISE EXCEPTION '已有相同標題、集合時間與地點的行動，請確認既有表單。';END IF;
    IF op='edit' THEN extra_rows:=tcpd_private.signup_edit_extras(ev.entries,ev.extra_entries,coalesce(args->'extraAddBadges','[]'::jsonb),coalesce(args->'extraRemoveIds','[]'::jsonb),arrived);END IF;
    IF op='create' THEN
      IF coalesce(args->>'mode','open') NOT IN ('open','draw') THEN RAISE EXCEPTION '無效的行動類型。'; END IF;
      IF args->>'mode'='draw' THEN
        IF deadline_time IS NULL THEN RAISE EXCEPTION '請輸入結算日期與時間。'; END IF;
        ordered := tcpd_private.signup_draw(coalesce(args->'fixed','[]'::jsonb),main_count,wait_count,arrived);
        INSERT INTO tcpd_private.signup_events(title,meeting,deadline,place,slots,reserve,entries,mode)
        VALUES(btrim(args->>'title'),meeting_time,deadline_time,btrim(args->>'place'),main_count,wait_count,ordered,'draw') RETURNING id INTO created_id;
      ELSE
        INSERT INTO tcpd_private.signup_events(title,meeting,deadline,place,slots,reserve)
        VALUES(btrim(args->>'title'),meeting_time,deadline_time,btrim(args->>'place'),main_count,wait_count) RETURNING id INTO created_id;
      END IF;
      INSERT INTO tcpd_private.signup_create_requests(id,actor,payload,event_id) VALUES(request_id,auth.uid(),args-'requestId',created_id);
    ELSIF ev.mode='draw' THEN
      IF deadline_time IS NULL THEN RAISE EXCEPTION '請輸入結算日期與時間。'; END IF;
      IF main_count<>ev.slots OR wait_count<>ev.reserve THEN RAISE EXCEPTION '抽選完成後不能變更名額，避免破壞公平計數。'; END IF;
      IF args ? 'entries' AND args->'entries' IS DISTINCT FROM
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.entry->>'id','number',p.entry->>'number') ORDER BY p.ord),'[]'::jsonb)
          FROM jsonb_array_elements(ev.entries) WITH ORDINALITY p(entry,ord))
      THEN RAISE EXCEPTION '抽選名單不能手動替換或移除。'; END IF;
      IF args ? 'removeIds' THEN
        SELECT x.entries,x.excluded INTO ordered,ev.draw_excluded
          FROM tcpd_private.signup_replace(ev.entries,ev.draw_excluded,args->'removeIds',arrived,coalesce(args->>'replacementPolicy','strict'),extra_rows) x;
      ELSE ordered:=ev.entries; END IF;
      UPDATE tcpd_private.signup_events SET title=btrim(args->>'title'),meeting=meeting_time,deadline=deadline_time,
        place=btrim(args->>'place'),entries=ordered,extra_entries=extra_rows,draw_excluded=ev.draw_excluded,version=version+1 WHERE id=ev.id;
    ELSE
      -- 管理員只能重排、改警編或移除已報名的紀錄，不接受客戶端自訂時間。
      IF jsonb_typeof(args->'entries') IS DISTINCT FROM 'array'
         OR jsonb_array_length(args->'entries')>n THEN RAISE EXCEPTION '請檢查報名名單。'; END IF;
      IF jsonb_array_length(args->'entries')>main_count+wait_count AND main_count+wait_count<capacity THEN
        RAISE EXCEPTION '縮減名額前請先調整報名名單。';
      END IF;
      IF (SELECT count(DISTINCT p->>'id') FROM jsonb_array_elements(args->'entries') p)
         <> jsonb_array_length(args->'entries') THEN RAISE EXCEPTION '報名紀錄重複。'; END IF;
      FOR item IN SELECT value FROM jsonb_array_elements(args->'entries') LOOP
        SELECT p INTO person FROM jsonb_array_elements(ev.entries) p WHERE p->>'id'=item->>'id';
        IF NOT FOUND THEN RAISE EXCEPTION '名單已有變動，請重新開啟。'; END IF;
        IF person->>'number' IS DISTINCT FROM item->>'number' THEN
          person := tcpd_private.signup_officer(item->>'number',(person->>'ms')::bigint);
        END IF;
        IF EXISTS (SELECT FROM jsonb_array_elements(ordered) p
                   WHERE p->>'number'=person->>'number' OR p->>'id'=person->>'id') THEN
          RAISE EXCEPTION '同一場行動不能重複報名。';
        END IF;
        ordered := ordered||jsonb_build_array(person);
      END LOOP;
      UPDATE tcpd_private.signup_events SET title=btrim(args->>'title'),meeting=meeting_time,deadline=deadline_time,
        place=btrim(args->>'place'),slots=main_count,reserve=wait_count,entries=ordered,extra_entries=extra_rows,
        version=version+1,full_ms=NULL WHERE id=ev.id;
    END IF;
  END IF;

  IF op='edit' AND (EXISTS(select 1 from jsonb_array_elements(ordered) p join jsonb_array_elements(extra_rows) q on p->>'id'=q->>'id' or ltrim(btrim(p->>'number'),'0')=ltrim(btrim(q->>'number'),'0'))) THEN RAISE EXCEPTION '警員已在本次行動表單中，不可重複補入。';END IF;
  IF op <> 'list' THEN UPDATE public.tcpd_signup_signal SET revision=revision+1 WHERE id=1; END IF;
  SELECT jsonb_build_object('revision',s.revision,'position',rank_no,
    'serverMs',floor(extract(epoch FROM clock_timestamp())*1000)::bigint,'events',
    CASE WHEN op='list' AND s.revision=(args->>'since')::bigint THEN NULL ELSE
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'title',e.title,
         'meetingMs',floor(extract(epoch FROM e.meeting)*1000)::bigint,'meeting',to_char(e.meeting AT TIME ZONE 'Asia/Taipei','YYYY-MM-DD"T"HH24:MI'),
         'deadline',to_char(e.deadline AT TIME ZONE 'Asia/Taipei','YYYY-MM-DD"T"HH24:MI'),
         'deadlineMs',floor(extract(epoch FROM e.deadline)*1000)::bigint,
         'place',e.place,'slots',e.slots,'reserve',e.reserve,'version',e.version,
         'mode',e.mode,'settled',e.settled,'settlementPrepared',e.settlement_prepared,'settledAt',e.settled_at,'actualCount',CASE WHEN e.settled THEN jsonb_array_length(e.actual_entries) ELSE NULL END,'actualEntries',CASE WHEN can_manage THEN e.actual_entries ELSE NULL END,'availableCount',CASE WHEN e.mode='draw' THEN (SELECT count(*) FROM jsonb_array_elements(e.entries||e.extra_entries) p WHERE p->'present'='true'::jsonb) ELSE NULL END,
         -- 公開名單與未登入的報名回應均不包含出席狀態。
         'extraEntries',CASE WHEN can_manage THEN e.extra_entries ELSE (SELECT coalesce(jsonb_agg(p.entry-'present' ORDER BY p.ord),'[]'::jsonb) FROM jsonb_array_elements(e.extra_entries) WITH ORDINALITY p(entry,ord)) END,
         'entries',CASE WHEN can_manage THEN e.entries ELSE
           (SELECT coalesce(jsonb_agg(p.entry - 'present' ORDER BY p.ord),'[]'::jsonb)
            FROM jsonb_array_elements(e.entries) WITH ORDINALITY AS p(entry,ord)) END)
         ORDER BY e.created_at DESC,e.id DESC),'[]'::jsonb) FROM tcpd_private.signup_events e) END)
    INTO result FROM public.tcpd_signup_signal s WHERE s.id=1;
  RETURN case when op='create' then result||jsonb_build_object('createdId',created_id,'replayed',false,'creationExists',true) else result end;
END
$function$
;
update public.tcpd_signup_signal set revision=revision+1 where id=1;
commit;
