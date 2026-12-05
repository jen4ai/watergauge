import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CnSectorRotationData } from '../../src/types/cnRotation.js';
import {
  buildCnBriefPrompt,
  extractJsonObject,
  generateCnAiBrief,
  parseAndValidateAiBrief,
} from './gemini-ai-brief.js';

function loadSampleRotation(): CnSectorRotationData {
  const raw = fs.readFileSync(
    path.resolve(process.cwd(), 'public', 'data', 'cn-sector-rotation.json'),
    'utf8'
  );
  return JSON.parse(raw) as CnSectorRotationData;
}

const VALID_AI_PAYLOAD = {
  headline: '成交破两万亿但情绪冰点，次日聚焦高切低修复与金融科技承接',
  marketDiagnosis: '两市成交放量至2万亿但下跌家数超4800家，呈现指数与个股剧烈分化特征，情绪进入冰点试错期。',
  strongSectorAnalysis: '食品饮料与美容护理逆势抗跌，计算机放量分歧明显，资金呈现高低切换特征。',
  newTop3ConceptInsights: [
    {
      name: '跨境支付',
      catalyst: '跨境结算与数字人民币相关政策预期催化。',
      scaleJudgment: '成交超700亿且流通市值大，具备承载大资金容量。',
      sustainabilityJudgment: '资金回流明显，次日观察核心前排能否继续放量领涨。',
    },
  ],
  nextDayStrategy: {
    positionAdvice: '2–3成控仓防御 · 试错抗跌主线',
    coreTactics: '早盘先观察跌停家数是否收敛，若亏钱效应缓解再轻仓低吸核心抗跌方向。',
    focusDirections: ['跨境支付核心前排', '食品饮料低吸承接'],
    riskWarnings: ['回避前期高位放量滞涨科技股', '防范弱势补跌风险'],
  },
  catalystsAndNews: ['央行数字货币跨境试点推进', '部分消费板块防御配置升温'],
};

describe('Gemini AI Brief Generator', () => {
  it('builds a structured prompt containing tradeDate, top sectors, and newTop3 concepts', () => {
    const rotation = loadSampleRotation();
    const prompt = buildCnBriefPrompt(rotation, true);
    expect(prompt).toContain(rotation.tradeDate);
    expect(prompt).toContain(rotation.strongSectors[0].name);
    expect(prompt).toContain('Google Search');
    const firstNewTop3 = rotation.hotConcepts.find((c) => c.isNewTop3);
    if (firstNewTop3) {
      expect(prompt).toContain(firstNewTop3.name);
      expect(prompt).toContain('[新进前三]');
    }
  });

  it('extracts JSON objects from plain, fenced, and prose-wrapped responses', () => {
    const plain = JSON.stringify(VALID_AI_PAYLOAD);
    expect(JSON.parse(extractJsonObject(plain)).headline).toBe(VALID_AI_PAYLOAD.headline);

    const fenced = `以下是分析结果：\n\`\`\`json\n${plain}\n\`\`\`\n请查收。`;
    expect(JSON.parse(extractJsonObject(fenced)).headline).toBe(VALID_AI_PAYLOAD.headline);

    expect(() => extractJsonObject('no json here')).toThrow();
  });

  it('validates parsed AI brief and rejects missing required fields', () => {
    const brief = parseAndValidateAiBrief(JSON.stringify(VALID_AI_PAYLOAD), {
      generatedAt: '2026-12-05T10:00:00Z',
      tradeDate: '2026-12-04',
      model: 'gemini-4-hydrogen',
      searchGrounded: true,
      searchQueries: ['A股 2026-12-04 收盘 跨境支付'],
      sources: [{ title: '财联社', url: 'https://www.cls.cn/' }],
    });
    expect(brief.headline).toBe(VALID_AI_PAYLOAD.headline);
    expect(brief.generatedAt).toBe('2026-12-05T18:00+08:00');
    expect(brief.newTop3ConceptInsights).toHaveLength(1);
    expect(brief.sources).toHaveLength(1);

    expect(() =>
      parseAndValidateAiBrief(JSON.stringify({ headline: 'only headline' }), {
        generatedAt: '2026-12-05T10:00:00Z',
        tradeDate: '2026-12-04',
        model: 'gemini-4-hydrogen',
        searchGrounded: false,
        searchQueries: [],
        sources: [],
      })
    ).toThrow();
  });

  it('handles google_search grounding metadata and falls back cleanly when search or model fails', async () => {
    const rotation = loadSampleRotation();

    // Case 1: Success with Google Search grounding metadata & deduplicated sources
    const mockFetchSearch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: { parts: [{ text: `\`\`\`json\n${JSON.stringify(VALID_AI_PAYLOAD)}\n\`\`\`` }] },
              groundingMetadata: {
                webSearchQueries: ['2026-12-04 A股 收盘 跨境支付'],
                groundingChunks: [
                  { web: { uri: 'https://example.com/news1', title: '证券时报' } },
                  { web: { uri: 'https://example.com/news1', title: '重复链接' } },
                  { web: { uri: 'https://example.com/news2', title: '财联社快讯' } },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );

    const res1 = await generateCnAiBrief(rotation, {
      apiKey: 'test-key',
      enableSearch: true,
      fetchImpl: mockFetchSearch,
    });
    expect(res1.model).toBe('gemini-4-hydrogen');
    expect(res1.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+08:00$/);
    expect(res1.searchGrounded).toBe(true);
    expect(res1.searchQueries).toEqual(['2026-12-04 A股 收盘 跨境支付']);
    expect(res1.sources).toHaveLength(2);

    // Case 2: First call with google_search returns 429 (search quota exhausted on free tier) -> automatic plain retry on same model succeeds
    let callCount2 = 0;
    const mockFetchSearchFallback: typeof fetch = async (_url, init) => {
      callCount2++;
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (callCount2 === 1) {
        expect(body.tools).toBeDefined();
        return new Response('search quota exhausted', { status: 429 });
      }
      expect(body.tools).toBeUndefined();
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(VALID_AI_PAYLOAD) }] } }],
        }),
        { status: 200 }
      );
    };

    const res2 = await generateCnAiBrief(rotation, {
      apiKey: 'test-key',
      enableSearch: true,
      fetchImpl: mockFetchSearchFallback,
    });
    expect(callCount2).toBe(2);
    expect(res2.model).toBe('gemini-4-hydrogen');
    expect(res2.searchGrounded).toBe(false);

    // Case 3: First model returns 404 -> falls back to second model
    let callCount3 = 0;
    const mockFetchModelFallback: typeof fetch = async (url) => {
      callCount3++;
      if (String(url).includes('gemini-4-hydrogen')) {
        return new Response('model not found', { status: 404 });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(VALID_AI_PAYLOAD) }] } }],
        }),
        { status: 200 }
      );
    };

    const res3 = await generateCnAiBrief(rotation, {
      apiKey: 'test-key',
      enableSearch: true,
      fetchImpl: mockFetchModelFallback,
    });
    expect(callCount3).toBe(2);
    expect(res3.model).toBe('gemini-3.8-flash');
  });
});
