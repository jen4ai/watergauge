import { describe, expect, it } from 'vitest';
import { SHENWAN_31_SECTORS, resolveShenwanIndustryName } from '../../src/config/cnSectors.js';
import type { SeriesPoint } from '../../src/types/liquidity.js';
import type { EmBoardSnapshot, EmHotConceptRaw } from '../sources/eastmoney-sectors.js';
import {
  analyzeHotConcepts,
  analyzeSectors,
  buildMacroLiquidityContext,
  classifyRotationQuadrant,
  classifyVolumePricePattern,
  computeSentimentSnapshot,
  generateNextDayPlan,
  type SectorRawInput,
} from './cn-rotation.js';

function makeSnapshot(overrides: Partial<EmBoardSnapshot>): EmBoardSnapshot {
  return {
    code: 'BK1201',
    name: '电子',
    close: 5000,
    pct1d: 1.5,
    turnoverYuan: 1000e8,
    turnoverRate: 2.5,
    volumeRatio: 1.2,
    totalMarketCapYuan: 5e12,
    floatMarketCapYuan: 3e12,
    mainFlow1dYuan: 20e8,
    mainFlowRatio1dPct: 2.0,
    advancers: 80,
    decliners: 20,
    flat: 5,
    leaderName: '龙头A',
    leaderCode: '600000',
    leaderPct: 9.9,
    ...overrides,
  };
}

describe('CN Sector Rotation & Strategy Engine', () => {
  it('resolves Shenwan 31 Level-1 industries and Level-2 aliases accurately', () => {
    expect(SHENWAN_31_SECTORS).toHaveLength(31);
    expect(resolveShenwanIndustryName('IT服务Ⅱ')).toBe('计算机');
    expect(resolveShenwanIndustryName('白酒Ⅲ')).toBe('食品饮料');
    expect(resolveShenwanIndustryName('半导体')).toBe('电子');
    expect(resolveShenwanIndustryName('银行')).toBe('银行');
  });

  it('classifies market sentiment cycles across freezing, euphoria, and divergence', () => {
    const freezing = computeSentimentSnapshot(
      '2026-12-04',
      '2026-12-03',
      { advancers: 500, decliners: 4500, flat: 100 },
      {
        limitUpCount: 18,
        limitDownCount: 65,
        brokenLimitCount: 22,
        strongStockCount: 30,
        prevZtCount: 60,
        maxConsecutiveBoard: 2,
        consecutiveBoardCount: 3,
        sectorLimitUpCounts: {},
      }
    );
    expect(freezing.cycle).toBe('freezing_trial');
    expect(freezing.temperature).toBeLessThan(28);

    const euphoria = computeSentimentSnapshot(
      '2026-12-04',
      '2026-12-03',
      { advancers: 4100, decliners: 1000, flat: 100 },
      {
        limitUpCount: 110,
        limitDownCount: 3,
        brokenLimitCount: 15,
        strongStockCount: 180,
        prevZtCount: 80,
        maxConsecutiveBoard: 7,
        consecutiveBoardCount: 28,
        sectorLimitUpCounts: {},
      }
    );
    expect(euphoria.cycle).toBe('main_euphoria');
    expect(euphoria.temperature).toBeGreaterThanOrEqual(65);
    expect(euphoria.sealRatePct).toBeGreaterThan(80);
  });

  it('scores sectors across 4 dimensions, detects crowding, and assigns RRG quadrants', () => {
    expect(classifyRotationQuadrant(103, 102).quadrant).toBe('leading');
    expect(classifyRotationQuadrant(97, 102).quadrant).toBe('improving');
    expect(classifyRotationQuadrant(103, 98).quadrant).toBe('weakening');
    expect(classifyRotationQuadrant(96, 97).quadrant).toBe('lagging');

    expect(
      classifyVolumePricePattern({
        pct1d: 2.5,
        pct5d: 5.0,
        volumeRatio20d: 1.5,
        biasMa5Pct: 2.0,
        biasMa20Pct: 4.5,
        trendBullish: true,
        mainFlow1dBillion: 18,
        mainFlow5dBillion: 45,
      }).pattern
    ).toBe('breakout_volume');

    const dates = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const csi300: SeriesPoint[] = dates.map((d, i) => [d, 4000 + i * 2]);
    const totalTurnover: SeriesPoint[] = dates.map((d) => [d, 15000]);

    const strongInput: SectorRawInput = {
      code: 'BK1201',
      snapshot: makeSnapshot({ code: 'BK1201', name: '电子', pct1d: 3.1, advancers: 180, decliners: 20 }),
      kline: dates.map((d, i) => ({
        date: d,
        open: 1000 + i * 8,
        close: 1005 + i * 9,
        high: 1010 + i * 9,
        low: 998 + i * 8,
        volume: 1e7,
        turnoverYuan: i >= 27 ? 1200e8 : 700e8,
        amplitude: 2.0,
        pctChg: i === 29 ? 3.1 : 0.8,
        turnoverRate: 2.8,
      })),
      flow: dates.map((d) => ({
        date: d,
        mainNetYuan: 35e8,
        superLargeNetYuan: 20e8,
        mainNetPct: 3.5,
      })),
      limitUpCount: 6,
    };

    const weakInput: SectorRawInput = {
      code: 'BK1283',
      snapshot: makeSnapshot({
        code: 'BK1283',
        name: '银行',
        pct1d: -1.4,
        advancers: 5,
        decliners: 35,
        mainFlow1dYuan: -15e8,
      }),
      kline: dates.map((d, i) => ({
        date: d,
        open: 1000 - i * 3,
        close: 998 - i * 3,
        high: 1002 - i * 3,
        low: 994 - i * 3,
        volume: 5e6,
        turnoverYuan: 300e8,
        amplitude: 1.2,
        pctChg: -0.4,
        turnoverRate: 0.4,
      })),
      flow: dates.map((d) => ({
        date: d,
        mainNetYuan: -12e8,
        superLargeNetYuan: -8e8,
        mainNetPct: -4.0,
      })),
      limitUpCount: 0,
    };

    const { sectors, rotationHistory5d } = analyzeSectors([strongInput, weakInput], csi300, totalTurnover);
    expect(sectors).toHaveLength(2);
    expect(sectors[0].code).toBe('BK1201');
    expect(sectors[0].compositeScore).toBeGreaterThan(sectors[1].compositeScore);
    expect(sectors[0].quadrant).toBe('leading');
    expect(sectors[1].quadrant).toBe('lagging');
    expect(rotationHistory5d).toHaveLength(5);
  });

  it('identifies Hot Concepts Top 6 and computes potential scale & sustainability for new Top 3 entries', () => {
    const dates = Array.from({ length: 20 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const makeConcept = (
      code: string,
      name: string,
      pct1d: number,
      turnoverBillion: number,
      floatCapTrillion: number,
      stockCount: number,
      mainFlowBillion: number
    ): EmHotConceptRaw => ({
      snapshot: makeSnapshot({
        code,
        name,
        pct1d,
        turnoverYuan: turnoverBillion * 1e8,
        floatMarketCapYuan: floatCapTrillion * 1e12,
        totalMarketCapYuan: floatCapTrillion * 1.2 * 1e12,
        advancers: Math.round(stockCount * 0.8),
        decliners: Math.round(stockCount * 0.2),
        flat: 0,
        mainFlow1dYuan: mainFlowBillion * 1e8,
        turnoverRate: 3.5,
      }),
      kline: dates.map((d, i) => ({
        date: d,
        open: 1000 + i * 3,
        close: 1000 + i * 3 + (i === 19 ? pct1d * 10 : 1),
        high: 1020 + i * 3,
        low: 995 + i * 3,
        volume: 5e6,
        turnoverYuan: i === 19 ? turnoverBillion * 1e8 : turnoverBillion * 0.55e8,
        amplitude: 3.0,
        pctChg: i === 19 ? pct1d : 0.3,
        turnoverRate: 3.2,
      })),
      flow: dates.slice(-5).map((d) => ({
        date: d,
        mainNetYuan: mainFlowBillion * 1e8,
        superLargeNetYuan: mainFlowBillion * 0.6e8,
        mainNetPct: 3.0,
      })),
    });

    const rawConcepts: EmHotConceptRaw[] = [
      makeConcept('BK0800', '人工智能', 3.8, 1200, 3.2, 120, 45),
      makeConcept('BK1128', 'CPO概念', 3.2, 420, 0.8, 35, 18),
      makeConcept('BK0963', '商业航天', 2.9, 140, 0.28, 18, 4),
      makeConcept('BK1184', '人形机器人', 2.1, 350, 0.7, 40, 8),
      makeConcept('BK1137', '存储芯片', 1.6, 300, 0.6, 30, 5),
      makeConcept('BK0989', '储能概念', 1.2, 260, 0.9, 50, 2),
    ];

    const prevHot = [
      { code: 'BK0800', rank: 1 }, // stayed in top 3 -> NOT new Top 3
      { code: 'BK1184', rank: 2 },
      { code: 'BK1137', rank: 3 },
      { code: 'BK1128', rank: 5 }, // moved from rank 5 -> Top 3 -> IS new Top 3
    ];

    const result = analyzeHotConcepts(rawConcepts, 16000, -0.5, prevHot);
    expect(result).toHaveLength(6);
    expect(result[0].code).toBe('BK0800');
    expect(result[0].isNewTop3).toBe(false);
    expect(result[0].scaleAndSustainability).toBeNull();

    const cpo = result.find((c) => c.code === 'BK1128')!;
    expect(cpo.isNewTop3).toBe(true);
    expect(cpo.scaleAndSustainability).not.toBeNull();
    expect(cpo.scaleAndSustainability!.potentialScale.capacityTier).toBe('medium_rotation');

    const space = result.find((c) => c.code === 'BK0963')!;
    expect(space.isNewTop3).toBe(true);
    expect(space.scaleAndSustainability!.potentialScale.capacityTier).toBe('small_thematic');
  });

  it('generates appropriate next-day operational plans for opposing market regimes', () => {
    const dates = Array.from({ length: 25 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const expandingTurnover: SeriesPoint[] = dates.map((d, i) => [d, i === 24 ? 19000 : 14000]);
    const shrinkingTurnover: SeriesPoint[] = dates.map((d, i) => [d, i === 24 ? 7600 : 10500]);

    const macroExpand = buildMacroLiquidityContext(expandingTurnover, null, 72, {});
    const macroShrink = buildMacroLiquidityContext(shrinkingTurnover, null, 35, {});

    const sentHot = computeSentimentSnapshot(
      '2026-11-25',
      '2026-11-24',
      { advancers: 4000, decliners: 1000, flat: 100 },
      {
        limitUpCount: 95,
        limitDownCount: 4,
        brokenLimitCount: 15,
        strongStockCount: 150,
        prevZtCount: 70,
        maxConsecutiveBoard: 6,
        consecutiveBoardCount: 25,
        sectorLimitUpCounts: {},
      }
    );

    const sentCold = computeSentimentSnapshot(
      '2026-11-25',
      '2026-11-24',
      { advancers: 600, decliners: 4400, flat: 100 },
      {
        limitUpCount: 18,
        limitDownCount: 55,
        brokenLimitCount: 20,
        strongStockCount: 25,
        prevZtCount: 50,
        maxConsecutiveBoard: 2,
        consecutiveBoardCount: 3,
        sectorLimitUpCounts: {},
      }
    );

    const { sectors } = analyzeSectors(
      [
        {
          code: 'BK1201',
          snapshot: makeSnapshot({ code: 'BK1201', name: '电子' }),
          kline: dates.map((d, i) => ({
            date: d,
            open: 1000 + i,
            close: 1002 + i * 2,
            high: 1005 + i * 2,
            low: 998 + i,
            volume: 1e6,
            turnoverYuan: 900e8,
            amplitude: 2,
            pctChg: 1.5,
            turnoverRate: 2.5,
          })),
          flow: dates.map((d) => ({ date: d, mainNetYuan: 15e8, superLargeNetYuan: 10e8, mainNetPct: 2 })),
          limitUpCount: 4,
        },
      ],
      dates.map((d) => [d, 4000]),
      expandingTurnover
    );

    const planAttack = generateNextDayPlan(macroExpand, sentHot, sectors);
    expect(planAttack.stance).toBe('attack_mainline');
    expect(planAttack.suggestedPositionRange).toBe('6–8成');
    expect(planAttack.priorityFocus.length).toBeGreaterThan(0);
    expect(planAttack.openingTriggers.length).toBeGreaterThanOrEqual(3);

    const planDefend = generateNextDayPlan(macroShrink, sentCold, sectors);
    expect(planDefend.stance).toBe('defensive_watch');
    expect(planDefend.suggestedPositionRange).toBe('2–3成');
  });
});
