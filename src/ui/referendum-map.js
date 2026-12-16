import { geoMercator, geoPath, interpolateRgb } from "../vendor-d3.js";
import { feature } from "topojson-client";

let shapes;
const islands = ["連江縣", "金門縣", "澎湖縣"];
const places = [
  ["臺北市", 197, 14],
  ["基隆市", 310, 21],
  ["新竹市", 146, 57],
  ["臺中市", 120, 103],
  ["嘉義市", 97, 176],
  ["花蓮縣", 308, 151],
  ["高雄市", 100, 243],
  ["臺東縣", 267, 256],
];

async function load() {
  const res = await fetch(new URL("home-counties.json", document.baseURI));
  if (!res.ok) throw Error("counties");
  const topology = await res.json();
  return feature(topology, topology.objects.counties).features;
}

export async function draw(
  plane,
  { rows, field, metric, baseline, pct, count, num, label, denominator },
) {
  shapes ??= await load();
  if (!plane.isConnected) return;
  const features = rows.map((r) =>
    shapes.find((f) => f.properties.COUNTYNAME === r.name),
  );
  if (new Set(features).size !== 22 || features.some((f) => !f))
    throw Error("county mismatch");
  const main = features.filter(
    (f) => !islands.includes(f.properties.COUNTYNAME),
  );
  const pathIn = (extent, shape) =>
    geoPath(geoMercator().fitExtent(extent, shape));
  const mainPath = pathIn(
    [
      [74, 5],
      [336, 324],
    ],
    { type: "FeatureCollection", features: main },
  );
  const rates = rows.map(field);
  const lo = Math.floor(Math.min(...rates) * 100),
    hi = Math.max(lo + 1, Math.ceil(Math.max(...rates) * 100));
  const ramp = interpolateRgb("#c3e4d8", "#075653");
  const color = (r) => ramp((100 * field(r) - lo) / (hi - lo));
  const map = plane.querySelector(".rf-map");
  map.innerHTML = `<svg viewBox="0 0 342 330" role="group" aria-label="縣市分布 · ${label}">
    ${features
      .map((f, i) => {
        const island = islands.indexOf(rows[i].name),
          y = 14 + island * 106;
        const path =
          island < 0
            ? mainPath
            : pathIn(
                [
                  [4, y + 22],
                  [76, y + 80],
                ],
                f,
              );
        const tag = places.find(([name]) => rows[i].name === name);
        const [x0, y0] = path.centroid(f);
        return `<g data-rf-place="${i}" role="button" aria-label="${rows[i].name} ${pct(rates[i])}">
        ${island < 0 ? "" : `<rect x="0" y="${y - 12}" width="78" height="98" fill="transparent"/><text x="39" y="${y}">${rows[i].name}</text><text class="rf-island-pct" x="39" y="${y + 16}">${pct(rates[i])}</text>`}
        <path d="${path(f)}" fill="${color(rows[i])}" stroke="${island < 0 ? "#f9fff9" : color(rows[i])}" stroke-width="${island < 0 ? 0.61 : 1}"/>
        ${tag ? `<line x1="${x0}" y1="${y0}" x2="${tag[1] + (x0 > tag[1] ? 22 : -22)}" y2="${tag[2] - 5}"/><text x="${tag[1]}" y="${tag[2]}">${tag[0]}</text>` : ""}
      </g>`;
      })
      .join("")}
    </svg>
    <div class="rf-ramp"><span>${label}</span>${lo}%<i></i>${hi}%</div>
    <small>縣市示意 · Taiwan Atlas 0.0.2 · 離島比例不同</small>`;
  const info = plane.querySelector(".rf-inspect");
  const list = plane.querySelector(".rf-scroll");
  const buttons = Array.from(plane.querySelectorAll(".rf-row"));
  const marks = map.querySelectorAll("[data-rf-place]");
  let active = -1,
    pinned = null;
  function read(i, reveal = false) {
    if (active === i) return;
    active = i;
    const selected = rows[i];
    for (const mark of marks)
      mark.classList.toggle("rf-active", +mark.dataset.rfPlace === i);
    for (const button of buttons) {
      const on = +button.dataset.rfPosition === i;
      button.classList.toggle("rf-active", on);
      if (on && reveal) {
        const box = button.getBoundingClientRect(),
          viewport = list.getBoundingClientRect();
        if (box.y < viewport.y || box.bottom > viewport.bottom)
          list.scrollTop +=
            box.y - viewport.y - (viewport.height - box.height) / 2;
      }
    }
    const value = selected ? field(selected) : baseline;
    const numerator = metric === "turnout" ? "投票數" : "同意票";
    const a =
      selected &&
      (metric === "turnout" ? num(selected) + selected.invalid : selected.yes);
    const b =
      selected && (metric === "agree" ? num(selected) : selected.eligible);
    info.innerHTML = `<div><b>${selected?.name ?? "全臺"}</b><strong>${pct(value)}</strong></div>
      <span>${selected ? `${numerator} ${count(a)} ／ ${denominator} ${count(b)}` : `移至圖上或列表查看${label}`}</span>`;
  }
  read(null);
  for (const [container, selector, key] of [
    [map, "[data-rf-place]", "rfPlace"],
    [list, ".rf-row", "rfPosition"],
  ]) {
    container.onpointerover = (event) => {
      const mark = event.target.closest(selector);
      if (mark) read(+mark.dataset[key], container === map);
    };
    container.onpointerleave = () => read(pinned);
    container.onclick = (event) => {
      const mark = event.target.closest(selector);
      if (!mark) return;
      const i = +mark.dataset[key];
      if (rows[i].children) {
        if (container === map)
          buttons.find((b) => +b.dataset.rfPosition === i).click();
      } else {
        pinned = pinned === i ? null : i;
        read(pinned, container === map);
      }
    };
  }
}
