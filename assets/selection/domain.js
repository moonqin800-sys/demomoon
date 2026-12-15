// A placement references a stock line within one activity-month. Only the latter carries quantity.
const Selection = (() => {
  const key = 'csm-monthly-selection-v1';
  // 顺丰 can supply a gift or verify its code for another brand. Only the latter needs an extra task.
  const sfAccount = '顺丰';
  const needsSF = (l) => l.materialOwner === 'sf' && l.gift.supplier !== sfAccount;
  const ownerName = (l) =>
    l.materialOwner === 'sf' ? sfAccount : l.materialOwner === 'brand' ? l.gift.supplier : '待选择';
  const statuses = ['草稿', '审核中', '已退回', '审核通过'];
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
  const clone = (x) => structuredClone(x);
  const unique = (a) => [...new Set(a)];
  const read = (k, fallback = []) => {
    const s = localStorage.getItem(k);
    return s ? JSON.parse(s) : fallback;
  };
  const days = (m) => [m + '-01', m + '-' + new Date(...m.split('-').map(Number), 0).getDate()];
  const period = (a, m) => {
    const [start, end] = days(m);
    return [
      (a.start || '').slice(0, 10) > start ? a.start.slice(0, 10) : start,
      (a.end || '').slice(0, 10) && a.end.slice(0, 10) < end ? a.end.slice(0, 10) : end,
    ];
  };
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
    ['新年礼遇 · 顺丰审核示例', 'DEMO_SF_ROLES', '皇家'],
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
    status: '已上架',
    rsp,
  }));
  catalog.push({
    id: 'SP-SF01',
    name: '随行保温杯',
    model: 'SF-C350',
    productType: '水杯',
    supplier: sfAccount,
    shipper: sfAccount,
    shipperCode: '00062011',
    status: '已上架',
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
    '儿童保温杯',
    '婴儿安抚玩具',
    '便携收纳包',
    '儿童餐具套装',
    '益智积木',
    '亲子帆布袋',
    '婴儿浴巾',
    '儿童水杯',
  ].map((name, i) => ({
    id: 'BG' + String(i + 1).padStart(5, '0'),
    name,
    updated: '2026-12-01 10:00',
    productType: ['水杯', '玩具', '箱包', '餐具', '玩具', '箱包', '家纺', '水杯'][i],
    model: 'MODEL-' + (101 + i),
    supplier: i % 2 ? '好孩子' : 'Friso',
    supplierCode: 'SUP-00' + i,
    shipper: i % 2 ? '好孩子' : '顺丰',
    shipperCode: 'SHIP-00' + i,
    status: i === 3 ? '已下架' : '已上架',
    image:
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#eff6fc"/><text x="120" y="125" text-anchor="middle" font-size="22" fill="#26528c">${name}</text></svg>`,
      ),
  }));
  // Older gifts and frozen activity versions may only carry the original classification.
  const productType = (g) => g.productType || g.subtype?.replace(/^[^_]+_/, '') || g.category || '';
  const productTypes = unique(catalog.map(productType));
  // The upload form and both activity pickers use one record per gift ID.
  function library() {
    const saved = read('brand-gifts-v1', legacy);
    const ids = new Set(saved.map((g) => g.id));
    return [...saved, ...catalog.filter((g) => !ids.has(g.id))].map((g) => ({
      ...g,
      productType: productType(g),
      direct: g.direct || (g.shipper && g.shipperCode ? '是' : '否'),
      supplier: normalizeVendor(g.supplier),
      shipper: normalizeVendor(g.shipper),
    }));
  }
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
    return JSON.stringify({ schema: 3, seq: state.seq, plans: state.plans, assets }, (k, v) => {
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
    for (const p of data.plans) {
      for (const v of [p, ...p.history]) {
        for (const l of Object.values(v.lines)) {
          if (data.assets?.[l.gift.image]) l.gift.image = data.assets[l.gift.image];
          if (l.gift.extraImages)
            l.gift.extraImages = l.gift.extraImages.map((src) => data.assets?.[src] || src);
          if ((data.schema || 1) < 3) {
            // Old reviews covered the material number. Do not infer ownership from the carrier.
            delete l.checks.sf;
            const demo =
              v === p &&
              v.version === 1 &&
              v.log.length === 1 &&
              v.log[0].action === '载入月度演示方案' &&
              ['草稿', '审核中'].includes(v.status);
            l.materialOwner = demo
              ? sampleOwner(l)
              : editable(v) && l.gift.supplier !== sfAccount && l.shipper !== l.gift.supplier
                ? ''
                : 'brand';
            if (l.checks.brand && (data.schema !== 2 || needsSF(l))) l.checks.brand.sig = signature(v, l);
          }
        }
        if ((data.schema || 1) < 3 && v.status !== '草稿') refreshStatus(v);
      }
    }
    delete data.assets;
    return data;
  }
  const scene = (p, name = '常规买赠') => ({
    id: uid(),
    name,
    brands: [p.brand],
    stages: p.brand === '妈妈粉' ? ['孕期'] : ['2段', '3段'],
    channel: '线下',
    customer: '常规客户',
    spec: '800g',
    rule: '按对应听数赠送指定实物赠品',
    start: p.start,
    end: p.end,
    tiers: [3, 6, 12].map((n) => ({ n, note: '', refs: [] })),
  });
  function plan(a, month) {
    const [start, end] = period(a, month);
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
      scenes: [],
      lines: {},
      log: [],
      history: [],
    };
    p.scenes.push(scene(p));
    return p;
  }
  function makeLine(g, useReference = true) {
    return {
      id: uid(),
      gift: snapshot(g),
      alias: g.name,
      shipper: g.shipper || '',
      material: g.shipperCode || '',
      materialOwner: g.supplier === sfAccount || (g.shipperCode && g.supplier === g.shipper) ? 'brand' : '',
      cost: useReference ? (g.cost ?? '') : '',
      rsp: useReference ? (g.rsp ?? '') : '',
      available: useReference ? (g.available ?? '') : '',
      qty: '',
      po: '',
      memo: '',
      checks: {},
    };
  }
  const places = (p) =>
    p.scenes.flatMap((s) => s.tiers.flatMap((t) => t.refs.map((id, i) => ({ s, t, id, i, l: p.lines[id] }))));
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
      rejected: items.some((t) => t.check?.ok === false),
    }));
  }
  function signature(p, l, role = 'brand') {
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
    // Include the placement context reviewed by this brand, but exclude internal cost and PO.
    const usage = uses(p, l).map(({ s, t }) => [
      s.name,
      s.start,
      s.end,
      s.channel,
      s.customer,
      s.spec,
      s.brands,
      s.stages,
      s.rule,
      t.n,
      t.note,
    ]);
    return JSON.stringify([
      l.gift.id,
      l.gift.supplier,
      l.gift.supplierCode,
      l.alias,
      l.shipper,
      needsSF(l) ? null : l.material,
      l.qty,
      l.available,
      l.rsp,
      usage,
    ]);
  }
  function decide(p, l, ok, remark = '', canSupply = '', at = time(), role = 'brand') {
    if (role === 'sf' && !needsSF(l)) throw Error('该物料号随赠品一并审核');
    const by = role === 'sf' ? sfAccount : l.gift.supplier;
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
    p.status = all.some((t) => t.check?.ok === false)
      ? '已退回'
      : all.length && all.every(passed)
        ? '审核通过'
        : '审核中';
  }
  function submit(p) {
    for (const l of lines(p)) clearChanged(p, l);
    for (const t of tasks(p)) if (!passed(t)) delete t.l.checks[t.role];
    refreshStatus(p);
  }
  const locked = (p) => p.status === '审核通过';
  function exportable(p) {
    if (!p || !locked(p)) return false;
    const all = tasks(p);
    return all.length > 0 && all.every(passed) && lines(p).every((l) => !issue(l).length);
  }
  const editable = (p) => ['草稿', '已退回'].includes(p.status);
  function issue(l) {
    return [
      !l.alias.trim() && '展示名称',
      !l.shipper.trim() && '发货商',
      !l.material.trim() && '发货物料号',
      !['brand', 'sf'].includes(l.materialOwner) && '物料号归属',
      !image(l.gift) && '主图',
      ...['cost', 'rsp', 'qty', 'available', 'po'].map((k, i) => {
        const v = l[k];
        return (
          (!present(v) ? i < 3 : !validNumber(k, v)) && ['采购价', '零售价', '预估量', '可用量', '剩余 PO'][i]
        );
      }),
    ].filter(Boolean);
  }
  function problems(p) {
    const list = [];
    const live = library();
    if (!p.scenes.length) list.push({ msg: '请添加活动场景' });
    for (const s of p.scenes) {
      if (!s.tiers.some((t) => t.refs.length)) list.push({ sid: s.id, msg: s.name + ' 尚未选择赠品' });
      if (s.start > s.end || s.start < p.start || s.end > p.end)
        list.push({ sid: s.id, msg: s.name + ' 的时间超出活动周期' });
    }
    for (const l of lines(p)) {
      const missing = issue(l);
      if (!live.some((g) => g.id === l.gift.id && g.status === '已上架'))
        missing.push('已下架或已移除，请替换');
      if (missing.length) list.push({ id: l.id, msg: `${l.gift.name} · 请检查${missing.join('、')}` });
    }
    return list;
  }
  function log(p, action, who = '业务运营') {
    p.log.unshift({ at: time(), who, action, version: p.version });
  }
  function revise(p) {
    const { history, ...v } = p;
    p.history.push(clone(v));
    p.version++;
    p.status = '草稿';
    for (const line of lines(p)) line.checks = {};
    log(p, '基于已通过的版本创建修订版');
  }
  function copyMonth(a, m, source) {
    const p = plan(a, m);
    p.scenes = clone(source.scenes);
    const remap = new Map();
    for (const s of p.scenes) {
      s.id = uid();
      s.start = p.start;
      s.end = p.end;
      for (const t of s.tiers)
        t.refs = t.refs.map((old) => {
          if (!remap.has(old)) {
            const orig = source.lines[old],
              l = makeLine(orig.gift, false);
            Object.assign(l, {
              alias: orig.alias,
              shipper: orig.shipper,
              material: orig.material,
              materialOwner: orig.materialOwner,
            });
            p.lines[l.id] = l;
            remap.set(old, l.id);
          }
          return remap.get(old);
        });
    }
    return p;
  }
  const scenarios = [
    [
      ['常规买赠', { 3: [1, 2, 3], 6: [4, 5, 6], 12: [7, 8] }],
      ['山姆专享', { 3: [14], 6: [15, 2], 12: [8, 16] }],
      ['沃尔玛专享', { 6: [17] }],
      ['清货买赠', { 2: [50, 9], 4: [10, 11], 8: [12, 13] }],
      ['南区清货', { 2: [50, 9], 4: [10, 11] }],
      ['BD 买赠', { 3: [1, 2, 3], 6: [4, 5, 6], 12: [7, 8] }],
    ],
    [
      ['常规买赠', { 3: [18, 19, 20, 52], 6: [21, 22, 23, 12], 12: [25, 24] }],
      ['TOP NKA', { 3: [26, 27, 28, 15], 6: [29, 30, 31, 32], 12: [34, 33] }],
      ['无人门店', { 3: [18, 19, 20, 52], 6: [21, 22, 23, 12] }],
    ],
    [
      ['常规买赠', { 2: [35, 54], 3: [36, 37], 4: [38, 39], 6: [41, 40], 12: [42, 24] }],
      ['无人门店', { 2: [35, 54], 4: [38, 39] }],
      ['BD 买赠', { 2: [35, 54], 4: [38, 39], 6: [41, 40] }],
    ],
    [['常规买赠', { 4: [43, 44, 55], 6: [24, 45, 46], 12: [47, 48] }]],
    [['线下及 BD', { 2: [49] }]],
  ];
  // Explicit examples. Other samples may use the same shipper with a brand-owned code.
  function sampleOwner(l) {
    return ['d1-1-28', 'd0-3-10'].includes(l.id) ? 'sf' : 'brand';
  }
  // Loaded only by the example link, outside the five December plans.
  function sfExample() {
    const p = plan(
      baseActivities.find((a) => a.code === 'DEMO_SF_ROLES'),
      '2027-01',
    );
    p.id = 'sf-demo';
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
        cost: gift.cost ?? Math.round(gift.rsp * 0.46),
      });
      p.lines[l.id] = l;
      p.scenes[0].tiers[id === 'SP0016' ? 1 : 0].refs.push(l.id);
    }
    submit(p);
    log(p, '提交顺丰审核示例');
    return p;
  }
  function seed() {
    return {
      seq: 0,
      plans: campaigns.map((a, i) => {
        const p = plan(a, '2026-12');
        p.scenes = scenarios[i].map(([title, groups], j) => {
          const s = scene(p, title);
          s.customer = j ? title : '常规客户';
          if (title.includes('BD')) s.channel = title === '线下及 BD' ? '线下及 BD' : 'BD';
          if (title.includes('清货') || (title === 'BD 买赠' && i === 0)) s.stages.push('4段');
          if (title === '沃尔玛专享') s.stages = ['3段'];
          if (title === '山姆专享')
            s.rule = '2段购买 3 / 6 / 12 听加送源悦 2段 400g，3段购买 6 / 12 听送实物赠品';
          if (title.includes('清货')) s.rule = '按对应听数送实物赠品，效期判定月份为 2026 年 12 月';
          s.tiers = Object.entries(groups).map(([n, photos]) => ({
            n: +n,
            note: i === 2 && +n === 3 ? '山姆专享' : i === 1 && +n === 12 ? '仅部分客户' : '',
            refs: photos.map((photo) => {
              const prev = Object.values(p.lines).find((l) => l.gift.photo === photo);
              if (prev && !['南区清货', '山姆专享'].includes(title)) return prev.id;
              const g = catalog.find((x) => x.photo === photo),
                l = makeLine(g);
              l.id = 'd' + i + '-' + j + '-' + photo;
              l.materialOwner = sampleOwner(l);
              l.cost = Math.round(g.rsp * 0.46);
              l.rsp = g.rsp;
              l.qty = 100 * (1 + ((photo * 3 + j) % 15));
              l.available = 2500;
              if (!i && photo === 3) l.available = 500;
              if (!i && photo === 17) l.available = '';
              if (!i && photo === 14) l.po = 200;
              if (photo === 4 || photo === 23) l.material = '00179854';
              p.lines[l.id] = l;
              return l.id;
            }),
          }));
          return s;
        });
        p.id = 'sample' + i;
        p.status = ['草稿', '审核中', '审核通过', '审核通过', '审核通过'][i];
        const at = '2026-11-23 15:36';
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
    needsSF,
    ownerName,
    clearChanged,
    uid,
    read,
    serialize,
    load,
    clone,
    time,
    unique,
    days,
    period,
    statuses,
    products,
    activities,
    library,
    productType,
    productTypes,
    image,
    images,
    plan,
    scene,
    makeLine,
    places,
    lines,
    uses,
    clean,
    present,
    amount,
    validNumber,
    gap,
    stats,
    vendors,
    brandProgress,
    exportable,
    tasks,
    decide,
    refreshStatus,
    submit,
    locked,
    editable,
    issue,
    problems,
    log,
    revise,
    copyMonth,
    seed,
    sfExample,
    signature,
  };
})();
