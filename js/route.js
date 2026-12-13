/* TCPD-V7.48 */
'use strict';

if (new URL(location.href).searchParams.has('tcpd_fine')) {
  document.documentElement.style.visibility = 'hidden';
}

// 只處理主站樣式和模組。即時連線等選用服務保留原本的備援機制。
document.addEventListener(
  'error',
  event => {
    if (!event.target.matches?.('script[data-tcpd], #tcpdStyles')) return;
    const root = document.documentElement;
    if (root.hasAttribute('data-load-error')) return;
    root.setAttribute('data-load-error', '');
    const report = () => {
      root.style.visibility = 'visible';
      document.getElementById('statusText').textContent = '載入未完成';
      const warning = document.getElementById('warning');
      warning.textContent = '部分網站檔案未載入，請檢查網路連線後重新整理頁面。';
      warning.hidden = false;
      document.getElementById('adminToggle').disabled = true;
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', report, { once: true });
    } else report();
  },
  true
);
