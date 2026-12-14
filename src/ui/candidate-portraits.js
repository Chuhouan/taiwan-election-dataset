import portraits from "../data/candidate-portraits.json" with { type: "json" };

/** Only verified color portraits are mapped. Missing entries deliberately stay name-only. */
export function candidatePortrait(name, election) {
  const electionKey = election === "president" ? "president_2024" : election;
  const eligible = electionKey.startsWith("president_") || electionKey.startsWith("mayor_");
  const src = portraits[electionKey]?.[name] || (eligible ? portraits.mayor_2022?.[name] || portraits.president_2024?.[name] : "");
  if (!src) return "";
  return '<img class="candidate-portrait" src="' + src + '" alt="" loading="lazy" decoding="async" draggable="false">';
}
