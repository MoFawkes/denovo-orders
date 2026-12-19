import { validateDocket } from './domain.mjs';

function record(properties) {
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

const nullableText = { type: ['string', 'null'] };
const nullableCount = { type: ['integer', 'null'] };

export const docketSchema = record({
  dockets: {
    type: 'array',
    items: record({
      docket_no: nullableText,
      po: nullableText,
      style_no: nullableText,
      sku: nullableText,
      colour: nullableText,
      cartons: {
        type: 'array',
        items: record({ size: { type: 'string' }, qty: { type: 'integer' }, small: { type: 'boolean' } }),
      },
      written_total: nullableCount,
      written_boxes: nullableCount,
      written_small_boxes: nullableCount,
      unreadable: { type: 'boolean' },
      problem: nullableText,
    }),
  },
});

// Leave unreadable photos and quantity discrepancies to the existing review path.
export function isDocketResponse(result) {
  return Array.isArray(result?.dockets) && result.dockets.every((docket) => {
    if (typeof docket?.unreadable !== 'boolean') return false;
    if (docket.unreadable) return true;
    return ['po', 'sku', 'style_no', 'colour', 'docket_no'].every((key) =>
      docket[key] == null || typeof docket[key] === 'string') &&
      ['written_total', 'written_boxes', 'written_small_boxes'].every((key) =>
        docket[key] === null || (Number.isSafeInteger(docket[key]) && docket[key] >= 0)) &&
      Array.isArray(docket.cartons) && docket.cartons.every((carton) =>
        typeof carton?.size === 'string' && carton.size.trim() !== '' &&
        Number.isSafeInteger(carton.qty) && carton.qty > 0 && typeof carton.small === 'boolean');
  });
}

export function docketExtractionProblems(result) {
  const dockets = result?.dockets ?? [];
  const problems = [];
  for (const docket of dockets) {
    const problem = validateDocket(docket);
    if (problem) problems.push(`docket #${docket.docket_no ?? '?'}: ${problem}`);
  }
  if (dockets.length === 0) problems.push('no docket sheets recognised in the photo(s)');
  const uniquePos = [...new Set(dockets.map((docket) => docket.po))];
  if (uniquePos.length > 1) {
    problems.push(`photos span ${uniquePos.length} different POs — send one PO per email`);
  }
  return problems;
}

export function needsQuantityRetry(problems) {
  return problems.some((problem) => /carton quantities add up|cartons read but the written box count|small-box carton/i.test(problem));
}

export function selectBetterExtraction(first, retry) {
  return docketExtractionProblems(retry).length < docketExtractionProblems(first).length ? retry : first;
}
