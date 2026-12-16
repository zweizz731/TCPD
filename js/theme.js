/* TCPD-V7.79 */
// Personal browser appearance and font preferences; no business data or cloud writes.
(() => {
  'use strict';
  const key = 'tcpd.appearance.v1';
  const themes = ["classic","beige","green","amber","paper","folder","wood","girl","nightgirl","sakura"];
  const palette = {"classic":["#151b20","#232e34","#d5b575","#e9e3d3","#efb0a0"],"beige":["#c7b99c","#25302a","#e5be78","#eee4c9","#ffc1b4"],"green":["#20372a","#14251a","#8cf3a1","#b9e6bb","#ffc0ad"],"amber":["#534331","#2b2116","#ffbd59","#f5d6a4","#ffb6a4"],"paper":["#c7baa0","#f5eedf","#77521f","#303b40","#962c28"],"folder":["#d8c9a8","#f0e5c9","#795327","#30271d","#d8e6ce"],"wood":["#35271c","#493526","#d9ba7c","#f0e1ca","#826749"],"girl":["#eef4fc","#ffffff","#b6d4f6","#eab9d0","#b5ddc7"],"nightgirl":["#181b29","#272d41","#b7d0fa","#f0b5d2","#c8b0ec"],"sakura":["#19141d","#302331","#593248","#ee8db9","#ffc1df"]};
  const valid = value => themes.includes(value) ? value : 'classic';
  const read = () => { try { return valid(localStorage.getItem(key)); } catch { return 'classic'; } };
  let current = read();
  // Font preference is independent from the color theme. Load only the selected font and its fallback.
  const fontKey = 'tcpd.font.v1';
  const fonts = Object.freeze({
    default: {},
    round: { family: 'Huninn', css: 'https://fonts.googleapis.com/css2?family=Huninn&display=swap' },
    gensen: { family: 'GenSenRoundedTW', css: 'https://font.emtech.cc/css/GenSenRoundedTW' },
    chiron: { family: 'Chiron GoRound TC', css: 'https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@400;600&display=swap' },
    jason: { family: 'JasonHandwriting3-Regular', file: 'https://cdn.jsdelivr.net/gh/max32002/JasonHandWritingFonts@20240409/webfont/JasonHandwriting3-Regular.woff2' },
    iansui: { family: 'Iansui', css: 'https://fonts.googleapis.com/css2?family=Iansui&display=swap' },
    wenkai: { family: 'LXGW WenKai TC', css: 'https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC&display=swap' }
  });
  const validFont = value => typeof value === 'string' && Object.hasOwn(fonts,value) ? value : 'default';
  const readFont = () => { try { return validFont(localStorage.getItem(fontKey)); } catch { return 'default'; } };
  let currentFont = readFont();
  const fallbackCSS = 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@100..900&display=swap';
  const fontCSS = Object.entries(fonts).filter(([k])=>k!=='default').map(([k,f])=>
    'html[data-tcpd-font="'+k+'"]{--tcpd-personal-font:"'+f.family+'","Noto Sans TC","Source Han Sans TC","Microsoft JhengHei","PingFang TC",system-ui,sans-serif}'
  ).join('\n') +
    '\nhtml[data-tcpd-font] :where(body,body *){font-family:var(--tcpd-personal-font)!important}' +
    '\n@font-face{font-family:"JasonHandwriting3-Regular";font-style:normal;font-weight:400;font-display:swap;src:url("'+fonts.jason.file+'") format("woff2")}';
  const addFontLink = (doc,id,href) => {
    if (!doc.head || doc.getElementById(id)) return;
    const link = doc.createElement('link');
    link.id=id;link.rel='stylesheet';link.href=href;link.referrerPolicy='no-referrer';
    link.addEventListener('error',()=>link.remove(),{once:true});
    doc.head.append(link);
  };
  const applyFontDocument = doc => {
    if (!doc?.documentElement) return;
    const root=doc.documentElement;
    if(currentFont==='default'){root.removeAttribute('data-tcpd-font');return;}
    root.setAttribute('data-tcpd-font',currentFont);
    if(!doc.head)return;
    if(!doc.getElementById('tcpdFontRules')){
      const style=doc.createElement('style');style.id='tcpdFontRules';style.textContent=fontCSS;doc.head.append(style);
    }
    addFontLink(doc,'tcpdFontSource-fallback',fallbackCSS);
    const f=fonts[currentFont];
    if(f.css)addFontLink(doc,'tcpdFontSource-'+currentFont,f.css);
  };
  const fineCSS = "/* TCPD calculator theme overrides; classic is the original calculator appearance. */\nhtml[data-tcpd-theme=\"beige\"]{--fine-bg:#171f1c;--fine-panel:#25302a;--fine-field:#202922;--fine-text:#eee4c9;--fine-muted:#b2bda7;--fine-line:#687464;--fine-accent:#e5be78;--fine-total:#b0d4ad;--fine-active:#3d4b3d;color-scheme:dark;--fine-texture:none}\nhtml[data-tcpd-theme=\"green\"]{--fine-bg:#0b160e;--fine-panel:#14251a;--fine-field:#102017;--fine-text:#b9e6bb;--fine-muted:#97bca0;--fine-line:#3d6947;--fine-accent:#8cf3a1;--fine-total:#9af0a9;--fine-active:#2c4933;color-scheme:dark;--fine-texture:none}\nhtml[data-tcpd-theme=\"amber\"]{--fine-bg:#1a140c;--fine-panel:#2b2116;--fine-field:#241b12;--fine-text:#f5d6a4;--fine-muted:#c9ab7e;--fine-line:#755638;--fine-accent:#ffbd59;--fine-total:#b9dc9e;--fine-active:#503a22;color-scheme:dark;--fine-texture:none}\nhtml[data-tcpd-theme=\"paper\"]{--fine-bg:#ded5c1;--fine-panel:#f5eedf;--fine-field:#eee6d5;--fine-text:#303b40;--fine-muted:#605e53;--fine-line:#b5a88d;--fine-accent:#77521f;--fine-total:#28613a;--fine-active:#d8c9ad;color-scheme:light;--fine-texture:none}\nhtml[data-tcpd-theme=\"folder\"]{--fine-bg:#d8c9a8;--fine-panel:#f0e5c9;--fine-field:#e7d9ba;--fine-text:#30271d;--fine-muted:#62513e;--fine-line:#aa9878;--fine-accent:#795327;--fine-total:#3c6138;--fine-active:#d0bb94;color-scheme:light;--fine-texture:radial-gradient(ellipse at 12% 10%,#fff8dc55 0%,transparent 43%),radial-gradient(ellipse at 90% 85%,#7d67482a 0%,transparent 54%),radial-gradient(ellipse at 22% 77%,#8a785321 0%,transparent 36%),repeating-linear-gradient(105deg,#fff4d207 0 2px,#76634409 3px 4px,transparent 5px 9px)}\nhtml[data-tcpd-theme=\"wood\"]{--fine-bg:#35271c;--fine-panel:#493526;--fine-field:#3d2c20;--fine-text:#f0e1ca;--fine-muted:#c0ab8e;--fine-line:#826749;--fine-accent:#d9ba7c;--fine-total:#b0d4ad;--fine-active:#5f4733;color-scheme:dark;--fine-texture:repeating-linear-gradient(2deg,#00000018 0px,#ffffff09 3px,#ffffff00 6px,#00000020 11px,#ffffff0a 15px,#00000005 20px),repeating-linear-gradient(178deg,#9e78551c 0px,#39291b14 5px,#00000016 12px,#b38a6014 15px,#0000000c 28px),linear-gradient(95deg,#4a342637,#24160d55,#72503324)}\n\nhtml[data-tcpd-theme] body{background-color:var(--fine-bg);background-image:var(--fine-texture);color:var(--fine-text)}\nhtml[data-tcpd-theme] :is(header,main>section,main>nav,main>aside,#fineLiveBar,#fineLiveDialog,#tcpdThemeDialog){background-color:var(--fine-panel);background-image:var(--fine-texture);border-color:var(--fine-line);color:var(--fine-text);border-radius:3px}\nhtml[data-tcpd-theme] :is(#fineLiveStatus,small,.muted,#tcpdThemeDialog .theme-description){color:var(--fine-muted)}\nhtml[data-tcpd-theme] :is(button,input,textarea,select){color:var(--fine-text);background-color:var(--fine-field);border-color:var(--fine-line);border-radius:3px}\nhtml[data-tcpd-theme] :is(button:hover,button.active){background-color:var(--fine-active);border-color:var(--fine-accent)}\nhtml[data-tcpd-theme] :is(button,input,textarea,select):focus-visible{outline:2px solid var(--fine-accent);outline-offset:2px}\nhtml[data-tcpd-theme] :is(.code,#fineLiveDialog h2,#fineLiveNotice,.eyebrow){color:var(--fine-accent)}\nhtml[data-tcpd-theme] .total{color:var(--fine-total)}\nhtml[data-tcpd-theme] :is(.entry,.summary,.discount,#fineLiveChanges li){border-color:var(--fine-line)}\nhtml[data-tcpd-theme] .final{background:var(--fine-active);border-radius:3px}\nhtml[data-tcpd-theme] :is(#fineLiveConfirm,#tcpdThemeClose){background:var(--fine-active);color:var(--fine-text);border-color:var(--fine-accent)}\nhtml[data-tcpd-theme] #fineLiveFrame{background:var(--fine-bg)}\nhtml[data-tcpd-theme=\"beige\"] main>nav{background:#c7b99c;color:#303c32}\nhtml[data-tcpd-theme=\"beige\"] nav button{color:#303c32;background:#e1d4b8;border-color:#8e8168}\nhtml[data-tcpd-theme=\"beige\"] nav button:is(:hover,.active){color:#eee4c9;background:#39473a}\nhtml[data-tcpd-theme=\"folder\"] main>nav{background:#e0d0af;background-image:var(--fine-texture)}\nhtml[data-tcpd-theme=\"folder\"] nav button:nth-child(5n+1){background:#eee3c4}\nhtml[data-tcpd-theme=\"folder\"] nav button:nth-child(5n+2){background:#eadbc4}\nhtml[data-tcpd-theme=\"folder\"] nav button:nth-child(5n+3){background:#d8e6ce}\nhtml[data-tcpd-theme=\"folder\"] nav button:nth-child(5n+4){background:#d8e8ed}\nhtml[data-tcpd-theme=\"folder\"] nav button:nth-child(5n+5){background:#e4dced}\nhtml[data-tcpd-theme=\"folder\"] nav button:is(:hover,.active){background:#f7e19d;color:#55381c;border-color:#bd8b34}\nhtml[data-tcpd-theme=\"wood\"] button{background-image:var(--fine-texture)}\nhtml[data-tcpd-theme=\"green\"] :is(.total,.code),html[data-tcpd-theme=\"amber\"] :is(.total,.code){text-shadow:0 0 5px currentColor}\n#tcpdThemeDialog .dialog-head,#tcpdThemeDialog .dialog-body,#tcpdThemeDialog .dialog-foot{padding:12px 16px}\n#tcpdThemeDialog .dialog-head h2{margin:6px 0 0}\n#tcpdThemeDialog .dialog-foot{display:flex;justify-content:flex-end;gap:8px}\n#tcpdThemeDialog label.field{display:grid;gap:8px}\n#tcpdThemeDialog select{font:inherit;padding:9px;border:1px solid var(--fine-line,#577698);border-radius:4px;background:var(--fine-field,#18283e);color:var(--fine-text,#e5edf8)}\n@media(max-width:600px){#fineLiveBar{gap:6px;padding:8px}#fineLiveStatus{flex-basis:100%}}\n\nhtml[data-tcpd-theme=\"girl\"]{--fine-bg:#eef4fc;--fine-panel:#ffffff;--fine-field:#edf3fc;--fine-text:#34445f;--fine-muted:#526581;--fine-line:#c3d3e8;--fine-accent:#496b96;--fine-total:#35654b;--fine-active:#dceafd;--fine-texture:none;color-scheme:light}\nhtml[data-tcpd-theme=\"girl\"] :is(header,main>section,main>nav,main>aside,#fineLiveDialog,#tcpdThemeDialog){border-radius:12px;box-shadow:0 3px 12px #577ba51a}\nhtml[data-tcpd-theme=\"girl\"] :is(button,input,textarea,select,.discount,.final){border-radius:8px}\nhtml[data-tcpd-theme=\"girl\"] nav button{background:#e0ebfa;color:#34445f}\nhtml[data-tcpd-theme=\"girl\"] nav button:is(:hover,.active){background:#dceafd;color:#496b96;border-color:#b7cbe6}\nhtml[data-tcpd-theme=\"girl\"] header h1{color:#496b96}\nhtml[data-tcpd-theme=\"girl\"] header h1::after{content:\" ♡\";color:#98526f}\nhtml[data-tcpd-theme=\"girl\"] .discount{background:#f8faff}\nhtml[data-tcpd-theme=\"girl\"] .final{background:#fbe6ef;border:1px solid #c3d3e8}\nhtml[data-tcpd-theme=\"girl\"] .final .total{color:#98526f}\nhtml[data-tcpd-theme=\"girl\"] :is(#copy,#fineLiveConfirm,#tcpdThemeClose){background:#496b96;color:#ffffff;border-color:#496b96}\n\nhtml[data-tcpd-theme=\"nightgirl\"]{--fine-bg:#181b29;--fine-panel:#272d41;--fine-field:#181e2e;--fine-text:#dce3f8;--fine-muted:#b8c2d9;--fine-line:#535b80;--fine-accent:#b7d0fa;--fine-total:#a9ddc3;--fine-active:#3c405e;--fine-texture:none;color-scheme:dark}\nhtml[data-tcpd-theme=\"nightgirl\"] :is(header,main>section,main>nav,main>aside,#fineLiveDialog,#tcpdThemeDialog){border-radius:12px;box-shadow:0 3px 12px #0608134a}\nhtml[data-tcpd-theme=\"nightgirl\"] :is(button,input,textarea,select,.discount,.final){border-radius:8px}\nhtml[data-tcpd-theme=\"nightgirl\"] nav button{background:#303449;color:#dce3f8}\nhtml[data-tcpd-theme=\"nightgirl\"] nav button:is(:hover,.active){background:#3c405e;color:#b7d0fa;border-color:#646c90}\nhtml[data-tcpd-theme=\"nightgirl\"] header h1{color:#b7d0fa}\nhtml[data-tcpd-theme=\"nightgirl\"] header h1::after{content:\" ♡\";color:#f0b5d2}\nhtml[data-tcpd-theme=\"nightgirl\"] .discount{background:#25293b}\nhtml[data-tcpd-theme=\"nightgirl\"] .final{background:#422f40;border:1px solid #535b80}\nhtml[data-tcpd-theme=\"nightgirl\"] .final .total{color:#a9ddc3}\nhtml[data-tcpd-theme=\"nightgirl\"] :is(#copy,#fineLiveConfirm,#tcpdThemeClose){background:#b7d0fa;color:#202538;border-color:#b7d0fa}\n\nhtml[data-tcpd-theme=\"sakura\"]{--fine-bg:#19141d;--fine-panel:#302331;--fine-field:#1d1722;--fine-text:#f7ddea;--fine-muted:#d5b8cb;--fine-line:#755069;--fine-accent:#ffc1df;--fine-total:#ffc1df;--fine-active:#593248;--fine-texture:none;color-scheme:dark}\nhtml[data-tcpd-theme=\"sakura\"] :is(header,main>section,main>nav,main>aside,#fineLiveDialog,#tcpdThemeDialog){border-radius:12px;box-shadow:0 3px 12px #10091655}\nhtml[data-tcpd-theme=\"sakura\"] :is(button,input,textarea,select,.discount,.final){border-radius:8px}\nhtml[data-tcpd-theme=\"sakura\"] nav button{background:#392638;color:#f7ddea}\nhtml[data-tcpd-theme=\"sakura\"] nav button:is(:hover,.active){background:#593248;color:#ffc1df;border-color:#85536f}\nhtml[data-tcpd-theme=\"sakura\"] header h1{color:#ffc1df}\nhtml[data-tcpd-theme=\"sakura\"] header h1::after{content:\" ✿\";color:#ffa9cf}\nhtml[data-tcpd-theme=\"sakura\"] .discount{background:#2b202e}\nhtml[data-tcpd-theme=\"sakura\"] .final{background:#482c3c;border:1px solid #755069}\nhtml[data-tcpd-theme=\"sakura\"] .final .total{color:#ffc1df}\nhtml[data-tcpd-theme=\"sakura\"] :is(#copy,#fineLiveConfirm,#tcpdThemeClose){background:#ffc1df;color:#342132;border-color:#ffc1df}\n";
  const mounted = new WeakSet();
  const frames = new WeakSet();
  const setRoot = root => {
    if (!root) return;
    if (current === 'classic') root.removeAttribute('data-tcpd-theme');
    else root.setAttribute('data-tcpd-theme', current);
  };
  const syncFrame = () => {
    const frame = document.getElementById('fineLiveFrame');
    if (!frame) return;
    try { setRoot(frame.contentDocument?.documentElement); applyFontDocument(frame.contentDocument); } catch {}
    if (!frames.has(frame)) {
      frames.add(frame);
      frame.addEventListener('load', () => {
        try { setRoot(frame.contentDocument?.documentElement); applyFontDocument(frame.contentDocument); } catch {}
      });
    }
  };
  const apply = value => {
    current = valid(value);
    setRoot(document.documentElement);
    applyFontDocument(document);
    syncFrame();
    const fontSelect = document.getElementById('tcpdFontSelect');
    if(fontSelect)fontSelect.value=currentFont;
    const select = document.getElementById('tcpdThemeSelect');
    if (select) select.value = current;
    const preview = document.getElementById('tcpdThemePreview');
    if (preview) {
      preview.replaceChildren(...palette[current].map(color => {
        const swatch = document.createElement('span');
        swatch.className = 'theme-swatch';
        swatch.style.backgroundColor = color;
        swatch.title = color;
        return swatch;
      }));
    }
  };
  const save = value => {
    apply(value);
    const status = document.getElementById('tcpdThemeStatus');
    try {
      if (current === 'classic') localStorage.removeItem(key);
      else localStorage.setItem(key, current);
      if (status) status.textContent = '已套用，並記住此瀏覽器的外觀設定。';
    } catch {
      if (status) status.textContent = '已套用；瀏覽器禁止儲存設定，下次可能恢復預設。';
    }
  };
  const saveFont = value => {
    currentFont=validFont(value);apply(current);
    const status=document.getElementById('tcpdThemeStatus');
    try {
      if(currentFont==='default')localStorage.removeItem(fontKey);
      else localStorage.setItem(fontKey,currentFont);
      if(status)status.textContent='已套用，並記住此瀏覽器的字體設定。';
    } catch {
      if(status)status.textContent='已套用；瀏覽器禁止儲存設定，下次可能恢復預設。';
    }
  };
  apply(current);
  const mount = () => {
    const dialog = document.getElementById('tcpdThemeDialog');
    const select = document.getElementById('tcpdThemeSelect');
    const open = document.getElementById('tcpdThemeOpen');
    if (!dialog || !select || !open) return;
    apply(current);
    if (mounted.has(dialog)) return;
    mounted.add(dialog);
    open.hidden = false;
    open.addEventListener('click', () => {
      if (!dialog.open) { apply(current); dialog.showModal(); select.focus(); }
    });
    select.addEventListener('change', () => save(select.value));
    const fontSelect=document.getElementById('tcpdFontSelect');
    fontSelect?.addEventListener('change',()=>saveFont(fontSelect.value));
    document.getElementById('tcpdThemeReset').addEventListener('click', () => {save('classic');saveFont('default');});
    document.getElementById('tcpdThemeClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => open.focus());
  };
  window.addEventListener('storage', event => {
    if(event.key===fontKey||event.key===null)currentFont=readFont();
    if(event.key===key||event.key===fontKey||event.key===null)apply(event.key===key||event.key===null?read():current);
  });
  window.tcpdAppearance = Object.freeze({ mount, fineCSS, current: () => current, currentFont:()=>currentFont, isTheme: value => themes.includes(value) && value !== 'classic' });
  document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
