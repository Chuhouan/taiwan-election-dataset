import { test, expect } from "vitest";
import { candidatePortrait } from "../../src/ui/candidate-portraits.js";
import { partyEmblemURL } from "../../src/ui/party-emblems.js";

test("color candidate portraits resolve for current president and 2022 mayor data", () => {
  expect(candidatePortrait("賴清德", "president")).toContain("president_2024-");
  expect(candidatePortrait("柯文哲", "president")).toContain("president_2024-");
  expect(candidatePortrait("蔣萬安", "mayor_2022")).toContain("mayor_2022-");
  expect(candidatePortrait("未收錄候選人", "mayor_2022")).toContain("default.svg");
  expect(candidatePortrait("賴清德", "legislator")).toContain("default.svg");
  expect(candidatePortrait("政黨", "partylist_2024")).toBe("");
});

test("party marks include independent candidates and colored source replacements", () => {
  expect(partyEmblemURL("無黨籍及未經政黨推薦")).toBe("./party-art/independent.webp");
  expect(partyEmblemURL("臺灣雙語無法黨")).toBe("./party-art/bilingual-color.webp");
  expect(partyEmblemURL("小民參政歐巴桑聯盟")).toBe("./party-art/obs.webp");
  expect(partyEmblemURL("中華統一促進黨")).toBe("./party-art/cup.webp");
});
