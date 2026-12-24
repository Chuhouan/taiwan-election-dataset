import { drawShore } from "../geography/shore.js";
import { candidatePortrait } from "../ui/candidate-portraits.js";
import { partyEmblemURL } from "../ui/party-emblems.js";
import { animateMotion } from "../core/motion.js";
import "../styles/v6-small.css";

/** src/charts/small-maps.js — explicit visualization service dependencies. */
export function install(ctx) {
  Object.assign(ctx, { drawSmallIslands, drawSmallMultiples });
  function drawSmallIslands(layer, paths, pw, ph) {
    const iw = Math.min(78, pw * 0.22),
      ih = Math.max(42, Math.min(112, (ph - 18) / 3)),
      ids = ["09007", "09020", "10016"];
    ids.forEach((id, j) => {
      const county = ctx.counties.find((f) => f.properties.COUNTYCODE === id),
        top = j * (ih + 6),
        fs = ctx.towns.filter((f) => f.properties.COUNTYCODE === id);
      layer.append("path").attr("class","small-island-rule")
        .attr("d","M4,"+(top+1)+"H"+iw).attr("pointer-events","none");
      layer
        .append("text")
        .attr("x", 4)
        .attr("y", top + 13)
        .attr("class", "ternary-tick small-island-label").attr("pointer-events","none")
        .text(county.properties.COUNTYNAME);
      if (id === "09007") {
        const parts = fs.map((f, i) => ({
          f,
          path: ctx.d3.geoPath(
            ctx.d3.geoMercator().fitExtent(
              [
                [
                  4 + ((i % 2) * iw) / 2,
                  top + 20 + (Math.floor(i / 2) * (ih - 22)) / 2,
                ],
                [
                  iw / 2 - 2 + ((i % 2) * iw) / 2,
                  top + 20 + ((Math.floor(i / 2) + 1) * (ih - 22)) / 2 - 4,
                ],
              ],
              f,
            ),
          ),
        }));
        paths[id] = (f) =>
          f.properties.TOWNCODE
            ? parts.find((p) => ctx.geoKey(p.f) === ctx.geoKey(f)).path(f)
            : parts.map((p) => p.path(p.f)).join("");
      } else if (id === "09020") {
        const split = (remote) => ({
            ...county,
            geometry: {
              type: "MultiPolygon",
              coordinates: (county.geometry.type === "MultiPolygon"
                ? county.geometry.coordinates
                : [county.geometry.coordinates]
              ).filter((p) => p[0][0][0] > 119 === remote),
            },
          }),
          main = split(false),
          remote = split(true),
          a = ctx.d3.geoPath(
            ctx.d3.geoMercator().fitExtent(
              [
                [4, top + 22],
                [iw * 0.71, top + ih - 5],
              ],
              main,
            ),
          ),
          b = ctx.d3.geoPath(
            ctx.d3.geoMercator().fitExtent(
              [
                [iw * 0.79, top + 30],
                [iw - 2, top + ih - 13],
              ],
              remote,
            ),
          );
        paths[id] = (f) =>
          f.properties.TOWNCODE
            ? f.properties.TOWNNAME === "烏坵鄉"
              ? b(f)
              : a(f)
            : (a(main) || "") + (b(remote) || "");
      } else {
        const outer = ["望安鄉", "七美鄉"],
          main = fs.filter((f) => !outer.includes(f.properties.TOWNNAME)),
          a = ctx.d3.geoPath(
            ctx.d3.geoMercator().fitExtent(
              [
                [4, top + 22],
                [iw * 0.7, top + ih - 4],
              ],
              { type: "FeatureCollection", features: main },
            ),
          ),
          parts = outer.map((name, i) => {
            const f = fs.find((f) => f.properties.TOWNNAME === name);
            return {
              f,
              path: ctx.d3.geoPath(
                ctx.d3.geoMercator().fitExtent(
                  [
                    [iw * 0.78, top + 24 + (i * (ih - 26)) / 2],
                    [iw - 2, top + 24 + ((i + 1) * (ih - 26)) / 2 - 5],
                  ],
                  f,
                ),
              ),
            };
          });
        paths[id] = (f) =>
          f.properties.TOWNCODE
            ? parts.find((p) => ctx.geoKey(p.f) === ctx.geoKey(f))?.path(f) ||
              a(f)
            : main.map((f) => a(f)).join("") +
              parts.map((p) => p.path(p.f)).join("");
      }
    });
  }

  // One viewport cache per chart instance. Projection, LOD and geography
  // must agree before a geometry can be reused. Never cache votes or events.
  let sheet;
  function drawSmallMultiples(
    target = null,
    dimensions = null,
    publication = false,
  ) {
    const host = dimensions || ctx.chartDimensions(),
      cw = host.width,
      ch = publication ? host.height : Math.max(host.height, innerWidth>=1024 ? 312 : 420),
      svg = (target || ctx.d3.select("#scatter")).attr(
        "viewBox",
        `0 0 ${cw} ${ch}`,
      );
    const desktop = !publication && innerWidth >= 1024;
    const previous = new Map();
    if (desktop && ctx.altMode==="small") svg.selectAll(".small-panel").each(function(){
      previous.set(this.dataset.candidate,Number(this.dataset.columnX));
    });
    svg.node().replaceChildren();
    if (!publication) ctx.altMode = "small";
    const national = ctx.records["00000/000"],
      scope =
        ctx.aggregateCurrentSelection() ||
        ctx.records[(ctx.state.county || "00000") + "/000"],
      cs = national.candidates.slice();
    if (ctx.smallMaps.reverse) cs.reverse();
    const panels = cs.map((c) => ({ name: c.name, party: c.party }));
    if (ctx.smallMaps.difference)
      panels.push({
        name: ctx.smallMaps.a + " − " + ctx.smallMaps.b,
        difference: true,
      });
    const header = publication ? 0 : ctx.chartToolsBottom() + (desktop ? 7 : 16),
      pw = cw / panels.length,
      roomy = desktop && pw>=240, wide = roomy && pw>=315,
      inset = roomy ? Math.min(38,pw*.077) : 9,
      top = header + (desktop ? (wide ? 116 : 108) : 71),
      bottom = ch - (desktop ? 10 : 36),
      ph = Math.max(90, bottom - top),
      ids = ["09007", "09020", "10016"],
      fc = (features) => ({ type: "FeatureCollection", features }),
      main = ctx.state.county
        ? ctx.counties.filter(
            (f) => f.properties.COUNTYCODE === ctx.state.county,
          )
        : ctx.counties.filter((f) => !ids.includes(f.properties.COUNTYCODE)),
      features = (ctx.state.level === "town" ? ctx.towns : ctx.counties).filter(
        (f) =>
          !ctx.state.county || f.properties.COUNTYCODE === ctx.state.county,
      ),
      defs = svg.append("defs");
    const missingId = publication ? "publication-small-missing" : "small-missing";
    const missing = defs.append("pattern").attr("id",missingId).attr("patternUnits","userSpaceOnUse")
      .attr("width",5).attr("height",5);
    missing.append("rect").attr("width",5).attr("height",5).attr("fill","#e5e3dc");
    missing.append("path").attr("d","M0,5L5,0").attr("stroke","#888680");
    const differenceScale = ctx.d3
        .scaleLinear()
        .domain([-50, 0, 50])
        .range(["#a55335", "#f6f6f4", "#326d85"])
        .clamp(true),
      relativeScale = ctx.d3
        .scaleLinear()
        .domain([-25, 0, 25])
        .range(["#b9773b", "#f8f9fa", "#366c74"])
        .clamp(true);
    const value = (r,p) => {
      if (!r?.total) return null;
      const a=ctx.shareOf(r,p.difference?ctx.smallMaps.a:p.name);
      const b=p.difference?ctx.shareOf(r,ctx.smallMaps.b):ctx.relativeMaps?ctx.shareOf(national,p.name):0;
      return Number.isFinite(a)&&Number.isFinite(b)?a-b:null;
    };
    const format=(r,p)=>{
      const v=value(r,p);
      if (v==null) return "無資料";
      return p.difference||ctx.relativeMaps ? ctx.sign(v)+" 個百分點" : ctx.pct(v);
    };
    const regionSet=ctx.scoped(), layers=[], readouts=[];
    // Only geographic panes share a camera. Express the same Mercator zoom
    // around the same point on the island despite different plot margins.
    const linked = !publication && ctx.goToProductMode && innerWidth >= 1024 && ctx.dualMode && !ctx.isLeg();
    let syncing = false;
    const transfer = (t, from, to) => {
      const ratio = to.scale() / from.scale(), [x,y] = from.translate(), [u,v] = to.translate();
      const k = t.k;
      return ctx.d3.zoomIdentity.translate(
        t.x * ratio + (1-k) * (u - x * ratio),
        t.y * ratio + (1-k) * (v - y * ratio)
      ).scale(k);
    };
    if (!publication) ctx.syncSmallCamera = null;
    const highPoints=panels.map(p=>ctx.d3.greatest(regionSet,r=>value(r,p)));
    // Update only the two affected regions across the entire sheet. The
    // pointer can move inside a town without reclassifying every SVG path.
    const regions = new Map();
    let activeKey;
    function hover(key) {
      if (key===activeKey) return;
      for(const node of regions.get(activeKey) || []) node.classList.remove("small-hover");
      for(const node of regions.get(key) || []) node.classList.add("small-hover");
      activeKey=key;
      for (let i = 0; i < panels.length; i++) {
        const pinned=ctx.records[key], r=pinned || highPoints[i];
        const {line,kind,place,result,indicator,position}=readouts[i];
        const prefix = pinned ? (ctx.state.key===key ? "固定" : "查看") : "最高";
        if (!desktop) {
          line.text(r ? (pinned ? "" : "最高　")+ctx.areaName(r,pw>300)+"　"+format(r,panels[i]) : "無符合地區");
          continue;
        }
        kind.text(r && roomy ? prefix+"　" : "");
        indicator.attr("aria-label",r?prefix+" · "+ctx.areaName(r,true)+" "+format(r,panels[i]):"");
        place.text(r ? (roomy ? "" : (pinned ? "" : "最高 ")) + ctx.areaName(r,wide) : "無符合地區");
        result.text(r ? "▾ "+format(r,panels[i]) : "");
        const metric=value(r,panels[i]);
        indicator.attr("visibility",metric==null?"hidden":null)
          .style("transform","translateX("+position(metric??0)+"px)");
        line.attr("data-reading",pinned ? "region" : "extreme");
      }
    }
    if (!publication) ctx.readSmallRegion = r=>hover(r ? ctx.keyOf(r) : ctx.state.key || "");
    const size = [pw, ph, ctx.state.county, ctx.state.level, desktop, publication].join("/");
    if (!sheet || sheet.size !== size || sheet.topology !== ctx.topology ||
        sheet.features.length !== features.length || features.some((f,i)=>f!==sheet.features[i])) {
      const projection = ctx.d3.geoMercator().fitExtent(
        [[ctx.state.county ? 8 : Math.min(90, pw * 0.24), 5], [pw - 20, ph - 8]], fc(main));
      const paths = {}, mainlandPath = ctx.d3.geoPath(projection);
      main.forEach(f => paths[f.properties.COUNTYCODE] = mainlandPath);
      const background = ctx.d3.create("svg:g");
      if (!ctx.state.county) {
        drawShore(ctx, background, mainlandPath);
        ctx.drawSmallIslands(background, paths, pw, ph);
      }
      sheet = { size, projection, layers:[], topology:ctx.topology, features, background:background.node(),
        shapes:new Map(features.map(f=>[f,paths[f.properties.COUNTYCODE](f)])) };
    }
    const { shapes, background, projection } = sheet;
    // Finish all heading text measurements before mounting the heavy path groups.
    const mounts=[];
    panels.forEach((p, i) => {
      const x = i * pw,
        g = svg
          .append("g")
          .attr("class", "small-panel")
          .attr("data-candidate", p.name)
          .attr("data-column-x",x)
          .attr("data-narrow",!roomy),
        clipId = (publication ? "publication-small-clip-" : "small-clip-") + i;
      if (i)
        g.append("line")
          .attr("x1", x)
          .attr("x2", x)
          .attr("y1", header + 8)
          .attr("y2", bottom)
          .attr("stroke", "var(--line)");
      const from=previous.get(p.name);
      if(desktop && ctx.motionCross && !ctx.dualMode && !previous.size){
        // Spread the three equal projections out from the previous shared centre.
        const shift=((panels.length-1)/2-i)*pw*.29;
        animateMotion(g.node(),"panel-arrival",[
          {opacity:0,transform:"translateX("+shift+"px)"},
          {opacity:1,transform:"translateX(0)"}
        ],"layout",{duration:420});
      }
      if (Number.isFinite(from) && Math.abs(from-x)>1 && previous.size===panels.length) {
        animateMotion(g.node(),"small-order",[
          {transform:"translateX("+(from-x)+"px)",opacity:.68},
          {transform:"translateX(0px)",opacity:1}
        ],"data");
      }
      const nationalMode=ctx.relativeMaps && !p.difference;
      const totalValue=nationalMode && regionSet.length
        ? ctx.pct(ctx.shareOf(national,p.name)) : format(regionSet.length ? scope : null,p);
      const bodyX=x+inset, endX=x+pw-inset;
      const party = !p.difference && partyEmblemURL(p.party,ctx.state.e);
      const line=g.append("g").attr("class","small-masthead");
      if (desktop) {
        const photo = p.difference ? 0 : wide ? 49 : roomy ? 39 : pw>=144 ? 32 : 0;
        const portraitX = bodyX, photoY=header + (wide ? 0 : 4);
        if (photo) {
          const source=document.createElement("template");
          source.innerHTML=candidatePortrait(p.name,ctx.state.e);
          defs.append("clipPath").attr("id",clipId+"-portrait").append("circle")
            .attr("cx",portraitX+photo/2).attr("cy",photoY+photo/2).attr("r",photo/2);
          line.append("image").attr("class","small-portrait")
            .attr("href",source.content.firstElementChild?.getAttribute("src"))
            .attr("clip-path","url(#"+clipId+"-portrait)").attr("preserveAspectRatio","xMidYMid slice")
            .attr("width",photo).attr("height",photo).attr("x",portraitX).attr("y",photoY)
            .on("error",function(){ctx.d3.select(this).on("error",null).attr("href","./candidate-art/default.svg")});
        }
        const titleX=bodyX+(photo ? photo + (roomy?10:6) : 0), icon=wide?18:14;
        const titleY=header+(wide?21:16);
        if(party) line.append("image").attr("class","small-emblem")
          .attr("x",titleX).attr("y",titleY-icon+2).attr("width",icon).attr("height",icon).attr("href",party);
        const textX=titleX+(party ? icon+5 : 0);
        const label=line.append("text").attr("class","small-name").attr("x",textX).attr("y",titleY)
          .style("font-size",p.difference ? (wide?18:14)+"px" : (wide?22:roomy?18:15)+"px")
          .text(p.name);
        const secondLine=!roomy || p.difference && pw<380;
        const amount=line.append("text").attr("class","small-percent")
          .attr("x",secondLine?titleX:endX).attr("y",header+(secondLine?37:wide?34:30))
          .attr("text-anchor",secondLine?"start":"end")
          .style("font-size",(secondLine?19:wide?30:25)+"px");
        const suffix = totalValue.match(/( 個百分點|%)$/)?.[0] || "";
        amount.append("tspan").text(totalValue.slice(0,totalValue.length-suffix.length));
        amount.append("tspan").attr("class","small-unit").text(suffix.trim());
        const room = secondLine ? endX-textX : endX-textX-amount.node().getComputedTextLength()-7;
        const titleWidth=label.node().getComputedTextLength();
        if (titleWidth > room) label.attr("lengthAdjust","spacingAndGlyphs").attr("textLength",Math.max(40,room));
        if (amount.node().getComputedTextLength()>endX-titleX) amount.attr("lengthAdjust","spacingAndGlyphs").attr("textLength",endX-titleX);
        if (!secondLine) {
          const votes=(nationalMode ? national : scope)?.candidates.find(c=>c.name===p.name)?.votes;
          const meta=nationalMode ? "全國基準" : p.difference ? "範圍得票率差" :
            (scope===national ? "全國" : "範圍內");
          line.append("text").attr("class","small-base").attr("x",titleX).attr("y",header+(wide?43:36))
            .text(regionSet.length ? meta+(wide && votes!=null ? " · "+ctx.fmt(votes)+" 票" : "") : "無符合地區");
        }
      } else {
        const label=line.append("text").attr("class","small-name")
          .style("font-size",p.difference?"15px":pw<300?"17px":"21px").text(p.name);
        const amount=line.append("text").attr("class","small-percent")
          .style("font-size",pw<300?"21px":"26px")
          .text((nationalMode && regionSet.length ? "全國 " : "")+totalValue);
        const offset=label.node().getComputedTextLength()+14;
        amount.attr("x",offset);
        const size=offset+amount.node().getComputedTextLength();
        line.attr("transform","translate("+(x+pw/2)+","+(header+24)+") scale("+Math.min(1,(pw-14)/Math.max(1,size))+") translate("+(-size/2)+",0)");
      }
      const rampId =
          (publication ? "publication-small-ramp-" : "small-ramp-") + i,
        signed = p.difference || ctx.relativeMaps,
        limit = p.difference ? 50 : ctx.relativeMaps ? 25 : 100,
        rampWidth = desktop ? Math.max(20,pw-2*inset-(signed?roomy?112:68:roomy?84:62)) : Math.min(100, pw * 0.3),
        rampY = header + (desktop ? wide ? 64 : 54 : 40),
        rampLeft = x + pw/2 - rampWidth/2,
        ramp = defs.append("linearGradient").attr("id", rampId),
        rampColors = p.difference
          ? ["#a55335", "#f6f6f4", "#326d85"]
          : ctx.relativeMaps
            ? ["#b9773b", "#f8f9fa", "#366c74"]
            : ["#e8eef4", ctx.color(p.party)];
      rampColors.forEach((c, j) =>
        ramp
          .append("stop")
          .attr("offset", j / (rampColors.length - 1))
          .attr("stop-color", c),
      );
      g.append("rect")
        .attr("x", rampLeft)
        .attr("y", rampY)
        .attr("width", rampWidth)
        .attr("height", desktop ? 5 : 7)
        .attr("fill", "url(#" + rampId + ")");
      // The group caption carries the common domain. Only the first ramp
      // and the separately-scaled difference panel need repeated endpoints.
      if (!desktop || !i || p.difference) for (const [dx, text, anchor] of [
        [
          -rampWidth / 2 - 8,
          p.difference ? "≤−50 個百分點" : ctx.relativeMaps ? "−25 個百分點" : "0%",
          "end",
        ],
        [
          rampWidth / 2 + 8,
          p.difference ? "≥+50 個百分點" : ctx.relativeMaps ? "+25 個百分點" : "100%",
          "start",
        ],
      ])
        g.append("text")
          .attr("x", x + pw / 2 + dx)
          .attr("y", rampY + 7)
          .attr("font-size", 12)
          .attr("fill", "#627581")
          .attr("text-anchor", anchor)
          .attr("class","small-range")
          .text(desktop && !roomy ? text.replace(" 個百分點","").replace(/[≤≥]/g,"") : text);
      if (p.difference || ctx.relativeMaps)
        g.append("text")
          .attr("class", "small-zero-label")
          .attr("x", x + pw / 2)
          .attr("y", rampY + (roomy || !desktop ? 18 : 14))
          .attr("text-anchor", "middle")
          .attr("font-size", desktop?10:12)
          .attr("fill", "#536575")
          .text(roomy || !desktop ? "0" : "個百分點");
      defs
        .append("clipPath")
        .attr("id", clipId)
        .append("rect")
        .attr("x", 0)
        .attr("y", 0)
        .attr("width", pw - 12)
        .attr("height", ph);
      const viewport = g
          .append("g")
          .attr("transform", `translate(${x + 6},${top})`)
          .attr("clip-path", "url(#" + clipId + ")"),
        layer = viewport.append("g").attr("class", "small-map-layer");
      viewport
        .insert("rect", ":first-child")
        .attr("width", pw - 12)
        .attr("height", ph)
        .attr("fill", "transparent");
      layers.push(layer);
      // Reuse the projected paths. Rebind votes and listeners for the active view.
      let surface = sheet.layers[i];
      if (!surface || surface.group.node().childElementCount < features.length) {
        const group=ctx.d3.create("svg:g");
        if (background.childElementCount) group.node().append(background.cloneNode(true));
        const marks=group.selectAll(".small-geo").data(features).join("path")
          .attr("data-region-key", ctx.geoKey)
          .attr("d", f => shapes.get(f))
          .attr("pointer-events","visibleFill")
          .attr("stroke","#fff")
          .attr("stroke-width",desktop && pw<220 ? .22 : .4)
          .attr("vector-effect","non-scaling-stroke")
          .attr("role","button");
        surface=sheet.layers[i]={group,marks};
      }
      const tint = signed ? null : ctx.d3.interpolateRgb("#e8eef4",ctx.color(p.party));
      surface.marks
        .attr("class", "small-geo")
        .each(function(f){
          const key=ctx.geoKey(f);
          if (!regions.has(key)) regions.set(key,[]);
          regions.get(key).push(this);
        })
        .attr("fill", (f) => {
          const r = ctx.records[ctx.geoKey(f)];
          if (!r || !r.total) return "url(#"+missingId+")";
          const v = value(r, p);
          if (v == null) return "url(#"+missingId+")";
          return p.difference
            ? differenceScale(v)
            : ctx.relativeMaps
              ? relativeScale(v)
              : tint(Math.min(v / 100, 1));
        })
        .attr("opacity", (f) =>
          ctx.state.brushed.length && !ctx.state.brushed.includes(ctx.geoKey(f))
            ? 0.12
            : 1,
        )
        .attr("tabindex", -1)
        .attr(
          "aria-label",
          (f) =>
            ctx.areaName(ctx.records[ctx.geoKey(f)], true) +
            " " +
            p.name +
            " " +
            format(ctx.records[ctx.geoKey(f)],p),
        );
      mounts.push([layer.node(),surface.group.node()]);
      const feature = ev => ev.target.closest?.(".small-geo")?.__data__;
      layer
        .on("pointermove", ev => {
          const f = feature(ev);
          if (!f) return;
          if (desktop && activeKey===ctx.geoKey(f)) return;
          hover(ctx.geoKey(f));
          const region=ctx.records[ctx.geoKey(f)];
          if(desktop && ctx.showLinkedReading) ctx.showLinkedReading(region);
          else if (region) ctx.chartTip(ev,region);
        })
        .on("pointerleave", () => {
          hover(ctx.state.key || "");
          ctx.$("#map-tooltip").hidden = true;
        })
        .on("click", ev => {
          const f=feature(ev);
          if (f) ctx.selectRegion(ctx.geoKey(f), false);
        })
        .on("keydown", ev => {
          const f=feature(ev);
          if (!f) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            ctx.selectRegion(ctx.geoKey(f), false);
          }
        });
      if (desktop) {
        const line=g.append("g").attr("class","small-readout").attr("pointer-events","none");
        const at=top-10;
        const label=line.append("text").attr("x",bodyX).attr("y",at-(roomy?0:14));
        const kind=label.append("tspan").attr("class","small-kind");
        const place=label.append("tspan").attr("class","small-place");
        const result=line.append("text").attr("x",endX).attr("y",at).attr("text-anchor","end")
          .attr("class","small-local-value");
        const position=ctx.d3.scaleLinear().domain([signed?-limit:0,limit])
          .range([rampLeft,rampLeft+rampWidth]).clamp(true);
        if (signed && !roomy) line.append("path")
          .attr("d","M"+(x+pw/2)+","+rampY+"v8").attr("stroke","var(--ink)").attr("stroke-width",.8);
        const indicator=line.append("path").attr("class","small-indicator")
          .attr("d","M-4,"+(rampY-6)+"h8l-4,5Z M0,"+(rampY-2)+"v9");
        readouts.push({line,kind,place,result,indicator,position});
      } else readouts.push({line:g.append("text")
        .attr("x", x + pw / 2).attr("y", bottom + 21)
        .attr("text-anchor", "middle").attr("class", "small-readout")
        .style("font-size", pw<300?"12px":"14px")});
      if (publication) {
        const [k, tx, ty] = ctx.smallMaps.camera;
        layer.attr(
          "transform",
          ctx.d3.zoomIdentity.translate(tx * (pw - 12), ty * ph).scale(k),
        );
        return;
      }
      const zoomer = ctx.d3
        .zoom()
        .filter(ev=>ev.type==="wheel" && ev.ctrlKey)
        .scaleExtent([1, linked ? 28 : 12])
        .extent([
          [0, 0],
          [pw - 12, ph],
        ])
        .on("zoom", (ev) => {
          const t = ev.transform;
          ctx.smallMaps.camera = [t.k, t.x / (pw - 12), t.y / ph];
          for (const l of layers) l.attr("transform", t);
          svg.selectAll(".small-panel").each(function () {
            const target = ctx.d3.select(this).select(".small-zoom");
            if (!target.empty()) target.property("__zoom", t);
          });
          if (ev.sourceEvent) {
            if (linked && ctx.mainProjection && !syncing) {
              syncing = true;
              try { ctx.zoomTo(transfer(t, projection, ctx.mainProjection), false); }
              finally { syncing = false; }
            }
            ctx.updateHash();
          }
        });
      viewport.attr("class", "small-zoom").call(zoomer).on("dblclick.zoom",null);
      if (linked && i === 0 && ctx.mainProjection) {
        ctx.syncSmallCamera = transform => {
          if (syncing || !viewport.node().isConnected) return;
          viewport.call(zoomer.transform, transfer(transform, ctx.mainProjection, projection));
        };
        ctx.syncSmallCamera(ctx.transform);
      }
      const [k, tx, ty] = ctx.smallMaps.camera;
      viewport.call(
        zoomer.transform,
        ctx.d3.zoomIdentity.translate(tx * (pw - 12), ty * ph).scale(k),
      );
    });
    for (const [container, group] of mounts) container.append(group);
    hover(ctx.state.key || "");
    if (publication) return;
    ctx.$("#legend").innerHTML =
      (ctx.relativeMaps
        ? '<div class="legend-title">共同色階 · 地區 − 全國得票率 · ±25 個百分點</div>'
        : '<div class="legend-title">共同色階 · 各地候選人得票率 · 0–100%</div>') +
      (ctx.smallMaps.difference
        ? '<div class="small-diff-ramp"><span>B 較高 ≤−50</span><i></i><span>≥+50 A 較高（百分點）</span></div>'
        : "");
    ctx.$("#view-description").textContent =
      "同步縮放與讀數 · " +
      (ctx.smallMaps.difference ? "含 A−B 百分點差值" : "同投影、共同色階");
    ctx.$("#chart-coordinate").textContent = "SMALL MULTIPLES / SHARED CAMERA";
  }
}
