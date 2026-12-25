// Each activity-month has ordered tiers. Each gift in a tier owns its quantity and review tasks.
const Selection = (() => {
  const key = 'csm-monthly-selection-v1';
  const currentSchema = 9;
  // 顺丰 can supply a gift or verify its code for another brand. Only the latter needs an extra task.
  const sfAccount = '顺丰';
  // One demo login supplies the same identity to the header and the submission snapshots.
  const operator = Object.freeze({ name: '业务运营', department: '数字化部' });
  function nextMonth(now = time()) {
    const [year, month] = now.slice(0, 7).split('-').map(Number);
    return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
  }
  const needsSF = (l) => l.materialOwner === 'sf' && l.gift.supplier !== sfAccount;
  // During confirmation the business edits shipping details only. Keep an explicit
  // code owner, otherwise the brand can specify an SF code in its confirmation.
  function defaultReviewOwner(plan, line) {
    if (plan.status === '确认中' && !line.materialOwner)
      line.materialOwner = line.gift.supplier !== sfAccount &&
        (line.checks.sf || (line.gift.materialOwner === 'sf' && line.material && line.material === line.gift.shipperCode))
        ? 'sf' : 'brand';
  }
  const ownerName = (l) =>
    l.materialOwner === 'sf' ? sfAccount : l.materialOwner === 'brand' ? l.gift.supplier : '待选择';
  const statuses = ['草稿', '确认中', '确认通过'];
  const taskStatuses = ['待确认', '需再沟通', '已确认'];
  // Keep the original brand note independent of an SF material check on the same gift.
  const discussionKey = (role) => role === 'sf' ? 'sfDiscussion' : 'discussion';
  const hasDiscussion = (l) => !!(l.discussion || (needsSF(l) && l.sfDiscussion));
  const vendors = [
    'Friso',
    '好孩子',
    '美泰',
    '德龙',
    '禾辅',
    '宏沃',
    'BabyCare',
    '中信',
    '兆客',
    '高乐',
    'Hape',
    '顺丰',
    '睿思',
    '双立人',
    '凤凰',
    '水晶家纺',
    '聆可萌',
    '小白熊',
    '伟易达',
    '乐扣乐扣',
    '小太阳',
    '米未米',
    '弥鹿',
    '罗莱',
    '新安怡',
  ];
  const normalizeVendor = (v) =>
    ({ 好孩子供应链: '好孩子', 品牌礼赠供应商: 'Friso', 华东配送服务商: '顺丰' })[v] || v;
  const products = ['源悦', '皇家', '旺玥', '莼悦', '妈妈粉', '美素佳儿', '皇家美素佳儿', '纯悦'];
  const uid = () => crypto.getRandomValues(new Uint32Array(2)).join('-');
  const time = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 16);
  const validTime = (at) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(at);
  const clone = (x) => structuredClone(x);
  const unique = (a) => [...new Set(a)];
  const read = (k, fallback = []) => {
    const s = localStorage.getItem(k);
    return s ? JSON.parse(s) : fallback;
  };
  function brandProfiles() {
    try {
      const profiles = read('csm-gift-brands-v2');
      return Array.isArray(profiles) ? profiles.filter((b) => b?.name && b.status !== '无效') : [];
    } catch {
      return [];
    }
  }
  for (const b of brandProfiles()) if (!vendors.includes(b.name)) vendors.push(b.name);
  const days = (m) => [m + '-01', m + '-' + new Date(...m.split('-').map(Number), 0).getDate()];
  const campaigns = products.slice(0, 5).map((brand, i) => ({
    name: brand + '主题买赠',
    code: 'DEMO_' + ['NAT', 'ROY', 'KID', 'PUR', 'MUM'][i],
    brand,
    type: '买赠',
    start: '2026-01-01',
    end: '2027-12-31',
  }));
  const baseActivities = [
    ['转段礼纯悦1转2', 'CR_ZDLCY1Z_PU_261116', '纯悦'],
    ['跨境订单录入', 'O_KJDCLR_A_261201', '美素佳儿'],
    ['山姆跨境路演买赠活动', 'B_SMKJYH_A_261202', '皇家美素佳儿'],
    ['Y26妈妈成长礼遇活动', 'CR_Y26MMCG_M_261126', '美素佳儿'],
    ['BD流动促销员新客活动', 'O_BDLD_CXY_261101', '美素佳儿'],
    ['EMD UGC种草', 'CR_EMDUGC_A_261008', '皇家美素佳儿'],
    ['亲子成长礼', 'CR_QZCZ_A_261201', '美素佳儿'],
    ['新年礼遇 · 顺丰确认示例', 'DEMO_SF_ROLES', '皇家'],
  ].map(([name, code, brand]) => ({ name, code, brand, start: '2026-11-16', end: '2027-12-31' }));
  const activities = () => [
    ...new Map(
      [...campaigns, ...baseActivities, ...read('csm-activities-v1')].map((a) => [a.code, a]),
    ).values(),
  ];
  // Samples use invented codes, costs and volumes. Photos are referenced once, never copied into versions.
  const catalog = [
    [1, '智能触控电子钢琴 · 入门版', 'Hape', '玩具', 109],
    [2, '霸王龙成长保温杯 300ml', 'BabyCare', '水杯', 159],
    [3, '印花企鹅绒双层毯', '好孩子', '家纺', 169],
    [4, '儿童艺术家餐具礼盒', 'BabyCare', '餐具', 199],
    [5, '儿童尼龙平衡车', '凤凰', '童车', 199],
    [6, 'Style 20cm 炖锅', '双立人', '厨具', 209],
    [7, 'UX500 紫外线消毒器', 'BabyCare', '小家电', 399],
    [8, '小恐龙儿童自行车', '凤凰', '童车', 389],
    [9, '水豚超柔法兰绒毯', '好孩子', '家纺', 129],
    [10, '儿童滑行车', '好孩子', '童车', 199],
    [11, '提环运动保温杯', '乐扣乐扣', '水杯', 178],
    [12, '儿童电动车', '好孩子', '童车', 339],
    [13, '宝宝电炖锅', 'BabyCare', '小家电', 309],
    [14, '蘑菇小屋', 'BabyCare', '玩具', 99],
    [15, '多功能积木桌', '高乐', '玩具', 198],
    [16, '双层超柔毛毯套装', '好孩子', '家纺', 429],
    [17, '儿童玩具车', '好孩子', '童车', 199],
    [18, '满禧鸿福法兰绒毯', '水晶家纺', '家纺', 189],
    [19, 'PolyM 158 粒创趣收纳套', 'Hape', '玩具', 185],
    [20, '免换盖三饮保温杯', 'BabyCare', '水杯', 199],
    [21, '大豆防螨抗菌柔丝被', '罗莱', '家纺', 299],
    [22, '绿意田园游戏盒', 'Hape', '玩具', 289],
    [23, '宝宝启蒙布书', 'BabyCare', '绘本', 349],
    [24, 'S505 RUF 电动车', '小太阳', '童车', 899],
    [25, '26cm 有钛大肚锅', '双立人', '厨具', 798],
    [26, '儿童吸尘器', 'Hape', '玩具', 139],
    [27, '普迪仔儿童保温杯', 'BabyCare', '水杯', 149],
    [28, '纯棉豆豆安抚毯', '好孩子', '家纺', 179],
    [29, '探索智立方', '伟易达', '玩具', 299],
    [30, '春色丽景四件套', '罗莱', '家纺', 318],
    [31, '多功能育儿收纳包', 'BabyCare', '箱包', 299],
    [32, '免安装儿童三轮车', '好孩子', '童车', 369],
    [33, '儿童电动卡丁车', '好孩子', '童车', 809],
    [34, '多功能调奶器', '新安怡', '小家电', 799],
    [35, '三饮保温杯（不含杯套）', 'BabyCare', '水杯', 199],
    [36, '22 合 1 经典桌游', 'Hape', '玩具', 268],
    [37, '风火轮竞速赛道套装', '美泰', '玩具', 298],
    [38, 'Twin Nova 20cm 汤锅', '双立人', '厨具', 368],
    [39, '18 键钢琴', 'Hape', '玩具', 338],
    [40, '16 寸儿童自行车', '好孩子', '童车', 599],
    [41, '防螨抗菌澳洲羊毛被', '罗莱', '家纺', 629],
    [42, '泵压式咖啡机', '德龙', '小家电', 820],
    [43, '茸茸农场魔毯书两件套', 'BabyCare', '绘本', 428],
    [44, '意蕴丝柔羊毛被', '罗莱', '家纺', 449],
    [45, '森林动物游戏盒', 'Hape', '玩具', 799],
    [46, '红色铸铁锅 24cm', '双立人', '厨具', 799],
    [47, '紫外线消毒烘干机', '新安怡', '小家电', 1099],
    [48, '泵压式咖啡机 ECZ', '德龙', '小家电', 1299],
    [49, '加菲猫智能体脂秤', '新安怡', '小家电', 139],
    [50, '神奇巴士车 · 钓鱼台', '高乐', '玩具', 109],
    [52, '国潮醒狮电子琴', '高乐', '玩具', 189],
    [54, '幼儿户外书包', '弥鹿', '箱包', 198],
    [55, '真空保温车载吸管杯', '双立人', '水杯', 498],
  ].map(([photo, name, supplier, productType, rsp]) => ({
    id: 'SP' + String(photo).padStart(4, '0'),
    photo,
    name,
    supplier,
    productType,
    updated: '2026-11-18 10:00',
    model: 'M-' + (3200 + photo),
    supplierCode: 'SUP-' + (2080 + photo),
    shipper: photo % 3 === 1 ? '顺丰' : supplier,
    shipperCode: '00' + (81200 + photo),
    status: '有效',
    rsp,
    cost: Math.round(rsp * 0.46),
    available: 2500,
  }));
  catalog.push({
    id: 'SP-SF01',
    name: '随行保温杯',
    model: 'SF-C350',
    productType: '水杯',
    supplier: sfAccount,
    shipper: sfAccount,
    shipperCode: '00062011',
    status: '有效',
    updated: '2026-12-15 09:00',
    rsp: 89,
    cost: 35,
    available: 350,
    image:
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" viewBox="0 0 260 260">
        <defs><linearGradient id="cup"><stop stop-color="#396d76"/><stop offset=".18" stop-color="#6aa6ad"/><stop offset=".74" stop-color="#47838d"/><stop offset="1" stop-color="#2d5862"/></linearGradient></defs>
        <rect width="260" height="260" fill="#fff"/><ellipse cx="135" cy="235" rx="59" ry="7" fill="#e5eef0"/>
        <path d="M79 63H181L173 218Q172 233 158 233H102Q88 233 87 218Z" fill="url(#cup)"/>
        <rect x="73" y="38" width="114" height="35" rx="9" fill="#213945"/><rect x="81" y="24" width="98" height="21" rx="9" fill="#304b57"/>
        <rect x="74" y="59" width="112" height="7" rx="3" fill="#dbac75"/><path d="M91 82L97 211" stroke="#98c4c8" stroke-width="4" stroke-linecap="round" opacity=".55"/>
      </svg>`,
      ),
  });
  const legacy = [
    ['儿童保温杯', '39.90', '99.00', 480],
    ['婴儿安抚玩具', '26.50', '69.00', 350],
    ['便携收纳包', '19.80', '49.00', 600],
    ['儿童餐具套装', '32.00', '79.00', 220],
    ['益智积木', '45.90', '119.00', 560],
    ['亲子帆布袋', '18.50', '45.00', 800],
    ['婴儿浴巾', '35.80', '89.00', 420],
    ['儿童水杯', '22.90', '59.00', 680],
  ].map(([name, cost, rsp, available], i) => ({
    id: 'BG' + String(i + 1).padStart(5, '0'),
    name,
    cost,
    rsp,
    available,
    updated: '2026-12-01 10:00',
    productType: ['水杯', '玩具', '箱包', '餐具', '玩具', '箱包', '家纺', '水杯'][i],
    model: 'MODEL-' + (101 + i),
    supplier: i % 2 ? '好孩子' : 'Friso',
    supplierCode: 'SUP-00' + i,
    shipper: i % 2 ? '好孩子' : '顺丰',
    shipperCode: 'SHIP-00' + i,
    status: i === 3 ? '无效' : '有效',
    image:
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#eff6fc"/><text x="120" y="125" text-anchor="middle" font-size="22" fill="#26528c">${name}</text></svg>`,
      ),
  }));
  // Example of a batch import that starts inactive and can be activated without a photo.
  const missingPhotoGift = {
    id: 'demo-lunch-box',
    name: '儿童分格餐盒',
    model: 'GB-BOX-2601',
    productType: '餐具',
    supplier: '好孩子',
    shipper: '好孩子',
    shipperCode: '00812601',
    status: '无效',
    updated: '2026-12-17 10:00',
    rsp: 89,
    cost: 36,
    available: 500,
  };
  // Older saves include the entire catalog. Upgrade only untouched demo records.
  const samples = new Map([...legacy, ...catalog, missingPhotoGift].map((g) => [g.id, g]));
  function sampleSupply(g) {
    const sample = samples.get(g.id);
    if (!sample || sample === g || !['name', 'supplier', 'model', 'updated'].every((k) => sample[k] === g[k]))
      return;
    return {
      cost: present(g.cost) ? g.cost : sample.cost,
      rsp: present(g.rsp) ? g.rsp : sample.rsp,
      available: present(g.available) ? g.available : sample.available,
    };
  }
  // Older gifts and frozen activity versions may only carry the original classification.
  const productType = (g) => g.productType || g.subtype?.replace(/^[^_]+_/, '') || g.category || '';
  const productTypes = unique([...catalog, ...legacy].map(productType).filter(Boolean))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));
  // The upload form and both activity pickers use one record per gift ID.
  function library() {
    const saved = read('brand-gifts-v1', legacy);
    const ids = new Set(saved.map((g) => g.id));
    const gifts = [...saved, ...catalog.filter((g) => !ids.has(g.id))];
    // Include the new example on page one of older libraries without replacing edits.
    if (!ids.has(missingPhotoGift.id)) gifts.splice(1, 0, missingPhotoGift);
    return gifts.map((g) => ({
      ...g,
      ...sampleSupply(g),
      // Normalize old local saves without rewriting the library or historical selections.
      status: g.status === '已上架' ? '有效' : g.status === '已下架' ? '无效' : g.status,
      created: g.created || samples.get(g.id)?.updated || '',
      productType: productType(g),
      direct: g.direct || (g.shipper && g.shipperCode ? '是' : '否'),
      supplier: normalizeVendor(g.supplier),
      shipper: normalizeVendor(g.shipper),
    }));
  }
  // Existing activities can reference earlier BG/SP codes. New gifts only have a storage key.
  const legacyGiftCode = (g) => /^(BG|SP)/.test(g.id) ? g.id : '';
  const giftRef = (g) => legacyGiftCode(g) || g.shipperCode || '—';
  const image = (g) => g.image || (g.photo && typeof demoPhotos !== 'undefined' ? demoPhotos[g.photo] : '');
  const images = (g) => [image(g), ...(g.extraImages || [])].filter(Boolean).slice(0, 3);
  const snapshot = (g) => {
    const { cost, rsp, available, ...gift } = g;
    return gift;
  };
  // Pool uploaded photos across revisions and copied months. Keep the previous store readable.
  function serialize(state) {
    const assets = {},
      lookup = new Map();
    return JSON.stringify({ schema: currentSchema, seq: state.seq, plans: state.plans, assets }, (k, v) => {
      if (typeof v !== 'string' || !v.startsWith('data:image/')) return v;
      if (k !== 'image' && !/^\d+$/.test(k)) return v;
      if (!lookup.has(v)) {
        const id = 'photo-' + lookup.size;
        lookup.set(v, id);
        assets[id] = v;
      }
      return lookup.get(v);
    });
  }
  function load() {
    const data = read(key, null);
    if (!data) return null;
    const schema = data.schema || 1;
    for (const p of data.plans) {
      for (const v of [p, ...p.history]) {
        // Older clients blocked the whole plan. Retain the reason only on its original task.
        if (v.status === '已退回') v.status = '确认中';
        if (schema < 5) {
          // Translate system labels in older snapshots without touching user-entered remarks or names.
          v.status = v.status.replace('审核', '确认');
          if (v.code === 'DEMO_SF_ROLES') v.name = v.name.replace('顺丰审核示例', '顺丰确认示例');
          for (const event of v.log) {
            event.action = event.action.replace(/^([^·]*?)审核/, '$1确认');
          }
        }
        for (const l of Object.values(v.lines)) {
          for (const role of ['brand', 'sf']) {
            const check = l.checks[role];
            if (check?.ok !== false) continue;
            l[discussionKey(role)] = { by: check.by, at: check.at, remark: check.remark };
            if (role === 'sf' && !l.materialOwner && l.gift.supplier !== sfAccount) l.materialOwner = 'sf';
            delete l.checks[role];
          }
          if (data.assets?.[l.gift.image]) l.gift.image = data.assets[l.gift.image];
          if (l.gift.extraImages)
            l.gift.extraImages = l.gift.extraImages.map((src) => data.assets?.[src] || src);
          if (!validTime(l.createdAt) || !validTime(l.updatedAt))
            [l.createdAt, l.updatedAt] = lineTimes(v, l);
          if (schema < 3) {
            // Old reviews covered the material number. Do not infer ownership from the carrier.
            delete l.checks.sf;
            const demo =
              v === p &&
              v.version === 1 &&
              v.log.length === 1 &&
              v.log[0].action === '载入月度演示方案' &&
              ['草稿', '确认中'].includes(v.status);
            l.materialOwner = demo
              ? sampleOwner(l)
              : editable(v) && l.gift.supplier !== sfAccount && l.shipper !== l.gift.supplier
                ? ''
                : 'brand';
            if (l.checks.brand && (data.schema !== 2 || needsSF(l))) l.checks.brand.sig = signature(v, l);
          }
          if (v === p) defaultReviewOwner(v, l);
          // Validate the original signature before retiring tier notes (v7) and memos (v8). Do not revive stale approvals.
          if (schema < currentSchema && l.checks.brand?.ok && l.checks.brand.sig === signature(v, l, 'brand', schema))
            l.checks.brand.sig = signature(v, l);
        }
        // Historical snapshots stay read-only. Only the active plan is carried into future edits.
        if (v === p && schema < 7) {
          for (const t of v.tiers || []) delete t.note;
          for (const scene of v.scenes || []) for (const t of scene.tiers || []) delete t.note;
        }
        if (schema < 3 && v.status !== '草稿') refreshStatus(v);
      }
    }
    delete data.assets;
    return data;
  }
  const blankTiers = (levels = [3]) => levels.map((n) => ({ n, refs: [] }));
  // Read submitted snapshots without rewriting previously confirmed quantities or decisions.
  function tiers(p) {
    if (p.tiers) return p.tiers;
    const result = new Map();
    for (const s of p.scenes || [])
      for (const t of s.tiers) {
        if (!result.has(t.n)) result.set(t.n, { n: t.n, refs: [] });
        const group = result.get(t.n);
        group.refs = unique([...group.refs, ...t.refs]);
      }
    return [...result.values()].sort((a, b) => a.n - b.n);
  }
  // Called only on a working copy. Saving a draft explicitly commits this conversion.
  function prepareTiers(p) {
    if (p.tiers || !editable(p)) return;
    const previous = p.lines,
      groups = tiers(p),
      used = new Set(),
      converted = {};
    const confirmed = new Set(
      tasks(p)
        .filter((t) => t.role === 'brand' && passed(t))
        .map((t) => t.l.id),
    );
    for (const t of groups) {
      const byGift = new Map();
      for (const id of t.refs) {
        const code = previous[id].gift.id;
        if (!byGift.has(code)) byGift.set(code, []);
        byGift.get(code).push(id);
      }
      t.refs = Array.from(byGift.values(), (ids) => {
        const l = clone(previous[ids[0]]);
        if (used.has(l.id)) l.id = uid();
        used.add(l.id);
        if (ids.length > 1 || ids.some((id) => uses(p, id).length > 1)) {
          // Ambiguous totals must never be copied into multiple new rows.
          l.previousRows = ids.map((id) => {
            const { qty, po, cost, rsp, available, material, materialOwner, shipper, memo, alias } =
              previous[id];
            return {
              qty,
              po,
              cost,
              rsp,
              available,
              material,
              materialOwner,
              shipper,
              memo,
              alias,
              levels: uses(p, id).map((x) => x.t.n),
            };
          });
          Object.assign(l, { qty: '', po: '', checks: {} });
        }
        converted[l.id] = l;
        return l.id;
      });
    }
    p.tiers = groups.length ? groups : blankTiers();
    p.lines = converted;
    delete p.scenes;
    for (const l of lines(p))
      if (l.checks.brand?.ok && confirmed.has(l.id)) l.checks.brand.sig = signature(p, l);
  }
  function plan(a, month) {
    // Stock planning follows the selected calendar month, independently of campaign dates.
    const [start, end] = days(month);
    const p = {
      id: uid(),
      name: a.name,
      code: a.code,
      brand: a.brand,
      month,
      start,
      end,
      version: 1,
      status: '草稿',
      channel: a.channel || '',
      tiers: blankTiers(),
      lines: {},
      log: [],
      history: [],
    };
    return p;
  }
  function brandDefaults(g) {
    const shipper = g.direct === '否' ? '' : g.shipper || '';
    const material = g.direct === '否' ? '' : g.shipperCode || '';
    return {
      alias: g.name,
      shipper,
      material,
      materialOwner: g.supplier === sfAccount ? 'brand'
        : material && ['sf', 'brand'].includes(g.materialOwner) ? g.materialOwner
        : material && g.supplier === shipper ? 'brand' : '',
      cost: g.cost ?? '',
      rsp: g.rsp ?? '',
      available: g.available ?? '',
    };
  }
  function makeLine(g, useReference = true, at = time()) {
    return {
      id: uid(),
      createdAt: at,
      updatedAt: at,
      gift: snapshot(g),
      ...brandDefaults(g),
      copied: !useReference,
      ...(!useReference && { cost: '', rsp: '', available: '' }),
      qty: '',
      memo: '',
      checks: {},
    };
  }
  // Fill only missing values in an unsubmitted working copy. A saved zero or a deliberate
  // clear belongs to the activity, even when the library later receives a new value.
  function prefillDraft(p, live = new Map(library().map((g) => [g.id, g]))) {
    if (p.status !== '草稿' || p.version !== 1) return;
    const oldCopy = p.log.some((entry) => entry.action === '复制上月选品');
    const delivery = ['shipper', 'material', 'materialOwner'];
    for (const l of lines(p)) {
      const g = live.get(l.gift.id);
      if (g?.status !== '有效' || g.supplier !== l.gift.supplier || Object.keys(l.checks).length) continue;
      const defaults = brandDefaults(g);
      if (!image(l.gift) && image(g)) {
        l.gift.image = image(g);
        l.gift.extraImages = [...(g.extraImages || [])];
      }
      // Required prices can no longer be entered on old copied or cleared drafts.
      for (const key of ['cost', 'rsp']) {
        if (!validNumber(key, l[key]) && validNumber(key, defaults[key])) l[key] = defaults[key];
      }
      if ((l.copied ?? oldCopy) || l.previousRows) continue;
      // Never combine an activity-specific shipping code with another shipper's defaults.
      const keepDelivery = delivery.some(
        (k) => l.cleared?.[k] || (present(l[k]) && l[k] !== defaults[k]),
      );
      for (const [k, value] of Object.entries(defaults)) {
        if (keepDelivery && delivery.includes(k)) continue;
        if (!present(l[k]) && !l.cleared?.[k] && present(value)) l[k] = value;
      }
    }
  }
  function selectGifts(p, tier, gifts, audience = {}) {
    if (!editable(p) || !p.tiers?.includes(tier)) throw Error('请先打开可编辑的坎级');
    if (!gifts.length) throw Error('请先选择赠品');
    const ids = [...tier.refs.map((id) => p.lines[id].gift.id), ...gifts.map((g) => g.id)];
    if (unique(ids).length !== ids.length) throw Error('同一坎级不能重复选择同款赠品');
    const at = time();
    const refs = gifts.map((g) => {
      const l = makeLine(g, true, at);
      defaultReviewOwner(p, l);
      l.productBrands = [...(audience.productBrands || [])];
      l.stages = [...(audience.stages || [])];
      p.lines[l.id] = l;
      return l.id;
    });
    tier.refs.unshift(...refs);
  }
  const places = (p) => tiers(p).flatMap((t) => t.refs.map((id, i) => ({ t, id, i, l: p.lines[id] })));
  const uses = (p, id) => places(p).filter((x) => x.id === id);
  const lines = (p) => unique(places(p).map((x) => x.id)).map((id) => p.lines[id]);
  function clean(p) {
    const used = new Set(places(p).map((x) => x.id));
    for (const id of Object.keys(p.lines)) if (!used.has(id)) delete p.lines[id];
  }
  const present = (x) => x !== '' && x !== undefined && x !== null;
  const validNumber = (k, v) =>
    (['cost', 'rsp'].includes(k) ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(String(v)) &&
    Number(v) <= 99999999 &&
    (k !== 'qty' || Number(v) > 0);
  const amount = (l) =>
    validNumber('qty', l.qty) && validNumber('cost', l.cost)
      ? (Math.round(Number(l.cost) * 100) * Number(l.qty)) / 100
      : null;
  const supplyBalance = (l) =>
    validNumber('qty', l.qty) && validNumber('available', l.available)
      ? Number(l.available) - Number(l.qty)
      : null;
  const gap = (l) =>
    !present(l.available)
      ? '可用量待确认'
      : Number(l.qty) > Number(l.available)
        ? '缺口 ' + (l.qty - l.available).toLocaleString('zh-CN') + ' 件'
        : '';
  const stats = (a) => ({
    kinds: unique(a.map((l) => l.gift.id)).length,
    qty: a.reduce((v, l) => v + (validNumber('qty', l.qty) ? Number(l.qty) : 0), 0),
    amount: a.reduce((v, l) => v + Math.round((amount(l) || 0) * 100), 0) / 100,
    missing: a.filter((l) => amount(l) === null).length,
  });
  const tasks = (p) =>
    lines(p).flatMap((l) => {
      const result = [{ p, l, role: 'brand', who: l.gift.supplier, check: l.checks.brand }];
      if (needsSF(l)) result.push({ p, l, role: 'sf', who: sfAccount, check: l.checks.sf });
      return result;
    });
  function brandProgress(p) {
    const groups = new Map();
    for (const t of tasks(p)) {
      if (t.role !== 'brand') continue;
      if (!groups.has(t.who)) groups.set(t.who, []);
      groups.get(t.who).push(t);
    }
    return Array.from(groups, ([who, items]) => ({
      who,
      items,
      approved: items.every((t) => t.check?.ok),
    }));
  }
  // A brand-owned material number shares the brand decision, even when SF ships the gift.
  function checkRole(l, role) {
    if (role !== 'sf' || needsSF(l)) return role;
    return l.materialOwner ? 'brand' : null;
  }
  function checkStatus(p, l, role) {
    const source = checkRole(l, role);
    if (!source) return '待选择归属';
    if (l.checks[source]?.ok) return '已确认';
    if (l[discussionKey(source)]) return '需再沟通';
    return p.status === '草稿' ? '未提交' : '待确认';
  }
  const abnormal = (l) =>
    hasDiscussion(l) || issue(l).length > 0 || (!!gap(l) && !l.checks.brand?.ok);
  // The activity table and the filtered workbook share the same query.
  function queryPlans(plans, { month, keyword = '', brand, status }) {
    const term = keyword.trim().toLowerCase();
    return plans.filter((a) =>
      a.month === month && (!status || a.status === status) && (!brand || a.brand === brand) &&
      (a.name + a.code).toLowerCase().includes(term),
    );
  }
  // A line belongs to its plan. The same gift may occur in several tiers and activities.
  function reportRows(plans, f) {
    const matches = (term, ...values) => !term || values.some((v) => String(v || '').toLowerCase().includes(term.toLowerCase()));
    return plans.flatMap((plan) => {
      if ((f.brand && plan.brand !== f.brand) || (f.status && plan.status !== f.status) ||
        !matches(f.activity, plan.name, plan.code)) return [];
      return lines(plan).filter((l) =>
        (!f.supplier || l.gift.supplier === f.supplier) && matches(f.gift, l.alias, l.gift.name, legacyGiftCode(l.gift), l.gift.shipperCode, l.material) &&
        (!f.tier || uses(plan, l.id).some(({t}) => t.n === +f.tier)) && (!f.only || abnormal(l)) &&
        (!f.brandStatus || checkStatus(plan, l, 'brand') === f.brandStatus) &&
        (!f.materialStatus || checkStatus(plan, l, 'sf') === f.materialStatus ||
          (f.materialStatus === '随品牌方确认' && checkRole(l, 'sf') === 'brand'))
      ).map((l) => ({ plan, l }));
    });
  }
  // Even when a filter hides some lines, a brand is complete only after the entire activity is confirmed.
  function progressSummary(rows) {
    const groups = new Map();
    let material = 0, materialDone = 0, brands = 0, brandsDone = 0;
    for (const {plan, l} of rows) {
      if (plan.status === '草稿') continue;
      if (!groups.has(plan)) groups.set(plan, new Set());
      groups.get(plan).add(l.gift.supplier);
      if (needsSF(l)) {
        material++;
        if (l.checks.sf?.ok) materialDone++;
      }
    }
    for (const [plan, names] of groups) {
      brands += names.size;
      brandsDone += brandProgress(plan).filter((g) => names.has(g.who) && g.approved).length;
    }
    return {brands, brandsDone, material, materialDone};
  }
  function signature(p, l, role = 'brand', schema = currentSchema) {
    if (role === 'sf')
      return JSON.stringify([
        l.gift.id,
        l.gift.supplier,
        l.gift.name,
        l.gift.model,
        l.materialOwner,
        l.shipper,
        l.material,
      ]);
    const legacy = schema < 6;
    const usage = p.tiers ? uses(p, l.id).map(({ t }) => schema < 7 ? [t.n, t.note] : t.n) : [];
    return JSON.stringify([
      l.gift.id,
      l.gift.supplier,
      l.gift.supplierCode,
      l.alias,
      l.shipper,
      legacy && needsSF(l) ? null : l.material,
      legacy ? l.qty : String(l.qty),
      l.available,
      l.rsp,
      usage,
      ...(l.productBrands?.length || l.stages?.length ? [l.productBrands, l.stages] : []),
      ...(schema === 6 || schema === 7 ? [l.memo || ''] : []),
      ...(legacy ? [] : [l.materialOwner, l.cost]),
    ]);
  }
  const giftIdentity = (r) =>
    JSON.stringify(
      [r.name, r.model].map((v) =>
        String(v ?? '')
          .normalize('NFKC')
          .trim()
          .toLowerCase(),
      ),
    );
  // Stage only the fields changed by the brand. Other activity snapshots remain intact.
  function confirmedLibrary(gifts, base, before, after) {
    const { id, supplier } = before.gift;
    const matches = gifts.filter((g) => g.id === id);
    const gift = matches[0];
    if (!base || matches.length !== 1 || gift.supplier !== supplier ||
        after.gift.id !== id || after.gift.supplier !== supplier || before.id !== after.id)
      throw Error('未找到对应品牌的唯一赠品，请核对赠品库后重试。');
    if (JSON.stringify(gift) !== JSON.stringify(base))
      throw Error('该赠品已在其他页面更新，请关闭弹框并重新核对。');
    const next = { ...gift, updated: time() };
    for (const key of ['name', 'model', 'supplierCode']) {
      if (before.gift[key] !== after.gift[key]) next[key] = after.gift[key];
    }
    for (const key of ['rsp', 'available', 'shipper', 'material', 'materialOwner']) {
      if (before[key] !== after[key]) next[key === 'material' ? 'shipperCode' : key] = after[key];
    }
    if (JSON.stringify(images(before.gift)) !== JSON.stringify(images(after.gift))) {
      const [first, ...extraImages] = images(after.gift);
      if (!first) throw Error('请保留至少一张产品图片。');
      next.image = image({ photo: next.photo }) === first ? undefined : first;
      next.extraImages = extraImages;
    }
    if (giftIdentity(gift) !== giftIdentity(next) &&
        gifts.some((g) => g !== gift && g.supplier === supplier && giftIdentity(g) === giftIdentity(next)))
      throw Error('本品牌已有相同名称和型号的赠品，请核对后再确认。');
    return gifts.map((g) => g === gift ? next : g);
  }
  // First validate the edited line in the working copy of the activity.
  function editConfirmation(p, l, form, pictures) {
    if (p.status !== '确认中' || p.lines[l.id] !== l || l.checks.brand) throw Error('仅可修改待确认的赠品');
    const patch = {},
      product = {},
      changed = [];
    const assign = (target, original, key, label) => {
      if (!Object.hasOwn(form, key)) return;
      const value = String(form[key] ?? '').trim();
      if (String(original[key] ?? '') !== value) {
        target[key] = value;
        changed.push(label);
      }
    };
    for (const [k, label] of Object.entries({
      name: '产品名称',
      model: '产品型号',
      supplierCode: '供应商物料号',
    }))
      assign(product, l.gift, k, label);
    for (const [k, label] of Object.entries({
      shipper: '发货商',
      material: '发货物料号',
      materialOwner: '物料号确认方',
      rsp: '零售价',
      available: '可用量',
    }))
      assign(patch, l, k, label);
    const gift = { ...l.gift, ...product, image: pictures.image, extraImages: pictures.extraImages };
    if (!gift.name?.trim() || !gift.model?.trim()) throw Error('请填写产品名称和产品型号');
    if (!Array.isArray(gift.extraImages) || gift.extraImages.length > 2 || !image(gift))
      throw Error('请保留 1 至 3 张产品图片');
    if (JSON.stringify(images(gift)) !== JSON.stringify(images(l.gift))) changed.push('产品图片');
    if (Object.hasOwn(patch, 'material')) gift.shipperCode = patch.material;
    if (Object.hasOwn(patch, 'shipper')) gift.shipper = patch.shipper;
    const updated = { ...l, ...patch, gift };
    if (gift.supplier === sfAccount && updated.materialOwner !== 'brand')
      throw Error('顺丰自有赠品由顺丰一并确认');
    const invalid = issue(updated);
    if (invalid.length) throw Error('请检查' + invalid.join('、'));
    if (!needsSF(updated)) {
      delete l.sfDiscussion;
      if (l.submissions) delete l.submissions.sf;
    } else if (!needsSF(l) || signature(p, l, 'sf') !== signature(p, updated, 'sf')) {
      delete l.sfDiscussion;
      stampSubmission(l, 'sf', time());
    }
    Object.assign(l, patch, { gift });
    clearChanged(p, l);
    return changed;
  }
  function decide(p, l, ok, remark = '', canSupply = '', at = time(), role = 'brand') {
    if (ok !== true) throw Error('如有疑问，请选择需再沟通并填写具体内容');
    if (role === 'sf' && !needsSF(l)) throw Error('该物料号随赠品一并确认');
    const by = role === 'sf' ? sfAccount : l.gift.supplier;
    l.updatedAt = at;
    delete l[discussionKey(role)];
    l.checks[role] = {
      ok,
      remark,
      canSupply: role === 'sf' ? '' : canSupply,
      at,
      by,
      sig: signature(p, l, role),
    };
  }
  const passed = ({ p, l, role, who, check }) =>
    check?.ok && check.by === who && check.sig === signature(p, l, role);
  function clearChanged(p, l) {
    for (const role of ['brand', 'sf']) {
      const check = l.checks[role];
      if ((role === 'sf' && !needsSF(l)) || (check?.ok && check.sig !== signature(p, l, role)))
        delete l.checks[role];
    }
  }
  function refreshStatus(p) {
    const all = tasks(p);
    p.status = all.length && all.every(passed) ? '确认通过' : '确认中';
  }
  function discuss(p, l, reason, at = time(), role = 'brand') {
    if (p.status !== '确认中' || p.lines[l.id] !== l || l.checks[role] ||
        (role !== 'brand' && !(role === 'sf' && needsSF(l))))
      throw Error('仅可对当前未确认的任务提交沟通意见');
    if (!reason?.trim()) throw Error('请填写具体沟通内容');
    if (reason.length > 160) throw Error('沟通内容最多 160 字');
    l[discussionKey(role)] = { by: role === 'sf' ? sfAccount : l.gift.supplier, at, remark: reason.trim() };
    l.updatedAt = at;
  }

  function submission(p, l, role) {
    if (l.submissions?.[role]) return l.submissions[role];
    // Read pre-existing demo records without inventing a real login or using the confirmation time.
    const event = p.log?.find((e) => /^(重新)?提交确认$|^提交顺丰确认示例$|^载入月度演示方案$/.test(e.action));
    const name = event?.who || operator.name;
    return {
      name, department: name === operator.name ? operator.department : '—',
      at: validTime(event?.at) ? event.at : lineTimes(p, l)[0],
    };
  }
  function stampSubmission(l, role, at) {
    (l.submissions ??= {})[role] = { ...operator, at };
  }
  function submit(p, at = time()) {
    for (const l of lines(p)) clearChanged(p, l);
    for (const t of tasks(p)) {
      if (passed(t)) continue;
      delete t.l.checks[t.role];
      delete t.l[discussionKey(t.role)];
      stampSubmission(t.l, t.role, at);
    }
    refreshStatus(p);
  }

  // Preview and submission use the same per-line, per-role comparison.
  function reviewChanged(p, previous, l, role = 'brand') {
    const old = previous.lines[l.id];
    return !old || (role === 'sf' && !needsSF(old)) ||
      signature(previous, old, role) !== signature(p, l, role);
  }
  const tierLayout = (plan) => JSON.stringify(tiers(plan).map(({n, refs}) => [n, refs]));
  // Memos are saved with the selection but do not belong to either confirmation.
  function selectionChange(p, previous) {
    if (tierLayout(p) !== tierLayout(previous)) return 'submit';
    let change = '';
    for (const l of lines(p)) {
      if (reviewChanged(p, previous, l)) return 'submit';
      if ((l.memo || '') !== (previous.lines[l.id].memo || '')) change = 'memo';
    }
    return change;
  }
  const hasSelectionChanges = (p, previous) => !!selectionChange(p, previous);
  // Only name the edited fields. The brand reads their values from this selection.
  function revisedFields(p, previous, l, old) {
    const fields = ['alias', 'productBrands', 'stages', 'shipper', 'material', 'qty', 'memo']
      .filter(key => String(l[key] ?? '') !== String(old[key] ?? ''));
    const usage = plan => uses(plan, l.id).map(({t}) => t.n);
    if (JSON.stringify(usage(p)) !== JSON.stringify(usage(previous))) fields.push('tier');
    return unique([...(old.checks.brand?.ok ? [] : old.revisedFields || []), ...fields]);
  }
  function revise(p, previous, at = time()) {
    if (!['确认中', '确认通过'].includes(p.status) || previous?.status !== p.status || p.id !== previous.id)
      throw Error('活动状态已变化，请刷新后重试');
    if (locked(previous) && tierLayout(p) !== tierLayout(previous))
      throw Error('确认通过的活动仅可修改已有赠品明细');
    clean(p);
    if (!lines(p).length) {
      p.status = '草稿';
      return;
    }
    for (const l of lines(p)) {
      const old = previous.lines[l.id];
      if (old && String(l.qty) === String(old.qty)) l.qty = old.qty;
      l.checks = clone(old?.checks || {});
      l.submissions = {};
      delete l.discussion;
      delete l.sfDiscussion;
      if (!needsSF(l)) delete l.checks.sf;
      for (const role of needsSF(l) ? ['brand', 'sf'] : ['brand']) {
        if (reviewChanged(p, previous, l, role)) {
          delete l.checks[role];
          if (role === 'brand') {
            if (old?.checks.brand?.ok || old?.revisedFields)
              l.revisedFields = revisedFields(p, previous, l, old);
          }
          stampSubmission(l, role, at);
        } else {
          const key = discussionKey(role);
          if (old[key]) l[key] = clone(old[key]);
          if (old.submissions?.[role]) l.submissions[role] = clone(old.submissions[role]);
        }
      }
      if (!Object.keys(l.submissions).length) delete l.submissions;
    }
    refreshStatus(p);
  }
  const locked = (p) => p.status === '确认通过';
  function exportable(p) {
    if (!p || !locked(p)) return false;
    const all = tasks(p);
    return all.length > 0 && all.every(passed) && lines(p).every((l) => !issue(l).length);
  }
  const editable = (p) => ['草稿', '确认中'].includes(p.status);
  function issueFields(l) {
    const errors = {};
    if (!l.alias.trim()) errors.alias = '展示名称';
    if (!l.shipper.trim()) errors.shipper = '发货商';
    if (!l.material.trim()) errors.material = '发货物料号';
    if (!['brand', 'sf'].includes(l.materialOwner)) errors.materialOwner = '物料号归属';
    if (!image(l.gift)) errors.image = '主图';
    if (!validNumber('cost', l.cost)) errors.cost = '采购价';
    if (!validNumber('rsp', l.rsp)) errors.rsp = '零售价';
    if (!validNumber('qty', l.qty)) errors.qty = '预估量';
    if (present(l.available) && !validNumber('available', l.available)) errors.available = '可用量';
    return errors;
  }
  const issue = (l) => Object.values(issueFields(l));
  function problems(p, previous) {
    const list = [];
    const live = library();
    if (!lines(p).length) list.push({ msg: '请至少在一个坎级添加赠品' });
    for (const l of lines(p)) {
      const missing = issue(l);
      if (!previous?.lines[l.id] && !live.some((g) => g.id === l.gift.id && g.status === '有效'))
        missing.push('赠品无效或已从赠品库移除，请从坎级移除');
      if (missing.length)
        list.push({
          id: l.id,
          msg: `${uses(p, l.id)
            .map(({ t }) => t.n + ' 听礼')
            .join('、')} · ${l.gift.name} · 请检查${missing.join('、')}`,
        });
    }
    return list;
  }
  // Compare only the saved detail fields. Reordering a tier or saving another row is not an edit.
  function stampLineChanges(p, previous, at = time()) {
    const oldTiers = new Map(places(previous).map(({id, t}) => [id, t]));
    const values = (l, t) => JSON.stringify([
      t?.n, l.alias, l.productBrands, l.stages, l.shipper, l.material, l.materialOwner,
      String(l.qty), l.cost, l.rsp, l.available, l.memo, l.checks,
    ]);
    for (const {id, l, t} of places(p)) {
      const old = previous.lines[id];
      const submitted = previous.status !== p.status && p.status === '确认中' && !l.checks.brand?.ok;
      if (!old || submitted || values(l, t) !== values(old, oldTiers.get(id))) l.updatedAt = at;
    }
  }
  function lineTimes(p, l) {
    if (validTime(l.createdAt) && validTime(l.updatedAt)) return [l.createdAt, l.updatedAt];
    // Pre-v2.83 demo rows lack an added time. Use the plan's first event, bounded by
    // the earliest known line event. With no event at all, use the start of the period.
    const first = p.log?.findLast((event) => validTime(event.at))?.at;
    const events = [l.updatedAt, l.checks.brand?.at, l.checks.sf?.at, l.discussion?.at, l.sfDiscussion?.at]
      .filter(validTime).sort();
    const periodStart = (p.start || p.month + '-01').slice(0, 10) + ' 00:00';
    const created = validTime(l.createdAt) ? l.createdAt
      : [first, events[0]].filter(Boolean).sort()[0] || periodStart;
    const updated = validTime(l.updatedAt) ? l.updatedAt : [created, ...events].sort().at(-1);
    return [created, updated];
  }
  function log(p, action, who = operator.name) {
    p.log.unshift({ at: time(), who, action, version: p.version });
  }
  function copyMonth(a, m, source) {
    const p = plan(a, m), at = time();
    p.tiers = tiers(source).map((t) => {
      const selected = new Set(),
        refs = [];
      for (const old of t.refs) {
        const orig = source.lines[old];
        if (selected.has(orig.gift.id)) continue;
        selected.add(orig.gift.id);
        const l = makeLine(orig.gift, false, at);
        Object.assign(l, {
          alias: orig.alias,
          productBrands: [...(orig.productBrands || [])],
          stages: [...(orig.stages || [])],
          shipper: orig.shipper,
          material: orig.material,
          materialOwner: orig.materialOwner,
        });
        p.lines[l.id] = l;
        refs.push(l.id);
      }
      return { n: t.n, refs };
    });
    return p;
  }
  const sampleTiers = [
    { 3: [1, 2, 3, 14], 6: [4, 5, 6, 15, 2, 17], 12: [7, 8, 16], 2: [50, 9], 4: [10, 11], 8: [12, 13] },
    { 3: [18, 19, 20, 52, 26, 27, 28, 15], 6: [21, 22, 23, 12, 29, 30, 31, 32], 12: [25, 24, 34, 33] },
    { 2: [35, 54], 3: [36, 37], 4: [38, 39], 6: [41, 40], 12: [42, 24] },
    { 4: [43, 44, 55], 6: [24, 45, 46], 12: [47, 48] },
    { 2: [49] },
  ];
  // Explicit examples. Other samples may use the same shipper with a brand-owned code.
  function sampleOwner(l) {
    return ['d1-1-28', 'd0-3-10', 'd1-3-28', 'd0-4-10'].includes(l.id) ? 'sf' : 'brand';
  }
  // Loaded only by the example link, outside the five December plans.
  function sfExample() {
    const p = plan(
      baseActivities.find((a) => a.code === 'DEMO_SF_ROLES'),
      '2027-01',
    );
    p.id = 'sf-demo';
    p.tiers = blankTiers([3, 6]);
    for (const [id, owner, qty] of [
      ['SP-SF01', 'brand', 100],
      ['SP0010', 'sf', 200],
      ['SP0016', 'brand', 150],
    ]) {
      const gift = catalog.find((g) => g.id === id),
        l = makeLine(gift);
      Object.assign(l, {
        materialOwner: owner,
        qty,
        available: 350,
      });
      p.lines[l.id] = l;
      p.tiers[id === 'SP0016' ? 1 : 0].refs.push(l.id);
    }
    submit(p);
    log(p, '提交顺丰确认示例');
    return p;
  }
  function seed() {
    return {
      seq: 0,
      plans: campaigns.map((a, i) => {
        const p = plan(a, '2026-12'), at = '2026-11-23 15:36';
        p.tiers = Object.entries(sampleTiers[i]).map(([n, photos]) => ({
          n: +n,
          refs: photos.map((photo) => {
            const g = catalog.find((x) => x.photo === photo),
              l = makeLine(g, true, at);
            l.id = 'd' + i + '-' + n + '-' + photo;
            l.materialOwner = sampleOwner(l);
            l.qty = 100 * (1 + ((photo * 3) % 15));
            if (!i && photo === 3) l.available = 500;
            // An intentionally cleared quantity demonstrates the supply warning.
            if (!i && photo === 17) Object.assign(l, { available: '', cleared: { available: true } });
            if (photo === 4 || photo === 23) l.material = '00179854';
            p.lines[l.id] = l;
            return l.id;
          }),
        }));
        p.id = 'sample' + i;
        p.status = ['草稿', '确认中', '确认通过', '确认通过', '确认通过'][i];
        if (i)
          tasks(p).forEach(({ l, role }, idx) => {
            if (i !== 1 || (idx > 1 && role === 'brand')) decide(p, l, true, '', '', at, role);
          });
        p.log = [{ at, who: '业务运营', version: 1, action: '载入月度演示方案' }];
        return p;
      }),
    };
  }
  return {
    key,
    sfAccount,
    operator,
    nextMonth,
    discuss,
    submission,
    reviewChanged,
    selectionChange,
    hasSelectionChanges,
    revise,
    needsSF,
    ownerName,
    clearChanged,
    uid,
    read,
    serialize,
    load,
    clone,
    time,
    validTime,
    unique,
    days,
    statuses,
    taskStatuses,
    discussionKey,
    hasDiscussion,
    products,
    activities,
    library,
    legacyGiftCode,
    giftRef,
    productType,
    productTypes,
    image,
    images,
    plan,
    tiers,
    prepareTiers,
    makeLine,
    prefillDraft,
    selectGifts,
    stampLineChanges,
    lineTimes,
    places,
    lines,
    uses,
    clean,
    present,
    amount,
    validNumber,
    gap,
    supplyBalance,
    stats,
    vendors,
    brandProfiles,
    brandProgress,
    checkRole,
    checkStatus,
    abnormal,
    queryPlans,
    reportRows,
    progressSummary,
    exportable,
    tasks,
    giftIdentity,
    confirmedLibrary,
    editConfirmation,
    decide,
    refreshStatus,
    submit,
    locked,
    editable,
    issue,
    issueFields,
    problems,
    log,
    copyMonth,
    seed,
    sfExample,
    signature,
  };
})();
