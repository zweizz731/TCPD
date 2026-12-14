/* TCPD-V7.55 */
'use strict';

// 內建資料與圖片清單，陣列順序對應雲端圖片識別碼
const createSeeds = () => {
  const ranks = [
    ['局長', 'Chief of Police'],
    ['副局長', 'Deputy Chief of Police'],
    ['指揮官', 'Police Commander'],
    ['警監', 'Police Captain'],
    ['警督', 'Police Lieutenant'],
    ['警長', 'Police Sergeant'],
    ['二級警探', 'Police Detective II'],
    ['一級警探', 'Police Detective I'],
    ['資深警員', 'Senior Police Officer'],
    ['三級警員', 'Police Officer III'],
    ['二級警員', 'Police Officer II'],
    ['一級警員', 'Police Officer I'],
    ['見習警員', 'Police Academy Cadet'],
  ];

  const rankInsignias = [
    'assets/ranks/rank-00-c197421b5cb4a027541c62df5b9d4e3a776c84e5e27064db40ea26ac9834a59f.webp',
    'assets/ranks/rank-01-48eb69114fd1e2b6d7bcb52f436b2d3ebba592a8828b934271aa5b0c9978de91.webp',
    'assets/ranks/rank-02-317170f5ea8df4005cf86fca5e52d1ab5ad3d81fe5e1218389f41963e9c3d7ab.webp',
    'assets/ranks/rank-03-7e14f27ccfdc9e5b5b120b54b6377291fa2217ae7a94e00373181e1601811325.webp',
    'assets/ranks/rank-04-810ca11b1c3d27d315be7043a67f160371e14bfe159cbdc4af677ed38398b5e0.webp',
    'assets/ranks/rank-05-4511f103fd04dd96a1397ec0d290754bf132640e85a7df231b93d7de45c63d6b.webp',
    'assets/ranks/rank-06-3ae4942ac052fb36ba226120ebfa22ba92d01d110ca977543de02317e12459d1.webp',
    'assets/ranks/rank-07-22e2c7ec057431e2930346c5172ce14607ff593ac227928890e17912bc845c4d.webp',
    'assets/ranks/rank-08-8ceec0dfd6766532b2a5b499603158759a366fbfa83e7a94df96a4aa4a0467ca.webp',
    'assets/ranks/rank-09-16a38d08264885163cfc87a4a71022aa43f6ff4e718a6a7d83d14735547da466.webp',
    'assets/ranks/rank-10-58009860c19420a127aa53b677c0c02997c0e13746a9e89c18951e16f146dc51.webp',
  ];

  const DIVISION_GUIDE = {
    FTO: {
      title: 'Field Training Officer / 警察學院',
      duties:
        '負責進行新進警員之培訓，並熟悉適應警局文化\n確保新進警員熟悉基礎技能、執法流程、無線電回報、案件應變之能力，以達到一級警員之標準\n評估受訓警員表現，並提供回饋與改正建議',
      entry:
        '1. 入部職階要求至少要為 一級警員 Police Officer I\n2. 由高層觀察警員平時執勤表現提拔。\n3. 警員可自行向高層自薦或部門主管，高層或部門主管會優先在平時案件中先觀察有自薦的警員表現。',
      rules:
        '1. FTO 成員有義務對新進警員進行教學\n2. 無故拒絕訓練警員多次，將有可能遭到剔除 FTO 資格。\n3. 無故辱罵、排擠、情緒勒索或是利用 FTO 之職權刁難學員或是以此牟利者，情節重大會直接剔除其 FTO 資格。\n4. 嚴重違反警局 SOP 或規範者，情節重大會直接剔除其 FTO 資格。\n5. 若經多名學員反應教學方式或是紀律態度不佳，經查證屬實，會直接剔除其 FTO 資格。',
    },
    COC: {
      title: 'Command and Operations Center / 調度中心',
      duties: '調度安排警員響應案件，以達到警力最大化之運用。',
      entry:
        '1. 職階為 一級警員 Police Officer I (含)以上之警員\n2. 通過為期一至三天的實習調度期即可成為正式調度員',
      rules:
        '所有當值調度人員必須保持專業、冷靜及客觀，確保各區域及執勤單位能夠獲得準確、及時的資訊及適當支援。\n調度人員不得因個人情緒、私人關係或職級差異而偏袒任何單位，亦不得擅自洩漏警隊內部資訊。\n當值期間須保持專注，不得長時間離開調度崗位或進行與工作無關的活動。如有特殊原因需暫時離開，必須事先通知上級或安排其他合資格人員接替',
    },
    ASD: {
      title: 'Air Support Division / 空中支援部門',
      duties: '於空中給予地面單位支援及協助引導\n空中追捕、空中戒護、空中搜索、情報探查',
      entry: '1. 職階為 一級警員 Police Officer I (含)以上之警員，皆可向 ASD 部門主管報名參予考試',
      rules:
        '1. ASD 部門僅在高風險、高價值的案件中出動，平時除訓練外，禁止私自隨意出勤。\n2. ASD 單位享有優先通訊之權利，用於協助地面部隊追捕、圍堵、攔截。\n3. ASD 部門成員在結束案件或 RTB 後，請務必協助進行直升機養護維修、加油。\n4. 如歹徒要求案件出動或退出 ASD 單位，指揮官亦可依據現場警力分配調度 ASD 部門成員切換單位或是退出案件。\n5. 在緊急情況時，高層或部門主管以上之警員可臨時指派非 ASD 部門之成員協助完成 ASD 單位之任務。',
    },
    GND: {
      title: 'Gang and Narcotics Division / 幫派及毒品犯罪部門',
      duties:
        '1.負責監視市內各大幫派動態、地盤劃分、勢力消長及非法集會，建立並更新犯罪檔案，並適當地與各團體及幫派進行溝通。\n2.在獲批情況下執行便衣偵查、臥底滲透及招募線人（CI），獲取核心犯罪證據。\n3.大型攻堅或高風險逮捕行動時，負責提供現場情報支援並配合 SWAT 或巡邏警力執行收網。',
      entry:
        '1. 職階為 一級警員 Police Officer I (含)以上之警員\n2.需通過部門長或指定考官之口試（情境判斷、臥底規範與蒐證程序）考核。',
      rules:
        '1.所有調查進度、線人身分及行動代號均屬最高機密，嚴禁向非本部門人員（含無關警員）洩露，違者一律開除並視情節追究洩密責任。\n2.僅限在執行追蹤、監控或便衣勤務時駕駛部門無標誌偵防車。\n3.嚴禁穿著過於浮誇、奇裝異服。\n4.GND成員如日常穿著警服時仍然需要遵守服裝指引。',
    },
    CIU: {
      title: 'Criminal Investigation Unit / 犯罪調查組',
      duties:
        '1.在獲批情況下執行便衣偵查、臥底滲透及招募線人，於罪案發生前搜集情報，預先掌握犯罪部署。\n2.負責調查市內有組織罪行及犯罪網絡，釐清其人員架構、資金來源及運作模式，並建立及更新犯罪檔案。\n3.負責調查謀殺、嚴重傷人、綁架等嚴重罪案，包括現場蒐證、錄取口供、分析證物及追緝疑犯。\n4.向其他部門提供情報支援，協助其部署打擊及拘捕行動。',
      entry:
        '1. 職階為 一級警員 Police Officer I (含)以上之警員\n2.需通過部門長或指定考官之口試（現場蒐證、問話程序及臥底規範）考核。',
      rules:
        '1.所有案件資料、調查進度、證人及臥底身分均屬最高機密，嚴禁向非本部門人員（含無關警員）洩露。\n2.所有證物必須依程序登記及保存，嚴禁私藏、調換或銷毀。\n3.臥底及便衣行動須事先獲部門長批准，方可執行。\n4.便衣執勤時須隨身攜帶委任證，採取執法行動前必須表明警察身分。\n5.嚴禁以威嚇、虐待等任何不當手段向疑犯套取口供。\n6.僅限在執行調查、監視或便衣勤務時駕駛部門無標誌偵防車。\n7.CIU 成員日常穿著警服時，仍需遵守服裝指引。',
    },
    SRT: {
      title: 'Special Response Team / 特別應變部隊',
      duties:
        '此部門為警局特殊勤務部門之一，主要負責衝鋒槍等級之武裝犯罪案件。\n部門以紀律、專業、應變能力及團隊合作為核心，介於一般巡邏警力與特種武器及戰術部隊之間，具有獨立且明確的勤務管轄範圍。\nSRT 最高武力權限為衝鋒槍，不得向下支援低於衝鋒槍等級之案件，亦不得向上處理步槍及以上等級之案件。',
      entry:
        '1. 職階為 一級警員 Police Officer I (含)以上之警員，皆可向 SRT 主管報名考核。\n2. 衝鋒槍 MP5 SD 打靶訓練成績在 29s 以內，準確率 90% 以上，一天只能考一次，考試當下能練習一次實測兩次\n3. 熟悉警局基本規章及執勤流程與武力分級制度。\n4. 具備良好的無線電通訊能力且具備良好的團隊合作及服從指揮能力。\n5. 具備良好的情緒管理及自我約束能力\n6. 經部門主管或警局高層審核同意',
      rules:
        '1. SRT 部門成員必須遵守警局所有基本規章。\n2. SRT 部門最高武力僅限衝鋒槍，不得擅自領取、攜帶或使用超出部門權限之武器。\n3. SRT 部門主管級以上職位，在突發特殊且臨時情況下，可以臨時指派非部門成員參與行動，但案件過後要歸還部門裝備。\n3. 僅得出勤處理衝鋒槍等級之案件，平時請放置於個人櫃中保管好自身武器。\n4. 嚴禁向下支援手槍及以下武力等級之案件，也嚴禁向上處理步槍及以上武力等級之案件。\n5. 未確認案件符合部門出勤標準前，不得擅自進入特殊勤務狀態。\n6. 不得擅自使用部門專屬車輛、制服、武器及裝備進行一般巡邏。\n7. 非部門勤務期間，應遵守一般警員之武力及裝備限制。\n8. 執勤期間應服從指定指揮官之合法指令。\n9. 不得擅自脫離部門勤務或進行未經授權之行動。\n10. 不得因私人恩怨、個人情緒或追求個人表現而影響勤務，也不得以部門身分對其他警員施壓或濫用權限。\n11. 不得因個人功績、榮譽或表現而忽視勤務紀律。\n12. 不得以部門身分干涉其他部門之正常勤務及內部管理。\n13. 部門身分及職位不得凌駕於警局行政階級制度之上。\n14. 遭暫停或撤銷部門資格者，應立即停止使用所有部門專屬權限。',
    },
    SWAT: {
      title: 'Special Weapons and Tactics / 特種武器及戰術部隊',
      duties:
        '為警局最高武力等級之特殊勤務部門，專門負責步槍及以上等級之重大武裝犯罪案件。\n部門成員須具備高度紀律、專業判斷能力、穩定心理素質及優秀團隊合作能力。\nSWAT 常規武力為步槍，原則上不設固定武器等級上限，但所有特殊裝備及更高等級武力之使用，仍須符合警局授權及武力使用規範。',
      entry:
        '1. 職階為 一級警員 Police Officer I (含)以上之警員。\n2. 靶場 Carbine M4 步槍測試 25s 以內，準確率 90% 以上。\n3. 熟悉警局基本規章及執勤流程與武力分級制度。\n4. 具備良好的無線電通訊能力且具備良好的團隊合作及服從指揮能力。\n5. 具備良好的情緒管理及自我約束能力\n6. 經部門主管或警局高層審核同意',
      rules:
        '1. SWAT 部門成員均配有戰術步槍或戰術道具等大型火力支援。\n2. SWAT 部門成員僅能在歹徒火力極度危險之重大案件時，攜帶 SWAT 部門裝備參與案件，其他案件切勿隨意攜出。\n3. SWAT 僅負責步槍及以上武力等級之案件，不得向下支援任何低於步槍等級之案件。\n4. SWAT 部門主管級以上職位，在突發特殊且臨時情況下，可以臨時指派非部門成員參與行動，但案件過後要歸還部門裝備。\n5. 未確認案件符合部門出勤標準前，不得擅自進入特殊勤務狀態。\n6. 不得以部門火力無固定上限為理由濫用武力。\n7. 不得將部門專屬武器、制服、車輛及裝備用於一般巡邏或私人用途。\n8. 非部門勤務期間，應遵守一般警員之武力及裝備限制\n9. 執勤期間必須服從指定指揮官之合法指令\n10. 不得擅自脫離團隊或進行未經授權之行動。\n11. 不得因個人功績、榮譽或表現而忽視勤務紀律。\n12. 不得以部門身分干涉其他部門之正常勤務及內部管理。\n13. 部門身分及職位不得凌駕於警局行政階級制度之上。\n14. 遭暫停或撤銷部門資格者，應立即停止使用所有部門專屬權限。',
    },
    S7: {
      title: 'S7 特別調查小組',
      duties:
        '1.本部門隸屬局長直接管轄，專責處理具神秘、超常、未能以常規科學或一般調查手段解釋之事件，以及局長指定調派之案件。',
      entry: '1. 職階為 一級警員 Police Officer I (含)以上之警員\n2.需通過部門長或部門主管之口試考核。 ',
      rules:
        '1.所有案件資料、調查進度均屬最高機密，嚴禁向非本部門人員（含無關警員）洩露。\n2.嚴禁利用職務之便謀取私利，違者即時撤職並移交內部調查。\n3.成員不得擅自公開任何調查結果和過程，所有的案件結果和過程必須首先向部門主管報告後，再作後續行動。',
    },
  };

  const DEPT_UNIFORM_SEED = {
    FTO: [
      {
        id: 'deptuniform-FTO-0',
        rank: 0,
        gender: '男',
        images: [
          'assets/uniforms/department-00-b8f134769d6475ac8017f70f861b45003bd18791e19401ef4b4e7ee1a8cf3cf6.webp',
          'assets/uniforms/department-01-d5a2c31386a6c5da671208d726a5892d56550871cc0f6e0fc0335719e848eab4.webp',
        ],
        items: [
          [],
          [],
          [['706', '6']],
          [['237', '3']],
          [],
          [],
          [['0', '0']],
          [['304', '0']],
          [['25', '0']],
          [],
          [],
          [],
          [],
          [],
          [],
        ],
      },
      {
        id: 'deptuniform-FTO-1',
        rank: 0,
        gender: '女',
        images: [
          'assets/uniforms/department-02-2569d986f6850d620f78327af91210255e72f000723589fc113423fb7319390c.webp',
          'assets/uniforms/department-03-2c0f66abab1aac08ea8db773d8a1959376e3fa513d0312701f776af70e921ac2.webp',
        ],
        items: [
          [],
          [],
          [['743', '6']],
          [['346', '2']],
          [],
          [],
          [['14', '0']],
          [['299', '0']],
          [['9', '0']],
          [],
          [],
          [],
          [],
          [],
          [],
        ],
      },
    ],
    GND: [
      {
        id: 'deptuniform-GND-0',
        rank: 0,
        gender: '男',
        images: [
          'assets/uniforms/department-04-0fa0992d5ea382536165b25d3ec7c0536924b165de73d57043b8cc4e2c30dba2.webp',
          '',
        ],
        items: [[], [], [], [], [['110', '0']], [], [], [], [], [], [], [], [], [], []],
      },
      {
        id: 'deptuniform-GND-1',
        rank: 0,
        gender: '女',
        images: [
          'assets/uniforms/department-05-ed8aed042cde0262da88fe1fa29e65db19656677bca7aac89becff3328ce169a.webp',
          '',
        ],
        items: [[], [], [], [], [['94', '0']], [], [], [], [], [], [], [], [], [], []],
      },
    ],
    CIU: [
      {
        id: 'deptuniform-CIU-0',
        rank: 0,
        gender: '男',
        images: [
          'assets/uniforms/department-06-658f02bf842755fb5b47deb2011800a7bced8d6e5bbef5d6fd0df1a0a8402593.webp',
          'assets/uniforms/department-07-52e20d7a2356b1befbca59d8035ccdba24a5d6598961018dd7a6ac0581b3f142.webp',
        ],
        items: [[], [['279', '0']], [], [], [['109', '0']], [], [], [], [], [], [], [], [], [], []],
      },
      {
        id: 'deptuniform-CIU-1',
        rank: 0,
        gender: '女',
        images: [
          'assets/uniforms/department-08-a87875cd0f083f07ddc44f51ca69fe1c4b3f7dfd9b952650b16c4c633a569c81.webp',
          'assets/uniforms/department-09-3c68397f418ae1014937016d3eda0727bddff364947ac88f7ab9c1545bfc06e7.webp',
        ],
        items: [[], [['241', '0']], [], [], [['93', '0']], [], [], [], [], [], [], [], [], [], []],
      },
    ],
    SRT: [
      {
        id: 'deptuniform-SRT-0',
        rank: 0,
        gender: '男',
        images: [
          'assets/uniforms/department-10-bd11fdc42fff527759f27610dbb30b0fb3e1f266b56ec28f3018df13cd07aaa7.webp',
          '',
        ],
        items: [
          [
            ['333', '0'],
            ['334', '0；選配'],
          ],
          [],
          [
            ['702', '1 - 配1手'],
            ['703', '1 - 配1手'],
            ['704', '1'],
          ],
          [['237', '3']],
          [['110', '1']],
          [['149', '0']],
          [
            ['1', '0'],
            ['8', '0'],
          ],
          [['304', '0']],
          [['195', '0']],
          [],
          [['309', '0；或其他戰術頭盔，此項選配']],
          [],
          [],
          [],
          [],
        ],
      },
      {
        id: 'deptuniform-SRT-1',
        rank: 0,
        gender: '女',
        images: [
          'assets/uniforms/department-11-06ca07e7a7e5f618f2e4f97004410762cb28d684ccec4c90d9d81616a077e0ed.webp',
          '',
        ],
        items: [
          [
            ['279', '0'],
            ['280', '0；選配'],
          ],
          [],
          [
            ['739', '1 - 配315手'],
            ['740', '1 - 配315手'],
            ['741', '1'],
          ],
          [['346', '2']],
          [['94', '1']],
          [['133', '0']],
          [
            ['315', '0'],
            ['303', '0'],
          ],
          [['30', '0']],
          [['206', '0']],
          [],
          [
            ['257', '0'],
            ['258', '0'],
            ['259', '0；或其他戰術頭盔，此項選配'],
          ],
          [],
          [],
          [],
          [],
        ],
      },
    ],
  };

  const BASE_UNIFORM_SEED = [
    {
      id: 'xlsx-uniform-1-B',
      rank: 12,
      gender: '男',
      images: [
        'assets/uniforms/base-00-32f7469e039b80cc7943590a88d4a38200414826fe1a7d6183ce30336fde6bb7.webp',
        'assets/uniforms/base-01-5f6573823c4d554bb68915ef0499886eb6042ba474eb00dc4384d694705d1641.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['58', '0']],
        [['108', '0']],
        [['148', '7']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-C',
      rank: 12,
      gender: '女',
      images: [
        'assets/uniforms/base-02-8b8f4ba7835c8196564c6a9b91b8377c1a1a5ba21dbdd00de8b231825fc57939.webp',
        'assets/uniforms/base-03-1df809f7f5ed2889429b7e630cf77b5445e63be35f678b1b3b2fa6ad56fc287e.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['35', '0']],
        [['90', '0']],
        [['132', '7']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-D',
      rank: 11,
      gender: '男',
      images: [
        'assets/uniforms/base-04-477440b8c3d418ece99fe4806a1dfee2c5ebacdce29bcabb8ca0b890ec8060a3.webp',
        'assets/uniforms/base-05-8fa84a8a324d3212b507b218e8cdac6ef348398fa35013f26b95bf54b6998d42.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '7']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-E',
      rank: 11,
      gender: '女',
      images: [
        'assets/uniforms/base-06-e0bc90f50b3db062c303bca83cf4f622dc38e62135a9eb11220edd9268da3347.webp',
        'assets/uniforms/base-07-970e5159c97ff7c5762c1ce8610fa0738be51b9ed417f4f093b83c63075ae562.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '7']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-F',
      rank: 10,
      gender: '男',
      images: [
        'assets/uniforms/base-08-9b596bd1b2416f6facb0454798a9cee04f4b62feb4dee4d4e842fc423a5d0c49.webp',
        'assets/uniforms/base-09-4c0a36288bebade0179a6047947f2de84938e70925b01ae7fc9afd314e111342.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '7']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [
          ['258', '0 - 短袖'],
          ['259', '0 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-G',
      rank: 10,
      gender: '女',
      images: [
        'assets/uniforms/base-10-fec1f9c40d029a2d6a4adadc6a2036bf46a399e0c2f5b88ff9b97226934d74fd.webp',
        'assets/uniforms/base-11-cdd61044fc8bb14887e9b6a35aec14ece5b8d2913caff65ea329f94d1b2688e5.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '7']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [
          ['286', '0 - 短袖'],
          ['287', '1 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-H',
      rank: 9,
      gender: '男',
      images: [
        'assets/uniforms/base-12-31404b16b9ed1a9791e8c8bfe49054a7a0f6d69c92f1eedce283ea6a1eccf85a.webp',
        'assets/uniforms/base-13-034fc1e196c0cb7dd6d1bce2d6f3d4e6fec27146709257198de1be6719a73f9d.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '7']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [
          ['258', '2 - 短袖'],
          ['259', '2 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-I',
      rank: 9,
      gender: '女',
      images: [
        'assets/uniforms/base-14-d42db63e786e0f0053c347f30d5fec027a396f1c0ef4be0463077a866b49a6a8.webp',
        'assets/uniforms/base-15-57196875e671d71fd1b80a56f3f6190420ff940bfe8692db6d23c15d491f8ff3.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '7']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [
          ['286', '2 - 短袖'],
          ['287', '3 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-J',
      rank: 8,
      gender: '男',
      images: [
        'assets/uniforms/base-16-ec9e6ac28b6beafef098139b0a8437e6aea2b49680ecee6931245882f4b4e5bf.webp',
        'assets/uniforms/base-17-b801f46ad2f60c0dbc99cfb5fe38cf5d0799ba44f0a04576652c1474a9252101.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '7']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [
          ['258', '4 - 短袖'],
          ['259', '4 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-1-K',
      rank: 8,
      gender: '女',
      images: [
        'assets/uniforms/base-18-b61af26170af7c26a184422170daad30feccddf0b94d004443f1d54ea10d9a33.webp',
        'assets/uniforms/base-19-56e746f656aaf4a50532634f1ffd34a94196ba229efecf229aee0b190e4b2caf.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '7']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [
          ['286', '4 - 短袖'],
          ['287', '5 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-22-B',
      rank: 13,
      gender: '男',
      images: [
        'assets/uniforms/base-20-18a325145149356711fa5d05b13418788e0eb4cee31520b828b1ac74cbcbe989.webp',
        'assets/uniforms/base-21-bfc177952c6afdb0b857738f6bf9b424e4b812df82fc0055cb4037802ac3f3a5.webp',
      ],
      items: [
        [['331', '0']],
        [],
        [['698', '0']],
        [['231', '1']],
        [],
        [],
        [['1', '0']],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-22-C',
      rank: 13,
      gender: '女',
      images: [
        'assets/uniforms/base-22-a8d9f53b3dff3a20622ccc1e94eebc709ab13d1cb4ca287620d35eba6ba333d6.webp',
        'assets/uniforms/base-23-c96c4385a93c282dce876b1e0ffda9388270a9645d5955a422a9b5925694a19f.webp',
      ],
      items: [
        [['278', '0']],
        [],
        [['735', '0']],
        [['345', '1']],
        [],
        [],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-22-D',
      rank: 14,
      gender: '男',
      images: [
        'assets/uniforms/base-24-577484503868b622295d40c03cfebed2182d7daa7f46da595ad01c954fd61b9c.webp',
        'assets/uniforms/base-25-f7ae9836d130a3a43178b0f1cf6f97958645e26dfb953c5468acd49a76acf495.webp',
      ],
      items: [
        [['331', '0']],
        [],
        [['699', '1']],
        [['231', '1']],
        [],
        [],
        [['1', '0']],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-22-E',
      rank: 14,
      gender: '女',
      images: [
        'assets/uniforms/base-26-5568365ad1bb1d660a553d23942ba78d5c199b0a9b83228af5010f135036ccb3.webp',
        'assets/uniforms/base-27-bacf85b89b91e68091ce27b2e969612c2784993bfad5a1730e6384ff342dcb83.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [['736', '1']],
        [['345', '1']],
        [],
        [],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-B',
      rank: 7,
      gender: '男',
      images: [
        'assets/uniforms/base-28-25c84fa26fad07c003f2f55a9d9c44b9aad6aac80720a8a1ba6a3bdc0633f9ce.webp',
        'assets/uniforms/base-29-48750642ad54ae4d616df7c650320f736d0510f8b0c32c553f1badb835e9428f.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '4']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [
          ['258', '5 - 短袖'],
          ['259', '5 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-C',
      rank: 7,
      gender: '女',
      images: [
        'assets/uniforms/base-30-e30446523b7d2f9b707cbaa5f7df4caf25d9b63000e6233287bb002d15d99a1c.webp',
        'assets/uniforms/base-31-dda129bc27222fa45cc9f92a292a57a512b299f114bc7a531429c51a43cf04a2.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '4']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [
          ['286', '5 - 短袖'],
          ['287', '6 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-D',
      rank: 6,
      gender: '男',
      images: [
        'assets/uniforms/base-32-4ea50c16e8c52b6472e4f0d7c65f74b5e8108b7ac8faafa2b251bee8eef3785a.webp',
        'assets/uniforms/base-33-918b8c04d717f03e7d02bd90602887e143b607e17b739ba66b8a350e1e25e360.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '0 - 短袖'],
          ['697', '0 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '4']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [
          ['258', '6 - 短袖'],
          ['259', '6 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-E',
      rank: 6,
      gender: '女',
      images: [
        'assets/uniforms/base-34-768f639c2f373d092885b85d7051f12afe168bc75cac08062a8edf4de4364dd4.webp',
        'assets/uniforms/base-35-231f512b215040cf1466e920e3df98ca5b937ac3a8eaa986eb38cdb70ddacfcd.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '4']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [
          ['286', '6 - 短袖'],
          ['287', '0 - 長袖'],
        ],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-F',
      rank: 15,
      gender: '男',
      images: [
        'assets/uniforms/base-36-6b5af84a4c192108be9ba74c73dda3194fe50f907d694ece4bc0c63d4aa51919.webp',
        'assets/uniforms/base-37-966ef25c73449aee4664b1cf0693a3d80a42321ed1c8247b55f7175b8701b2a1.webp',
      ],
      items: [
        [],
        [
          ['205', '0'],
          ['206', '0'],
          ['276', '0'],
          ['277', '0'],
          ['278', '0'],
        ],
        [
          ['348', '0'],
          ['349', '0'],
        ],
        [['15', '0']],
        [
          ['108', '0'],
          ['109', '0'],
        ],
        [],
        [['1', '0']],
        [['296', '0']],
        [['10', '0']],
        [['262', '0']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-G',
      rank: 15,
      gender: '女',
      images: [
        'assets/uniforms/base-38-b52bf53bd8272b0e82bd9be2b4dab27ce21765969e25602d3a7eb4437ac43e1f.webp',
        'assets/uniforms/base-39-e762d35368c3d66839e670e1e4a14067fbd93f2955552fa4c06fae65d000f84e.webp',
      ],
      items: [
        [],
        [
          ['232', '0'],
          ['233', '0'],
          ['238', '0'],
          ['239', '0'],
        ],
        [['366', '0']],
        [['14', '0']],
        [
          ['92', '0'],
          ['93', '0'],
        ],
        [],
        [['1', '0']],
        [['102', '0']],
        [['3', '0']],
        [['290', '0']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-H',
      rank: 5,
      gender: '男',
      images: [
        'assets/uniforms/base-40-ef8f228c1660577a49a30d827b509c24034a3e59bdc4e39fb087140f4074ca1f.webp',
        'assets/uniforms/base-41-0641e428cbaae43bbb3e4dd6f6cb26b3068583a2636acc022049d811b42d478c.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '2 - 短袖'],
          ['697', '2 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '8']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '0']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-I',
      rank: 5,
      gender: '女',
      images: [
        'assets/uniforms/base-42-b6f8c00a8a06f9b5c359c79f5ccc78f05264491673670b387dbe50e6ae4b75f3.webp',
        'assets/uniforms/base-43-a743364ba3cd65a32eda7684f8a479807055abcd439417986c06282553da98d2.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '2 - 短袖'],
          ['734', '2 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '8']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '0']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-J',
      rank: 4,
      gender: '男',
      images: [
        'assets/uniforms/base-44-7dbe2c3775458f21c00a3ae02d6ac9a7ed13a347a7a9b49973067f58fa0f5361.webp',
        'assets/uniforms/base-45-ac03ff7d87a882935950aaf4d7c89da3d74f8284ab8a6fce3d1223e751b43568.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '2 - 短袖'],
          ['697', '2 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '6']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '1']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-43-K',
      rank: 4,
      gender: '女',
      images: [
        'assets/uniforms/base-46-3db01507e4290d5817d0bfd559bb9b11fedc6a667272bb64df8523425491f6e8.webp',
        'assets/uniforms/base-47-3dd1c9a0b56a480893c0aac0c69744fc480d37733144e5a2cd3077191fc9cfdf.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '2 - 短袖'],
          ['734', '2 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '6']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '1']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-B',
      rank: 3,
      gender: '男',
      images: [
        'assets/uniforms/base-48-fa6b90364f3ecab13b9d333821c27296253536c49d919b1c76b1c1b27eb38d11.webp',
        'assets/uniforms/base-49-52dc5d1079a50ce83fdc55aa39e1778c1230b8fa554ab96ba45db8b1d44c8b2c.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '3 - 短袖'],
          ['697', '3 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '0']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '2']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-C',
      rank: 3,
      gender: '女',
      images: [
        'assets/uniforms/base-50-a0ebe9e614309dc43dc45880fa3abe03612f88ad9bdd9c5241c880a3c3e152ba.webp',
        'assets/uniforms/base-51-8d5c18464addffd717099875ccafbc767e0e75eb75c5bce86d82e131bf835676.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '3 - 短袖'],
          ['734', '3 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '0']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '2']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-D',
      rank: 2,
      gender: '男',
      images: [
        'assets/uniforms/base-52-5a66bb9a976514f698831e1d910a041d407867b4a9394602b893b14f9df193b5.webp',
        'assets/uniforms/base-53-5aec46ccc3d0d48527b521c2c659fcaeab04530a57b44d103c968456b59518a2.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '3 - 短袖'],
          ['697', '3 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '3']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '3']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-E',
      rank: 2,
      gender: '女',
      images: [
        'assets/uniforms/base-54-0a8292ea6903da523fe6016a4009fa54c970976ec0d7b1fe0cab3fde33e04c03.webp',
        'assets/uniforms/base-55-819437daa6bd853c807a01dddd74da1323901f36d8b45f06770899233fa6dbf7.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '3 - 短袖'],
          ['734', '3 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '0']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '3']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-F',
      rank: 1,
      gender: '男',
      images: [
        'assets/uniforms/base-56-3f378ba3610e712076191ce5e31807d70821d3a2904f0e837dc9a0fd8b63d17d.webp',
        'assets/uniforms/base-57-2c6ab9f7113aff1c2a1e6eabd6079f35e1abb87ee377377eec0273ac1ae22120.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '3 - 短袖'],
          ['697', '3 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '5']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '4']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-G',
      rank: 1,
      gender: '女',
      images: [
        'assets/uniforms/base-58-53ec533c0f43dd8e84c108be73ed175dda50001a0fdf7077acea4060f41b385b.webp',
        'assets/uniforms/base-59-7648b252daec68fe460c325309c57f6c2622d780ba8c48cd9e2a73b164934a92.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '3 - 短袖'],
          ['734', '3 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '5']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '4']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-H',
      rank: 0,
      gender: '男',
      images: [
        'assets/uniforms/base-60-580943ac99577ccea20e52f36342dc6c0f5b7957b0ddcade3948d18ef260115e.webp',
        'assets/uniforms/base-61-41d92116585b8a61400f8579ce04222122bf2ed5b07d8baf10ef31e8adf91543.webp',
      ],
      items: [
        [['331', '1']],
        [],
        [
          ['696', '3 - 短袖'],
          ['697', '3 - 長袖'],
        ],
        [['237', '3']],
        [],
        [['148', '2']],
        [
          ['11', '0 - 短袖'],
          ['6', '0 - 長袖'],
        ],
        [
          ['296', '0'],
          ['299', '0'],
        ],
        [['10', '0']],
        [['260', '5']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
    {
      id: 'xlsx-uniform-64-I',
      rank: 0,
      gender: '女',
      images: [
        'assets/uniforms/base-62-8f8047f7f4cd083a0800cb892ac736861d4c7d4108496e8a98e57abf7aae1d40.webp',
        'assets/uniforms/base-63-8a3cd8e5559dabfc56fcf2b3b0fc324b5521bbf8a65775d2cc5988f109ddecde.webp',
      ],
      items: [
        [['278', '1']],
        [],
        [
          ['733', '0 - 短袖'],
          ['734', '0 - 長袖'],
        ],
        [['346', '2']],
        [],
        [['132', '2']],
        [['9', '0']],
        [['306', '0']],
        [['29', '0']],
        [['288', '5']],
        [],
        [],
        [],
        [],
        [],
      ],
    },
  ];

  const EQUIPMENT_CATALOG = [
    {
      id: 'catalog-item-01',
      name: '伸縮警棍',
      image:
        'assets/equipment/item-00-830331abcf3a64ba0d7954ac8ad92251740008315024058e3d790533e2ada66e.webp',
    },
    {
      id: 'catalog-item-02',
      name: '左輪.38',
      image:
        'assets/equipment/item-01-1c9e3ce1bcc5544bd28572b70f85c52c6b59f1195d426fd3fa7ea90c91a9a341.webp',
    },
    {
      id: 'catalog-item-03',
      name: 'MP5-SD FM',
      image:
        'assets/equipment/item-02-27ee3e5684ffbfff9da9755610e431f2c806b854cd74976517775af505ff48f7.webp',
    },
    {
      id: 'catalog-item-04',
      name: 'M4',
      image:
        'assets/equipment/item-03-5f6a8406477b51a7a67eceb5691e3dcb1c5b06bc7e1710747ab3b22a560d7c66.webp',
    },
    {
      id: 'catalog-item-05',
      name: '布袋彈槍',
      image:
        'assets/equipment/item-04-b1a9167433ec1b71e3f2e136b3ed913c08935c8f8850479f42dc2f74c4941cf3.webp',
    },
    {
      id: 'catalog-item-06',
      name: '警用.45 ACP彈',
      image:
        'assets/equipment/item-05-7554b239276b1183f263d0314eca096ac01138284074abc19a301dcb338b4d57.webp',
    },
    {
      id: 'catalog-item-07',
      name: '警用9mm彈',
      image:
        'assets/equipment/item-06-776702bd5c2c0008438ef50b391e8f1ccc438f777e52099d1e20cef7aefdf789.webp',
    },
    {
      id: 'catalog-item-08',
      name: '警用5.56mm子彈',
      image:
        'assets/equipment/item-07-1aadf68699e4289a45fbdeb1df820ab807ac7bdd131f821e577a3b0e81c1cdca.webp',
    },
    {
      id: 'catalog-item-09',
      name: '布袋彈',
      image:
        'assets/equipment/item-08-2a5f6e102068d92af2bb437b925035ca9c90d9212e3210c0a182a4e80d820074.webp',
    },
    {
      id: 'catalog-item-10',
      name: '輕型防彈衣',
      image:
        'assets/equipment/item-09-9b031ad549b2660742ab8200298b165b733e2db931079f96445d4b2e0c084305.webp',
    },
    {
      id: 'catalog-item-11',
      name: '重型防彈衣',
      image:
        'assets/equipment/item-10-5b3abb31b8e8209db4e56b10b7a65d22d8e05857cd95c52db7f22b12dd8dda19.webp',
    },
    {
      id: 'catalog-item-12',
      name: '無線電',
      image:
        'assets/equipment/item-11-fe17e1ed4f965a239b7d66c940a9ceac97995bc71ff3505cb3e53de2bdf60990.webp',
    },
    {
      id: 'catalog-item-13',
      name: '手電筒',
      image:
        'assets/equipment/item-12-f59ab945246666bce352679eb23b6c9d8887ffe8c968727df91035e2b3f29a93.webp',
    },
    {
      id: 'catalog-item-14',
      name: '尖刺帶',
      image:
        'assets/equipment/item-13-0fced460f299629800fb0c0865d3fba2fbfa95360ade8dbdea72bae74dca35df.webp',
    },
    {
      id: 'catalog-item-15',
      name: '筆記本',
      image:
        'assets/equipment/item-14-a5b045411afe5d15b679813ca8f5423234a9cbb2840ab157e781e84a00d0ba63.webp',
    },
    {
      id: 'catalog-item-16',
      name: '潛水裝備',
      image:
        'assets/equipment/item-15-1f72e74d43aa0daa4f004f24de3bf55a90f1221c543bbce43a4979802e2c3c24.webp',
    },
    {
      id: 'catalog-item-17',
      name: '備用氧氣瓶',
      image:
        'assets/equipment/item-16-43b06e2b600d189c0d5d6b97cd71413dccce09715da6781e762f425aaf72f996.webp',
    },
    {
      id: 'catalog-item-18',
      name: '擴音器',
      image:
        'assets/equipment/item-17-40902dedbf79362b64b376bb58d1e0cf560bb3e43c779dccf1cf52f81ba4b50d.webp',
    },
  ];

  const VEHICLE_CATALOG = [
    {
      grade: 'D',
      name: 'SC3',
      image:
        'assets/vehicles/vehicle-00-4ec8ae4b6791274ed182bc4571926b3a2511a2fe6bd7c76699ac9f9d3d24f2be.webp',
    },
    {
      grade: 'C',
      name: 'Old3c',
      image:
        'assets/vehicles/vehicle-01-a45212ea7f3980722990f99ff0a28dcbc605bb5622f239e3990b44e5b2f0fc48.webp',
    },
    {
      grade: 'C',
      name: 'DP1',
      image:
        'assets/vehicles/vehicle-02-1848c1dd7a1767f57e162efbb2b1099752b149a09db4b635f5bb9c0c4dd0998b.webp',
    },
    {
      grade: 'C',
      name: 'SC1',
      image:
        'assets/vehicles/vehicle-03-836621f4214e3a88fe095dd7eab9c52dd6c654f7b9dce88e654cc600038478f7.webp',
    },
    {
      grade: 'C',
      name: 'Old2b',
      image:
        'assets/vehicles/vehicle-04-fac6631b4b3c4a18c2bda5e5904b782f407b00203191e56063da6532b4464312.webp',
    },
    {
      grade: 'C',
      name: 'old3',
      image:
        'assets/vehicles/vehicle-05-7f7903ff11574a3ef795f4611b4d7161af4aa3d98fc49db33e195e6d00142a32.webp',
    },
    {
      grade: 'B',
      name: 'DP2',
      image:
        'assets/vehicles/vehicle-06-94ec594da100d621d11ccd9310aedc1c22c83aea0253def19e10185d026850bb.webp',
    },
    {
      grade: 'B',
      name: 'Old7',
      image:
        'assets/vehicles/vehicle-07-8df46ffc9e01740a16742e799db8c76f8b525798c89bff8ca66e95680f3cf6d4.webp',
    },
    {
      grade: 'B',
      name: 'Old5c',
      image:
        'assets/vehicles/vehicle-08-bf842ab3d01770fb5cbc97374d20417be9a9bbcd23d644fab23b78e2fa344451.webp',
    },
    {
      grade: 'A',
      name: 'Sheriff 2C',
      image:
        'assets/vehicles/vehicle-09-dd296ef06b3df2599f5c1d0a3e4f2447311e5594b3ea7b40a4f258e24dff03d9.webp',
    },
    {
      grade: 'A',
      name: 'Sheriff3b',
      image:
        'assets/vehicles/vehicle-10-6582632f2f3a158e889cd9a6e47f4254d5fd66f968dde58d8c7e05e75aff676a.webp',
    },
    {
      grade: 'A',
      name: 'RH1',
      image:
        'assets/vehicles/vehicle-11-d3d80e609c3549a23dd3630d0c16998290da7434152e019d516456aa2d54cadf.webp',
    },
    {
      grade: 'A',
      name: 'DV1',
      image:
        'assets/vehicles/vehicle-12-7205587522fb3d4735fa455576026912c37bc25ab8fd5b759d940e697535caeb.webp',
    },
    {
      grade: 'A',
      name: 'old4',
      image:
        'assets/vehicles/vehicle-13-19023ecbc42f4e219382ae00de4c0f4c23483b782c9ac2b95c1074c6b9ef9052.webp',
    },
    {
      grade: 'A',
      name: 'Futo Police',
      image:
        'assets/vehicles/vehicle-14-4bd7ce7a651c37ba5a2e3baa69852e8df1a9a6668e690bae0e2780ed97ab9153.webp',
    },
  ];

  const DOCUMENT_SEED = [
    {
      id: 'doc-sop',
      title: '《TimeCity 警察局-標準執行程序》（SOP）',
      url: 'https://docs.google.com/document/d/1MtJG0ahxzHEL8xGEBE3wKS1EkX0bb_YnsMY7R0sBxHY/edit?tab=t.0',
      description:
        '下列為本局之正式《標準執行程序》（SOP），請各位警員務必細閱並熟讀全部內容。\n\n所有警員將被視為已知悉並同意遵守本指引內容。如經發現有未細閱、不了解或不遵守相關規定者，將視情節予以內部處分，並直接影響調配、晉升及考核評分。\n\n另外，因本標準執行程序僅供內部人員查閱，為限制查閱人員及確保文件安全性，本標準執行程序已設為受限模式，所有新入職警員需主動提出存取申請方可閱覽。\n[重點]（請要求檢視者權限，並在訊息輸入戲內名字）[/重點]',
    },
    {
      id: 'doc-training',
      title: 'Time City 警察局 - 培訓指南',
      url: 'https://docs.google.com/presentation/d/1jOXuQZEvGNeKwdouedRKoi4d7d-CczqPGnmt-iFzv_0/edit?slide=id.p#slide=id.p',
      description:
        '上述為TimeCity警察學院培訓指南，本指南為警察學院課程之核心資源，涵蓋執法理論、執法流程及警員守則，旨在協助新入職警員建立一定基礎，所有學員請於課堂開始前利用空餘時間預先閱讀相關章節，以便熟悉課程內容，在課堂後的空餘時間亦建議可翻閱本指南，鞏固所學，確保能夠順利通過見習期並在日後執法中正確應用。\n另外，因本指南僅供內部人員查閱，為限制查閱人員及確保文件安全性，本指南已設為受限模式，所有新入職警員需主動提出存取申請方可閱覽。\n[重點]（請要求檢視者權限，並在訊息輸入戲內名字）[/重點]',
    },
    {
      id: 'doc-landmarks',
      title: 'TCPD 城市地標簡略介紹',
      url: 'https://www.canva.com/design/DAHcNUntCRw/i51Xqw9lFAQL5zZWhCet3Q/edit',
      description:
        '因為郵遞區號不太方便看，這份文件是給各位地標報位的參考，不是全部都有，但大部分地標目前都有放上去\n\n15 頁之後是地標現場建築長相，可以大略參考一下，還有一些地標圖片後續可能會在更新上去\n\n上面的地標名主要是以台服的命名，因為我不太知道香港這邊的地標都怎麼稱呼，有一些地標名稱有做在地化名稱更動\n\n如果可以的話只希望警員們報「黑人區」這個地區的時候可以改成「街區」，不是強制的，但求求了\n[重點]（其他地標名稱大家可以參考即可，但最後一頁的高速公路路名希望警局統一稱呼，不論是廣東話還是普通話）[/重點]',
    },
    {
      id: 'doc-fine',
      title: '罰金計算器 (離線版)',
      url: 'attachment:TC2.html',
      description:
        '協助各位核算歹徒罰金用途，如有任何問題請立即告知，點擊上方標題即可在新頁籤開啟（無需下載，結算資料僅保留在當前頁籤）  應該不太用教學，看一看應該很容易就會使用了，相信各位都是聰明的孩子  這比較好用！感謝 **裘笙233** 無私提供',
    },
  ];

  const FINE_ATTACHMENT =
    'PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iemgtSGFudCI+PG1ldGEgY2hhcnNldD0idXRmLTgiPjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj48dGl0bGU+6K2m5YuZIE1EVCDmoYjku7bntZDnrpc8L3RpdGxlPjxzdHlsZT4KKntib3gtc2l6aW5nOmJvcmRlci1ib3h9Ym9keXttYXJnaW46MDtiYWNrZ3JvdW5kOiMwYjEyMjA7Y29sb3I6I2U1ZWRmODtmb250OjE1cHggc3lzdGVtLXVpLHNhbnMtc2VyaWZ9aGVhZGVye3BhZGRpbmc6MjJweCAyNnB4O2JvcmRlci1ib3R0b206MXB4IHNvbGlkICMyOTM3NGI7YmFja2dyb3VuZDojMTExZDMwfWgxe21hcmdpbjowO2ZvbnQtc2l6ZToyNHB4fXNtYWxse2NvbG9yOiM5NGE4YzN9bWFpbntkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjE3MHB4IG1pbm1heCgzMDBweCwxZnIpIG1pbm1heCgzMDBweCwzODBweCk7Z2FwOjE2cHg7cGFkZGluZzoxOHB4fXNlY3Rpb24sbmF2LGFzaWRle2JhY2tncm91bmQ6IzExMWQzMDtib3JkZXI6MXB4IHNvbGlkICMyOTM3NGI7Ym9yZGVyLXJhZGl1czoxMnB4O3BhZGRpbmc6MTZweDttaW4td2lkdGg6MH1idXR0b24saW5wdXQsdGV4dGFyZWF7Zm9udDppbmhlcml0O2JvcmRlcjoxcHggc29saWQgIzM0NDc2Mztib3JkZXItcmFkaXVzOjdweDtwYWRkaW5nOjlweDtiYWNrZ3JvdW5kOiMxODI4M2U7Y29sb3I6aW5oZXJpdH1idXR0b257Y3Vyc29yOnBvaW50ZXJ9YnV0dG9uOmhvdmVyLGJ1dHRvbi5hY3RpdmV7YmFja2dyb3VuZDojMjQ1YTkxO2JvcmRlci1jb2xvcjojNjVhYWZmfW5hdiBidXR0b257ZGlzcGxheTpibG9jazt3aWR0aDoxMDAlO3RleHQtYWxpZ246bGVmdDttYXJnaW4tYm90dG9tOjdweH1pbnB1dCx0ZXh0YXJlYXt3aWR0aDoxMDAlO21hcmdpbjo2cHggMCAxMnB4fWgye2ZvbnQtc2l6ZToxN3B4O21hcmdpbjowIDAgMTRweH0uZW50cnl7ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6MTBweDtib3JkZXItYm90dG9tOjFweCBzb2xpZCAjMjkzNzRiO3BhZGRpbmc6MTJweCAwfS5lbnRyeT5kaXZ7ZmxleDoxfS5jb2Rle2NvbG9yOiM4MGJhZmY7Zm9udC13ZWlnaHQ6Ym9sZH0ubXV0ZWR7Y29sb3I6IzlmYjFjOTtmb250LXNpemU6MTNweH0udG90YWx7Zm9udC1zaXplOjMwcHg7Y29sb3I6Izc4ZGNiMDtmb250LXdlaWdodDpib2xkfS5hY3Rpb25ze2Rpc3BsYXk6ZmxleDtnYXA6OHB4O2ZsZXgtd3JhcDp3cmFwfS5xdHl7ZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OHB4O21hcmdpbi10b3A6OHB4fS5xdHkgYnV0dG9ue3BhZGRpbmc6NHB4IDEwcHh9LnN1bW1hcnl7Ym9yZGVyLXRvcDoxcHggc29saWQgIzM0NDc2MzttYXJnaW4tdG9wOjE1cHg7cGFkZGluZy10b3A6MTVweH0jbGlzdHttYXgtaGVpZ2h0Ojcydmg7b3ZlcmZsb3c6YXV0b30jY2hvc2Vue21heC1oZWlnaHQ6NDV2aDtvdmVyZmxvdzphdXRvfUBtZWRpYShtYXgtd2lkdGg6OTAwcHgpe21haW57Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmcn1uYXZ7ZGlzcGxheTpmbGV4O2ZsZXgtd3JhcDp3cmFwO2dhcDo2cHh9bmF2IGJ1dHRvbnt3aWR0aDphdXRvO21hcmdpbjowfSNsaXN0e21heC1oZWlnaHQ6NTB2aH0jY2hvc2Vue21heC1oZWlnaHQ6bm9uZX19YnV0dG9uOmRpc2FibGVke29wYWNpdHk6LjQ1O2N1cnNvcjpub3QtYWxsb3dlZH0ucmVzdWx0e2Rpc3BsYXk6Z3JpZDtncmlkLXRlbXBsYXRlLWNvbHVtbnM6MWZyIDFmcjtnYXA6MTJweH0uZGlzY291bnR7bWFyZ2luOjE1cHggMDtwYWRkaW5nOjEycHg7Ym9yZGVyOjFweCBzb2xpZCAjMzQ0NzYzO2JvcmRlci1yYWRpdXM6OHB4fS5kaXNjb3VudCBpbnB1dHttYXJnaW46NXB4IDAgMTBweH0uZmluYWx7YmFja2dyb3VuZDojMTQyZjM1O3BhZGRpbmc6MTJweDtib3JkZXItcmFkaXVzOjhweDttYXJnaW46MTJweCAwfS5maW5hbCAudG90YWx7Zm9udC1zaXplOjI2cHh9PC9zdHlsZT48aGVhZGVyPjxzbWFsbD5QT0xJQ0UgREVQQVJUTUVOVCAvIE1PQklMRSBEQVRBIFRFUk1JTkFMPC9zbWFsbD48aDE+6K2m5YuZ5qGI5Lu257WQ566X57O757WxPC9oMT48c21hbGw+6Zui57ea54mIIMK3IOe9sOWJh+izh+aWmeW6qzwvc21hbGw+PC9oZWFkZXI+PG1haW4+PG5hdiBpZD0ibmF2Ij48L25hdj48c2VjdGlvbj48aDI+572w5YmH6LOH5paZ5bqrIDxzbWFsbCBpZD0iY291bnQiPjwvc21hbGw+PC9oMj48aW5wdXQgaWQ9InNlYXJjaCIgcGxhY2Vob2xkZXI9IuaQnOWwi+e9sOWJh+e3qOiZn+aIluWQjeeosSI+PGRpdiBpZD0ibGlzdCI+PC9kaXY+PC9zZWN0aW9uPjxhc2lkZT48aDI+55W25YmN5qGI5Lu2IDxzbWFsbCBpZD0ic2xvdHMiPjAgLyAzPC9zbWFsbD48L2gyPjxsYWJlbD7moYjku7blsI3osaE8L2xhYmVsPjxpbnB1dCBpZD0icGVyc29uIiBwbGFjZWhvbGRlcj0i5aeT5ZCN77yP6Lqr5YiG57eo6JmfIj48bGFiZWw+5qGI5Lu25YKZ6Ki7PC9sYWJlbD48dGV4dGFyZWEgaWQ9Im5vdGUiIHBsYWNlaG9sZGVyPSLpgbjloasiPjwvdGV4dGFyZWE+PGRpdiBpZD0iY2hvc2VuIj48L2Rpdj48ZGl2IGNsYXNzPSJzdW1tYXJ5Ij48c21hbGw+57i9572w5qy+PC9zbWFsbD48ZGl2IGNsYXNzPSJ0b3RhbCIgaWQ9Im1vbmV5Ij4kMDwvZGl2PjxzbWFsbD7nuL3liJHmnJ88L3NtYWxsPjxkaXYgY2xhc3M9InRvdGFsIiBpZD0ibW9udGhzIj4wIOWAi+aciDwvZGl2PjxkaXYgY2xhc3M9ImRpc2NvdW50Ij48aDI+6Ieq55Sx6KOB6YeP5oqY5oq1PC9oMj48bGFiZWwgZm9yPSJkZiI+572w6YeR5oqY5oq1ICglKTwvbGFiZWw+PGlucHV0IGlkPSJkZiIgdHlwZT0ibnVtYmVyIiBtaW49IjAiIG1heD0iNTAiIHN0ZXA9IjEiIHZhbHVlPSIwIj48bGFiZWwgZm9yPSJkbSI+5YiR5pyf5oqY5oq1ICglKTwvbGFiZWw+PGlucHV0IGlkPSJkbSIgdHlwZT0ibnVtYmVyIiBtaW49IjAiIG1heD0iNTAiIHN0ZXA9IjEiIHZhbHVlPSIwIj48c21hbGwgaWQ9InJlbWFpbmluZyI+5ZCI6KiIIDAlIC8gNTAlPC9zbWFsbD48ZGl2IGNsYXNzPSJtdXRlZCIgaWQ9ImRlZHVjdCI+PC9kaXY+PC9kaXY+PGRpdiBjbGFzcz0iZmluYWwiPjxoMj7mnIDntYLliKTmsbo8L2gyPjxkaXYgY2xhc3M9InJlc3VsdCI+PGRpdj48c21hbGw+5oqY5oq15b6M572w5qy+PC9zbWFsbD48ZGl2IGNsYXNzPSJ0b3RhbCIgaWQ9ImZpbmFsRiI+JDA8L2Rpdj48L2Rpdj48ZGl2PjxzbWFsbD7mipjmirXlvozliJHmnJ88L3NtYWxsPjxkaXYgY2xhc3M9InRvdGFsIiBpZD0iZmluYWxNIj4wIOWAi+aciDwvZGl2PjwvZGl2PjwvZGl2PjwvZGl2PjxkaXYgY2xhc3M9ImFjdGlvbnMiPjxidXR0b24gaWQ9ImNvcHkiPuikh+ijvee1kOeul+e1kOaenDwvYnV0dG9uPjxidXR0b24gaWQ9InJlc2V0Ij7muIXnqbrmoYjku7Y8L2J1dHRvbj48L2Rpdj48cCBjbGFzcz0ibXV0ZWQiIGlkPSJzdGF0dXMiIHJvbGU9InN0YXR1cyI+PC9wPjxzbWFsbD7mnIDlpJrkuInmop3nvbDliYfvvJvlhanpoIXmipjmirXlkIjoqIjmnIDlpJogNTAl44CC5oqY5oq15b6M5Zub5o2o5LqU5YWl6Iez5pW05pW444CCPC9zbWFsbD48L2Rpdj48L2FzaWRlPjwvbWFpbj48c2NyaXB0Pgpjb25zdCByYXc9YEExfOacquiDveWHuuekuuacieaViOi6q+WIhuitieaYjuaWh+S7tnw1MDB8MApBMnzkuoLmi4vlnoPlnL58MzAwfDAKQTN86Z2e5rOV6LOt5Y2afDE1MDB8MTAKQjF86LaF6YCf6aeV6aebfDI1MHwwCkIyfOS4jemBteWuiOS6pOmAmuimj+WJh3wyNTB8MApCM3zkuI3pgbXlrojkuqTpgJrmqJnoqozmiJbot6/pnaLmqJnoqJh8MjUwfDAKQjR85Zyo6Z2e5q2j5byP6Lev5q616KGM6aebfDI1MHwwCkI1fOmnlemnm+aZguacquiDveWHuuekuuacieaViOmnlemnm+Wft+eFp3wyNTB8MApCNnznhKHniYzpp5Xpp5t8MzUwfDAKQjd86aeV6aeb5pyq542y55m854mM54Wn55qE6LuK6LybfDM1MHwwCkI4fOS4jeWwj+W/g+mnlemnm3w0NTB8MApCOXzljbHpmqrpp5Xpp5t8NjUwfDAKQjEwfOmBleS+i+aziui7inwyNTB8MApCMTF86IKH5LqL6YCD6YC4fDY1MHwxMApCMTJ86Z2e5rOV5pS56KOdfDY1MHwwCkIxM3zpnZ7ms5Xos73ou4p8NzUwfDEwCkMxfOWFrOecvuWcsOaWueihjOeCuuS4jeaqonw2MDB8MTAKQzJ85pO+5LqC5YWs55y+56ep5bqPfDgwMHwxMApDM3zpnZ7ms5Xpm4bntZB8ODAwfDEwCkM0fOmdnuazleWFpeS+tee9qnwxMDAwfDEwCkM1fOmdnuazlemXluWFpee9qnwxNTAwfDEwCkM2fOegtOWjnuWFrOeJqXwxMDAwfDEwCkM3fOWFrOWFseWcsOaWueaJk+mspXwyMDAwfDIwCkM4fOiZm+WBh+WkseWvpuWgseWwjnw4MDB8MTUKQzl86Z2e5rOV6YeA6YCg5Y+K6LKp6LOj6YWS57K+6aOy5ZOB572qfDE1MDB8MjAKQzEwfOmBleWPjeWFqOmdouemgemFkuS7pCAo6Z2e5rOV5oyB5pyJ5Y+K6aOy55SoKXw1MDB8MTAKRDF86ai35pO+fDgwMHwxMApEMnzoqrnorJd8MTAwMHwxMApEM3zmgZDlmod8MTIwMHwxNQpENHznjKXopLvkvrXniq98MTUwMHwxNQpENXzoqZDmrLrnvap8MTAwMHwxMApENnznm5znq4rnvap8MTUwMHwxMApEN3zmkLbliqvnvap8MTgwMHwxNQpEOHzliJHkuovmr4Dlo558MTAwMHwxMApEOXzlgrflrrPku5bkurrouqvpq5Tnvap8MTAwMHwxNQpEMTB86Kqk5q66fDUwMDB8MjAKRDExfOS4suisgOaIluWUhuS9v+isgOauunw0MDAwfDIwCkQxMnzkvIHlnJborIDmrrp8MzUwMHwyMApEMTN86KyA5q66fDEwMDAwfDMwCkQxNHzntoHmnrbnvap8MjAwMHwxNQpEMTV85aao56SZ5Y+45rOV5YWs5q2jfDgwMHwxMApEMTZ85YyF5bqH5oiW5Y2U5Yqp572q54qvfDkwMHwxMApEMTd86YCy5YWl6Z2e5rOV5Y2A5Z+ffDgwMHwxMApEMTh86YCD542E572qfDEyMDB8MjAKRDE5fOWBvemAoOaWh+abuHwxMDAwfDEwCkQyMHzkvb/nlKjomZvlgYfmlofmm7h8MTAwMHwxMApEMjF86LOE6LOC6LKq5rGh572qfDEwMDB8MjAKRDIyfOWFrOiBt+S6uuWToeihjOeCuuWkseeVtue9qnw1MDAwfDIwCkQyMmJ85YWs6IG35Lq65ZOh6KGM54K65Zq06YeN5aSx55W2572qfDEwMDAwfDMwCkUxfOaKl+aLkuaIlumYu+ekmeWFrOiBt+S6uuWToeWft+ihjOiBt+WLmXw5MDB8MTAKRTJ85YGH5YaS5YWs6IG35Lq65ZOhfDEyMDB8MjAKRTN85L6u6L6x5YWs6IG35Lq65ZOhfDgwMHwxMApFNHzmjJHph4Hlhazogbfkurrlk6F8ODAwfDEwCkU1fOWCt+Wus+WFrOiBt+S6uuWToXwxNTAwfDIwCkU2fOe2geaetuWFrOiBt+S6uuWToXwyMDAwfDIwCkU3fOaPkOS+m+iZm+WBh+izh+aWmeiqpOWwjuitpuWLmeS6uuWToXw4MDB8MTAKRTh85r+r55So57eK5oCl5pyN5YuZfDgwMHw1CkYxfOaMgeaciemdnuazleeJqeWTgXw2MDB8MTAKRjJ8566h5pyJ5Y2x6Zqq6Jel54mpfDgwMHwxMApGM3zosqnpgYvljbHpmqrol6Xnianlj4rmr5Llk4F8ODAwfDEwCkY0fOijveavknw4MDB8MTAKRjV85oyB5pyJ5bCR6YeP6buR6YyifDgwMHwxMApGNnzmjIHmnInlpKfph4/pu5HpjKJ8MjAwMHwxNQpHMXzoh6rnqLHluavmtL7miJDlk6F8ODAwfDEwCkcyfOeFveaDkeS7luS6uuaIkOeCuuW5q+a0vuaIkOWToXw4MDB8MTAKSDF86Z2e5rOV566h5pyJ5pS75pOK5oCn5q2m5ZmofDYwMHwxMApIMnzpnZ7ms5XnrqHmnInmp43morDlj4rlvYjol6V8ODAwfDEwCkgzfOmdnuazleS9v+eUqOatpuWZqHw4MDB8MTAKSDR85Zyo5YWs55y+5Zyw5pa55o+u6Iie5q2m5ZmofDYwMHwxMApJMXznoLTlo57lj4rnm5zlj5bpioDooYzmq4Plk6HmqZ/nvaogKEFUTSl8MTAwMHwxNQpJMnzpnZ7ms5XotbDnp4Hou4rovJvnvaogKOi1sOengei7iil8MjAwMHwxNQpJM3zkvr/liKnlupfmkLbliqt8NDUwMHwxNQpJNHzmkLbliqvlsI/pioDooYznvap8NjQwMHwyMApJNXzmkLbliqvmqZ/loLTnvap8ODUwMHwyMApJNnzmkLbliqvlpKflnovotoXntJrluILloLTnvap8MTA4MDB8MjAKSTd85pC25Yqr54+g5a+25bqX572qfDEzMzAwfDI1Ckk4fOaQtuWKq+WcsOS4i+awtOmBk+ioreaWvee9qnwxNjAwMHwyNQpJOXzmkLbliqvmtJ7nqbTph5Hluqvnvap8MTg5MDB8MjVgOwpjb25zdCBkYXRhPXJhdy5zcGxpdCgnXG4nKS5tYXAocj0+e2xldCBbaWQsbmFtZSxmLG1dPXIuc3BsaXQoJ3wnKTtyZXR1cm57aWQsbmFtZSxmOitmLG06K219fSksIGNhdHM9eyflhajpg6gnOiflhajpg6jnvbDliYcnLEE6J+S4gOiIrOmBleimjycsQjon5Lqk6YCa6YGV6KaPJyxDOiflhazlhbHnp6nluo8nLEQ6J+WIkeS6i+e9quihjCcsRTon5YWs6IG355u46ZecJyxGOifpgZXnpoHnianlk4EnLEc6J+W5q+a0vicsSDon5q2m5ZmoJyxJOiflpKflnovmkLbliqvlj4rotbDnp4EnfTtsZXQgY2F0PSflhajpg6gnLCBzZWxlY3RlZD17fTtjb25zdCAkPWlkPT5kb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCksZm10PW49Pm4udG9Mb2NhbGVTdHJpbmcoJ2VuLVVTJyk7ZnVuY3Rpb24gbmF2KCl7ICQoJ25hdicpLmlubmVySFRNTD1PYmplY3QuZW50cmllcyhjYXRzKS5tYXAoKFtrLHZdKT0+YDxidXR0b24gY2xhc3M9IiR7Y2F0PT09az8nYWN0aXZlJzonJ30iIGRhdGEtY2F0PSIke2t9Ij4ke2s9PT0n5YWo6YOoJz8nJzprKycgwrcgJ30ke3Z9PC9idXR0b24+YCkuam9pbignJyk7fWZ1bmN0aW9uIGxpc3QoKXtsZXQgcT0kKCdzZWFyY2gnKS52YWx1ZS50cmltKCkudG9Mb3dlckNhc2UoKSxyb3dzPWRhdGEuZmlsdGVyKHg9PihjYXQ9PT0n5YWo6YOoJ3x8eC5pZC5zdGFydHNXaXRoKGNhdCkpJiYoeC5pZC50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHEpfHx4Lm5hbWUuaW5jbHVkZXMocSkpKTskKCdjb3VudCcpLnRleHRDb250ZW50PWAke3Jvd3MubGVuZ3RofSAvICR7ZGF0YS5sZW5ndGh9YDskKCdsaXN0JykuaW5uZXJIVE1MPXJvd3MubWFwKHg9PmA8ZGl2IGNsYXNzPSJlbnRyeSI+PGRpdj48c3BhbiBjbGFzcz0iY29kZSI+JHt4LmlkfTwvc3Bhbj4gJHt4Lm5hbWV9PGRpdiBjbGFzcz0ibXV0ZWQiPiQke2ZtdCh4LmYpfSDCtyAke3gubX0g5YCL5pyIPC9kaXY+PC9kaXY+PGJ1dHRvbiBkYXRhLWFkZD0iJHt4LmlkfSIgJHtzZWxlY3RlZFt4LmlkXXx8T2JqZWN0LmtleXMoc2VsZWN0ZWQpLmxlbmd0aD49Mz8nZGlzYWJsZWQnOicnfT4ke3NlbGVjdGVkW3guaWRdPyflt7LliqDlhaUnOifvvIsg5Yqg5YWlJ308L2J1dHRvbj48L2Rpdj5gKS5qb2luKCcnKXx8J+aykuacieespuWQiOeahOe9sOWJhyc7fWZ1bmN0aW9uIHRvdGFscygpe3JldHVybiBkYXRhLnJlZHVjZSgoYSx4KT0+W2FbMF0reC5mKihzZWxlY3RlZFt4LmlkXXx8MCksYVsxXSt4Lm0qKHNlbGVjdGVkW3guaWRdfHwwKV0sWzAsMF0pfWZ1bmN0aW9uIGRpc2NvdW50KGNoYW5nZWQpe2xldCBhPSQoJ2RmJyksYj0kKCdkbScpO2xldCBjbGVhbj14PT5NYXRoLm1heCgwLE1hdGgubWluKDUwLE1hdGgucm91bmQoTnVtYmVyKHgpfHwwKSkpO2xldCBmPWNsZWFuKGEudmFsdWUpLG09Y2xlYW4oYi52YWx1ZSk7aWYoZittPjUwKXtpZihjaGFuZ2VkPT09J2RtJyltPTUwLWY7ZWxzZSBmPTUwLW19YS52YWx1ZT1mO2IudmFsdWU9bTthLm1heD01MC1tO2IubWF4PTUwLWY7bGV0IFtvZixvbV09dG90YWxzKCksbmY9TWF0aC5yb3VuZChvZiooMTAwLWYpLzEwMCksbm09TWF0aC5yb3VuZChvbSooMTAwLW0pLzEwMCk7JCgncmVtYWluaW5nJykudGV4dENvbnRlbnQ9YOWQiOioiCAke2YrbX0lIC8gNTAlYDsgJCgnZGVkdWN0JykudGV4dENvbnRlbnQ9YOaKmOaKtSAkJHtmbXQob2YtbmYpfSDvvI8gJHtvbS1ubX0g5YCL5pyIYDskKCdmaW5hbEYnKS50ZXh0Q29udGVudD0nJCcrZm10KG5mKTskKCdmaW5hbE0nKS50ZXh0Q29udGVudD1ubSsnIOWAi+aciCc7cmV0dXJuIFtmLG0sbmYsbm1dfWZ1bmN0aW9uIHJlbmRlcigpe25hdigpO2xpc3QoKTskKCdjaG9zZW4nKS5pbm5lckhUTUw9ZGF0YS5maWx0ZXIoeD0+c2VsZWN0ZWRbeC5pZF0pLm1hcCh4PT5gPGRpdiBjbGFzcz0iZW50cnkiPjxkaXY+PHNwYW4gY2xhc3M9ImNvZGUiPiR7eC5pZH08L3NwYW4+ICR7eC5uYW1lfTxkaXYgY2xhc3M9Im11dGVkIj4kJHtmbXQoeC5mKnNlbGVjdGVkW3guaWRdKX0gwrcgJHt4Lm0qc2VsZWN0ZWRbeC5pZF19IOWAi+aciDwvZGl2PjxkaXYgY2xhc3M9InF0eSI+PGJ1dHRvbiBkYXRhLXJlbW92ZT0iJHt4LmlkfSI+56e76ZmkPC9idXR0b24+PC9kaXY+PC9kaXY+PC9kaXY+YCkuam9pbignJyl8fCc8cCBjbGFzcz0ibXV0ZWQiPuWwmuacqumBuOWPlue9sOWJhzwvcD4nO2xldCBbZixtXT10b3RhbHMoKTskKCdtb25leScpLnRleHRDb250ZW50PSckJytmbXQoZik7JCgnbW9udGhzJykudGV4dENvbnRlbnQ9bSsnIOWAi+aciCc7JCgnY29weScpLmRpc2FibGVkPSFPYmplY3QudmFsdWVzKHNlbGVjdGVkKS5zb21lKEJvb2xlYW4pOyQoJ3N0YXR1cycpLnRleHRDb250ZW50PScnOyQoJ3Nsb3RzJykudGV4dENvbnRlbnQ9T2JqZWN0LmtleXMoc2VsZWN0ZWQpLmxlbmd0aCsnIC8gMyc7ZGlzY291bnQoKTt9ZG9jdW1lbnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLGU9PntsZXQgZD1lLnRhcmdldC5kYXRhc2V0O2lmKGQuY2F0KXtjYXQ9ZC5jYXQ7cmVuZGVyKCl9aWYoZC5hZGQmJiFzZWxlY3RlZFtkLmFkZF0mJk9iamVjdC5rZXlzKHNlbGVjdGVkKS5sZW5ndGg8Myl7c2VsZWN0ZWRbZC5hZGRdPTE7cmVuZGVyKCl9aWYoZC5taW51cyl7c2VsZWN0ZWRbZC5taW51c109TWF0aC5tYXgoMCxzZWxlY3RlZFtkLm1pbnVzXS0xKTtyZW5kZXIoKX1pZihkLnJlbW92ZSl7ZGVsZXRlIHNlbGVjdGVkW2QucmVtb3ZlXTtyZW5kZXIoKX19KTskKCdzZWFyY2gnKS5vbmlucHV0PWxpc3Q7JCgnZGYnKS5vbmlucHV0PSgpPT5kaXNjb3VudCgnZGYnKTskKCdkbScpLm9uaW5wdXQ9KCk9PmRpc2NvdW50KCdkbScpOyQoJ3Jlc2V0Jykub25jbGljaz0oKT0+e2lmKE9iamVjdC52YWx1ZXMoc2VsZWN0ZWQpLnNvbWUoQm9vbGVhbikmJiFjb25maXJtKCfnorrlrprmuIXnqbrnlbbliY3moYjku7bvvJ8nKSlyZXR1cm47c2VsZWN0ZWQ9e307JCgnZGYnKS52YWx1ZT0wOyQoJ2RtJykudmFsdWU9MDskKCdwZXJzb24nKS52YWx1ZT0nJzskKCdub3RlJykudmFsdWU9Jyc7JCgnc2VhcmNoJykudmFsdWU9Jyc7Y2F0PSflhajpg6gnO3JlbmRlcigpfTskKCdjb3B5Jykub25jbGljaz1hc3luYygpPT57bGV0IFtmLG1dPXRvdGFscygpLFtkZixkbSxuZixubV09ZGlzY291bnQoKSx0PVsn44CQ5qGI5Lu257WQ566X44CRJywn5bCN6LGh77yaJysoJCgncGVyc29uJykudmFsdWV8fCfmnKrloavlr6snKSwuLi5kYXRhLmZpbHRlcih4PT5zZWxlY3RlZFt4LmlkXSkubWFwKHg9PmAke3guaWR9ICR7eC5uYW1lfe+9nCQke2ZtdCh4LmYqc2VsZWN0ZWRbeC5pZF0pfe+9nCR7eC5tKnNlbGVjdGVkW3guaWRdfSDlgIvmnIhgKSwn57i9572w5qy+77yaJCcrZm10KGYpLCfnuL3liJHmnJ/vvJonK20rJyDlgIvmnIgnLCfnvbDph5HmipjmirXvvJonK2RmKycl77yIJCcrZm10KGYtbmYpKyfvvIknLCfliJHmnJ/mipjmirXvvJonK2RtKycl77yIJysobS1ubSkrJyDlgIvmnIjvvIknLCfmnIDntYLnvbDmrL7vvJokJytmbXQobmYpLCfmnIDntYLliJHmnJ/vvJonK25tKycg5YCL5pyIJywn5YKZ6Ki777yaJyskKCdub3RlJykudmFsdWVdLmpvaW4oJ1xuJyk7dHJ5e2F3YWl0IG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0KHQpOyQoJ3N0YXR1cycpLnRleHRDb250ZW50PSflt7LopIfoo73ntZDnrpfntZDmnpwnfWNhdGNoe2xldCBhPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ3RleHRhcmVhJyk7YS52YWx1ZT10OyQoJ3N0YXR1cycpLnJlcGxhY2VDaGlsZHJlbihhKTthLnNlbGVjdCgpO3RyeXtpZihkb2N1bWVudC5leGVjQ29tbWFuZCgnY29weScpKSQoJ3N0YXR1cycpLnRleHRDb250ZW50PSflt7LopIfoo73ntZDnrpfntZDmnpwnO2Vsc2UgJCgnc3RhdHVzJykucHJlcGVuZCgn6KuL5omL5YuV6KSH6KO977yaJyl9Y2F0Y2h7JCgnc3RhdHVzJykucHJlcGVuZCgn6KuL5omL5YuV6KSH6KO977yaJyl9fX07cmVuZGVyKCk7PC9zY3JpcHQ+PC9odG1sPgo=';

  return Object.freeze({
    ranks,
    rankInsignias,
    DIVISION_GUIDE,
    DEPT_UNIFORM_SEED,
    BASE_UNIFORM_SEED,
    EQUIPMENT_CATALOG,
    VEHICLE_CATALOG,
    DOCUMENT_SEED,
  });
};
