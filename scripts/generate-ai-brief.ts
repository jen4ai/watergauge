import fs from 'node:fs/promises';
import path from 'node:path';
import type { CnAiDailyBrief, CnSectorRotationData } from '../src/types/cnRotation.js';
import { generateCnAiBrief } from './lib/gemini-ai-brief.js';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const ROTATION_PATH = path.join(DATA_DIR, 'cn-sector-rotation.json');
const AI_BRIEF_PATH = path.join(DATA_DIR, 'cn-ai-brief.json');

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    console.log('[INFO] GEMINI_API_KEY not set; skipping AI brief generation (frontend will use deterministic engine).');
    return;
  }

  let rotation: CnSectorRotationData;
  try {
    const raw = await fs.readFile(ROTATION_PATH, 'utf8');
    rotation = JSON.parse(raw) as CnSectorRotationData;
  } catch {
    console.warn('[WARN] cn-sector-rotation.json not found or invalid; skipping AI brief generation.');
    return;
  }

  const force = process.env.FORCE_AI_BRIEF === 'true';
  if (!force) {
    try {
      const prevRaw = await fs.readFile(AI_BRIEF_PATH, 'utf8');
      const prev = JSON.parse(prevRaw) as CnAiDailyBrief;
      if (prev.tradeDate === rotation.tradeDate) {
        console.log(
          `[INFO] AI brief already up-to-date for ${rotation.tradeDate}; skipping (set FORCE_AI_BRIEF=true to regenerate).`
        );
        return;
      }
    } catch {
      // No existing brief, proceed
    }
  }

  const preferredModel = process.env.GEMINI_MODEL?.trim() || undefined;
  const enableSearch = process.env.GEMINI_ENABLE_SEARCH !== 'false';

  console.log(
    `Generating Gemini AI daily sector brief for ${rotation.tradeDate} (search=${enableSearch}, preferredModel=${preferredModel ?? 'auto'})...`
  );

  try {
    const brief = await generateCnAiBrief(rotation, {
      apiKey,
      preferredModel,
      enableSearch,
    });
    await fs.writeFile(AI_BRIEF_PATH, JSON.stringify(brief), 'utf8');
    console.log(
      `[OK] AI brief saved (${brief.tradeDate}, model=${brief.model}, searchGrounded=${brief.searchGrounded}, sources=${brief.sources.length}): ${brief.headline}`
    );
  } catch (err) {
    console.warn(
      '[WARN] AI brief generation failed; preserving previous cached brief / falling back to deterministic engine:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

main().catch((err) => {
  console.warn('[WARN] Unexpected AI brief error (non-fatal):', err instanceof Error ? err.message : String(err));
});
