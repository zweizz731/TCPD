/* TCPD-V7.68 */
'use strict';

// 獨立罰金計算器的載入與同步
const createFines = app => {
  const FINE_RULE_SEED = [
    { id: 'A1', name: '未能出示有效身分證明文件', f: 500, m: 0 },
    { id: 'A2', name: '亂拋垃圾', f: 300, m: 0 },
    { id: 'A3', name: '非法賭博', f: 1500, m: 10 },
    { id: 'B1', name: '超速駕駛', f: 250, m: 0 },
    { id: 'B2', name: '不遵守交通規則', f: 250, m: 0 },
    { id: 'B3', name: '不遵守交通標誌或路面標記', f: 250, m: 0 },
    { id: 'B4', name: '在非正式路段行駛', f: 250, m: 0 },
    { id: 'B5', name: '駕駛時未能出示有效駕駛執照', f: 250, m: 0 },
    { id: 'B6', name: '無牌駕駛', f: 350, m: 0 },
    { id: 'B7', name: '駕駛未獲發牌照的車輛', f: 350, m: 0 },
    { id: 'B8', name: '不小心駕駛', f: 450, m: 0 },
    { id: 'B9', name: '危險駕駛', f: 650, m: 0 },
    { id: 'B10', name: '違例泊車', f: 250, m: 0 },
    { id: 'B11', name: '肇事逃逸', f: 650, m: 10 },
    { id: 'B12', name: '非法改裝', f: 650, m: 0 },
    { id: 'B13', name: '非法賽車', f: 750, m: 10 },
    { id: 'C1', name: '公眾地方行為不檢', f: 600, m: 10 },
    { id: 'C2', name: '擾亂公眾秩序', f: 800, m: 10 },
    { id: 'C3', name: '非法集結', f: 800, m: 10 },
    { id: 'C4', name: '非法入侵罪', f: 1000, m: 10 },
    { id: 'C5', name: '非法闖入罪', f: 1500, m: 10 },
    { id: 'C6', name: '破壞公物', f: 1000, m: 10 },
    { id: 'C7', name: '公共地方打鬥', f: 2000, m: 20 },
    { id: 'C8', name: '虛假失實報導', f: 800, m: 15 },
    { id: 'C9', name: '非法釀造及販賣酒精飲品罪', f: 1500, m: 20 },
    { id: 'C10', name: '違反全面禁酒令 (非法持有及飲用)', f: 500, m: 10 },
    { id: 'D1', name: '騷擾', f: 800, m: 10 },
    { id: 'D2', name: '誹謗', f: 1000, m: 10 },
    { id: 'D3', name: '恐嚇', f: 1200, m: 15 },
    { id: 'D4', name: '猥褻侵犯', f: 1500, m: 15 },
    { id: 'D5', name: '詐欺罪', f: 1000, m: 10 },
    { id: 'D6', name: '盜竊罪', f: 1500, m: 10 },
    { id: 'D7', name: '搶劫罪', f: 1800, m: 15 },
    { id: 'D8', name: '刑事毀壞', f: 1000, m: 10 },
    { id: 'D9', name: '傷害他人身體罪', f: 1000, m: 15 },
    { id: 'D10', name: '誤殺', f: 5000, m: 20 },
    { id: 'D11', name: '串謀或唆使謀殺', f: 4000, m: 20 },
    { id: 'D12', name: '企圖謀殺', f: 3500, m: 20 },
    { id: 'D13', name: '謀殺', f: 10000, m: 30 },
    { id: 'D14', name: '綁架罪', f: 2000, m: 15 },
    { id: 'D15', name: '妨礙司法公正', f: 800, m: 10 },
    { id: 'D16', name: '包庇或協助罪犯', f: 900, m: 10 },
    { id: 'D17', name: '進入非法區域', f: 800, m: 10 },
    { id: 'D18', name: '逃獄罪', f: 1200, m: 20 },
    { id: 'D19', name: '偽造文書', f: 1000, m: 10 },
    { id: 'D20', name: '使用虛假文書', f: 1000, m: 10 },
    { id: 'D21', name: '賄賂貪污罪', f: 1000, m: 20 },
    { id: 'D22', name: '公職人員行為失當罪', f: 5000, m: 20 },
    { id: 'D22b', name: '公職人員行為嚴重失當罪', f: 10000, m: 30 },
    { id: 'E1', name: '抗拒或阻礙公職人員執行職務', f: 900, m: 10 },
    { id: 'E2', name: '假冒公職人員', f: 1200, m: 20 },
    { id: 'E3', name: '侮辱公職人員', f: 800, m: 10 },
    { id: 'E4', name: '挑釁公職人員', f: 800, m: 10 },
    { id: 'E5', name: '傷害公職人員', f: 1500, m: 20 },
    { id: 'E6', name: '綁架公職人員', f: 2000, m: 20 },
    { id: 'E7', name: '提供虛假資料誤導警務人員', f: 800, m: 10 },
    { id: 'E8', name: '濫用緊急服務', f: 800, m: 5 },
    { id: 'F1', name: '持有非法物品', f: 600, m: 10 },
    { id: 'F2', name: '管有危險藥物', f: 800, m: 10 },
    { id: 'F3', name: '販運危險藥物及毒品', f: 800, m: 10 },
    { id: 'F4', name: '製毒', f: 800, m: 10 },
    { id: 'F5', name: '持有少量黑錢', f: 800, m: 10 },
    { id: 'F6', name: '持有大量黑錢', f: 2000, m: 15 },
    { id: 'G1', name: '自稱幫派成員', f: 800, m: 10 },
    { id: 'G2', name: '煽惑他人成為幫派成員', f: 800, m: 10 },
    { id: 'H1', name: '非法管有攻擊性武器', f: 600, m: 10 },
    { id: 'H2', name: '非法管有槍械及彈藥', f: 800, m: 10 },
    { id: 'H3', name: '非法使用武器', f: 800, m: 10 },
    { id: 'H4', name: '在公眾地方揮舞武器', f: 600, m: 10 },
    { id: 'I1', name: '破壞及盜取銀行櫃員機罪 (ATM)', f: 1000, m: 15 },
    { id: 'I2', name: '非法走私車輛罪 (走私車)', f: 2000, m: 15 },
    { id: 'I3', name: '便利店搶劫', f: 4500, m: 15 },
    { id: 'I4', name: '搶劫小銀行罪', f: 6400, m: 20 },
    { id: 'I5', name: '搶劫機場罪', f: 8500, m: 20 },
    { id: 'I6', name: '搶劫大型超級市場罪', f: 10800, m: 20 },
    { id: 'I7', name: '搶劫珠寶店罪', f: 13300, m: 25 },
    { id: 'I8', name: '搶劫地下水道設施罪', f: 16000, m: 25 },
    { id: 'I9', name: '搶劫洞穴金庫罪', f: 18900, m: 25 },
  ];

  const FINE_TEMPLATE =
    'PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iemgtSGFudCI+PG1ldGEgY2hhcnNldD0idXRmLTgiPjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj48dGl0bGU+6K2m5YuZIE1EVCDmoYjku7bntZDnrpc8L3RpdGxlPjxzdHlsZT4KKntib3gtc2l6aW5nOmJvcmRlci1ib3h9Ym9keXttYXJnaW46MDtiYWNrZ3JvdW5kOiMwYjEyMjA7Y29sb3I6I2U1ZWRmODtmb250OjE1cHggc3lzdGVtLXVpLHNhbnMtc2VyaWZ9aGVhZGVye3BhZGRpbmc6MjJweCAyNnB4O2JvcmRlci1ib3R0b206MXB4IHNvbGlkICMyOTM3NGI7YmFja2dyb3VuZDojMTExZDMwfWgxe21hcmdpbjowO2ZvbnQtc2l6ZToyNHB4fXNtYWxse2NvbG9yOiM5NGE4YzN9bWFpbntkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjE3MHB4IG1pbm1heCgzMDBweCwxZnIpIG1pbm1heCgzMDBweCwzODBweCk7Z2FwOjE2cHg7cGFkZGluZzoxOHB4fXNlY3Rpb24sbmF2LGFzaWRle2JhY2tncm91bmQ6IzExMWQzMDtib3JkZXI6MXB4IHNvbGlkICMyOTM3NGI7Ym9yZGVyLXJhZGl1czoxMnB4O3BhZGRpbmc6MTZweDttaW4td2lkdGg6MH1idXR0b24saW5wdXQsdGV4dGFyZWF7Zm9udDppbmhlcml0O2JvcmRlcjoxcHggc29saWQgIzM0NDc2Mztib3JkZXItcmFkaXVzOjdweDtwYWRkaW5nOjlweDtiYWNrZ3JvdW5kOiMxODI4M2U7Y29sb3I6aW5oZXJpdH1idXR0b257Y3Vyc29yOnBvaW50ZXJ9YnV0dG9uOmhvdmVyLGJ1dHRvbi5hY3RpdmV7YmFja2dyb3VuZDojMjQ1YTkxO2JvcmRlci1jb2xvcjojNjVhYWZmfW5hdiBidXR0b257ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO3RleHQtYWxpZ246bGVmdDttYXJnaW4tYm90dG9tOjdweH1pbnB1dCx0ZXh0YXJlYXt3aWR0aDoxMDAlO21hcmdpbjo2cHggMCAxMnB4fWgye2ZvbnQtc2l6ZToxN3B4O21hcmdpbjowIDAgMTRweH0uZW50cnl7ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6MTBweDtib3JkZXItYm90dG9tOjFweCBzb2xpZCAjMjkzNzRiO3BhZGRpbmc6MTJweCAwfS5lbnRyeT5kaXZ7ZmxleDoxfS5jb2Rle2NvbG9yOiM4MGJhZmY7Zm9udC13ZWlnaHQ6Ym9sZH0ubXV0ZWR7Y29sb3I6IzlmYjFjOTtmb250LXNpemU6MTNweH0udG90YWx7Zm9udC1zaXplOjMwcHg7Y29sb3I6Izc4ZGNiMDtmb250LXdlaWdodDpib2xkfS5hY3Rpb25ze2Rpc3BsYXk6ZmxleDtnYXA6OHB4O2ZsZXgtd3JhcDp3cmFwfS5xdHl7ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OHB4O21hcmdpbi10b3A6OHB4fS5xdHkgYnV0dG9ue3BhZGRpbmc6NHB4IDEwcHh9LnN1bW1hcnl7Ym9yZGVyLXRvcDoxcHggc29saWQgIzM0NDc2MzttYXJnaW4tdG9wOjE1cHg7cGFkZGluZy10b3A6MTVweH0jbGlzdHttYXgtaGVpZ2h0Ojcydmg7b3ZlcmZsb3c6YXV0b30jY2hvc2Vue21heC1oZWlnaHQ6NDV2aDtvdmVyZmxvdzphdXRvfUBtZWRpYShtYXgtd2lkdGg6OTAwcHgpe21haW57Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmcn1uYXZ7ZGlzcGxheTpmbGV4O2ZsZXgtd3JhcDp3cmFwO2dhcDo2cHh9bmF2IGJ1dHRvbnt3aWR0aDphdXRvO21hcmdpbjowfSNsaXN0e21heC1oZWlnaHQ6NTB2aH0jY2hvc2Vue21heC1oZWlnaHQ6bm9uZX19YnV0dG9uOmRpc2FibGVke29wYWNpdHk6LjQ1O2N1cnNvcjpub3QtYWxsb3dlZH0ucmVzdWx0e2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyIDFmcjtnYXA6MTJweH0uZGlzY291bnR7bWFyZ2luOjE1cHggMDtwYWRkaW5nOjEycHg7Ym9yZGVyOjFweCBzb2xpZCAjMzQ0NzYzO2JvcmRlci1yYWRpdXM6OHB4fS5kaXNjb3VudCBpbnB1dHttYXJnaW46NXB4IDAgMTBweH0uZmluYWx7YmFja2dyb3VuZDojMTQyZjM1O3BhZGRpbmc6MTJweDtib3JkZXItcmFkaXVzOjhweDttYXJnaW46MTJweCAwfS5maW5hbCAudG90YWx7Zm9udC1zaXplOjI2cHh9PC9zdHlsZT48aGVhZGVyPjxzbWFsbD5QT0xJQ0UgREVQQVJUTUVOVCAvIE1PQklMRSBEQVRBIFRFUk1JTkFMPC9zbWFsbD48aDE+6K2m5YuZ5qGI5Lu257WQ566X57O757WxPC9oMT48c21hbGw+5pys5qmf5qGI5Lu26KiI566XIMK3IOmWi+WVn+aZgui8ieWFpeacgOaWsOW3suWQjOatpee9sOWJhzwvc21hbGw+PC9oZWFkZXI+PG1haW4+PG5hdiBpZD0ibmF2Ij48L25hdj48c2VjdGlvbj48aDI+572w5YmH6LOH5paZ5bqrIDxzbWFsbCBpZD0iY291bnQiPjwvc21hbGw+PC9oMj48aW5wdXQgaWQ9InNlYXJjaCIgcGxhY2Vob2xkZXI9IuaQnOWwi+e9sOWJh+e3qOiZn+aIluWQjeeosSI+PGRpdiBpZD0ibGlzdCI+PC9kaXY+PC9zZWN0aW9uPjxhc2lkZT48aDI+55W25YmN5qGI5Lu2IDxzbWFsbCBpZD0ic2xvdHMiPjAgLyAzPC9zbWFsbD48L2gyPjxsYWJlbD7moYjku7blsI3osaE8L2xhYmVsPjxpbnB1dCBpZD0icGVyc29uIiBwbGFjZWhvbGRlcj0i5aeT5ZCN77yP6Lqr5YiG57eo6JmfIj48bGFiZWw+5qGI5Lu25YKZ6Ki7PC9sYWJlbD48dGV4dGFyZWEgaWQ9Im5vdGUiIHBsYWNlaG9sZGVyPSLpgbjloasiPjwvdGV4dGFyZWE+PGRpdiBpZD0iY2hvc2VuIj48L2Rpdj48ZGl2IGNsYXNzPSJzdW1tYXJ5Ij48c21hbGw+57i9572w5qy+PC9zbWFsbD48ZGl2IGNsYXNzPSJ0b3RhbCIgaWQ9Im1vbmV5Ij4kMDwvZGl2PjxzbWFsbD7nuL3liJHmnJ88L3NtYWxsPjxkaXYgY2xhc3M9InRvdGFsIiBpZD0ibW9udGhzIj4wIOWAi+aciDwvZGl2PjxkaXYgY2xhc3M9ImRpc2NvdW50Ij48aDI+6Ieq55Sx6KOB6YeP5oqY5oq1PC9oMj48bGFiZWwgZm9yPSJkZiI+572w6YeR5oqY5oq1ICglKTwvbGFiZWw+PGlucHV0IGlkPSJkZiIgdHlwZT0ibnVtYmVyIiBtaW49IjAiIG1heD0iNTAiIHN0ZXA9IjEiIHZhbHVlPSIwIj48bGFiZWwgZm9yPSJkbSI+5YiR5pyf5oqY5oq1ICglKTwvbGFiZWw+PGlucHV0IGlkPSJkbSIgdHlwZT0ibnVtYmVyIiBtaW49IjAiIG1heD0iNTAiIHN0ZXA9IjEiIHZhbHVlPSIwIj48c21hbGwgaWQ9InJlbWFpbmluZyI+5ZCI6KiIIDAlIC8gNTAlPC9zbWFsbD48ZGl2IGNsYXNzPSJtdXRlZCIgaWQ9ImRlZHVjdCI+PC9kaXY+PC9kaXY+PGRpdiBjbGFzcz0iZmluYWwiPjxoMj7mnIDntYLliKTmsbo8L2gyPjxkaXYgY2xhc3M9InJlc3VsdCI+PGRpdj48c21hbGw+5oqY5oq15b6M572w5qy+PC9zbWFsbD48ZGl2IGNsYXNzPSJ0b3RhbCIgaWQ9ImZpbmFsRiI+JDA8L2Rpdj48L2Rpdj48ZGl2PjxzbWFsbD7mipjmirXlvozliJHmnJ88L3NtYWxsPjxkaXYgY2xhc3M9InRvdGFsIiBpZD0iZmluYWxNIj4wIOWAi+aciDwvZGl2PjwvZGl2PjwvZGl2PjwvZGl2PjxkaXYgY2xhc3M9ImFjdGlvbnMiPjxidXR0b24gaWQ9ImNvcHkiPuikh+ijvee1kOeul+e1kOaenDwvYnV0dG9uPjxidXR0b24gaWQ9InJlc2V0Ij7muIXnqbrmoYjku7Y8L2J1dHRvbj48L2Rpdj48cCBjbGFzcz0ibXV0ZWQiIGlkPSJzdGF0dXMiIHJvbGU9InN0YXR1cyI+PC9wPjxzbWFsbD7mnIDlpJrkuInmop3nvbDliYfvvJvlhanpoIXmipjmirXlkIjoqIjmnIDlpJogNTAl44CC5oqY5oq15b6M5Zub5o2o5LqU5YWl6Iez5pW05pW444CCPC9zbWFsbD48L2Rpdj48L2FzaWRlPjwvbWFpbj48c2NyaXB0Pgpjb25zdCBkYXRhPV9fVENQRF9GSU5FX0RBVEFfXywgY2F0cz17J+WFqOmDqCc6J+WFqOmDqOe9sOWJhycsQTon5LiA6Iis6YGV6KaPJyxCOifkuqTpgJrpgZXopo8nLEM6J+WFrOWFseenqeW6jycsRDon5YiR5LqL572q6KGMJyxFOiflhazogbfnm7jpl5wnLEY6J+mBleemgeeJqeWTgScsRzon5bmr5rS+JyxIOifmrablmagnLEk6J+Wkp+Wei+aQtuWKq+WPiui1sOengSd9O2xldCBjYXQ9J+WFqOmDqCcsIHNlbGVjdGVkPXt9O2NvbnN0IHNhZmU9cz0+U3RyaW5nKHMpLnJlcGxhY2UoL1smPD4iJ10vZyxjPT4oeycmJzonJmFtcDsnLCc8JzonJmx0OycsJz4nOicmZ3Q7JywnIic6JyZxdW90OycsIiciOicmIzM5Oyd9W2NdKSk7Y29uc3QgJD1pZD0+ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpLGZtdD1uPT5uLnRvTG9jYWxlU3RyaW5nKCdlbi1VUycpO2Z1bmN0aW9uIG5hdigpeyAkKCduYXYnKS5pbm5lckhUTUw9T2JqZWN0LmVudHJpZXMoY2F0cykubWFwKChbayx2XSk9PmA8YnV0dG9uIGNsYXNzPSIke2NhdD09PWs/J2FjdGl2ZSc6Jyd9IiBkYXRhLWNhdD0iJHtrfSI+JHtrPT09J+WFqOmDqCc/Jyc6aysnIMK3ICd9JHt2fTwvYnV0dG9uPmApLmpvaW4oJycpO31mdW5jdGlvbiBsaXN0KCl7bGV0IHE9JCgnc2VhcmNoJykudmFsdWUudHJpbSgpLnRvTG93ZXJDYXNlKCkscm93cz1kYXRhLmZpbHRlcih4PT4oY2F0PT09J+WFqOmDqCd8fHguaWQuc3RhcnRzV2l0aChjYXQpKSYmKHguaWQudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhxKXx8eC5uYW1lLmluY2x1ZGVzKHEpKSk7JCgnY291bnQnKS50ZXh0Q29udGVudD1gJHtyb3dzLmxlbmd0aH0gLyAke2RhdGEubGVuZ3RofWA7JCgnbGlzdCcpLmlubmVySFRNTD1yb3dzLm1hcCh4PT5gPGRpdiBjbGFzcz0iZW50cnkiPjxkaXY+PHNwYW4gY2xhc3M9ImNvZGUiPiR7c2FmZSh4LmlkKX08L3NwYW4+ICR7c2FmZSh4Lm5hbWUpfTxkaXYgY2xhc3M9Im11dGVkIj4kJHtmbXQoeC5mKX0gwrcgJHt4Lm19IOWAi+aciDwvZGl2PjwvZGl2PjxidXR0b24gZGF0YS1hZGQ9IiR7c2FmZSh4LmlkKX0iICR7c2VsZWN0ZWRbeC5pZF18fE9iamVjdC5rZXlzKHNlbGVjdGVkKS5sZW5ndGg+PTM/J2Rpc2FibGVkJzonJ30+JHtzZWxlY3RlZFt4LmlkXT8n5bey5Yqg5YWlJzon77yLIOWKoOWFpSd9PC9idXR0b24+PC9kaXY+YCkuam9pbignJyl8fCfmspLmnInnrKblkIjnmoTnvbDliYcnO31mdW5jdGlvbiB0b3RhbHMoKXtyZXR1cm4gZGF0YS5yZWR1Y2UoKGEseCk9PlthWzBdK3guZiooc2VsZWN0ZWRbeC5pZF18fDApLGFbMV0reC5tKihzZWxlY3RlZFt4LmlkXXx8MCldLFswLDBdKX1mdW5jdGlvbiBkaXNjb3VudChjaGFuZ2VkKXtsZXQgYT0kKCdkZicpLGI9JCgnZG0nKTtsZXQgY2xlYW49eD0+TWF0aC5tYXgoMCxNYXRoLm1pbig1MCxNYXRoLnJvdW5kKE51bWJlcih4KXx8MCkpKTtsZXQgZj1jbGVhbihhLnZhbHVlKSxtPWNsZWFuKGIudmFsdWUpO2lmKGYrbT41MCl7aWYoY2hhbmdlZD09PSdkbScpbT01MC1mO2Vsc2UgZj01MC1tfWEudmFsdWU9ZjtiLnZhbHVlPW07YS5tYXg9NTAtbTtiLm1heD01MC1mO2xldCBbb2Ysb21dPXRvdGFscygpLG5mPU1hdGgucm91bmQob2YqKDEwMC1mKS8xMDApLG5tPU1hdGgucm91bmQob20qKDEwMC1tKS8xMDApOyQoJ3JlbWFpbmluZycpLnRleHRDb250ZW50PWDlkIjoqIggJHtmK219JSAvIDUwJWA7ICQoJ2RlZHVjdCcpLnRleHRDb250ZW50PWDmipjmirUgJCR7Zm10KG9mLW5mKX0g77yPICR7b20tbm19IOWAi+aciGA7JCgnZmluYWxGJykudGV4dENvbnRlbnQ9JyQnK2ZtdChuZik7JCgnZmluYWxNJykudGV4dENvbnRlbnQ9bm0rJyDlgIvmnIgnO3JldHVybiBbZixtLG5mLG5tXX1mdW5jdGlvbiByZW5kZXIoKXtuYXYoKTtsaXN0KCk7JCgnY2hvc2VuJykuaW5uZXJIVE1MPWRhdGEuZmlsdGVyKHg9PnNlbGVjdGVkW3guaWRdKS5tYXAoeD0+YDxkaXYgY2xhc3M9ImVudHJ5Ij48ZGl2PjxzcGFuIGNsYXNzPSJjb2RlIj4ke3NhZmUoeC5pZCl9PC9zcGFuPiAke3NhZmUoeC5uYW1lKX08ZGl2IGNsYXNzPSJtdXRlZCI+JCR7Zm10KHguZipzZWxlY3RlZFt4LmlkXSl9IMK3ICR7eC5tKnNlbGVjdGVkW3guaWRdfSDlgIvmnIg8L2Rpdj48ZGl2IGNsYXNzPSJxdHkiPjxidXR0b24gZGF0YS1yZW1vdmU9IiR7c2FmZSh4LmlkKX0iPuenu+mZpDwvYnV0dG9uPjwvZGl2PjwvZGl2PjwvZGl2PmApLmpvaW4oJycpfHwnPHAgY2xhc3M9Im11dGVkIj7lsJrmnKrpgbjlj5bnvbDliYc8L3A+JztsZXQgW2YsbV09dG90YWxzKCk7JCgnbW9uZXknKS50ZXh0Q29udGVudD0nJCcrZm10KGYpOyQoJ21vbnRocycpLnRleHRDb250ZW50PW0rJyDlgIvmnIgnOyQoJ2NvcHknKS5kaXNhYmxlZD0hT2JqZWN0LnZhbHVlcyhzZWxlY3RlZCkuc29tZShCb29sZWFuKTskKCdzdGF0dXMnKS50ZXh0Q29udGVudD0nJzskKCdzbG90cycpLnRleHRDb250ZW50PU9iamVjdC5rZXlzKHNlbGVjdGVkKS5sZW5ndGgrJyAvIDMnO2Rpc2NvdW50KCk7fWRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJyxlPT57bGV0IGQ9ZS50YXJnZXQuZGF0YXNldDtpZihkLmNhdCl7Y2F0PWQuY2F0O3JlbmRlcigpfWlmKGQuYWRkJiYhc2VsZWN0ZWRbZC5hZGRdJiZPYmplY3Qua2V5cyhzZWxlY3RlZCkubGVuZ3RoPDMpe3NlbGVjdGVkW2QuYWRkXT0xO3JlbmRlcigpfWlmKGQubWludXMpe3NlbGVjdGVkW2QubWludXNdPU1hdGgubWF4KDAsc2VsZWN0ZWRbZC5taW51c10tMSk7cmVuZGVyKCl9aWYoZC5yZW1vdmUpe2RlbGV0ZSBzZWxlY3RlZFtkLnJlbW92ZV07cmVuZGVyKCl9fSk7JCgnc2VhcmNoJykub25pbnB1dD1saXN0OyQoJ2RmJykub25pbnB1dD0oKT0+ZGlzY291bnQoJ2RmJyk7JCgnZG0nKS5vbmlucHV0PSgpPT5kaXNjb3VudCgnZG0nKTskKCdyZXNldCcpLm9uY2xpY2s9KCk9PntpZihPYmplY3QudmFsdWVzKHNlbGVjdGVkKS5zb21lKEJvb2xlYW4pJiYhY29uZmlybSgn56K65a6a5riF56m655W25YmN5qGI5Lu277yfJykpcmV0dXJuO3NlbGVjdGVkPXt9OyQoJ2RmJykudmFsdWU9MDskKCdkbScpLnZhbHVlPTA7JCgncGVyc29uJykudmFsdWU9Jyc7JCgnbm90ZScpLnZhbHVlPScnOyQoJ3NlYXJjaCcpLnZhbHVlPScnO2NhdD0n5YWo6YOoJztyZW5kZXIoKX07JCgnY29weScpLm9uY2xpY2s9YXN5bmMoKT0+e2xldCBbZixtXT10b3RhbHMoKSxbZGYsZG0sbmYsbm1dPWRpc2NvdW50KCksdD1bJ+OAkOahiOS7tue1kOeul+OAkScsJ+Wwjeixoe+8micrKCQoJ3BlcnNvbicpLnZhbHVlfHwn5pyq5aGr5a+rJyksLi4uZGF0YS5maWx0ZXIoeD0+c2VsZWN0ZWRbeC5pZF0pLm1hcCh4PT5gJHt4LmlkfSAke3gubmFtZX3vvZwkJHtmbXQoeC5mKnNlbGVjdGVkW3guaWRdKX3vvZwke3gubSpzZWxlY3RlZFt4LmlkXX0g5YCL5pyIYCksJ+e4vee9sOasvu+8miQnK2ZtdChmKSwn57i95YiR5pyf77yaJyttKycg5YCL5pyIJywn572w6YeR5oqY5oq177yaJytkZisnJe+8iCQnK2ZtdChmLW5mKSsn77yJJywn5YiR5pyf5oqY5oq177yaJytkbSsnJe+8iCcrKG0tbm0pKycg5YCL5pyI77yJJywn5pyA57WC572w5qy+77yaJCcrZm10KG5mKSwn5pyA57WC5YiR5pyf77yaJytubSsnIOWAi+aciCcsJ+WCmeiou++8micrJCgnbm90ZScpLnZhbHVlXS5qb2luKCdcbicpO3RyeXthd2FpdCBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh0KTskKCdzdGF0dXMnKS50ZXh0Q29udGVudD0n5bey6KSH6KO957WQ566X57WQ5p6cJ31jYXRjaHtsZXQgYT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZXh0YXJlYScpO2EudmFsdWU9dDskKCdzdGF0dXMnKS5yZXBsYWNlQ2hpbGRyZW4oYSk7YS5zZWxlY3QoKTt0cnl7aWYoZG9jdW1lbnQuZXhlY0NvbW1hbmQoJ2NvcHknKSkkKCdzdGF0dXMnKS50ZXh0Q29udGVudD0n5bey6KSH6KO957WQ566X57WQ5p6cJztlbHNlICQoJ3N0YXR1cycpLnByZXBlbmQoJ+iri+aJi+WLleikh+ijve+8micpfWNhdGNoeyQoJ3N0YXR1cycpLnByZXBlbmQoJ+iri+aJi+WLleikh+ijve+8micpfX19O3JlbmRlcigpOzwvc2NyaXB0PjwvaHRtbD4K';

  function validateFineRules(rows) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500)
      throw Error('罰則清單必須有 1 至 500 筆。');
    const ids = new Set();
    return rows.map(r => {
      if (
        !r ||
        typeof r.id !== 'string' ||
        !/^[A-Z][0-9]{1,4}[A-Za-z]{0,3}$/i.test(r.id) ||
        typeof r.name !== 'string' ||
        !r.name.trim() ||
        r.name.length > 120 ||
        !Number.isSafeInteger(r.f) ||
        r.f < 0 ||
        r.f > 100000000 ||
        !Number.isSafeInteger(r.m) ||
        r.m < 0 ||
        r.m > 100000
      )
        throw Error(
          '編號須為 A–Z 的一個字母加 1 至 4 位數字，可附加最多 3 個字母。名稱必填，罰款與刑期須為非負整數。'
        );
      const id = r.id[0].toUpperCase() + r.id.slice(1);
      if (ids.has(id.toLowerCase())) throw Error('罰則編號重複：' + id);
      ids.add(id.toLowerCase());
      return { id, name: r.name.trim(), f: r.f, m: r.m };
    });
  }

  // V7.6: a dedicated, reloadable calculator URL. The calculation iframe never connects to the database.
  const FINE_ROUTE_PARAM = 'tcpd_fine';

  const FINE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.2';

  function fineLiveChanges(before, after) {
    const a = new Map((before || []).map(r => [r.id.toLowerCase(), r])),
      b = new Map((after || []).map(r => [r.id.toLowerCase(), r])),
      changes = [];
    for (const [k, r] of b) {
      const old = a.get(k);
      if (!old) changes.push({ type: '新增', next: r });
      else if (['id', 'name', 'f', 'm'].some(f => old[f] !== r[f]))
        changes.push({ type: '修改', old, next: r });
    }
    for (const [k, r] of a) if (!b.has(k)) changes.push({ type: '移除', old: r });
    if (!changes.length && before && after && JSON.stringify(before) !== JSON.stringify(after))
      changes.push({ type: '排序調整' });
    if (!changes.length && !!before !== !!after)
      changes.push({ type: after ? '計算器恢復' : '計算器已停用' });
    return changes;
  }

  function fineLiveHTML(rules) {
    const raw = new TextDecoder('utf-8').decode(Uint8Array.from(atob(FINE_TEMPLATE), c => c.charCodeAt(0)));
    const payload = JSON.stringify(rules)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026');
    const appearance = window.tcpdAppearance;
    return raw
      .replace('<html lang="zh-Hant">', () => {
        const theme = appearance?.current();
        return appearance?.isTheme?.(theme)
          ? '<html lang="zh-Hant" data-tcpd-theme="' + theme + '">' : '<html lang="zh-Hant">';
      })
      .replace('</style>', () => '\n' + (appearance?.fineCSS || '') + '</style>')
      .replace('__TCPD_FINE_DATA__', () => payload)
      .replace(
        /<meta charset="utf-8">/i,
        `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com https://font.emtech.cc; font-src https://fonts.gstatic.com https://font.emtech.cc https://cdn.font.emtech.cc https://cdn.jsdelivr.net; connect-src 'none'; form-action 'none'; base-uri 'none'">`
      )
      .replace('本機案件計算 · 開啟時載入最新已同步罰則', '本機案件計算 · 罰則更新將由上方通知');
  }

  function startFineLiveRoute(id) {
    document.title = 'TCPD 罰金計算器';
    document.documentElement.style.visibility = 'visible';
    document.querySelectorAll('style,#tcpdStyles').forEach(n => n.remove());
    const css = document.createElement('style');
    css.textContent = `*{box-sizing:border-box}html,body{margin:0;height:100%;background:#0b1220;color:#e5edf8;font:15px system-ui,sans-serif}body{display:flex;flex-direction:column}#fineLiveBar{display:flex;align-items:center;gap:12px;padding:10px 16px;background:#111d30;border-bottom:1px solid #344763;flex-wrap:wrap}#fineLiveStatus{flex:1;min-width:180px;color:#aac3df}button{font:inherit;cursor:pointer;border:1px solid #577698;border-radius:7px;padding:9px 14px;color:#e5edf8;background:#18283e}button:disabled{opacity:.5;cursor:wait}#fineLiveFrame{border:0;width:100%;flex:1;min-height:0;background:#0b1220}#fineLiveEmpty{padding:30px;line-height:1.7}dialog{width:min(680px,calc(100vw - 32px));max-height:90vh;color:#e5edf8;background:#111d30;border:1px solid #55769a;border-radius:12px;padding:22px}dialog::backdrop{background:rgba(0,0,0,.78)}dialog h2{margin:0 0 8px;color:#ffd68c}#fineLiveChanges{max-height:48vh;overflow:auto;padding:0;list-style:none}#fineLiveChanges li{padding:12px;border-bottom:1px solid #344763;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}#fineLiveConfirm{background:#2b5f92;width:100%;font-weight:bold}#fineLiveNotice{color:#ffd68c;line-height:1.6} [hidden]{display:none!important}`;
    css.textContent += '\n' + (window.tcpdAppearance?.fineCSS || '');
    document.head.append(css);
    // Move the existing appearance controls to the independent calculator, not its iframe.
    const themeOpen = document.getElementById('tcpdThemeOpen');
    const themeDialog = document.getElementById('tcpdThemeDialog');
    document.body.replaceChildren();
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div id="fineLiveBar"><span id="fineLiveStatus" role="status" aria-live="polite">正在取得最新罰則…</span><button type="button" id="fineLiveCheck">立即檢查罰則</button></div><div id="fineLiveEmpty">正在連線至雲端，請稍候。</div><iframe id="fineLiveFrame" title="獨立本機案件結算" sandbox="allow-scripts allow-same-origin" allow="clipboard-write" hidden></iframe><dialog id="fineLiveDialog" aria-labelledby="fineLiveTitle"><h2 id="fineLiveTitle">罰則有更新</h2><p id="fineLiveNotice">下列罰則已新增、修改或移除。確認後將強制刷新計算器，套用最新罰款及刑期。<strong>目前案件、備註、選取罰則及折抵設定將清空</strong>，請重新結算。</p><ul id="fineLiveChanges"></ul><button type="button" id="fineLiveConfirm">確認並刷新頁面</button></dialog>`
    );
    if (themeOpen && themeDialog) {
      document.getElementById('fineLiveBar').append(themeOpen);
      document.body.append(themeDialog);
      window.tcpdAppearance?.mount();
    }
    const el = x => document.getElementById(x),
      frame = el('fineLiveFrame'),
      dialog = el('fineLiveDialog'),
      status = el('fineLiveStatus'),
      empty = el('fineLiveEmpty');
    const cacheKey = 'tcpd-fine-v76:' + app.config.AUTH_URL + ':' + id;
    const minRevision = Number(new URL(location.href).searchParams.get('fine_rev') || 0);
    let current = null,
      pending = null,
      seen = null,
      initialized = false,
      busy = false,
      again = false,
      online = false,
      rtOnline = false,
      rtClient = null,
      rtChannel = null,
      rtLoading = false,
      rtRetry = null;
    const validRevision = v => Number.isSafeInteger(v) && v >= 0;
    function unpack(remote) {
      const revision = Number(remote?.revision);
      if (!validRevision(revision) || remote?.revision == null || !Array.isArray(remote?.state?.documents))
        throw Error('雲端罰則格式錯誤');
      const code = remote.state.station?.identity?.code;
      document.title = (typeof code === 'string' && code || 'TCPD') + ' 罰金計算器';
      const d = remote.state.documents.find(x => x.id === id && x.url === 'attachment:TC2.html');
      return { revision, rules: d ? validateFineRules(d.fineRules ?? FINE_RULE_SEED) : null };
    }
    function readCache() {
      try {
        const x = JSON.parse(localStorage.getItem(cacheKey));
        if (!x || !validRevision(x.revision) || x.revision < minRevision) return null;
        return { revision: x.revision, rules: x.rules === null ? null : validateFineRules(x.rules) };
      } catch {
        return null;
      }
    }
    function saveCache(x) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(x));
      } catch {}
    }
    async function rpc(name) {
      const c = new AbortController(),
        timer = setTimeout(() => c.abort(), 20000);
      try {
        const r = await fetch(app.config.AUTH_URL.replace(/\/auth\/v1$/, '/rest/v1/rpc/') + name, {
          method: 'POST',
          headers: {
            apikey: app.config.AUTH_KEY,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-cache',
          },
          body: '{}',
          cache: 'no-store',
          signal: c.signal,
        });
        if (!r.ok) throw Error('HTTP ' + r.status);
        return await r.json();
      } finally {
        clearTimeout(timer);
      }
    }
    function setStatus() {
      const label = online ? (rtOnline ? '即時連線正常' : '每 10 秒備援檢查') : '離線／尚未確認最新罰則';
      status.textContent =
        label +
        (current?.revision != null ? ' ｜目前資料版本 ' + current.revision : '') +
        (pending ? ' ｜有待確認更新' : '');
    }
    function show(x) {
      current = x;
      initialized = true;
      pending = null;
      if (dialog.open) dialog.close();
      frame.inert = false;
      if (x.rules) {
        frame.srcdoc = fineLiveHTML(x.rules);
        frame.hidden = false;
        empty.hidden = true;
      } else {
        frame.hidden = true;
        frame.removeAttribute('srcdoc');
        empty.hidden = false;
        empty.textContent = '此罰金計算器已停用或移除。請返回警用文件重新開啟。';
      }
      setStatus();
    }
    function notifyUpdate(x, changes) {
      pending = x;
      const list = el('fineLiveChanges');
      list.replaceChildren();
      const fmt = n => '$' + n.toLocaleString('en-US');
      for (const c of changes) {
        const li = document.createElement('li');
        let title =
          c.type + (c.next || c.old ? '｜' + (c.next || c.old).id + ' ' + (c.next || c.old).name : '');
        const lines = [title];
        if (c.old && c.next) {
          if (c.old.id !== c.next.id) lines.push('編號：' + c.old.id + ' → ' + c.next.id);
          if (c.old.name !== c.next.name) lines.push('名稱：' + c.old.name + ' → ' + c.next.name);
          if (c.old.f !== c.next.f) lines.push('罰款：' + fmt(c.old.f) + ' → ' + fmt(c.next.f));
          if (c.old.m !== c.next.m) lines.push('刑期：' + c.old.m + ' → ' + c.next.m + ' 個月');
        } else if (c.next || c.old) {
          const r = c.next || c.old;
          lines.push('罰款：' + fmt(r.f) + ' ｜刑期：' + r.m + ' 個月');
        }
        li.textContent = lines.join('\n');
        list.append(li);
      }
      el('fineLiveTitle').textContent = '罰則有更新（' + changes.length + ' 項）';
      frame.inert = true;
      if (!dialog.open) dialog.showModal();
      setStatus();
    }
    async function check(force = false) {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      el('fineLiveCheck').disabled = true;
      try {
        const rev = Number(await rpc('tcpd_revision'));
        if (!validRevision(rev)) throw Error('版本格式錯誤');
        if (force || !initialized || seen !== rev) {
          const remote = unpack(await rpc('tcpd_read'));
          if (remote.revision < minRevision || remote.revision < rev) throw Error('尚未取得指定版本');
          seen = remote.revision;
          online = true;
          saveCache(remote);
          if (!initialized) show(remote);
          else {
            const changes = fineLiveChanges(current.rules, remote.rules);
            if (changes.length) notifyUpdate(remote, changes);
            else {
              current.revision = remote.revision;
              pending = null;
              if (dialog.open) dialog.close();
              frame.inert = false;
            }
          }
        } else online = true;
      } catch (e) {
        online = false;
        if (!initialized) {
          const cached = readCache();
          if (cached) {
            show(cached);
          } else {
            empty.textContent = '無法確認最新罰則。請恢復網路後按「立即檢查罰則」。';
          }
        }
      } finally {
        busy = false;
        el('fineLiveCheck').disabled = false;
        setStatus();
        if (again) {
          again = false;
          void check();
        }
      }
    }
    dialog.addEventListener('cancel', e => e.preventDefault());
    el('fineLiveConfirm').onclick = () => {
      if (!pending) return;
      const target = pending;
      saveCache(target);
      const u = new URL(location.href);
      u.searchParams.set('fine_rev', String(target.revision));
      history.replaceState(null, '', u.href);
      el('fineLiveConfirm').disabled = true;
      location.reload();
    };
    el('fineLiveCheck').onclick = () => void check(true);
    function retryRT() {
      if (rtRetry === null)
        rtRetry = setTimeout(() => {
          rtRetry = null;
          startRT();
        }, 30000);
    }
    function startRT() {
      if (rtLoading || rtChannel) return;
      if (!window.supabase?.createClient) {
        rtLoading = true;
        const script = document.createElement('script');
        script.src = FINE_CDN;
        script.async = true;
        script.onload = () => {
          rtLoading = false;
          if (window.supabase?.createClient) startRT();
          else retryRT();
        };
        script.onerror = () => {
          rtLoading = false;
          script.remove();
          retryRT();
        };
        document.head.append(script);
        return;
      }
      try {
        rtClient =
          rtClient ||
          window.supabase.createClient(
            app.config.AUTH_URL.replace(/\/auth\/v1$/, ''),
            app.config.AUTH_KEY,
            { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
          );
        const ch = rtClient
          .channel('tcpd-fine-revision')
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'tcpd_sync_signal', filter: 'id=eq.1' },
            () => void check()
          );
        rtChannel = ch;
        ch.subscribe(s => {
          if (rtChannel !== ch) return;
          rtOnline = s === 'SUBSCRIBED';
          setStatus();
          if (rtOnline) void check(true);
          else if (s === 'CLOSED') {
            rtChannel = null;
            void rtClient.removeChannel(ch).catch(() => {});
            retryRT();
          }
        });
      } catch {
        rtChannel = null;
        rtOnline = false;
        setStatus();
        retryRT();
      }
    }
    setInterval(() => void check(), 10000);
    window.addEventListener('focus', () => void check());
    window.addEventListener('online', () => {
      void check(true);
      startRT();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void check();
    });
    window.addEventListener('offline', () => {
      online = false;
      setStatus();
    });
    void check(true);
    startRT();
  }

  return Object.freeze({
    FINE_RULE_SEED,
    FINE_TEMPLATE,
    validateFineRules,
    FINE_ROUTE_PARAM,
    startFineLiveRoute,
  });
};
