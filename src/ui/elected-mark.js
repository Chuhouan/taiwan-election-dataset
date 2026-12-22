export const electedMark = '<svg class="elected-mark" viewBox="0 0 32 32" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" role="img" aria-label="當選"><circle cx="16" cy="16" r="13.5"/><path d="M16 2.5v27m0-13.5-9.55 9.55"/></svg>';

// Historical map records lack the elected flag. These single-seat ballot
// totals are checked against the official winner series in elected-mark.test.
// Keep the raw records intact: local rank and election outcome are different.
export function candidateMark(ctx, r, c) {
  if (r.catalogContest) return c.elected && c.seats == null ? electedMark : "";
  const id = ctx.state.e;
  if (id === "legislator") return c.elected ? electedMark : "";
  const county = id.startsWith("president") ? "00000" :
    id.startsWith("mayor_") && r.county !== "00000" ? r.county : null;
  if (!county) return "";
  const result = ctx.records[county + "/000"]?.candidates;
  const winner = result?.find(x => x.elected) ||
    (result?.[0]?.votes > result?.[1]?.votes && result[0]);
  return winner && winner.name === c.name && winner.number === c.number ? electedMark : "";
}
