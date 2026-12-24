# 台湾选举集 · 选举数据集

[返回台湾选举集](../README.md) · [浏览网站](https://chuhouan.github.io/taiwan-election-dataset/)

本目录收录 1994—2024 年的选举数据，提供 SQLite、选区和候选人 CSV、投开票所明细及按主题整理的表格。原表字段和查询示例保留原文。网站总目录还包含其他年份和投票类型，两者覆盖范围不同。

## 檔案

| 檔案 | 內容 | 規模 |
|---|---|---|
| **`taiwan_elections.sqlite`** | SQLite 資料庫：`elections`／`contests`／`candidates` | 6.2 MB |
| `elections_contests.csv` | 選舉區清單（每區一列，含分母與總票） | 7,592 區 |
| `elections_candidates.csv` | 候選人結果（每人每區一列） | 43,033 列 |
| `elections_stations.csv.gz` | **投開票所明細**（每所每候選人票數，含鄉鎮、村里） | 725,526 列 / 15 MB |
| `president_*.csv`、`mayor_*.csv`、`legislator_*.csv` | 2024 總統／立委、歷屆縣市長等主題切片 | — |
| `MANIFEST.json` | 檔案清單、SHA256、來源與可比性說明 | — |
| `reconcile-report.json` | 匯出時的票數對帳結果 | — |

編碼一律 **UTF-8 with BOM**（Excel 可直接開啟）。授權：本專案整理與衍生欄位 [CC BY 4.0]；原始票數來自中央選舉委員會開放資料。

## 涵蓋範圍

- **中央**：1996–2024 總統副總統（8 屆）、第 3–11 屆區域／原住民立法委員、立委政黨票、國大代表（含 2005 任務型政黨票）。
- **地方**：縣市長、直轄市長、縣市議員（區域／平地原住民／山地原住民）、直轄市議員、鄉鎮市長、鄉鎮市民代表、原住民區長／區民代表、臺灣省長、臺灣省議員。
- **補選**：2009 年起的立委補選。
- **未含**：村里長（依需求排除）。

## 資料庫結構（SQLite）

```
elections   (id, year, office, category, title)                 -- 144 個選舉批次
contests    (id, election_id, year, office, category, county, county_code,
             town, town_code, district, scope, name, national,
             valid_votes, invalid_votes, cast, eligible,
             candidates, total_votes, stations, station_reconciled, level)
candidates  (contest_id, ballot, name, party, votes, share, elected, rank)
```

- `contests.level`：`全國` / `縣市` / `鄉鎮`。
- `candidates.elected`：`1` 表示當選（依來源 `*` 標記，非由名次推定）。
- `contests.id` 可與 `elections_stations.csv.gz` 的 `contest_id` 對接查投開票所。

## 查詢範例

```sql
-- 2024 總統全國各候選人
SELECT c.name, c.votes, ROUND(c.share,2) AS pct
FROM candidates c JOIN contests ct ON ct.id = c.contest_id
WHERE ct.year = 2024 AND ct.office = '總統副總統' AND ct.level = '全國'
ORDER BY c.votes DESC;

-- 某候選人歷屆在指定縣市得票率
SELECT ct.year, c.name, ROUND(c.share,2) AS pct, c.elected
FROM candidates c JOIN contests ct ON ct.id = c.contest_id
WHERE ct.office = '縣市長' AND ct.name = '臺北市' AND c.name LIKE '%候選人%'
ORDER BY ct.year;

-- 民進黨/國民黨歷屆縣市長當選席次
SELECT ct.year, c.party, COUNT(*) AS seats
FROM candidates c JOIN contests ct ON ct.id = c.contest_id
WHERE ct.office IN ('縣市長','直轄市長') AND ct.level = '縣市' AND c.elected = 1
GROUP BY ct.year, c.party ORDER BY ct.year, seats DESC;
```

Python（pandas）直接讀取：

```python
import pandas as pd, sqlite3
con = sqlite3.connect("dataset/taiwan_elections.sqlite")
df = pd.read_sql("SELECT * FROM candidates", con)
st = pd.read_csv("dataset/elections_stations.csv.gz")  # 投開票所明細
```

## 誠實標註

- 22 個早期選舉區（1994–2011 年）的投開票所明細加總與官方總票有差異，屬原始資料瑕疵，`station_reconciled=0`；**總票以官方核驗值為準**，勿以投開票所明細反推該區總數。
- 跨屆行政區沿革與鄉鎮村里跨年對應未在此資料集內做歸戶；`scope`/`code` 保留原始代碼。
- 縣市行政區形狀與歷史界線不在本資料集；本資料集只有票數與名稱。

## 重新產生

```
python scripts/extract_all.py      # 從原始 CSV 提取（scripts/_work/ 中間檔）
python scripts/build_election_db.py # 產出 SQLite 與 CSV
python scripts/export_dataset.py    # 產出主題切片 CSV
```

需要 `votedata/` 原始 CSV 置於專案同層目錄；直接下載本目錄不需重跑。
