// Only translate presentation strings. Raw IDs, source paths and quotations
// must remain usable when tracing a figure back to its original record.
export {presentationAttributes} from "./presentation-attributes.js";

// Context-sensitive replacements run before the short UI dictionary. Keep
// named parties, personal names and historical titles out of office labels.
export const mainlandCopyRules = [
  [/第8任副總統選舉/g,"台灣地區副領導人選舉"],
  [/第8任副總統間接選舉/g,"台灣地區副領導人間接選舉"],
  [/第8任總統間接選舉/g,"台灣地區領導人間接選舉"],
  [/民國\s*(\d{2,3})\s*年/g, (_, year) => Number(year) + 1911 + "年"],
  [/1120928(?=圖資|歷史(?:村里)?圖資)/g, "2023-09-28 "],
  [/(?:臺灣|台灣)-?(?=(?:歷屆)?總統|立委)/g, ""],
  [/總統府(?!公報)/g, "台灣地區領導人辦公機構"],
  [/總統(?:與|及)(區域)?(?:立委|立法委員)(?:選舉)?/g, "台灣地區領導人和$1民意代表選舉"],
  [/((?:19|20)\d{2})(?=台灣地區領導人和)/g, "$1年"],
  [/((?:19|20)\d{2})\s*(?:年\s*)?(?:[·／-]\s*)?(?:第\s*\d+\s*任\s*)?總統(?:副總統)?(?:選舉)?(?!府)/g, "$1年台灣地區領導人選舉"],
  [/第\s*\d+\s*任\s*總統(?:副總統)?(?:選舉)?/g, "台灣地區領導人選舉"],
  [/((?:19|20)\d{2})\s*(?:年|·)?\s*(區域)?立法委員選舉/g, "$1年台灣地區$2民意代表選舉"],
  [/總統(?:直選)?歷屆/g, "歷屆台灣地區領導人選舉"],
  [/總統副總統(?:選舉)?|總統直選|總統選舉/g, "台灣地區領導人選舉"],
  [/副總統/g, "台灣地區副領導人"],
  [/總統村里/g, "台灣地區領導人選舉村里統計"],
  [/總統(?=行政圖|結果|及區域|\d{4})|(?<=屆)總統/g, "台灣地區領導人選舉"],
  [/(?<!財神)總統(?!府)/g, "台灣地區領導人"],
  [/完整(?:國會|立法院)(?:當選席次|當選|席次)?/g, "立法機構全部席位"],
  [/全院過半/g, "總席位過半"],
  [/全院(?=\d|席次)/g, "全部"],
  [/立法院(?:當選席次|席次|席位)/g, "台灣地區立法機構席位"],
  [/立法院/g, "台灣地區立法機構"],
  [/國會(?!政黨聯盟)|議會(?=席次圖)/g, "立法機構"],
  [/立委(?=政黨票|（政黨票）)/g, "民意代表選舉"],
  [/(區域|不分區|原住民)?(?:立法委員|立委)選舉/g, "台灣地區$1民意代表選舉"],
  [/立法委員|立委/g, "民意代表"],
  [/國大代表(?=（)/g, "「國大」代表"],
  [/直轄市(?=長|議員|的區)/g, "「直轄市」"],
  [/各縣市第一名政黨/g, "各縣市得票領先政黨"],
  // Includes short standalone SVG captions and fragments split by <strong>.
  [/全國(?=$|[^\p{Script=Han}]|的有效票|的選舉人|有效|占比|對照|選舉|結果|概況|摘要|政黨票|總計|及各|及當地|與地區|歷史|一半|相同候選人|當選|得票|投票|候選人|票數|基準|平均|優勢|貢獻|合計|加總|前兩名|彙總|比較|趨勢|統計|層級|資料|歷屆|選票|席次)/gu, "全台"],
  [/(?:中央選舉委員會|中選會)(?:選舉)?資料庫/g, "台灣地區選舉事務機構數據庫"],
  [/中央選舉委員會|中選會/g, "台灣地區選舉事務機構"],
  [/(^|·\s*)中央$|中央(?=與地方|及地方)/g, "$1全台"],
  [/資料(?!室|夾|庫)/g, "數據"],
  [/國中小(?!學)/g, "初中和小學"],
];

// These expressions appear in labels, SVG annotations, settings, menus,
// accessibility descriptions and downloads. Replace them in one pass so that
// the per-mark cost does not scale with the number of dictionary entries.
const terms = {
  席次:"席位", 座標:"坐標", 游標:"光標", 搜尋:"搜索",
  點選:"點擊", 點按:"點擊", 拖曳:"拖動", 捲動:"滾動", 滑鼠:"鼠標",
  預設:"默認", 進階:"高級", 檢視:"查看", 連結:"鏈接", 選單:"菜單", 介面:"界面",
  設定:"設置", 套用:"應用", 重新整理:"刷新", 開啟:"打開", 載入:"加載", 儲存:"保存",
  匯出:"導出", 匯入:"導入", 原始程式:"源代碼", 程式:"程序", 字型:"字體", 標章:"標識",
  資料庫:"數據庫", 資料夾:"文件夾", 檔案:"文件", 檔名:"文件名", 雜湊:"哈希",
  影像:"圖像", 圖檔:"圖片", 欄位:"字段", 視窗:"窗口", 資訊:"信息", 訊息:"信息",
  加總:"合計", 彙整:"彙總", 群組:"分組", 連動:"聯動", 全螢幕:"全屏",
  解析度:"分辨率", 關鍵字:"關鍵詞",
};
const uiWords = new RegExp(Object.keys(terms).join("|"), "g");
const political = /總統|國會|全國|全院|立法院|立委|立法委員|議會|國大|直轄市|中央|中選會|民國|1120928|資料|各縣市第一名政黨|國中小/;
function translate(text) {
  if (political.test(text)) {
    for (const [pattern, replacement] of mainlandCopyRules) text = text.replace(pattern, replacement);
  }
  return text.replace(uiWords, word => terms[word]);
}

export function mainlandCopy(text) {
  return text.includes("《")
    ? text.split(/(《[^》]+》)/g).map((part, i) => i % 2 ? part : translate(part)).join("")
    : translate(text);
}
