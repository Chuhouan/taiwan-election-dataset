import portraits from "../data/candidate-portraits.json" with { type: "json" };

/** Only verified color portraits are mapped. Missing entries deliberately stay name-only. */
export function candidatePortrait(name, election) {
  const electionKey = election === "president" ? "president_2024" : election;
  const src = portraits[electionKey]?.[name];
  if (!src) return "";
  return '<img class="candidate-portrait" src="' + src + '" alt="" loading="lazy" decoding="async" draggable="false">';
}
