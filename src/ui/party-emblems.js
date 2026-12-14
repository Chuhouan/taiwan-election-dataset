// Match the ballot’s party field. Unverified affiliations intentionally have no artwork.
const emblems = {
  "red.webp": ["紅黨"],
  "farmer.webp": ["台灣農民黨"],
  "front.webp": ["人民民主陣線"],
  "third.webp": ["第三社會黨"],
  "charter.webp": ["制憲聯盟"],
  "citizen.webp": ["公民黨"],
  "dpp.svg": ["民進黨", "民主進步黨"],
  "kmt.svg": ["國民黨", "中國國民黨"],
  "tpp.svg": ["民眾黨", "台灣民眾黨", "臺灣民眾黨"],
  "pfp.svg": ["親民黨"],
  "npp.svg": ["時代力量"],
  "new.svg": ["新黨"],
  "green.svg": ["台灣綠黨", "臺灣綠黨"],
  "green-2012.webp": ["綠黨"],
  "tsu.svg": ["台灣團結聯盟", "臺灣團結聯盟", "台聯"],
  "tree.svg": ["樹黨"],
  "labor.webp": ["勞動黨"],
  "democracy.webp": ["台灣民主黨", "臺灣民主黨"],
  "mkt.svg": ["民國黨"],
  "congress.svg": ["國會政黨聯盟"],
  "tsp.png": ["台灣基進", "臺灣基進", "基進黨"],
  "max.svg": ["人民最大黨"],
  "hakka.svg": ["客家黨"],
  "obs.webp": ["小民參政歐巴桑聯盟"],
  "bilingual-color.webp": ["臺灣雙語無法黨", "臺灣SoR無法黨"],
  "cup.webp": ["中華統一促進黨"],
  "justice.webp": ["司法改革黨"],
  "peace.webp": ["制度救世島"],
  "renewal.webp": ["台灣維新", "臺灣維新"],
  "national.webp": ["台灣國民會議", "臺灣國民會議"],
  "health.webp": ["健保免費連線"],
  "constitutional.webp": ["中華民國臺灣基本法連線"],
  "taiwanism.webp": ["台灣主義黨", "臺灣主義黨"],
  "free.webp": ["自由台灣黨"],
  "dove.webp": ["和平鴿聯盟黨"],
  "faith.webp": ["信心希望聯盟"],
  "military.webp": ["軍公教聯盟黨"],
  "love.webp": ["大愛憲改聯盟"],
  "gds.webp": ["綠黨社會民主黨聯盟"],
  "independence.webp": ["台灣獨立黨", "臺灣獨立黨"],
  "nsu.webp": ["無黨團結聯盟"],
  "unity.webp": ["合一行動聯盟"],
  "stability.webp": ["安定力量"],
  "formosa.webp": ["喜樂島聯盟"],
  "action.webp": ["一邊一國行動黨"],
  "religion.webp": ["宗教聯盟"],
  "taipeng.webp": ["台澎黨"],
};

const partyFiles = new Map(Object.entries(emblems).flatMap(([file, names]) =>
  names.map(name => [name, file])
));

export function partyEmblemURL(party, election) {
  const name = party?.trim();
  if (name && /無黨籍|未經政黨推薦/.test(name)) return "./party-art/independent.webp";
  const file = name === "綠黨" && election === "partylist_2020"
    ? "green-2020.webp"
    : partyFiles.get(name);
  return file ? "./party-art/" + file : "";
}

export function partyIcon(party, election) {
  const url = partyEmblemURL(party, election);
  return url
    ? '<img class="party-emblem" src="' + url + '" width="16" height="16" alt="" draggable="false">'
    : "";
}

export function partySwatch(party, color, election) {
  return partyIcon(party, election) || '<i style="background:' + color + '"></i>';
}
