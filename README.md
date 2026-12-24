# 台湾选举集

从一张地图查看台湾历届选举结果，比较同一地区在不同年份的得票率、投票率和领先差距。也可以直接查一场补选、一次罢免，或一项公投的表决结果。

**[打开台湾选举集](https://chuhouan.github.io/taiwan-election-dataset/)**　·　[全部选举](https://chuhouan.github.io/taiwan-election-dataset/explore/?choose-election=1)　·　[历届比较](https://chuhouan.github.io/taiwan-election-dataset/explore/?mode=history&national-history=2024)　·　[下载数据集](dataset/README.md)

[![2024 年台湾地区领导人选举，乡镇市区得票领先分布与全台结果](docs/atlas-preview.png)](https://chuhouan.github.io/taiwan-election-dataset/explore/?e=president&l=town)

## 从哪里开始

| 想查看的内容 | 直接打开 | 操作 |
| --- | --- | --- |
| 一地的开票结果 | [选举版图](https://chuhouan.github.io/taiwan-election-dataset/explore/?e=president&l=town) | 搜索地区或点击地图，查看各组票数、得票率与票差。固定查看不会改变统计范围。 |
| 哪些地区竞争最接近 | [地区分析](https://chuhouan.github.io/taiwan-election-dataset/explore/?view=compare&l=town) | 按胜差排序，或选择分布区间，再对照实际相差的票数。 |
| 三组候选人的支持比例 | [三方竞争](https://chuhouan.github.io/taiwan-election-dataset/explore/?chart=ternary&l=town) | 每个点代表一个地区。越靠近某个顶点，该组在当地的得票率越高。 |
| 同一县市的跨届变化 | [新竹市 · 2020 与 2024](https://chuhouan.github.io/taiwan-election-dataset/explore/?mode=history&history-region=maps&history-county=10018&history-a=2020&history-b=2024&history-metric=dpp) | 并排查看两届原值与百分点变化，切换年份、县市或指标。 |
| 各党获得多少席 | [议会席位](https://chuhouan.github.io/taiwan-election-dataset/explore/?e=legislator&results=1&chamber=1) | 每个圆点代表一席。点击查看当选人，选择多个政党可合计席位。 |
| 议案是否通过 | [公投与复决](https://chuhouan.github.io/taiwan-election-dataset/explore/?referendum=1) | 按案查看同意票、不同意票及当次适用的通过门槛。 |

## 收录范围

网站总目录从 1987 年起，收录台湾地区领导人、民意代表、县市长及议员等选举，以及补选、重行选举、公投、复决与罢免。当前共有 **292 个目录条目**。其中 10 项仅有部分票数，3 项票数待补，详见[缺项记录](dist/election-gaps.json)。

1996 至 2024 年的八届台湾地区领导人选举可按全台或县市比较。历史县市改制涉及合并时，先加总各地票数与分母，再计算比率。未提名、资料缺失和边界不可比均不按零处理。只有汇总记录的场次直接展示结果，无法确认历史边界时不绘制分区地图。

## 数据与引用

开票结果主要来自[台湾地区选举事务机构数据库](https://db.cec.gov.tw/ElecTable)及各地选举公告。网站的“显示设置 → 数据来源与边界”可查看统计范围、核对状态和原始文件信息。

[独立数据集](dataset/)覆盖 1994 至 2024 年，提供 SQLite、CSV 和投开票所明细。其时间范围和收录层级与网站目录不同。引用时请注明选举日期、票种、地区层级、原始来源及所用版本。

- [字段、查询示例和使用限制](dataset/README.md)
- [文件清单与校验码](dataset/MANIFEST.json) · [票数核对记录](dataset/reconcile-report.json)
- [人物照片来源](public/candidate-art/SOURCES.md) · [政党标志来源](public/party-art/SOURCES.md)

## 本地运行

需要 Node.js 22.12 或更高版本和 Python 3。仓库已包含预览所需数据，无须重新整理原始开票表。

```sh
npm ci
npm run build:mainland
npm run preview:mainland
```

打开 [本机预览](http://127.0.0.1:4174/)。GitHub Pages 发布同一套大陆用语版，输出目录为 `dist-cn/`。原版可独立执行 `npm run build` 和 `python scripts/serve.py`，使用 `dist/` 与端口 `4173`。

```sh
npm test
npm run test:data
```

项目代码采用 [MIT 许可](LICENSE)。数据、照片、标志、地图和字体分别适用各自的来源及授权条款。
