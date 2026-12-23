import { readRoute } from "../core/product-route.js";
import { catalogId } from "../core/capabilities.js";
import { loadElectionContests } from "../data/election-workbench.js";

export const pollID = (item) => item.workbench.election || catalogId(item.id);
export const pollURL = (item, extra = {}) => {
  const url = new URL("explore/", document.baseURI);
  url.search = new URLSearchParams({ e: pollID(item), ...extra });
  return url.href;
};

// The ballot and the granularity of published returns decide the presentation.
export function presentation(item) {
  if (!item) return "unlisted";
  if (item.ballot) return "proposal";
  if (item.kind === "罷免") return "recall";
  if (item.status === "待補票數") return "notice";
  if (item.kind === "間接選舉") return "indirect";
  if (item.kind === "重行選舉") return "rerun";
  if (item.kind === "補選") return "special";
  if (item.allocation) return "allocation";
  if (item.name.includes("政黨票")) return "party";
  if (item.name === "總統副總統") return "president";
  if (item.name === "臺灣省長") return "province";
  if (item.name === "直轄市長" && item.workbench.areas.length === 2)
    return "cities";
  if (item.parts || ["縣市長", "直轄市長", "原住民區長"].includes(item.name))
    return "mayors";
  if (item.workbench.singleDistricts) return "districts";
  return "assembly";
}

export async function showElectionEntry(ctx) {
  const q = readRoute(),
    id = q.get("e"),
    source = q.get("source"),
    contest = q.get("contest");
  if (q.has("referendum") || q.has("ballot") || (!id && !source && !contest))
    return false;
  const index = await ctx.electionIndex();
  const match = (r) =>
    source
      ? r.local?.includes(source)
      : contest
        ? r.id === contest
        : id === pollID(r) || id === catalogId(r.id);
  const entry = index.find((r) => match(r) || r.parts?.some(match));
  const type = presentation(entry);
  if (type === "proposal") {
    const u = new URL("explore/?referendum=1", document.baseURI);
    u.searchParams.set("ballot", entry.ballot);
    const region = q.get("election-region");
    if (region) u.searchParams.set("rf-county", region);
    history.replaceState(null, "", u);
    return false;
  }
  const part = entry?.parts?.find((r) => match(r) || q.get("part") === r.id);
  const canonical = entry ? pollID(entry) : "";
  const canMap =
    type === "province" ||
    type === "party" ||
    (type === "mayors" && entry.name !== "原住民區長") ||
    (type === "districts" && entry.date >= "2020");
  if (entry && (canonical !== id || source || contest || part)) {
    q.set("e", canonical);
    if (part) q.set("part", part.id);
    if (q.has("county")) q.set("election-region", q.get("county"));
    q.delete("source");
    q.delete("contest");
    history.replaceState(null, "", new URL("explore/?" + q, document.baseURI));
  }
  if (type === "president") return false;
  if (
    /^mayor_/.test(canonical) &&
    !q.has("l") &&
    !q.has("r") &&
    !q.has("chart") &&
    !part &&
    !q.has("results")
  ) {
    q.set("l", "county");
    history.replaceState(null, "", new URL("explore/?" + q, document.baseURI));
  }
  if (
    canMap && q.get("chamber")!=="1" &&
    !part &&
    !q.has("results") &&
    (type !== "party" ||
      q.has("atlas") ||
      q.has("chart") ||
      q.has("m") ||
      q.has("l"))
  ) {
    if (canonical === "legislator") ctx.legislatorArchive = entry.local[0];
    ctx.electionReturn = pollURL(entry, {
      results: 1,
      ...(q.has("election-region")
        ? { "election-region": q.get("election-region") }
        : {}),
    });
    const anchor = document.createElement("a");
    anchor.href = ctx.electionReturn;
    anchor.className = "poll-returns";
    anchor.textContent =
      type === "party"
        ? "政黨票與席次"
        : type === "province"
          ? "候選人得票"
          : "當選名單";
    ctx.resultsAnchor = anchor;
    if(type==="districts"||type==="party"){
      ctx.chamberAnchor=anchor.cloneNode();
      ctx.chamberAnchor.href=pollURL(entry,{results:1,"show-chamber":1});
      ctx.chamberAnchor.textContent="議席分布圖";
    }
    return false;
  }
  await ctx.directoryReady;
  ctx.resultPage = true;
  ctx.state.e = canonical;
  ctx.$("#election").value = canonical;
  ctx.refreshElectionLabel?.();
  const body = document.body;
  body.classList.add("result-page");
  body.dataset.chart = type;
  const page = document.createElement("main");
  page.id = "poll-page";
  ctx.$(".app-header").after(page);
  try {
    const { renderResults } = await import("./result-pages.js");
    let rows =
      entry && !["recall", "notice"].includes(type)
        ? await loadElectionContests(ctx.loadJSON, entry)
        : [];
    if (entry?.rerun) {
      const repeat = index.find((r) => r.id === entry.rerun);
      rows.push(
        ...(await loadElectionContests(ctx.loadJSON, repeat)).map((r) => ({
          ...r,
          repeat,
        })),
      );
      if (new Set(rows.map((r) => r.county)).size !== rows.length)
        throw Error("重複計入改選地區");
    }
    await renderResults(ctx, page, { entry, index, type, rows, q, part, canMap });
    body.dataset.election = ctx.state.e;
  } catch (err) {
    page.textContent = "結果載入失敗，請重新整理或切換選舉。";
    console.error(err);
  }
  body.classList.remove("loading");
  body.removeAttribute("aria-busy");
  return true;
}
