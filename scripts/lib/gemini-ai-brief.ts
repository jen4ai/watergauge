import type {
  CnAiBriefSource,
  CnAiConceptInsight,
  CnAiDailyBrief,
  CnSectorRotationData,
} from '../../src/types/cnRotation.js';
import { formatUtc8IsoMinute } from '../../src/utils/time.js';

export const DEFAULT_GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;

export function buildCnBriefPrompt(data: CnSectorRotationData, enableSearch: boolean): string {
  const { macro, sentiment, sectors, rotationHistory5d, hotConcepts, nextDayPlan } = data;
  const top8 = sectors.slice(0, 8);
  const bottom5 = sectors.slice(-5);
  const newTop3 = hotConcepts.filter((c) => c.isNewTop3);

  const lines: string[] = [
    `你是一位资深A股策略与行业轮动投研总监。请基于下方 ${data.tradeDate} 收盘后的真实量化盘面数据${
      enableSearch ? '，并利用 Google Search 联网检索当日A股收盘点评、盘后重磅政策、产业催化与热门概念驱动新闻' : ''
    }，输出专业、客观、可执行的盘后深度研判与下一交易日操作推演。`,
    '',
    `【一、交易日与宏观资金水位】`,
    `- 交易日：${data.tradeDate}`,
    `- 量能水位：${macro.waterLevelLabel}（两市成交 ${macro.turnoverBillion} 亿元，MA5=${macro.turnoverMa5Billion} 亿，MA20=${macro.turnoverMa20Billion} 亿，量比 ${macro.volumeExpansionRatio}x）`,
    `- 两融余额：${macro.marginBalanceBillion !== null ? `${macro.marginBalanceBillion} 亿（5日 ${macro.marginDelta5dBillion !== null && macro.marginDelta5dBillion >= 0 ? '+' : ''}${macro.marginDelta5dBillion} 亿）` : '暂无'}`,
    `- 主导风格：${macro.dominantStyleLabel}`,
    `- 风格指数：${macro.styleIndices.map((i) => `${i.name}(当日${i.pct1d >= 0 ? '+' : ''}${i.pct1d}%,5日${i.pct5d >= 0 ? '+' : ''}${i.pct5d}%)`).join(' | ')}`,
    '',
    `【二、短线情绪温度与结构】`,
    `- 情绪温度：${sentiment.temperature} 分（${sentiment.cycleLabel}）`,
    `- 涨跌家数：涨 ${sentiment.advancers} / 跌 ${sentiment.decliners}（上涨占比 ${sentiment.advanceRatioPct}%）`,
    `- 涨跌停与连板：涨停 ${sentiment.limitUpCount} 家 / 跌停 ${sentiment.limitDownCount} 家 / 炸板 ${sentiment.brokenLimitCount} 家，封板率 ${sentiment.sealRatePct}%，最高 ${sentiment.maxConsecutiveBoard} 连板（连板 ${sentiment.consecutiveBoardCount} 家，昨日涨停晋级率 ${sentiment.promotionRatePct}%）`,
    '',
    `【三、申万一级行业强势前8名与弱势后5名】`,
    `强势前8：`,
    ...top8.map(
      (s, i) =>
        `  ${i + 1}. ${s.name}：综合${s.compositeScore}分 | ${s.quadrantLabel} | ${s.volumePriceLabel} | 当日${s.pct1d}% 5日${s.pct5d}% | 量比${s.volumeRatio20d}x | 5日主力${s.mainFlow5dBillion}亿 | 成交占比${s.turnoverSharePct}%(60D分位${s.turnoverSharePct60d}%) | 广度${s.breadthPct}% 涨停${s.limitUpCount}家 | 领涨:${s.leaderName}`
    ),
    `弱势后5：${bottom5.map((s) => `${s.name}(${s.compositeScore}分,当日${s.pct1d}%,5日主力${s.mainFlow5dBillion}亿)`).join('、')}`,
    '',
    `【四、近5日每日涨幅前5行业轨迹】`,
    ...rotationHistory5d.map(
      (r) => `  ${r.date}: ${r.topSectors.map((t) => `${t.name}(${t.pct1d >= 0 ? '+' : ''}${t.pct1d}%)`).join('、')}`
    ),
    '',
    `【五、当日热门概念 Top 6】`,
    ...hotConcepts.map(
      (c) =>
        `  Top${c.rank} ${c.name}${c.isNewTop3 ? ' [新进前三]' : ''}：当日${c.pct1d}% 3日${c.pct3d}% | 成交${c.turnoverBillion}亿(量比${c.volumeRatio10d}x) | 主力1日${c.mainFlow1dBillion}亿 | 广度${c.breadthPct}% | 领涨:${c.leaderName}(${c.leaderPct}%)` +
        (c.scaleAndSustainability
          ? ` | 容量:${c.scaleAndSustainability.potentialScale.capacityLabel}(成分股${c.scaleAndSustainability.potentialScale.stockCount}只,流通${c.scaleAndSustainability.potentialScale.floatMarketCapTrillion}万亿,占两市${c.scaleAndSustainability.potentialScale.marketTurnoverSharePct}%) | 量化持续性:${c.scaleAndSustainability.sustainability.score}分(${c.scaleAndSustainability.sustainability.tierLabel})`
          : '')
    ),
    '',
    `【六、量化规则基线参考】`,
    `- 规则定调：${nextDayPlan.stanceLabel}（建议仓位 ${nextDayPlan.suggestedPositionRange}）`,
    `- 优先关注：${nextDayPlan.priorityFocus.map((x) => x.name).join('、') || '无'}；潜伏轮动：${nextDayPlan.rotationWatchlist.map((x) => x.name).join('、') || '无'}；回避：${nextDayPlan.avoidOrTrim.map((x) => x.name).join('、') || '无'}`,
    '',
    `【输出要求（严格遵守）】`,
    `1. 严禁编造数据，所有引用数值必须严格符合上方盘面统计；${
      enableSearch ? '结合搜索到的当日/盘后真实政策、行业新闻与资金面催化做交叉验证。' : '仅基于上方结构化量化数据做深度交叉推演。'
    }`,
    `2. 针对所有标记为 [新进前三] 的概念（${newTop3.map((c) => c.name).join('、') || '如有'}），在 newTop3ConceptInsights 中逐一给出催化动因、潜在容量评估与持续性研判。`,
    `3. 仅返回严格合法的单个 JSON 对象（不要输出额外解释文字），字段结构如下：`,
    `{`,
    `  "headline": "一句话核心结论（20-35字，点明市场定性与主线方向）",`,
    `  "marketDiagnosis": "当日大盘量能、风格切换与短线情绪深度诊断（120-200字）",`,
    `  "strongSectorAnalysis": "短期强势行业资金结构、持续性及电风扇轮动 vs 主线辨析（120-200字）",`,
    `  "newTop3ConceptInsights": [`,
    `    {`,
    `      "name": "概念名称（需与上述新进前三概念一致）",`,
    `      "catalyst": "核心催化或消息面驱动（40-80字）",`,
    `      "scaleJudgment": "潜在容量与资金容纳度判断（40-80字）",`,
    `      "sustainabilityJudgment": "持续性研判与次日分化关键观察点（40-80字）"`,
    `    }`,
    `  ],`,
    `  "nextDayStrategy": {`,
    `    "positionAdvice": "次日具体仓位与节奏建议（如 2-3成防御控仓 / 4-6成低吸轮动）",`,
    `    "coreTactics": "次日核心操作打法与盘中应对条件（100-160字）",`,
    `    "focusDirections": ["重点关注方向与介入条件1", "重点关注方向与介入条件2"],`,
    `    "riskWarnings": ["主要风险点与回避方向1", "主要风险点与回避方向2"]`,
    `  },`,
    `  "catalystsAndNews": ["影响次日的关键新闻/政策/外盘或资金事件1", "事件2", "事件3"]`,
    `}`,
  ];

  return lines.join('\n');
}

export function extractJsonObject(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('AI response does not contain a valid JSON object');
  }
  return candidate.slice(firstBrace, lastBrace + 1);
}

function asNonEmptyString(val: unknown, fieldName: string): string {
  if (typeof val !== 'string' || !val.trim()) {
    throw new Error(`AI brief missing required field: ${fieldName}`);
  }
  return val.trim();
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((s) => s.trim());
}

export function parseAndValidateAiBrief(
  rawText: string,
  meta: {
    generatedAt: string;
    tradeDate: string;
    model: string;
    searchGrounded: boolean;
    searchQueries: string[];
    sources: CnAiBriefSource[];
  }
): CnAiDailyBrief {
  const jsonStr = extractJsonObject(rawText);
  const parsed = JSON.parse(jsonStr) as Record<string, any>;

  const headline = asNonEmptyString(parsed.headline, 'headline');
  const marketDiagnosis = asNonEmptyString(parsed.marketDiagnosis, 'marketDiagnosis');
  const strongSectorAnalysis = asNonEmptyString(parsed.strongSectorAnalysis, 'strongSectorAnalysis');

  const strategyRaw = parsed.nextDayStrategy;
  if (!strategyRaw || typeof strategyRaw !== 'object') {
    throw new Error('AI brief missing required field: nextDayStrategy');
  }
  const positionAdvice = asNonEmptyString(strategyRaw.positionAdvice, 'nextDayStrategy.positionAdvice');
  const coreTactics = asNonEmptyString(strategyRaw.coreTactics, 'nextDayStrategy.coreTactics');

  const insightsRaw = Array.isArray(parsed.newTop3ConceptInsights)
    ? parsed.newTop3ConceptInsights
    : [];
  const newTop3ConceptInsights: CnAiConceptInsight[] = insightsRaw
    .filter((item: any) => item && typeof item.name === 'string' && item.name.trim())
    .map((item: any) => ({
      name: String(item.name).trim(),
      catalyst: typeof item.catalyst === 'string' ? item.catalyst.trim() : '',
      scaleJudgment: typeof item.scaleJudgment === 'string' ? item.scaleJudgment.trim() : '',
      sustainabilityJudgment:
        typeof item.sustainabilityJudgment === 'string' ? item.sustainabilityJudgment.trim() : '',
    }));

  return {
    generatedAt: formatUtc8IsoMinute(meta.generatedAt),
    tradeDate: meta.tradeDate,
    model: meta.model,
    searchGrounded: meta.searchGrounded,
    headline,
    marketDiagnosis,
    strongSectorAnalysis,
    newTop3ConceptInsights,
    nextDayStrategy: {
      positionAdvice,
      coreTactics,
      focusDirections: asStringArray(strategyRaw.focusDirections),
      riskWarnings: asStringArray(strategyRaw.riskWarnings),
    },
    catalystsAndNews: asStringArray(parsed.catalystsAndNews),
    searchQueries: meta.searchQueries,
    sources: meta.sources,
  };
}

interface GeminiAttemptResult {
  text: string;
  searchGrounded: boolean;
  searchQueries: string[];
  sources: CnAiBriefSource[];
}

async function callGeminiOnce(params: {
  apiKey: string;
  model: string;
  prompt: string;
  useSearch: boolean;
  fetchImpl: typeof fetch;
  timeoutMs: number;
}): Promise<{ ok: true; data: GeminiAttemptResult } | { ok: false; status: number; message: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  const body: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: params.prompt }],
      },
    ],
  };

  if (params.useSearch) {
    // Do NOT combine responseMimeType: application/json with google_search tools
    body.tools = [{ google_search: {} }];
    body.generationConfig = { temperature: 0.35 };
  } else {
    body.generationConfig = {
      temperature: 0.3,
      responseMimeType: 'application/json',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);

  try {
    const res = await params.fetchImpl(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify(body),
    });

    const rawBody = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, message: rawBody.slice(0, 300) };
    }

    const json = JSON.parse(rawBody) as any;
    const candidate = json?.candidates?.[0];
    const parts: any[] = candidate?.content?.parts ?? [];
    const text = parts
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('\n')
      .trim();

    if (!text) {
      return { ok: false, status: 502, message: 'Empty text returned by Gemini candidate' };
    }

    const gm = candidate?.groundingMetadata;
    const searchQueries: string[] = Array.isArray(gm?.webSearchQueries)
      ? gm.webSearchQueries.filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
      : [];

    const seenUrls = new Set<string>();
    const sources: CnAiBriefSource[] = [];
    const chunks: any[] = Array.isArray(gm?.groundingChunks) ? gm.groundingChunks : [];
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title;
      if (typeof uri === 'string' && uri.startsWith('http') && !seenUrls.has(uri)) {
        seenUrls.add(uri);
        sources.push({
          title: typeof title === 'string' && title.trim() ? title.trim() : uri,
          url: uri,
        });
        if (sources.length >= 6) break;
      }
    }

    return {
      ok: true,
      data: {
        text,
        searchGrounded: params.useSearch && (searchQueries.length > 0 || sources.length > 0 || Boolean(gm)),
        searchQueries,
        sources,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generateCnAiBrief(
  data: CnSectorRotationData,
  options: {
    apiKey: string;
    preferredModel?: string;
    enableSearch?: boolean;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  }
): Promise<CnAiDailyBrief> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is empty');
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 45000;
  const enableSearch = options.enableSearch !== false;

  const candidateModels = Array.from(
    new Set(
      [options.preferredModel?.trim(), ...DEFAULT_GEMINI_MODELS].filter(
        (m): m is string => Boolean(m && m.length > 0)
      )
    )
  );

  const errors: string[] = [];

  for (const model of candidateModels) {
    if (enableSearch) {
      const searchPrompt = buildCnBriefPrompt(data, true);
      const res = await callGeminiOnce({
        apiKey,
        model,
        prompt: searchPrompt,
        useSearch: true,
        fetchImpl,
        timeoutMs,
      });

      if (res.ok) {
        try {
          return parseAndValidateAiBrief(res.data.text, {
            generatedAt: formatUtc8IsoMinute(new Date()),
            tradeDate: data.tradeDate,
            model,
            searchGrounded: res.data.searchGrounded,
            searchQueries: res.data.searchQueries,
            sources: res.data.sources,
          });
        } catch (parseErr) {
          errors.push(
            `${model} (search parse): ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
          );
          continue;
        }
      }

      errors.push(`${model} (search HTTP ${res.status}): ${res.message}`);

      // If search grounding is rejected or search quota exhausted (400/403/429), retry same model once without tools
      if (res.status === 400 || res.status === 403 || res.status === 429) {
        const plainPrompt = buildCnBriefPrompt(data, false);
        const fallbackRes = await callGeminiOnce({
          apiKey,
          model,
          prompt: plainPrompt,
          useSearch: false,
          fetchImpl,
          timeoutMs,
        });
        if (fallbackRes.ok) {
          try {
            return parseAndValidateAiBrief(fallbackRes.data.text, {
              generatedAt: formatUtc8IsoMinute(new Date()),
              tradeDate: data.tradeDate,
              model,
              searchGrounded: false,
              searchQueries: [],
              sources: [],
            });
          } catch (parseErr) {
            errors.push(
              `${model} (plain parse): ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
            );
            continue;
          }
        }
        errors.push(`${model} (plain HTTP ${fallbackRes.status}): ${fallbackRes.message}`);
      }
    } else {
      const plainPrompt = buildCnBriefPrompt(data, false);
      const res = await callGeminiOnce({
        apiKey,
        model,
        prompt: plainPrompt,
        useSearch: false,
        fetchImpl,
        timeoutMs,
      });
      if (res.ok) {
        try {
          return parseAndValidateAiBrief(res.data.text, {
            generatedAt: formatUtc8IsoMinute(new Date()),
            tradeDate: data.tradeDate,
            model,
            searchGrounded: false,
            searchQueries: [],
            sources: [],
          });
        } catch (parseErr) {
          errors.push(
            `${model} (plain parse): ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
          );
          continue;
        }
      }
      errors.push(`${model} (plain HTTP ${res.status}): ${res.message}`);
    }
  }

  throw new Error(`All Gemini models failed: ${errors.join(' | ')}`);
}
