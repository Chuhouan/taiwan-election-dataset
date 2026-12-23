import portraits from "../data/candidate-portraits.json" with { type: "json" };

const fallback = "./candidate-art/default.svg";
let historical;
let loading;

// Keep historical identities scoped to a ballot. Resolve the large index once,
// only on pages that actually request a missing portrait.
function linked(links, ballot, name, party) {
  const entries = links?.[ballot];
  return entries?.[name + "|" + party] || entries?.[name];
}
function lookup() {
  loading ??= import("../data/portrait-links.json").then(({default:links}) => {
    historical=links;
    for (const image of document.querySelectorAll("img[data-portrait-ballot]")) {
      const src=linked(links,image.dataset.portraitBallot,image.dataset.portraitName,image.dataset.portraitParty);
      if (src) image.src=src;
      delete image.dataset.portraitBallot;
      delete image.dataset.portraitName;
      delete image.dataset.portraitParty;
    }
  }).catch(()=>{loading=null});
}

if (typeof document !== "undefined") document.addEventListener("error", (event) => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.classList.contains("candidate-portrait") && !image.dataset.fallback) {
    image.dataset.fallback = "true";
    image.src = fallback;
  }
}, true);

const attr=value=>String(value).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
export function candidatePortrait(name, election="", party="") {
  if (!name || !election || ["同意","不同意","贊成","反對"].includes(name) || election.startsWith("partylist_")) return "";
  const key = election === "president" ? "president_2024" : election;
  party = ({中國國民黨:"國民黨",民主進步黨:"民進黨"})[party] || party;
  const shared = key.startsWith("president_") || key.startsWith("mayor_");
  const src = portraits[key]?.[name] || (shared && portraits.shared?.[name]) || linked(historical,key,name,party);
  let pending="";
  if (!src && !historical && typeof document !== "undefined") {
    lookup();
    pending=' data-portrait-party="'+attr(party)+'" data-portrait-ballot="'+attr(key)+'" data-portrait-name="'+attr(name)+'"';
  }
  return '<img class="candidate-portrait" src="' + (src || fallback) + '"'+pending+' alt="" loading="lazy" decoding="async" draggable="false">';
}
