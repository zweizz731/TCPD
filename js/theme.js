/* TCPD-V7.63 / personal browser appearance. No business data or cloud dependencies. */
(() => {
  'use strict';
  const key = 'tcpd.appearance.v1';
  const themes = ["classic","beige","green","amber","paper"];
  const palette = {"classic":["#151b20","#232e34","#d5b575","#e9e3d3","#efb0a0"],"beige":["#c7b99c","#25302a","#e5be78","#eee4c9","#ffc1b4"],"green":["#20372a","#14251a","#8cf3a1","#b9e6bb","#ffc0ad"],"amber":["#534331","#2b2116","#ffbd59","#f5d6a4","#ffb6a4"],"paper":["#c7baa0","#f5eedf","#77521f","#303b40","#962c28"]};
  const valid = value => themes.includes(value) ? value : 'classic';
  const read = () => { try { return valid(localStorage.getItem(key)); } catch { return 'classic'; } };
  let current = read();
  const apply = value => {
    current = valid(value);
    if (current === 'classic') document.documentElement.removeAttribute('data-tcpd-theme');
    else document.documentElement.setAttribute('data-tcpd-theme', current);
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
  apply(current);
  document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('tcpdThemeDialog');
    const select = document.getElementById('tcpdThemeSelect');
    const open = document.getElementById('tcpdThemeOpen');
    if (!dialog || !select || !open) return;
    apply(current);
    open.hidden = false;
    open.addEventListener('click', () => {
      if (!dialog.open) { apply(current); dialog.showModal(); select.focus(); }
    });
    select.addEventListener('change', () => save(select.value));
    document.getElementById('tcpdThemeReset').addEventListener('click', () => save('classic'));
    document.getElementById('tcpdThemeClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => open.focus());
    window.addEventListener('storage', event => { if (event.key === key || event.key === null) apply(read()); });
  }, { once: true });
})();
