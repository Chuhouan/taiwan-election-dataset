// The observation is an election return, not a live membership register.
export const institutions = {
  ly: "立法院",
  na: "國民大會",
  province: "臺灣省議會",
  council: "直轄市及縣市議會",
  district: "原住民區民代表會",
};

export function chamberFamily(e) {
  if (e?.kind !== "改選") return;
  if (/立法委員|立委（政黨票）/.test(e.name)) return "ly";
  if (/國大代表|國民大會代表/.test(e.name)) return "na";
  if (/^臺灣省議員/.test(e.name)) return "province";
  if (/^(直轄市議員|縣市議員)/.test(e.name)) return "council";
  if (e.name === "原住民區民代表") return "district";
}

export function jurisdiction(e, r) {
  const family = chamberFamily(e);
  if (family === "district")
    return r.county + (r.township || r.name.split(" · ")[1]);
  return family === "council" ? r.county : "";
}

function category(e, r) {
  const label = e.name + " " + r.name;
  if (/平地(原住民|山胞)/.test(label)) return "平地原住民";
  if (/山地(原住民|山胞)/.test(label)) return "山地原住民";
  if (/議員（原住民）|原住民選舉區/.test(label)) return "原住民";
  if (/團體/.test(r.name)) return "職業團體";
  // Some source tables combine all territorial and reserved constituencies.
  return /（區域）/.test(e.name) ? "區域" : "直選";
}
const parties = {
  無: "無黨籍",
  無黨籍及未經政黨推薦: "無黨籍",
  中國國民黨: "國民黨",
  民主進步黨: "民進黨",
  台灣民眾黨: "民眾黨",
  臺灣民眾黨: "民眾黨",
  台聯黨: "台灣團結聯盟",
};
const short = (p) => parties[p] || p || "未列黨籍";

export function assembleChambers(returns, lists = {}) {
  const groups = new Map();
  const first = returns[0].e;
  const family = chamberFamily(first);
  for (const { e, rows } of returns) {
    if (!family || chamberFamily(e) !== family || first.date !== e.date)
      throw Error("議會或改選日期不符");
    const list = e.name.endsWith("（政黨票）");
    // County party votes repeat the same election. Count only the aggregate.
    if (list && rows[0]?.name !== "全國") throw Error("未找到政黨票總計");
    for (const r of list ? rows.slice(0, 1) : rows) {
      const area = jurisdiction(e, r);
      if (!groups.has(area)) groups.set(area, []);
      const seats = groups.get(area);
      const add = (party, kind, count, votes = null, code) => {
        if (!Number.isSafeInteger(count) || count < 0) throw Error("席次未核");
        party = short(party);
        const named = list ? lists[e.date.slice(0, 4)]?.groups[code] || [] : [];
        if (named.length && named.length !== count)
          throw Error("名單與分配席次不符");
        for (let i = 0; i < count; i++) {
          const [rank, name] = named[i] || [];
          seats.push({
            e,
            r,
            party,
            kind,
            votes,
            name,
            rank,
            allocation: true,
          });
        }
      };
      for (const c of r.candidates) {
        if (e.allocation) {
          if (c.listed + c.overseas !== c.seats) throw Error("分配席次不符");
          add(c.name, "不分區", c.listed, c.votes);
          add(c.name, "僑選", c.overseas, c.votes);
        } else if (list) {
          if (c.seats != null)
            add(c.party || c.name, "不分區", c.seats, c.votes, c.partyCode);
        } else if (c.elected === true) {
          seats.push({
            e,
            r,
            party: short(c.party),
            kind: category(e, r),
            name: c.name,
            votes: c.votes,
          });
        }
      }
    }
    // The 1991 register publishes these as party totals in the source note only.
    if (e.id === "hist-19166-1991-12-21") {
      const direct = groups.get("");
      for (const [, kind, total, kmt, dpp] of e.note.matchAll(
        /(不分區|僑選) (\d+) 席（國民黨 (\d+)、民進黨 (\d+)）/g,
      )) {
        if (+total !== +kmt + +dpp) throw Error("附註分配席次不符");
        for (const [party, n] of [
          ["國民黨", +kmt],
          ["民進黨", +dpp],
        ]) {
          for (let i = 0; i < n; i++)
            direct.push({ e, kind, party, allocation: true });
        }
      }
      if (direct.length !== 325) throw Error("國大代表席次未核");
    }
  }
  return groups;
}

export function hasThreshold(e) {
  return !/增額/.test(e.name) && !(e.name === "縣市議員" && e.date < "1995");
}

// Divide each wing by row circumference. The radial aisle always falls
// immediately after the seat reaching a strict majority, including even counts.
export function chamberLayout(count, threshold = true) {
  if (count < 1) return { slots: [], radius: 0, rings: [] };
  const n = count < 12 ? 1 : Math.round(Math.sqrt(count / 5));
  const rings = Array.from({ length: n }, (_, i) =>
    n === 1 ? 355 : 200 + (195 * i) / (n - 1),
  );
  const total = rings.reduce((s, r) => s + r, 0),
    slots = [];
  const cut = Math.floor(count / 2) + 1;
  const gap = Math.min(55, (0.65 * Math.PI * total) / count);
  const wings = threshold ? [cut, count - cut] : [count];
  wings.forEach((size, w) => {
    let sum = 0,
      assigned = 0;
    for (const r of rings) {
      sum += r;
      const m = Math.round((size * sum) / total) - assigned;
      assigned += m;
      const arc = threshold ? Math.acos(gap / r) : Math.PI;
      for (let j = 0; j < m; j++) {
        const a = m === 1 ? arc / 2 : (arc * j) / (m - 1);
        const angle = w ? a : Math.PI - a;
        slots.push({
          angle,
          x: 450 + r * Math.cos(angle),
          y: 450 - r * Math.sin(angle),
        });
      }
    }
  });
  slots.sort((a, b) => b.angle - a.angle);
  let radius = Math.min(35, gap * 0.75);
  for (let i = 0; i < count; i++)
    for (let j = 0; j < i; j++) {
      radius = Math.min(
        radius,
        0.405 * Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y),
      );
    }
  return { slots, radius, rings, cut };
}
