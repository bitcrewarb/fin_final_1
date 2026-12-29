import type { MBSceneBeat } from './mbRahasyaTypes';
import type { EdgeWordBoundary } from './mbVaultQuality';

export type FinancialValueSentiment = 'profit' | 'loss' | 'neutral';

export type MotionIconKind =
  | 'rupee_stack'
  | 'profit_up'
  | 'loss_down'
  | 'scale_compare'
  | 'alert_shield'
  | 'bank_vault';

export interface ScriptNumberPopEvent {
  id: string;
  rawText: string;
  displayValue: string;
  contextLabel: string;
  sentiment: FinancialValueSentiment;
  sentimentTag: string;
  triggerSec: number;
  durationSec: number;
  charIndex: number;
  sfxKind: 'profit_chime' | 'loss_thud' | 'number_pop';
}

export interface SplitComparisonSide {
  label: string;
  value: string;
  sentiment: FinancialValueSentiment;
}

export interface SplitComparisonCardSpec {
  title: string;
  left: SplitComparisonSide;
  right: SplitComparisonSide;
  footerNote?: string;
  startSec: number;
  durationSec: number;
}

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function normalizeDevanagariDigits(input: string): string {
  return String(input || '').replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

const PROFIT_RE =
  /(profit|income|revenue|margin|earning|earnings|gain|gains|return|returns|saving|savings|saved|bachat|munafa|kamai|aamdani|aay|faayda|fayda|upside|surplus|growth|grow|badha|badhotri|bonus|dividend|net\s*profit|take[\s-]*home|मुनाफा|मुनाफ़ा|कमाई|आमदनी|आय|फायदा|फ़ायदा|लाभ|बचत|रिटर्न|बढ़ा|बढ़ोतरी|फायदे|अतिरिक्त)/i;

const LOSS_RE =
  /(loss|losses|cost|costs|expense|expenses|burn|debt|emi|tax|taxes|gst|rent|fee|fees|charge|charges|interest|penalty|fine|crash|scam|fraud|deficit|down|drop|fell|fall|cut|wipeout|kharch|kharcha|nuksan|nuksaan|ghaata|ghata|karz|karza|byaaj|byaj|laagat|lagat|cutौती|खर्च|ख़र्च|नुकसान|नुक़सान|घाटा|क़र्ज़|कर्ज़|कर्ज|ब्याज|लागत|किराया|टैक्स|कमी|गिरावट|डूब|बर्बाद|चूना|कटौती|हानि)/i;

export function classifyFinancialSentiment(
  contextText: string,
  rawValue = ''
): FinancialValueSentiment {
  const norm = String(contextText || '').trim();
  if (/^\s*-\s*[₹$€£\d]/.test(rawValue)) return 'loss';
  if (!norm) return 'neutral';

  const hasLoss = LOSS_RE.test(norm);
  const hasProfit = PROFIT_RE.test(norm);

  if (hasLoss && !hasProfit) return 'loss';
  if (hasProfit && !hasLoss) return 'profit';

  if (hasLoss && hasProfit) {
    const lossMatches = [...norm.matchAll(new RegExp(LOSS_RE.source, 'gi'))];
    const profitMatches = [...norm.matchAll(new RegExp(PROFIT_RE.source, 'gi'))];
    const foundPos = rawValue ? norm.indexOf(rawValue) : -1;
    const valPos = foundPos >= 0 ? foundPos : Math.floor(norm.length / 2);
    const clausePenalty = (mIdx: number) => {
      const a = Math.min(mIdx, valPos);
      const b = Math.max(mIdx, valPos);
      const between = norm.slice(a, b);
      return /(?:[।!?;—–]|,\s*(?:लेकिन|मगर|पर|while|but)|(?:\blekin\b|\bbut\b|\bलेकिन\b))/i.test(between) ? 60 : 0;
    };
    const dist = (matches: RegExpMatchArray[]) =>
      matches.reduce((best, m) => {
        const idx = m.index ?? 0;
        const score = Math.abs(idx - valPos) + clausePenalty(idx);
        return Math.min(best, score);
      }, Infinity);
    return dist(lossMatches) <= dist(profitMatches) ? 'loss' : 'profit';
  }
  return 'neutral';
}

const MONEY_OR_NUMBER_RE =
  /(?:[₹$€£]\s*[\d०-९][\d०-९,.]*(?:\s*(?:करोड़|लाख|हज़ार|हजार|अरब|खरब|crore|cr|lakh|lakhs|k|million|billion|trillion|m|b))?)|(?:[\d०-९][\d०-९,.]*\s*(?:करोड़|लाख|हज़ार|हजार|अरब|खरब|crore|lakh|lakhs|रुपये|रुपए|rupees?|rs\.?|dollars?|%|प्रतिशत|percent|x))|(?:(?:Rs\.?|INR|USD)\s*[\d०-९][\d०-९,.]*(?:\s*(?:करोड़|लाख|हज़ार|crore|cr|lakh|k|m|b))?)|(?:\b[\d०-९]{1,3}(?:,[\d०-९]{2,3})+\b|\b[\d०-९]+(?:\.[\d०-९]+)?\b)/giu;

const YEAR_OR_NOISE_UNIT_RE =
  /^\s*(?:ईस्वी|साल|वर्ष|year|years|saal|century|सदी|episode|part|chapter|scene|minutes?|min|hours?|hrs?|seconds?|sec|दिन|घंटे|महीने|अध्याय|भाग)\b/i;

function compactUnitText(raw: string): string {
  return normalizeDevanagariDigits(raw)
    .replace(/\s+/g, ' ')
    .replace(/\bRs\.?\s*/i, '₹')
    .replace(/\bINR\s*/i, '₹')
    .replace(/\s*रुपये|\s*रुपए|\s*rupees?/gi, '')
    .replace(/\s*प्रतिशत|\s*percent/gi, '%')
    .replace(/\s+crore\b/gi, ' Cr')
    .replace(/\s+lakh[s]?\b/gi, ' Lakh')
    .trim();
}

function buildContextLabel(fullText: string, startIdx: number, matchLen: number, sentiment: FinancialValueSentiment): string {
  const before = fullText.slice(Math.max(0, startIdx - 42), startIdx).trim();
  const after = fullText.slice(startIdx + matchLen, Math.min(fullText.length, startIdx + matchLen + 42)).trim();
  const afterClean = after.split(/[।,!?.;:—–]/)[0]?.trim() || '';
  const beforeClean = before.split(/[।,!?.;:—–]/).pop()?.trim() || '';

  const candidateWords = (beforeClean.split(/\s+/).length >= 2 ? beforeClean : afterClean)
    .split(/\s+/)
    .filter(Boolean)
    .slice(-4)
    .join(' ');
  if (candidateWords.length >= 4) {
    return candidateWords.slice(0, 34);
  }
  if (sentiment === 'profit') return 'मुनाफा / कमाई';
  if (sentiment === 'loss') return 'खर्च / नुकसान';
  return 'मुख्य आँकड़ा';
}

export function extractMoneyAndNumberEvents(params: {
  text: string;
  spokenStartSec: number;
  spokenEndSec: number;
  wordBoundaries?: EdgeWordBoundary[];
  leadingTrimSec?: number;
  maxEventsPerScene?: number;
  isHindi?: boolean;
}): ScriptNumberPopEvent[] {
  const text = String(params.text || '').replace(/\s+/g, ' ').trim();
  if (!text) return [];

  const startSec = Math.max(0, params.spokenStartSec);
  const endSec = Math.max(startSec + 0.8, params.spokenEndSec);
  const span = Math.max(0.8, endSec - startSec);
  const maxEvents = Math.max(1, params.maxEventsPerScene ?? 4);
  const boundaries = params.wordBoundaries || [];
  const leadTrim = params.leadingTrimSec || 0;

  const rawMatches: Array<{
    raw: string;
    norm: string;
    index: number;
    hasCurrencyOrPct: boolean;
    numericVal: number;
  }> = [];

  for (const m of text.matchAll(MONEY_OR_NUMBER_RE)) {
    const raw = (m[0] || '').trim();
    const index = m.index ?? 0;
    if (!raw) continue;
    const norm = normalizeDevanagariDigits(raw);
    const digitsOnly = norm.replace(/[^\d.]/g, '');
    const numericVal = Number(digitsOnly);
    if (!Number.isFinite(numericVal)) continue;

    const hasCurrencyOrPct = /[₹$€£%]|rs\.?|inr|usd|करोड़|लाख|हज़ार|हजार|crore|lakh|रुपये|रुपए|rupee|प्रतिशत|percent|x$/i.test(raw);
    const afterSlice = text.slice(index + raw.length, index + raw.length + 18);
    const beforeSlice = text.slice(Math.max(0, index - 16), index);

    // Skip calendar years (1800..2099) or tiny counts ("1 बार", "2 दिन", "30 सेकंड") unless currency/percentage attached
    const isLikelyYear = !hasCurrencyOrPct && /^(?:1[89]\d{2}|20\d{2})$/.test(digitsOnly);
    const isNoiseCounter =
      !hasCurrencyOrPct &&
      (YEAR_OR_NOISE_UNIT_RE.test(afterSlice) ||
        /(?:साल|सन|year|in|from|since)\s*$/i.test(beforeSlice) ||
        (numericVal < 15 && !/\./.test(digitsOnly)));
    if (isLikelyYear || isNoiseCounter) continue;

    rawMatches.push({ raw, norm, index, hasCurrencyOrPct, numericVal });
  }

  if (rawMatches.length === 0) return [];

  const events: ScriptNumberPopEvent[] = [];
  let lastTriggerSec = -10;

  for (let idx = 0; idx < rawMatches.length; idx++) {
    if (events.length >= maxEvents) break;
    const item = rawMatches[idx];
    const contextSlice = text.slice(
      Math.max(0, item.index - 46),
      Math.min(text.length, item.index + item.raw.length + 46)
    );
    const sentiment = classifyFinancialSentiment(contextSlice, item.raw);

    // Resolve exact spoken timestamp via Edge word boundaries when possible
    let triggerSec = startSec + (item.index / Math.max(1, text.length)) * span;
    if (boundaries.length > 0) {
      const targetDigits = normalizeDevanagariDigits(item.raw).replace(/[^\d]/g, '');
      const approxProgress = item.index / Math.max(1, text.length);
      let bestWb: EdgeWordBoundary | null = null;
      let bestDist = Infinity;
      for (let wi = 0; wi < boundaries.length; wi++) {
        const wbDigits = normalizeDevanagariDigits(boundaries[wi].text).replace(/[^\d]/g, '');
        if (targetDigits && wbDigits && (wbDigits.includes(targetDigits.slice(0, 3)) || targetDigits.includes(wbDigits))) {
          const wbProgress = wi / Math.max(1, boundaries.length);
          const d = Math.abs(wbProgress - approxProgress);
          if (d < bestDist) {
            bestDist = d;
            bestWb = boundaries[wi];
          }
        }
      }
      if (bestWb) {
        triggerSec = Math.max(startSec, Math.min(endSec - 0.6, startSec + Math.max(0, bestWb.offsetSec - leadTrim)));
      }
    }

    // Space callouts cleanly so badges never fight on top of each other
    if (triggerSec - lastTriggerSec < 1.85) {
      if (triggerSec + 1.85 <= endSec - 0.85) {
        triggerSec = lastTriggerSec + 1.85;
      } else {
        continue;
      }
    }
    const maxAllowedDur = Math.max(0.9, endSec - triggerSec);
    const durationSec = Number(Math.min(2.45, Math.max(1.25, maxAllowedDur)).toFixed(3));
    if (triggerSec >= endSec - 0.45) continue;

    lastTriggerSec = triggerSec;
    const isHindi = params.isHindi !== false;
    const sentimentTag =
      sentiment === 'profit'
        ? isHindi
          ? 'कमाई / मुनाफा'
          : 'PROFIT / INCOME'
        : sentiment === 'loss'
          ? isHindi
            ? 'खर्च / नुकसान'
            : 'COST / LOSS'
          : isHindi
            ? 'मुख्य आँकड़ा'
            : 'KEY FIGURE';

    const displayVal = compactUnitText(item.raw);
    const formattedDisplay =
      item.hasCurrencyOrPct || displayVal.startsWith('₹') || displayVal.startsWith('$') || displayVal.endsWith('%')
        ? displayVal
        : /रुप|rupee|पैसे|कमाई|खर्च|लागत|मुनाफा|नुकसान/i.test(contextSlice)
          ? `₹${displayVal}`
          : displayVal;

    events.push({
      id: `num_${idx}`,
      rawText: item.raw,
      displayValue: formattedDisplay,
      contextLabel: buildContextLabel(text, item.index, item.raw.length, sentiment),
      sentiment,
      sentimentTag,
      triggerSec: Number(triggerSec.toFixed(3)),
      durationSec,
      charIndex: item.index,
      sfxKind: sentiment === 'profit' ? 'profit_chime' : sentiment === 'loss' ? 'loss_thud' : 'number_pop',
    });
  }

  return events;
}

const VS_PHRASE_RE =
  /([A-Za-z\u0900-\u097F0-9₹$%.,\s]{3,42}?)\s+(?:vs\.?|versus|बनाम|मुक़ाबले|मुकाबले)\s+([A-Za-z\u0900-\u097F0-9₹$%.,\s]{3,42})/iu;

export function detectSplitComparisonCard(params: {
  scene: Pick<MBSceneBeat, 'label' | 'role' | 'narrationLine' | 'narrationDevanagari' | 'narrationHinglish' | 'onScreenCaption' | 'overlays'>;
  text: string;
  startSec: number;
  endSec: number;
  numberEvents?: ScriptNumberPopEvent[];
  isHindi?: boolean;
}): SplitComparisonCardSpec | null {
  const startSec = Math.max(0, params.startSec);
  const endSec = Math.max(startSec + 1.0, params.endSec);
  const dur = endSec - startSec;
  if (dur < 3.0) return null;

  const isHindi = params.isHindi !== false;
  const fullText = `${params.scene.label || ''} . ${params.text} . ${params.scene.onScreenCaption || ''}`.trim();

  // Case 1: Explicit bar_compare / leverage_math overlay points
  const dg = params.scene.overlays?.dataGraphic;
  if (dg && (dg.type === 'bar_compare' || dg.type === 'leverage_math') && dg.dataPoints.length >= 2) {
    const p0 = dg.dataPoints[0];
    const p1 = dg.dataPoints[1];
    const unit = (dg.unit || '').trim();
    const fmt = (v: number) => (unit === '%' ? `${v}%` : unit.startsWith('₹') || unit.startsWith('$') ? `${unit[0]}${v.toLocaleString('en-US')}` : `${v.toLocaleString('en-US')}${unit ? ` ${unit}` : ''}`);
    const s0 = classifyFinancialSentiment(p0.label, fmt(p0.value));
    const s1 = classifyFinancialSentiment(p1.label, fmt(p1.value));
    return {
      title: (dg.title || (isHindi ? 'तुलना विश्लेषण' : 'SIDE-BY-SIDE COMPARISON')).slice(0, 44),
      left: {
        label: p0.label.slice(0, 26),
        value: fmt(p0.value),
        sentiment: s0 === 'neutral' ? 'loss' : s0,
      },
      right: {
        label: p1.label.slice(0, 26),
        value: fmt(p1.value),
        sentiment: s1 === 'neutral' ? 'profit' : s1,
      },
      footerNote: dg.highlightNote?.slice(0, 56),
      startSec: Number((startSec + Math.min(0.8, dur * 0.14)).toFixed(3)),
      durationSec: Number(Math.min(4.2, Math.max(2.6, dur * 0.44)).toFixed(3)),
    };
  }

  // Case 2: Explicit "A vs B" or "A बनाम B" pattern in text
  const vsMatch = fullText.match(VS_PHRASE_RE);
  if (vsMatch) {
    const rawLeft = vsMatch[1].replace(/^[.,;:—–\s]+/, '').trim();
    const rawRight = vsMatch[2].split(/[।!?;—–]/)[0]?.trim() || vsMatch[2].trim();
    if (rawLeft.length >= 3 && rawRight.length >= 3) {
      const leftNums = rawLeft.match(/[₹$€£]?\s*[\d,]+(?:\.[\d]+)?%?/)?.[0]?.trim();
      const rightNums = rawRight.match(/[₹$€£]?\s*[\d,]+(?:\.[\d]+)?%?/)?.[0]?.trim();
      const sLeft = classifyFinancialSentiment(rawLeft, leftNums || '');
      const sRight = classifyFinancialSentiment(rawRight, rightNums || '');
      return {
        title: isHindi ? 'तुलना: असली अंतर समझिए' : 'HEAD-TO-HEAD COMPARISON',
        left: {
          label: rawLeft.replace(leftNums || '', '').trim().slice(0, 28) || rawLeft.slice(0, 28),
          value: leftNums || rawLeft.slice(0, 18),
          sentiment: sLeft === 'neutral' && sRight === 'profit' ? 'loss' : sLeft,
        },
        right: {
          label: rawRight.replace(rightNums || '', '').trim().slice(0, 28) || rawRight.slice(0, 28),
          value: rightNums || rawRight.slice(0, 18),
          sentiment: sRight === 'neutral' && sLeft === 'loss' ? 'profit' : sRight,
        },
        startSec: Number((startSec + Math.min(0.7, dur * 0.15)).toFixed(3)),
        durationSec: Number(Math.min(4.2, Math.max(2.5, dur * 0.46)).toFixed(3)),
      };
    }
  }

  // Case 3: Contrasting profit vs loss figures inside the same scene (e.g., Revenue ₹10,000 vs Profit ₹140)
  const evs = params.numberEvents || [];
  const profitEv = evs.find((e) => e.sentiment === 'profit');
  const lossEv = evs.find((e) => e.sentiment === 'loss');
  if (profitEv && lossEv && profitEv.displayValue !== lossEv.displayValue) {
    const first = lossEv.charIndex < profitEv.charIndex ? lossEv : profitEv;
    const second = first === lossEv ? profitEv : lossEv;
    const midStart = Math.max(startSec + 0.5, Math.min(endSec - 2.6, Math.max(first.triggerSec, second.triggerSec) - 0.3));
    return {
      title: isHindi ? 'कमाई बनाम असली लागत' : 'REVENUE VS. REAL COST',
      left: {
        label: first.contextLabel || (first.sentiment === 'loss' ? 'लागत / खर्च' : 'कुल कमाई'),
        value: first.displayValue,
        sentiment: first.sentiment,
      },
      right: {
        label: second.contextLabel || (second.sentiment === 'profit' ? 'असली मुनाफा' : 'लागत / खर्च'),
        value: second.displayValue,
        sentiment: second.sentiment,
      },
      startSec: Number(midStart.toFixed(3)),
      durationSec: Number(Math.min(3.8, Math.max(2.2, endSec - midStart - 0.3)).toFixed(3)),
    };
  }

  return null;
}

export function pickBeatVisualIcon(
  text: string,
  sentiment: FinancialValueSentiment,
  role: MBSceneBeat['role'],
  beatIdx: number
): MotionIconKind {
  const lower = (text || '').toLowerCase();
  if (/vs|versus|बनाम|तुलना|difference|अंतर/.test(lower)) return 'scale_compare';
  if (/bank|vault|rbi|reserve|gold|बैंक|सोना|रिज़र्व/.test(lower)) return 'bank_vault';
  if (/scam|fraud|risk|danger|warning|crash|घोटाला|खतरा|नुकसान|घाटा/.test(lower) || sentiment === 'loss') {
    return beatIdx % 2 === 0 ? 'loss_down' : 'alert_shield';
  }
  if (/profit|margin|income|growth|revenue|मुनाफा|कमाई|फायदा|लाभ/.test(lower) || sentiment === 'profit') {
    return 'profit_up';
  }
  if (role === 'twist' || role === 'mystery') return 'alert_shield';
  return 'rupee_stack';
}

export function extractBoldBeatHeadline(
  text: string,
  fallbackCaption: string,
  beatIndex: number,
  totalBeats: number
): string {
  const clean = String(text || fallbackCaption || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'KEY INSIGHT';
  const clauses = clean
    .split(/(?<=[।!?—–])\s+|,\s+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 6);
  if (clauses.length === 0) return clean.slice(0, 56);
  const picked = clauses[Math.min(clauses.length - 1, Math.floor((beatIndex / Math.max(1, totalBeats)) * clauses.length))];
  return picked.slice(0, 60);
}
