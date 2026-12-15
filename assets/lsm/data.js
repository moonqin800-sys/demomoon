(function (root) {
  'use strict';
  const activities = [
    ['B_26M12HJ', '皇家冬日主题买赠', '主题买赠'],
    ['CR_EMD_26', 'EMD 会员种草礼', '会员活动'],
    ['L_HQR_26', 'HQR 幸运抽奖', '抽奖活动'],
    ['B_26M12YY', '源悦全国主题买赠', '主题买赠'],
    ['CR_ZDLH_26', '转段礼·皇家 2 转 3', '转段活动'],
    ['R_MMFP_26', '妈妈粉体验派样', '试用活动'],
    ['B_26WX_01', '冬季新客见面礼', '会员活动'],
    ['CR_FG_26', 'FrisoGo 亲子积分兑礼', '积分兑换'],
    ['B_NY_27', '新年成长礼遇', '主题买赠'],
    ['CR_SPR_27', '春日会员专享礼', '会员活动'],
    ['L_GIFT_27', '新春礼盒抽奖', '抽奖活动'],
    ['CR_SUM_26', '夏日亲子体验营', '会员活动'],
  ].map(([code, name, type]) => ({ code, name, type }));
  const gifts = [
    ['SW_SF_CUP', '儿童保温杯', 'SF001', '顺丰仓', 'Sales-SMKT'],
    ['SW_GB_04', '儿童手推车', 'GB63918', '好孩子', 'Sales-Premium'],
    ['SW_SF_SET', '亲子出游套组', 'SET012', '顺丰仓', 'Sales-SMKT'],
    ['ZP_PRE_3', '皇家 3 段 400g', 'P4061_N', '宏沃', 'Sales-NU'],
    ['SW_SF_BLK', '益智积木', 'SF002', '顺丰仓', 'Sales-SMKT'],
    ['SW_SF_BAG', '便携收纳包', 'SF003', '顺丰仓', 'FrisoGo'],
    ['SW_HAPE_01', '木质拼图', 'HP1208', 'Hape', 'Sales-SMKT'],
    ['ZP_MUM_40', '妈妈粉 400g', 'MUM400', '宏沃', 'Digital-CRM'],
    ['SW_SF_RUG', '野餐垫', 'SF004', '顺丰仓', 'Sales-SMKT'],
    ['SW_SF_SPOON', '辅食软勺', 'SF005', '顺丰仓', 'FrisoGo'],
  ].map(([code, name, material, shipper, dept]) => ({ code, name, material, shipper, dept }));
  const regions = [
    '上海市 / 上海市 / 徐汇区',
    '江苏省 / 南京市 / 鼓楼区',
    '浙江省 / 杭州市 / 西湖区',
    '广东省 / 深圳市 / 南山区',
    '北京市 / 北京市 / 朝阳区',
    '四川省 / 成都市 / 武侯区',
    '上海市 / 上海市 / 浦东新区',
    '浙江省 / 宁波市 / 鄞州区',
  ];
  function time(date = new Date()) {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  }
  const day = (date) => time(date).slice(0, 10);
  function seed() {
    const now = new Date(),
      date = day(now),
      batch = date.replaceAll('-', '');
    const created = day(new Date(+now - 9 * 86400000)) + ' 10:16:28';
    const initial = { by: '活动运营', created, updated: created, enabled: true };
    const white = activities.slice(0, 9).map(({ code, name }, i) => ({
      ...initial,
      code,
      name,
      id: 'w' + i,
      enabled: i !== 8,
      note: [
        '冬季常规发货',
        '会员赠礼',
        '抽奖奖品',
        '全国主题活动',
        '转段活动',
        '派样活动',
        '新客活动',
        '积分兑换',
        '待确认活动档期',
      ][i],
    }));
    const black = [
      [0, 'gift', 1, '赠品更换中'],
      [1, 'material', 4, '物料编码待复核'],
      [6, 'activity', null, '由合作方安排配送'],
      [11, 'activity', null, '活动已结束'],
    ].map(([a, kind, g, note], i) => ({
      ...initial,
      id: 'b' + i,
      code: activities[a].code,
      name: activities[a].name,
      kind,
      note,
      gift: kind === 'gift' ? gifts[g].code : '',
      giftName: kind === 'gift' ? gifts[g].name : '',
      material: kind === 'material' ? gifts[g].material : '',
    }));
    // Only review categories are retained from the historical workbook. No real codes or names.
    const reviews = {
      缺少备注: [
        90, 91, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113,
        114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132,
      ],
      历史地址异常: [70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86],
    };
    for (let i = 1; i <= 173; i++) {
      const review = Object.keys(reviews).find((k) => reviews[k].includes(i)) || '';
      const suffix = String(i).padStart(3, '0');
      black.push({
        ...initial,
        id: 'sample' + i,
        sample: true,
        kind: 'activity',
        code: 'DEMO_HIS_' + suffix,
        name: '历史活动 ' + suffix,
        enabled: !review,
        review,
        gift: '',
        giftName: '',
        material: '',
        note: review === '缺少备注' ? '' : review || '历史清单（脱敏）',
        sourceBy: '历史清单',
      });
    }
    const orders = [];
    function add(a, g, extra = {}) {
      const i = orders.length,
        ac = activities[a],
        item = gifts[g];
      const fillAt = new Date(+now - (120 - i) * 60000);
      orders.push({
        id: String(25354720 - i),
        code: ac.code,
        name: ac.name,
        type: ac.type,
        batch: batch + ['_SYS', '_SYS', '_LSM'][i % 3],
        gift: item.code,
        giftName: item.name,
        material: item.material,
        shipper: item.shipper,
        dept: item.dept,
        factor: g === 9 ? 2 : 1,
        qty: i === 0 ? 3 : i % 6 === 4 ? 2 : 1,
        source: '活动',
        status: '可下发',
        sentAt: '',
        phone: String(19900000001 + i),
        register: String(18800000001 + i),
        region: regions[i % regions.length],
        filled: time(fillAt),
        availableOn: date,
        parts:
          g === 2
            ? [
                ['SF001', 1],
                ['SF002', 2],
              ]
            : null,
        ...extra,
      });
    }
    const sequence = [
      [0, 0],
      [1, 7],
      [2, 2],
      [3, 1],
      [4, 3],
      [5, 4],
      [7, 5],
      [0, 6],
      [1, 8],
      [2, 9],
      [3, 0],
      [0, 2],
      [1, 5],
      [2, 1],
      [3, 4],
      [4, 7],
      [5, 6],
      [7, 9],
    ];
    for (let i = 0; i < 40; i++) {
      const [a, g] = sequence[i % sequence.length];
      add(
        a,
        g,
        i === 4 || i === 12 || i === 17
          ? {
              status: '已下发',
              execution: 'LSM' + batch + '01',
              sentAt: time(
                new Date(Math.max(Date.parse(date + 'T00:00:00+08:00'), +now - 60000 * (20 - i))),
              ),
            }
          : i === 7
            ? { status: '下发失败', error: '发货商未受理，请在原物流管理入口处理' }
            : i === 15
              ? { simulateFailure: true }
              : {},
      );
    }
    add(0, 1);
    add(1, 4);
    add(6, 0);
    add(8, 0);
    add(9, 5);
    add(10, 6);
    add(11, 7);
    add(0, 0, { source: 'ToC' });
    add(0, 0, { source: 'ToB' });
    add(0, 3, { shipper: '睿思' });
    for (const shipper of ['美泰', '中信', '好孩子', 'Hape'])
      add(3, 1, { dept: 'Digital-CRM', shipper });
    for (const hold of ['已取消', '已拦截', '总部禁发', '暂停下发']) add(1, 5, { hold });
    return {
      version: 1,
      revision: 0,
      white,
      black,
      orders,
      stock: { 'Sales-SMKT|SF001': 8, 'Sales-SMKT|SF002': 7, 'FrisoGo|SF003': 12, 'FrisoGo|SF005': 0 },
      pending: null,
      history: [],
    };
  }
  root.LsmData = { activities, gifts, regions, seed, time, day };
})(globalThis);
