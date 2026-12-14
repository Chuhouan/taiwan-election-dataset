import portraits from "../data/candidate-portraits.json" with { type: "json" };

const fallback = "./candidate-art/default.svg";

// A failed image request should not leave a blank circle in the result panel.
if (typeof document !== "undefined") document.addEventListener("error", (event) => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.classList.contains("candidate-portrait") && !image.dataset.fallback) {
    image.dataset.fallback = "true";
    image.src = fallback;
  }
}, true);

/** Candidate portraits use a common neutral silhouette when no photograph is available. */
export function candidatePortrait(name, election) {
  if (!name || election?.startsWith("partylist_")) return "";
  const electionKey = election === "president" ? "president_2024" : election;
  const eligible = electionKey.startsWith("president_") || electionKey.startsWith("mayor_");
  const src = portraits[electionKey]?.[name] || (eligible ? portraits.shared?.[name] : "") || fallback;
  return '<img class="candidate-portrait" src="' + src + '" alt="" loading="lazy" decoding="async" draggable="false">';
}
