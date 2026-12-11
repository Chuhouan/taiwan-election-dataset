# 臺灣選舉觀測 · 乾淨資料集（Clean Dataset）

本目錄是 [臺灣選舉觀測](../README.md) 的**可直接引用、可被其他研究者下載**的資料發布點。所有檔案由已核驗的 `dist/*.json` 匯出，匯出前會重新執行票數、有效票與分母的算術檢查（與 `scripts/verify_all.py` 相同的不變量），任何一項不通過就中止輸出。

- 編碼：UTF-8 with BOM（UTF-8-SIG），Excel 可直接開啟
- 授權：本專案整理與衍生欄位採 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)；原始票數與當選結果來自中央選舉委員會開放資料
- 完整性：每份檔案的大小與 SHA256 記於 [MANIFEST.json](MANIFEST.json)
- 重新產生：`python scripts/export_dataset.py`

## 檔案

| 檔案 | 內容 | 列數 | 粒度 |
|---|---|---|---|
| `president_2024_town.csv` | 2024 總統與副總統 | 1,173 | 全國／縣市／鄉鎮市區 |
| `legislator_2024_district_town.csv` | 2024 第 11 屆區域立委 | 1,891 | 選區合計／鄉鎮市區分部 |
| `legislator_2024_seats_113.csv` | 2024 當選 113 席名單 | 113 | 每席一列 |
| `president_national_1996-2024.csv` | 歷屆總統全國結果 | 25 | 每候選人一列 |
| `president_county_1996-2024.csv` | 歷屆總統縣市結果 | 550 | 每候選人×縣市一列 |
| `mayor_county_history.csv` | 2014／2018／2022 縣市長 | 266 | 每候選人×縣市一列（缺資料省略） |
| `legislator_party_list_county_history.csv` | 2008–2024 立委政黨票 | 1,672 | 每政黨×縣市一列 |

## 欄位說明

| 欄位 | 意義 |
|---|---|
| `county_code` / `county_name` | 內政部縣市代碼與名稱（如 `63000`＝臺北市）；`00000`／`000` 為全國 |
| `town_code` / `town_name` | 鄉鎮市區代碼與名稱；`000` 為縣市合計 |
| `district_no` | 區域立委選區編號（每縣市自 `01` 起） |
| `level` | `全國` / `縣市` / `鄉鎮市區` / `選區合計` / `鄉鎮市區分部` |
| `original_units` | 歷史統計範圍在 2010 年改制前的原始行政單位（`代碼:名稱`，多個以 `;` 分隔） |
| `votes` | 該候選人（或政黨）得票數，原始整數 |
| `vote_share_pct` | 得票數 ÷ 有效票 × 100 |
| `elected` | 是否當選（`1`／`0`） |
| `rank` | 同一統計單位內的得票名次 |
| `valid_votes` / `invalid_votes` | 有效票／無效票 |
| `cast_votes` / `eligible_voters` | 投票數／選舉人數 |
| `turnout_pct` | 投票數 ÷ 選舉人數 × 100 |
| `margin_pp` |（第一名票數 − 第二名票數）÷ 有效票 × 100 |

## 可比性提醒（節錄自專案 metadata）

- **歷屆總統縣市**：依內政部整縣市改制沿革統一為 22 個統計範圍；2010 年前臺中、臺南、高雄縣市先**加總**再計算比率（`original_units` 保留原始單位）；現今縣市形狀僅示意統計範圍，**非歷史測量界線**。
- **縣市長**：限 2014 之後；2022 嘉義市重行選舉不在本批來源，**保留缺資料、不以 0 填充**。
- **立委政黨票**：未提名政黨保留 NA，不當作 0% 支持率。
- 鄉鎮村里與歷史區域立委選區的跨屆地理對應**尚未核驗**，本資料集不提供跨屆鄉鎮／村里差值。
- 全部為選舉結果的描述統計，**不推論個別選民轉投或因果關係**。

## 引用

> 臺灣選舉觀測（Taiwan Election Observatory），2024 總統與立委暨歷屆縣市結果乾淨資料集，版本見 `MANIFEST.json` 的 `generated_at`。原始資料來源：中央選舉委員會選舉資料庫（https://db.cec.gov.tw）。
