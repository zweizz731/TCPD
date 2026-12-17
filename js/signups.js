/* TCPD-V7.91 */
'use strict';

// 行動報名獨立同步，不透過整份名冊的儲存佇列。
const createSignups = app => {
  const { shared } = app;
  const { $, esc } = app.core;
  const { openModal, fieldError, notify, empty } = app.navigation;
  const active = () => shared.active === 'signups' && !shared.offlineMode;
  const canManage = () => active() && shared.isAdmin && !!shared.authToken;
  const canUnsettle = () => canManage() && shared.adminLevel === 'full';
  const canDeleteEvent = event => canManage() && !!event && (!event.settled || canUnsettle());
  const deleteHint = event => event.settled ? '已結算：刪除整張表單不會扣除抽選計數或實際參與次數。' : isDraw(event) ? '未結算：刪除視為取消行動，將扣回本場尚在名單內的抽選計數。' : '未結算：刪除視為取消行動，沒有實際參與計數需要扣除。';
  const purgeAt = event => event.settled && event.settledAt && Number.isFinite(Date.parse(event.settledAt)) ? Date.parse(event.settledAt)+7*86400000 : null;
  const purgeLabel = event => {const ms=purgeAt(event);return ms===null?'':new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms).replaceAll('-','/');};
  const capacity = event => event.slots + event.reserve;
  const isDraw = event => event?.mode === 'draw';
  const fixedBadges = ['121','420','999','250'];
  const drawRank = (event,i) => isDraw(event) && Number.isInteger(event.entries[i]?.drawSlot) ? event.entries[i].drawSlot : Math.min(i+1,capacity(event));
  const mainFilled = event => isDraw(event)?event.entries.filter((_,i)=>drawRank(event,i)<=event.slots).length:Math.min(event.slots,event.entries.length);
  const creationRequests = new Map();
  function creationKey(args){
    let actor=shared.adminLevel;
    try{actor=JSON.parse(atob(shared.authToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub||actor}catch{}
    return 'tcpd.signup.create.v1:'+actor+':'+JSON.stringify(args);
  }
  function createRequest(args){
    const key=creationKey(args);let requestId=creationRequests.get(key);
    try{requestId=sessionStorage.getItem(key)||requestId}catch{}
    if(!requestId){requestId=crypto.randomUUID();creationRequests.set(key,requestId);try{sessionStorage.setItem(key,requestId)}catch{}}
    return {key,requestId};
  }
  function forgetCreation(key){
    creationRequests.delete(key);try{sessionStorage.removeItem(key)}catch{}
  }
  const replacementChoices={strict:'補齊全部名額（不足則不變更）',partial:'盡量補抽，不足保留缺額',none:'只移除，不補抽'};
  const removable = p => p.present !== true;
  const paused = p => !!p.permanent || !!p.pausedUntil;
  const eligibilityLabel = p => p.permanent?'永久暫停':p.pausedUntil?'暫停抽選':'資格正常';
  const eligibilitySummary = people => ({total:people.length,normal:people.filter(p=>!paused(p)).length,temporary:people.filter(p=>!p.permanent&&p.pausedUntil).length,permanent:people.filter(p=>p.permanent).length});
  const eligibilityTime = value => value?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value)).replaceAll('-','/'):'';
  const allPeople = event => [...event.entries,...(event.extraEntries||[])];
  const badgeKey = n => String(n??'').trim().replace(/^0+/,'');
  const extraDuplicate = (badge,people) => people.some(p=>badgeKey(p.number)===badgeKey(badge));
  const meetingMs = event => Number.isFinite(event.meetingMs)?event.meetingMs:Date.parse(event.meeting+'+08:00');
  const canSettleAt = (event,now) => Number.isFinite(meetingMs(event)) && now>=meetingMs(event);
  const settlementCandidates = event => {
    const unique = new Map();
    for (const p of allPeople(event)) if(!unique.has(p.id))unique.set(p.id,p);
    const initial = event.settlementPrepared ? (event.actualEntries||[]).filter(p=>unique.has(p.id)).map(p=>p.id) : isDraw(event) ? [] : allPeople(event).filter(p=>p.present===true).map(p=>p.id);
    return {people:[...unique.values()],selected:new Set(initial)};
  };
  const dateLabel = draw => draw ? '結算' : '報名截止';
  const availableCount = event => Number.isInteger(event.availableCount) ? event.availableCount : allPeople(event).filter(p => p.present).length;
  const fixedError = (fixed,slots) => fixed.length > slots ? '固定警員人數不可超過預計人數。' : new Set(fixed).size !== fixed.length || fixed.some(b => !fixedBadges.includes(b)) ? '固定警編無效。' : '';
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Taipei', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
    second: '2-digit', fractionalSecondDigits: 3,
  });
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' });
  const badgeAttrs = 'inputmode="numeric" required maxlength="3" pattern="[1-9][0-9]{2}" title="請輸入 100 至 999 的警編" autocomplete="off"';
  let revision = -1, events = [], reading = false, readAgain = false;
  let accessEpoch = shared.accessEpoch;
  let serverOffset, deadlineTimer;
  const serverNow = () => serverOffset === undefined ? Date.now() : performance.now() + serverOffset;
  const expired = (event, now) => event.deadlineMs != null && now >= event.deadlineMs;
  const pending = new Set();
  const attendancePending = new Map();
  const entryKey = (id, p) => `${id}/${p.id}/${p.ms}`;

  async function rpc(op, args) {
    const epoch = shared.accessEpoch;
    const token = canManage() ? shared.authToken : undefined;
    const data = await app.supabase.cloudRPC('tcpd_signups', { op, args }, token);
    if (epoch === shared.accessEpoch && Number.isFinite(data.revision)) apply(data);
    return data;
  }

  function apply(data) {
    if (data.revision < revision) return;
    // 以伺服器回傳的時間校正畫面，避免裝置時鐘或時區不同。
    if (Number.isFinite(data.serverMs)) serverOffset = data.serverMs - performance.now();
    if (active() && $('signupWarning')) $('signupWarning').hidden = true;
    if (data.events && data.revision > revision) {
      revision = data.revision;
      events = data.events;
    } else if (!events.some(event => event.deadlineMs != null)) return;
    if (active()) draw();
  }

  async function refresh() {
    if (!active() || document.hidden) return;
    if (reading) {
      readAgain = true;
      return;
    }
    reading = true;
    try {
      await rpc('list', { since: revision });
    } catch {
      if (active() && $('signupWarning')) {
        $('signupWarning').hidden = false;
        if (revision < 0) $('signupList').textContent = '';
      }
    } finally {
      reading = false;
      if (readAgain) {
        readAgain = false;
        void refresh();
      }
    }
  }

  function signal(next) {
    if (Number(next) > revision) void refresh();
  }

  function bindEvents() {
    // 只在報名頁可見時補讀版號，避免重新連線期間漏掉通知。
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, 5000);
  }

  function render() {
    $('mainAction').hidden = !canManage();
    if (!active()) {
      $('view').innerHTML = '<p class="notice">請連上雲端後再開啟行動報名。</p>';
      return;
    }
    // 登入、登出時即使版號相同，也要重新讀取該身分的名單。
    if (accessEpoch !== shared.accessEpoch) {
      accessEpoch = shared.accessEpoch;
      revision = -1;
      events = [];
      attendancePending.clear();
      $('signupList')?.remove();
    }
    if (!$('signupList')) {
      $('view').innerHTML = `<div id="signupWarning" class="notice" role="alert" hidden>
        報名資料暫時無法同步，請檢查連線。 <button class="small" type="button">重新讀取</button>
        </div><div id="signupEligibilityBar" class="actions" style="margin:0 0 12px" hidden><button class="small" type="button" id="signupEligibility">抽選資格管理</button></div><div id="signupList">正在讀取行動…</div>`;
      $('signupWarning').querySelector('button').onclick = refresh;
      $('signupEligibility').onclick=eligibilityManager;
    }
    if($('signupEligibilityBar'))$('signupEligibilityBar').hidden=!canManage();
    draw();
    void refresh();
  }

  function status(event, i) {
    const cap = capacity(event);
    const tied = event.entries.length > cap && i >= cap - 1;
    const bench = drawRank(event,i) > event.slots;
    return `<span class="signup-state ${tied ? 'tied' : bench ? 'reserve' : ''}">${bench ? '備選' : '正取'}${tied ? '並列' : ''}</span>`;
  }

  function roster(event) {
    if (!allPeople(event).length) return '<p class="signup-empty">'+(isDraw(event)?'尚無抽選名單':'尚無人報名')+'</p>';
    const manage = canManage();
    const actual = new Set((event.actualEntries||[]).map(p=>p.id));
    const rows = event.entries.map((p, i) => {
      const day = date.format(p.ms).replaceAll('-', '/');
      const attendance = manage ? `<td class="signup-attendance"><label>
        <input type="checkbox" data-attendance="${i}" aria-label="${esc(p.number)} ${esc(p.name)} ${isDraw(event) ? '可出席' : '出席'}" ${event.settled?'disabled':''}>
        </label></td>` : '';
      return `<tr>${attendance}<td class="signup-rank">${drawRank(event,i)}</td>
        <td><span class="idtext">${esc(p.number)}</span> <strong>${esc(p.name)}</strong></td>
        <td>${status(event, i)}${manage&&event.settled?` <span class="muted">${actual.has(p.id)?'實際出席':'未參與'}</span>`:''}</td>
        <td><time datetime="${new Date(p.ms).toISOString()}"><span>${day.slice(5)}</span> ${clock.format(p.ms)}</time></td></tr>`;
    }).join('');
    const extras=(event.extraEntries||[]).map((p,i)=>`<tr>${manage?`<td class="signup-attendance"><label><input type="checkbox" data-extra-attendance="${i}" aria-label="${esc(p.number)} ${esc(p.name)} 出席" ${event.settled?'disabled':''}></label></td>`:''}<td class="signup-rank">—</td><td><span class="idtext">${esc(p.number)}</span> <strong>${esc(p.name)}</strong></td><td><span class="signup-state reserve">額外補入</span>${manage&&event.settled?` <span class="muted">${actual.has(p.id)?'實際出席':'未參與'}</span>`:''}</td><td>管理員補入</td></tr>`).join('');
    return `<table class="signup-roster" aria-label="${esc(event.title)} 報名順序">
      <thead><tr>${manage ? '<th class="signup-attendance">'+(isDraw(event)?'可出席':'出席')+'</th>' : ''}
        <th class="signup-rank">順位</th><th>警編 / 姓名</th><th>狀態</th><th>${isDraw(event)?'抽選時間':'報名時間'}</th></tr></thead>
      <tbody>${rows}${extras}</tbody></table>`;
  }

  function displayTime(value) {
    if (!value) return '未設截止';
    const [day, time] = value.split('T');
    return `${esc(day.replaceAll('-', '/'))} <b>${esc(time)}</b>`;
  }

  function details(event, closed, now=serverNow()) {
    const n = event.entries.length, cap = capacity(event);
    const openings = cap - n, main = mainFilled(event);
    const unavailable = closed || openings <= 0;
    const label = event.settled?'已結算':isDraw(event) ? (closed ? '已到結算時間' : '抽選名單') : unavailable && pending.has(event.id) ? '確認順位中'
      : closed ? '報名已截止' : openings <= 0 ? '報名已滿'
      : n < event.slots ? '正取剩 ' + (event.slots - n) + ' 人' : '備選剩 ' + openings + ' 人';
    return `<header class="panel-head">
      <h2>${esc(event.title)}</h2>
      <span class="signup-remaining ${unavailable ? 'full' : ''}">${label}</span>
      ${isDraw(event) ? `<span class="signup-present">可出席 ${availableCount(event)} / ${allPeople(event).length} 人</span>` : canManage() && allPeople(event).length ? `<span class="signup-present">已出席 ${allPeople(event).filter(p => p.present).length} / ${allPeople(event).length} 人</span>` : ''}
      ${event.settled?`<span class="signup-present">實際參與 ${event.actualCount??0} 人</span>`:''}
      ${event.extraEntries?.length?`<span class="signup-present">額外補入 ${event.extraEntries.length} 人</span>`:''}
      ${isDraw(event)&&openings>0?`<span class="signup-present">缺額 ${openings} 人</span>`:''}
      ${canManage() ? `<div class="actions">${event.settled?(canUnsettle()?'<button class="small" data-signup-unsettle>解除結算</button>':''):`<button class="small" data-signup-edit>編輯</button><button class="small primary" data-signup-settle ${canSettleAt(event,now)?'':'disabled title="尚未到集合時間"'}>結算行動</button>`}${canDeleteEvent(event)?'<button class="small danger" data-signup-delete>刪除</button>':''}</div>` : ''}
      </header>
      <dl class="signup-details">
        <div><dt>集合時間（臺灣）</dt><dd>${displayTime(event.meeting)}</dd></div>
        <div><dt>${isDraw(event)?'結算日期':'報名截止'}（臺灣）</dt><dd>${displayTime(event.deadline)}</dd></div>
        <div class="signup-place"><dt>集合地點</dt><dd>${esc(event.place)}</dd></div>
        <div><dt>預計人數</dt><dd><b>${main}</b> / ${event.slots} 人</dd></div>
        <div><dt>預留備選</dt><dd><b>${Math.min(n - main, event.reserve)}</b> / ${event.reserve} 人</dd></div>
      </dl>${purgeLabel(event)?`<p class="sub" style="padding:0 14px 10px;margin:0">預計自動清除：${esc(purgeLabel(event))}（臺灣時間，保留歷史計數）</p>`:''}`;
  }

  function makeCard(id) {
    const card = document.createElement('article');
    card.dataset.event = id;
    card.className = 'panel signup-card';
    card.innerHTML = `<div class="signup-info"></div>
      <form class="signup-join">
        <label>警編<input ${badgeAttrs} placeholder="輸入警編" name="badge" enterkeyhint="send"></label>
        <button class="primary" type="submit">報名</button>
      </form><div class="signup-rows"></div>`;
    card.querySelector('form').onsubmit = e => {
      e.preventDefault();
      void join(id, e.currentTarget);
    };
    return card;
  }

  // 只更新有變動的場次，保留正在輸入的警編、焦點及手機鍵盤。
  function draw() {
    if (deadlineTimer !== undefined) clearTimeout(deadlineTimer);
    const root = $('signupList');
    if (!root || revision < 0) return;
    if (!events.length) {
      root.innerHTML = '<div class="panel">' + empty('目前沒有行動', '') + '</div>';
      return;
    }
    const cards = new Map([...root.children].map(card => [card.dataset.event, card]));
    if (!cards.size) root.textContent = '';
    const now = serverNow();
    let nextDeadline = Infinity;
    events.forEach((event, index) => {
      const card = cards.get(event.id) || makeCard(event.id);
      cards.delete(event.id);
      if (root.children[index] !== card) root.insertBefore(card, root.children[index] || null);
      const waiting = pending.has(event.id);
      const closed = expired(event, now);
      if (!closed && event.deadlineMs != null) nextDeadline = Math.min(nextDeadline, event.deadlineMs);
      const unavailable = closed || event.entries.length >= capacity(event);
      if(!event.settled && meetingMs(event)>now)nextDeadline=Math.min(nextDeadline,meetingMs(event));
      const key = [event.version, event.mode, event.settled, canManage(), canUnsettle(), canSettleAt(event,now), closed, unavailable && waiting].join('/');
      if (card.dataset.version !== key) {
        card.dataset.version = key;
        card.querySelector('.signup-info').innerHTML = details(event, closed, now);
        const rows = card.querySelector('.signup-rows');
        rows.innerHTML = roster(event);
        if (canManage()) {
          rows.onchange = e => {
            const p = e.target.dataset.extraAttendance!==undefined?(event.extraEntries||[])[e.target.dataset.extraAttendance]:event.entries[e.target.dataset.attendance];
            if (p) void setAttendance(event.id, p, e.target.checked);
          };
          const edit=card.querySelector('[data-signup-edit]'), settle=card.querySelector('[data-signup-settle]'),unsettle=card.querySelector('[data-signup-unsettle]');
          if(edit)edit.onclick=()=>editor(event);
          if(settle)settle.onclick=()=>settlement(event);
          if(unsettle)unsettle.onclick=()=>undoSettlement(event);
          const del=card.querySelector('[data-signup-delete]');if(del)del.onclick=()=>remove(event);
        }
      }
      if (canManage()) {
        card.querySelectorAll('[data-attendance],[data-extra-attendance]').forEach(box => {
          const p = box.dataset.extraAttendance!==undefined?(event.extraEntries||[])[box.dataset.extraAttendance]:event.entries[box.dataset.attendance];
          const key = entryKey(event.id, p);
          box.checked = attendancePending.get(key) ?? !!p.present;
          box.disabled = !!event.settled || attendancePending.has(key);
        });
      }
      const form = card.querySelector('form');
      const submit = form.querySelector('button');
      // 自己的結果回來前，其他人的即時更新不代表這一筆報名失敗。
      form.hidden = isDraw(event) || event.settled || (!waiting && unavailable);
      form.setAttribute('aria-busy', String(waiting));
      submit.textContent = waiting ? '報名中…' : '報名';
      submit.disabled = form.elements.badge.readOnly = waiting;
    });
    cards.forEach(card => card.remove());
    // 到期不會改變名單版號。只為最近一場設定計時器，延長或取消截止時重新排程。
    if (Number.isFinite(nextDeadline)) {
      deadlineTimer = setTimeout(() => {
        if (active()) draw();
      }, Math.min(2147483647, Math.ceil(nextDeadline - serverNow())));
    }
  }

  function message(error) {
    if (error.code === 'P0001' || error.code === '42501') return error.message;
    if (error.code === '22008') return '請確認集合日期與時間。';
    return '無法確認操作結果，請先核對最新名單。';
  }

  async function join(id, form) {
    if (!active() || pending.has(id) || form.hidden) return;
    const event = events.find(item => item.id === id);
    if (!event || event.settled || isDraw(event) || expired(event, serverNow())) return draw();
    const input = form.elements.badge;
    const number = input.value.trim();
    pending.add(id);
    draw();
    try {
      const data = await rpc('join', { id, number });
      input.value = '';
      notify(`警編 ${number} 報名成功，順位第 ${data.position} 名。`);
    } catch (error) {
      notify(message(error));
      void refresh();
    } finally {
      pending.delete(id);
      if (active()) draw();
    }
  }

  async function setAttendance(id, p, present) {
    const key = entryKey(id, p);
    if (!canManage() || events.find(e=>e.id===id)?.settled || attendancePending.has(key)) return;
    const epoch = shared.accessEpoch;
    attendancePending.set(key, present);
    draw();
    try {
      await rpc('attendance', { id, officerId: p.id, ms: p.ms, present });
    } catch (error) {
      if (epoch === shared.accessEpoch) {
        notify(message(error));
        void refresh();
      }
    } finally {
      if (epoch === shared.accessEpoch) {
        attendancePending.delete(key);
        if (active()) draw();
      }
    }
  }

  // 開啟時保留每場的版號，伺服器會拒絕覆蓋後來加入的報名。
  function manageModal(title, html, label, op, payload, success) {
    if (!canManage()) return;
    const submit = async () => {
      if (!canManage() || (op==='unsettle'&&!canUnsettle()) || $('modalSave').disabled) return;
      const args = payload();
      if (!args) return;
      if(op==='delete'&&!canDeleteEvent(events.find(e=>e.id===args.id)))return;
      $('modalSave').disabled = true;
      try {
        const request=op==='create'?createRequest(args):null;
        const response=await rpc(op,request?{...args,requestId:request.requestId}:args);
        if(request){if(!response?.createdId)throw Error('無法確認建立結果，請重試');forgetCreation(request.key);}
        if (shared.submitHandler === submit) $('modal').close();
        notify(request&&response.creationExists===false?'此建立請求先前已成功，原表單已刪除，不會再次建立。':request&&response.replayed?'已確認先前建立的行動，未重複抽選。':success);
      } catch (error) {
        if (shared.submitHandler === submit && $('modal').open) fieldError(message(error));
        else notify(message(error));
        void refresh();
      } finally {
        if (shared.submitHandler === submit) $('modalSave').disabled = false;
      }
    };
    openModal('TCPD / OPERATION SIGN-UP', title, html, submit, label);
  }

  function remove(event) {
    if(!canDeleteEvent(event))return;
    manageModal('刪除行動', `<p>確定刪除「${esc(event.title)}」及其 ${allPeople(event).length} 筆報名及補入紀錄？</p><p class="muted">${deleteHint(event)}</p>`,
      '確認刪除', 'delete', () => ({ id: event.id, version: event.version }), '行動已刪除。');
  }

  function eligibilityManager(){
    if(!canManage())return;
    const epoch=shared.accessEpoch;
    let people=[],busy=false,filter='paused';
    const close=()=>$('modal').close();
    const owns=()=>canManage()&&epoch===shared.accessEpoch&&shared.submitHandler===close&&$('modal').open;
    openModal('TCPD / DRAW MANAGEMENT','抽選資格管理',
      '<div class="signup-fields"><p class="muted">正取連續三次未實際出席，暫停抽選 72 小時；兩次由系統到期恢復後，第三次暫停改為永久，須管理員手動恢復。備選、編輯移除及取消行動不計缺席。暫停不限制一般報名或額外補入。</p>'+
      '<div id="signupEligibilitySummary" class="signup-present" role="status">正在讀取…</div><div class="actions" style="display:flex;gap:8px;align-items:center"><label class="field" style="flex:1">顯示<select id="signupEligibilityFilter"><option value="paused">暫停抽選</option><option value="all">全部符合抽選資格的在職警員</option></select></label><button type="button" class="small" id="signupEligibilityRefresh">重新讀取</button></div><div id="signupEligibilityRows" style="max-height:55vh;overflow:auto"></div></div>',close,'關閉',true);
    function paint(){
      if(!owns())return;
      const totals=eligibilitySummary(people);
      $('signupEligibilitySummary').textContent='正常 '+totals.normal+' 人 · 暫停 '+totals.temporary+' 人 · 永久暫停 '+totals.permanent+' 人';
      const root=$('signupEligibilityRows'),rows=people.filter(p=>filter==='all'||paused(p));
      root.innerHTML=rows.map(p=>'<div class="signup-order-row" style="grid-template-columns:minmax(0,1fr) auto"><div><strong>'+esc(p.number)+' · '+esc(p.name)+'</strong><div class="sub">'+eligibilityLabel(p)+' · 連續未參與 '+p.misses+' 次 · 系統到期恢復 '+p.autoCycles+' 次</div>'+(p.pausedUntil?'<div class="sub">自動恢復：'+esc(eligibilityTime(p.pausedUntil))+'（臺灣）</div>':p.permanent?'<div class="sub">僅可由管理員恢復</div>':'')+'</div>'+(paused(p)?'<button class="small" type="button" data-resume="'+esc(p.id)+'" '+(busy?'disabled':'')+'>恢復資格</button>':'')+'</div>').join('')||'<p class="muted">目前沒有暫停抽選的警員。</p>';
      $('signupEligibilityRefresh').disabled=busy;
      root.querySelectorAll('[data-resume]').forEach(b=>b.onclick=async()=>{
        if(!owns()||busy)return;
        const p=people.find(x=>x.id===b.dataset.resume);
        if(!p||!paused(p)||!confirm('確定恢復 '+p.number+' '+p.name+' 的抽選資格？連續缺席與系統恢復循環會歸零，雙計數保留。'))return;
        busy=true;paint();
        try{const data=await rpc('resumeEligibility',{officerId:p.id});if(owns()){people=data.eligibility||[];notify('已恢復抽選資格。');}}
        catch(error){if(owns())fieldError(message(error));}
        finally{busy=false;if(owns())paint();}
      });
    }
    async function load(){
      if(!owns()||busy)return;busy=true;paint();
      try{const data=await rpc('eligibility',{});if(owns())people=data.eligibility||[];}
      catch(error){if(owns())fieldError(message(error));}
      finally{busy=false;if(owns())paint();}
    }
    $('signupEligibilityFilter').onchange=e=>{filter=e.target.value;paint()};
    $('signupEligibilityRefresh').onclick=load;
    void load();
  }

  function undoSettlement(event){
    if(!canUnsettle()||!event.settled)return;
    manageModal('解除結算','<p>解除後會先扣回本場已計入的實際參與次數，保留上次確認名單供更正，再重新結算；同時重新計算本場影響的缺席及暫停資格。不影響抽選次數。</p>',
      '確認解除','unsettle',()=>({id:event.id,version:event.version}),'已解除結算，可更正名單後重新結算。');
  }

  function settlement(event){
    if(!canManage()||event.settled)return;
    if(!canSettleAt(event,serverNow()))return notify('尚未到集合時間，不能結算行動。');
    if(allPeople(event).some(p=>attendancePending.has(entryKey(event.id,p))))return notify('出席勾選正在同步，請稍後重新開啟結算。');
    const {people,selected}=settlementCandidates(event);
    const currentIds=new Set(event.entries.map(p=>p.id));
    const html='<div class="signup-fields"><p class="muted">請依實際參加行動的人勾選，不以預計可出席為準。如有臨時到場警員，請先關閉並於編輯功能補入；四個指定警編不累計參與次數。抽選正取未實際參與將計入連續缺席，備選不計缺席。</p>'+
      '<section><h3>實際出席名單</h3><div id="signupActualList" style="max-height:360px;overflow:auto"></div><p class="signup-present" id="signupActualTotal" role="status"></p></section>'+

      '<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="signupSettleConfirm" style="width:auto;min-width:0">我已確認這份實際出席名單，結算行動。</label></div>';
    function payload(){
      if(!$('signupSettleConfirm').checked)return fieldError('請勾選確認結算。');
      const actualIds=[...selected];
      if(!actualIds.length&&!confirm('實際出席人數為 0，確定結算？'))return;
      return {id:event.id,version:event.version,actualIds};
    }
    manageModal('結算行動',html,'確認結算','settle',payload,'行動已結算，實際參與計數已更新。');
    function drawActual(){
      const root=$('signupActualList');
      root.innerHTML=people.map((p,i)=>'<label class="signup-order-row" style="grid-template-columns:24px minmax(0,1fr) auto"><input type="checkbox" style="width:auto;min-width:0" data-actual="'+i+'" '+(selected.has(p.id)?'checked':'')+'><span>'+esc(p.number)+' · '+esc(p.name)+'</span><span class="muted">'+(currentIds.has(p.id)?isDraw(event)?p.present?'可出席':'未確認':p.present?'已勾選':'未勾選':'額外補入')+'</span></label>').join('');
      const total=selected.size;
      $('signupActualTotal').textContent='實際參與 '+total+' 人 / 預計 '+event.slots+' 人'+(total<event.slots?' · 尚缺 '+(event.slots-total)+' 人':'');
      root.querySelectorAll('[data-actual]').forEach(b=>b.onchange=()=>{const p=people[Number(b.dataset.actual)];if(b.checked)selected.add(p.id);else selected.delete(p.id);$('signupSettleConfirm').checked=false;drawActual()});
    }
    drawActual();
  }

  function timeOptions(count, current) {
    return Array.from({ length: count }, (_, i) => {
      const value = String(i).padStart(2, '0');
      return `<option ${value === current ? 'selected' : ''}>${value}</option>`;
    }).join('');
  }

  function timeFields(id, label, value, required) {
    const [day, time] = value.split('T');
    const [hour, minute] = time.split(':');
    return `<div class="signup-time">
      <label class="field"><span class="signup-day-label">${label}日期</span><input id="${id}Day" type="date" ${required ? 'required' : ''} value="${esc(day)}" max="9999-12-31"></label>
      <div><span class="signup-time-label">${label}時間（24 小時制）</span><div class="signup-hm">
        <select aria-label="${label}小時" id="${id}Hour">${timeOptions(24, hour)}</select>：
        <select aria-label="${label}分鐘" id="${id}Minute">${timeOptions(60, minute)}</select>
      </div></div>
    </div>`;
  }

  function readTime(id) {
    const day = $(id + 'Day').value;
    return day ? day + 'T' + $(id + 'Hour').value + ':' + $(id + 'Minute').value : null;
  }

  function editor(event) {
    if (!canManage()||event?.settled) return;
    const entries = (event?.entries || []).map(p => ({ ...p }));
    const existingDraw = isDraw(event);
    const removedIds = new Set();
    const extraAdded=new Map(),extraRemoved=new Set(),existingExtras=event?.extraEntries||[];
    const html = `<div class="signup-fields">
      ${!event ? '<label class="field">行動類型<select id="signupMode"><option value="open">一般報名</option><option value="draw">抽選報名</option></select></label>' : existingDraw ? '<p class="signup-present">抽選報名 · 已建立抽選名單</p>' : ''}
      <label class="field">標題<input id="signupTitle" required maxlength="100" value="${esc(event?.title)}" placeholder="輸入行動名稱"></label>
      ${timeFields('signup', '集合', event?.meeting || 'T20:00', true)}
      ${timeFields('signupDeadline', dateLabel(existingDraw), event?.deadline || 'T20:00', existingDraw)}
      <div class="signup-time-note">
        <span id="signupDeadlineHint">${existingDraw?'採臺灣時間，結算日期必填。':'採臺灣時間，截止日期留空則不限時。'}</span>
        <button type="button" class="small" id="signupNoDeadline" ${existingDraw?'hidden':''}>不設截止</button>
      </div>
      <label class="field">集合地點<input id="signupPlace" required maxlength="160" value="${esc(event?.place)}" placeholder="輸入集合地點"></label>
      <div class="signup-counts">
        <label class="field">預計人數（人）<input type="number" inputmode="numeric" required min="1" max="999" id="signupSlots" ${existingDraw?'readonly':''} value="${event?.slots ?? ''}" placeholder="1–999"></label>
        <label class="field">預留備選（人）<input type="number" inputmode="numeric" required min="0" max="999" id="signupReserve" ${existingDraw?'readonly':''} value="${event?.reserve ?? 0}"></label>
      </div>
      ${!event ? '<fieldset id="signupFixed" hidden><legend>指定正取警員（選填）</legend><div style="display:flex;gap:16px;flex-wrap:wrap">'+fixedBadges.map(b=>'<label style="display:inline-flex;align-items:center;gap:7px"><input style="width:auto;min-width:0" type="checkbox" name="signupFixedBadge" value="'+b+'">'+b+'</label>').join('')+'</div><p class="sub">勾選者直接加入正取；其餘名額排除暫停抽選者，依未結算場次、實際參與、抽選次數、上次參與時間由少到多／由久到近選取。未勾選的這四位也不進入抽選池。</p></fieldset>' : ''}
      ${existingDraw ? '<section><h3>抽選名單</h3><p class="muted">僅可移除未勾選可出席的警員。可選擇補抽方式，保留原順位；取消編輯不影響名單或計數。</p><label class="field">補抽方式<select id="signupReplacementPolicy">'+Object.entries(replacementChoices).map(([k,v])=>'<option value="'+k+'" '+(k==='partial'?'selected':'')+'>'+v+'</option>').join('')+'</select></label><div id="signupDrawOrder"></div><p id="signupDrawChanges" class="sub" role="status"></p></section>' : ''}
      ${event && !existingDraw ? '<section><h3>報名順序</h3><p class="muted">用箭頭調整順位，修改警編可更換人選。儲存後生效。</p><div id="signupOrder"></div></section>' : ''}
      ${event?'<section><h3>額外補入警員</h3><div class="actions" style="display:flex;gap:8px"><input id="signupExtraBadge" inputmode="numeric" maxlength="3" placeholder="輸入警編" autocomplete="off"><button type="button" id="signupExtraAdd">補入</button></div><p class="sub">僅限在職且尚未在本場名單的警員，暫停抽選者也可補入。不占正取／備選，不增加抽選次數。儲存後才生效。</p><p id="signupExtraStatus" role="status" class="sub"></p><div id="signupExtraOrder"></div></section>':''}
      </div>`;

    function payload() {
      const args = {
        title: $('signupTitle').value.trim(), place: $('signupPlace').value.trim(),
        meeting: readTime('signup'), deadline: readTime('signupDeadline'),
        slots: Number($('signupSlots').value), reserve: Number($('signupReserve').value),
      };
      if (!args.title || !args.place) return fieldError('請輸入行動名稱和集合地點。');
      const draw = existingDraw || (!event && $('signupMode').value === 'draw');
      if(draw && !args.deadline) return fieldError('請輸入結算日期與時間。');
      if(!event){args.mode=draw?'draw':'open';if(draw){args.fixed=[...$('signupFixed').querySelectorAll('input:checked')].map(x=>x.value);const problem=fixedError(args.fixed,args.slots);if(problem)return fieldError(problem);}}
      if(event){args.extraAddBadges=[...extraAdded.keys()];args.extraRemoveIds=[...extraRemoved];if(entries.some(p=>extraDuplicate(p.number,[...existingExtras.filter(x=>!extraRemoved.has(x.id)),...extraAdded.values()])))return fieldError('警員已在本次行動表單中，不可重複補入。');}
      if(event && existingDraw){args.id=event.id;args.version=event.version;if(removedIds.size){const policy=$('signupReplacementPolicy').value;if(!confirm(`確定移除 ${removedIds.size} 位不能出席的警員？補抽方式：${replacementChoices[policy]}`))return;args.removeIds=[...removedIds];args.replacementPolicy=policy;}return args;}
      if (event) {
        if (new Set(entries.map(p => p.number)).size !== entries.length) return fieldError('警編不可重複。');
        if (entries.length > capacity(args) && capacity(args) < capacity(event))
          return fieldError('縮減名額前請先調整報名名單。');
        const removed = event.entries.length - entries.length;
        if (removed && !confirm(`確定移除 ${removed} 筆報名紀錄並儲存？`)) return;
        args.id = event.id;
        args.version = event.version;
        args.entries = entries.map(({ id, number }) => ({ id, number }));
      }
      return args;
    }

    manageModal(event ? '編輯行動' : '新增行動', html, event ? '儲存' : '建立行動',
      event ? 'edit' : 'create', payload, event ? '行動與名單已更新。' : '行動已建立。');
    // 新表單先沿用集合時間，手動調整或清空截止日期後就不再連動。
    let followMeeting = !event;
    function updateDeadline() {
      const empty = !$('signupDeadlineDay').value;
      $('signupDeadlineHour').disabled = $('signupDeadlineMinute').disabled = empty;
    }
    for (const part of ['Day', 'Hour', 'Minute']) {
      const field = $('signup' + part), deadline = $('signupDeadline' + part);
      field.oninput = () => {
        if (followMeeting) {
          deadline.value = field.value;
          updateDeadline();
        }
      };
      deadline.oninput = () => {
        followMeeting = false;
        updateDeadline();
      };
    }
    $('signupNoDeadline').onclick = () => {
      followMeeting = false;
      $('signupDeadlineDay').value = '';
      updateDeadline();
    };
    function updateMode(){
      const draw=existingDraw || (!event && $('signupMode').value==='draw');
      const day=$('signupDeadlineDay'),hour=$('signupDeadlineHour'),minute=$('signupDeadlineMinute'),label=dateLabel(draw);
      day.required=draw;
      day.previousElementSibling.textContent=label+'日期';
      hour.closest('.signup-hm').previousElementSibling.textContent=label+'時間（24 小時制）';
      hour.setAttribute('aria-label',label+'小時');minute.setAttribute('aria-label',label+'分鐘');
      $('signupDeadlineHint').textContent=draw?'採臺灣時間，結算日期必填。':'採臺灣時間，截止日期留空則不限時。';
      $('signupNoDeadline').hidden=draw;
      if($('signupFixed'))$('signupFixed').hidden=!draw;
      if(draw&&!day.value){const meeting=readTime('signup');if(meeting){day.value=$('signupDay').value;hour.value=$('signupHour').value;minute.value=$('signupMinute').value;followMeeting=true}}
      updateDeadline();
    }
    if(!event)$('signupMode').onchange=updateMode;
    updateMode();
    if(event){
      const input=$('signupExtraBadge'),add=$('signupExtraAdd'),root=$('signupExtraOrder'),status=$('signupExtraStatus');
      const validate=()=>{
        const badge=input.value.trim();
        let problem='',officer=null;
        if(!/^[1-9][0-9]{2}$/.test(badge))problem='請輸入 100 至 999 的警編。';
        else if(extraDuplicate(badge,[...event.entries,...entries,...existingExtras,...extraAdded.values()]))problem='警員已在本次行動表單中，不可重複補入。';
        else {officer=shared.data?.officers?.find(o=>badgeKey(o.number)===badge&&!app.personnel.isFormer(o));if(!officer)problem='查無在職警編，請確認名冊。';}
        add.disabled=!!problem||!canManage()||$('modalSave').disabled;
        status.textContent=badge?(problem||('確認：'+officer.name)):'';
        status.classList.toggle('error',!!badge&&!!problem);
        return problem?null:officer;
      };
      function drawExtras(){
        root.innerHTML=existingExtras.map((p,i)=>'<div class="signup-order-row" style="grid-template-columns:minmax(0,1fr) auto"><span>'+esc(p.number)+' · '+esc(p.name)+(extraRemoved.has(p.id)?'（待移除）':'')+'</span><button type="button" class="small danger" data-extra-remove="'+i+'">'+(extraRemoved.has(p.id)?'取消移除':'移除')+'</button></div>').join('')+
        [...extraAdded.entries()].map(([badge,p])=>'<div class="signup-order-row" style="grid-template-columns:minmax(0,1fr) auto"><span>'+esc(badge)+' · '+esc(p.name)+'（待補入）</span><button type="button" class="small" data-extra-drop="'+esc(badge)+'">取消補入</button></div>').join('');
        root.querySelectorAll('[data-extra-remove]').forEach(b=>b.onclick=()=>{if(!canManage()||$('modalSave').disabled)return;const p=existingExtras[Number(b.dataset.extraRemove)];if(extraRemoved.has(p.id))extraRemoved.delete(p.id);else extraRemoved.add(p.id);drawExtras()});
        root.querySelectorAll('[data-extra-drop]').forEach(b=>b.onclick=()=>{if(!canManage()||$('modalSave').disabled)return;extraAdded.delete(b.dataset.extraDrop);drawExtras()});
        validate();
      }
      function addExtra(){if(!canManage()||$('modalSave').disabled)return;const p=validate();if(!p)return;const badge=input.value.trim();extraAdded.set(badge,{number:badge,name:p.name,id:p.id});input.value='';drawExtras()}
      input.oninput=validate;add.onclick=addExtra;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addExtra()}};
      drawExtras();
    }
    if(existingDraw){
      const root=$('signupDrawOrder');
      function drawReplacementOrder(){
        root.innerHTML=entries.map((p,i)=>`<div class="signup-order-row" style="grid-template-columns:32px minmax(0,1fr) auto auto"><strong>${drawRank(event,i)}</strong><span>${esc(p.number)} · ${esc(p.name)}${removedIds.has(p.id)?'（待移除）':''}</span><span class="muted">${p.present?'可出席':'未勾選'}</span><button type="button" class="${removedIds.has(p.id)?'small':'small danger'}" data-replace="${i}" ${removable(p)?'':'disabled'}>${removedIds.has(p.id)?'取消移除':$('signupReplacementPolicy').value==='none'?'移除':'移除並補抽'}</button></div>`).join('');
        root.querySelectorAll('[data-replace]').forEach(b=>b.onclick=()=>{const p=entries[Number(b.dataset.replace)];if(!canManage()||!p||!removable(p)||$('modalSave').disabled)return;if(removedIds.has(p.id))removedIds.delete(p.id);else removedIds.add(p.id);drawReplacementOrder()});
        $('signupDrawChanges').textContent=removedIds.size?`儲存時將移除 ${removedIds.size} 位警員；${replacementChoices[$('signupReplacementPolicy').value]}。`:'尚未移除任何警員。';
      }
      $('signupReplacementPolicy').onchange=drawReplacementOrder;drawReplacementOrder();return;
    }
    if (!event) return;
    const order = $('signupOrder');

    function drawOrder() {
      const cap = Number($('signupSlots').value) + Number($('signupReserve').value);
      order.innerHTML = entries.map((p, i) => `<div class="signup-order-row">
        <strong>${cap ? Math.min(i + 1, cap) : i + 1}</strong>
        <input ${badgeAttrs} value="${esc(p.number)}" aria-label="第 ${i + 1} 筆警編">
        <span></span>
        <button type="button" data-move="-1" aria-label="上移第 ${i + 1} 筆" ${i ? '' : 'disabled'}>↑</button>
        <button type="button" data-move="1" aria-label="下移第 ${i + 1} 筆" ${i + 1 === entries.length ? 'disabled' : ''}>↓</button>
        <button type="button" class="danger" data-move="0">移除</button>
      </div>`).join('') || '<p class="muted">名單已清空，取消編輯可還原。</p>';
      order.querySelectorAll('.signup-order-row').forEach((row, i) => {
        const input = row.querySelector('input');
        input.oninput = () => {
          const p = entries[i];
          p.number = input.value;
          const original = event.entries.find(item => item.id === p.id);
          const officer = original.number === p.number ? original : shared.data.officers.find(
            o => String(o.number) === p.number && !app.personnel.isFormer(o)
          );
          row.querySelector('span').textContent = officer?.name || '待核對';
        };
        input.oninput();
        row.querySelectorAll('button').forEach(button => {
          button.onclick = () => {
            const delta = Number(button.dataset.move);
            const [person] = entries.splice(i, 1);
            if (delta) entries.splice(i + delta, 0, person);
            drawOrder();
            const moved = order.children[i + delta];
            moved?.scrollIntoView({ block: 'nearest' });
            moved?.querySelector(`[data-move="${delta}"]:enabled`)?.focus({ preventScroll: true });
          };
        });
      });
    }
    $('signupSlots').oninput = $('signupReserve').oninput = drawOrder;
    drawOrder();
  }

  return Object.freeze({ render, refresh, signal, bindEvents, add: () => editor() });
};
