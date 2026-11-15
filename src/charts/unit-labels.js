const countyLabels = {
  63000: "臺北",
  65000: "新北",
  68000: "桃園",
  66000: "臺中",
  67000: "臺南",
  64000: "高雄",
  10017: "基隆",
  10018: "竹市",
  10004: "竹縣",
  10005: "苗栗",
  10007: "彰化",
  10008: "南投",
  10009: "雲林",
  10020: "嘉市",
  10010: "嘉縣",
  10013: "屏東",
  10002: "宜蘭",
  10015: "花蓮",
  10014: "臺東",
  10016: "澎湖",
  "09020": "金門",
  "09007": "連江",
};
export function compactUnitName(r, fullName) {
  return r.town === "000" ? countyLabels[r.county] || fullName : fullName;
}
/** Check the entire text rectangle against the hexagon, including its sloping sides. */
export function textFitsHex(box, radius, padding = 2) {
  const y = Math.max(Math.abs(box.y), Math.abs(box.y + box.height)) + padding;
  const half =
    y <= radius / 2 ? (Math.sqrt(3) * radius) / 2 : Math.sqrt(3) * (radius - y);
  return (
    y < radius &&
    box.x >= -half + padding &&
    box.x + box.width <= half - padding
  );
}
