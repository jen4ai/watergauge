import type { SectorStyleGroup } from '../types/cnRotation.js';

export interface ShenwanSectorDef {
  code: string;
  name: string;
  styleGroup: SectorStyleGroup;
  aliases?: string[];
}

export const STYLE_GROUP_META: Record<SectorStyleGroup, { label: string; shortLabel: string }> = {
  tech_growth: { label: '科技成长', shortLabel: '科技' },
  manufacturing_new_energy: { label: '高端制造与新能源', shortLabel: '制造' },
  cyclical_resource: { label: '顺周期与资源', shortLabel: '周期' },
  consumer_health: { label: '大消费与医药', shortLabel: '消费医药' },
  finance_property: { label: '金融与地产', shortLabel: '金融地产' },
  dividend_utility: { label: '红利公用与基建', shortLabel: '红利公用' },
};

export const SHENWAN_31_SECTORS: ShenwanSectorDef[] = [
  // 科技成长 (4)
  { code: 'BK1201', name: '电子', styleGroup: 'tech_growth', aliases: ['半导体', '元件', '消费电子', '光学光电子', '其他电子'] },
  { code: 'BK1207', name: '计算机', styleGroup: 'tech_growth', aliases: ['软件开发', 'IT服务', '计算机设备'] },
  { code: 'BK1215', name: '通信', styleGroup: 'tech_growth', aliases: ['通信设备', '通信服务', '通信网络'] },
  { code: 'BK0486', name: '传媒', styleGroup: 'tech_growth', aliases: ['游戏', '影视院线', '广告营销', '数字媒体', '出版', '电视广播'] },

  // 高端制造与新能源 (4)
  { code: 'BK1200', name: '电力设备', styleGroup: 'manufacturing_new_energy', aliases: ['电网设备', '电池', '光伏设备', '风电设备', '电机', '其他电源设备'] },
  { code: 'BK1205', name: '机械设备', styleGroup: 'manufacturing_new_energy', aliases: ['自动化设备', '专用设备', '通用设备', '工程机械', '轨交设备'] },
  { code: 'BK1204', name: '国防军工', styleGroup: 'manufacturing_new_energy', aliases: ['航空装备', '航天装备', '军工电子', '航海装备', '地面兵装'] },
  { code: 'BK1211', name: '汽车', styleGroup: 'manufacturing_new_energy', aliases: ['汽车零部件', '乘用车', '商用车', '摩托车', '汽车服务'] },

  // 顺周期与资源 (6)
  { code: 'BK0478', name: '有色金属', styleGroup: 'cyclical_resource', aliases: ['工业金属', '小金属', '贵金属', '能源金属', '金属新材料'] },
  { code: 'BK1206', name: '基础化工', styleGroup: 'cyclical_resource', aliases: ['化学制品', '化学原料', '农化制品', '塑料', '化学纤维', '橡胶', '非金属材料'] },
  { code: 'BK0479', name: '钢铁', styleGroup: 'cyclical_resource', aliases: ['普钢', '特钢', '冶钢原料'] },
  { code: 'BK0437', name: '煤炭', styleGroup: 'cyclical_resource', aliases: ['煤炭开采', '焦炭'] },
  { code: 'BK0464', name: '石油石化', styleGroup: 'cyclical_resource', aliases: ['油服工程', '油气开采', '炼化及贸易'] },
  { code: 'BK1208', name: '建筑材料', styleGroup: 'cyclical_resource', aliases: ['水泥', '玻璃玻纤', '装修建材'] },

  // 大消费与医药 (9)
  { code: 'BK0438', name: '食品饮料', styleGroup: 'consumer_health', aliases: ['白酒', '饮料乳品', '食品加工', '休闲食品', '调味发酵品', '非白酒'] },
  { code: 'BK1216', name: '医药生物', styleGroup: 'consumer_health', aliases: ['化学制药', '中药', '医疗器械', '医疗服务', '生物制品', '医药商业'] },
  { code: 'BK0456', name: '家用电器', styleGroup: 'consumer_health', aliases: ['白色家电', '黑色家电', '小家电', '厨卫电器', '家电零部件', '照明设备'] },
  { code: 'BK0433', name: '农林牧渔', styleGroup: 'consumer_health', aliases: ['养殖业', '种植业', '饲料', '农产品加工', '渔业', '动物保健', '林业'] },
  { code: 'BK1213', name: '商贸零售', styleGroup: 'consumer_health', aliases: ['一般零售', '互联网电商', '专业连锁', '贸易', '旅游零售'] },
  { code: 'BK1214', name: '社会服务', styleGroup: 'consumer_health', aliases: ['旅游及景区', '酒店餐饮', '教育', '专业服务', '体育'] },
  { code: 'BK0436', name: '纺织服饰', styleGroup: 'consumer_health', aliases: ['服装家纺', '纺织制造', '饰品'] },
  { code: 'BK1212', name: '轻工制造', styleGroup: 'consumer_health', aliases: ['家居用品', '包装印刷', '造纸', '文娱用品'] },
  { code: 'BK1035', name: '美容护理', styleGroup: 'consumer_health', aliases: ['化妆品', '个护用品', '医疗美容'] },

  // 金融与地产 (3)
  { code: 'BK1283', name: '银行', styleGroup: 'finance_property', aliases: ['国有大型银行', '股份制银行', '城商行', '农商行'] },
  { code: 'BK1203', name: '非银金融', styleGroup: 'finance_property', aliases: ['证券', '保险', '多元金融'] },
  { code: 'BK1202', name: '房地产', styleGroup: 'finance_property', aliases: ['房地产开发', '房地产服务'] },

  // 红利公用与基建 (5)
  { code: 'BK0427', name: '公用事业', styleGroup: 'dividend_utility', aliases: ['电力', '燃气'] },
  { code: 'BK1210', name: '交通运输', styleGroup: 'dividend_utility', aliases: ['航运港口', '物流', '铁路公路', '航空机场'] },
  { code: 'BK1209', name: '建筑装饰', styleGroup: 'dividend_utility', aliases: ['基础建设', '专业工程', '装修装饰', '房屋建设', '工程咨询服务'] },
  { code: 'BK0728', name: '环保', styleGroup: 'dividend_utility', aliases: ['环境治理', '环保设备'] },
  { code: 'BK1217', name: '综合', styleGroup: 'dividend_utility', aliases: ['综合Ⅱ'] },
];

export const SHENWAN_SECTOR_MAP: Record<string, ShenwanSectorDef> = Object.fromEntries(
  SHENWAN_31_SECTORS.map((s) => [s.code, s])
);

export const STYLE_INDEX_DEFS = [
  { code: '000300', secid: '1.000300', name: '沪深300' },
  { code: '000852', secid: '1.000852', name: '中证1000' },
  { code: '399006', secid: '0.399006', name: '创业板指' },
  { code: '000688', secid: '1.000688', name: '科创50' },
  { code: '000922', secid: '1.000922', name: '中证红利' },
] as const;

/**
 * Exclude index constituents, cross-border flows, market-cap buckets, financial screens,
 * yesterday limit-up artifacts, and exact industry sub-boards when selecting Hot Concepts.
 */
export const CONCEPT_NOISE_REGEX =
  /^(沪股通|深股通|融资融券|转融券标的|富时罗素|MSCI|标普|标准普尔|HS300|上证\d+|深证\d+|深成\d+|中证\d+|创业板|科创板|大盘股|中盘股|小盘股|权重股|大盘成长|中盘成长|百元股|高价股|低价股|破净股|微盘股|昨日|今日|连板|多板|涨停|高振幅|机构重仓|基金重仓|基金减仓|基金新进|社保重仓|QFII|北上|外资|证金|汇金|央国企改革|国企改革|专精特新|高股息|茅指数|宁组合|东方财富热股|行业龙头|预增|预盈|预亏|连续亏损|亏损股|ST|风险提示|定增|增发|回购|股权激励|解禁|分红|高市净率|高市盈率|低市盈率|破发|破增发|新股|次新)/i;

/**
 * Normalize EastMoney limit-up pool `hybk` (usually Level-2 or Level-1 industry name)
 * back to one of the 31 Shenwan Level-1 industry names.
 */
export function resolveShenwanIndustryName(rawHybk: string | undefined | null): string | null {
  if (!rawHybk) return null;
  const cleaned = rawHybk.replace(/[ⅡⅢ]+$/g, '').trim();
  if (!cleaned) return null;

  for (const sector of SHENWAN_31_SECTORS) {
    if (cleaned === sector.name) return sector.name;
  }
  for (const sector of SHENWAN_31_SECTORS) {
    if (sector.aliases?.some((a) => cleaned === a || cleaned.includes(a) || a.includes(cleaned))) {
      return sector.name;
    }
  }
  return null;
}
