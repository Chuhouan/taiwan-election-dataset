import {ballotPairs} from "../data/ballot-pairs.js";
import { candidatePortrait } from "./candidate-portraits.js";
import { partyIcon } from "./party-emblems.js";

export function showReturns(ctx,datum,party,place) {
  const {fmt,esc}=ctx;
  const pairs=ctx.state.e.startsWith("president") && ballotPairs[ctx.CFG[ctx.state.e].year];
  const dialog = document.createElement("dialog");
  dialog.className = "atlas-returns";
  dialog.setAttribute("aria-label","完整得票結果");
  dialog.innerHTML = '<form method="dialog"><button aria-label="關閉">×</button><h2>'+esc(place)+'</h2>有效票 '+fmt(datum.total)+'</form><table><thead><tr><th>名次</th><th>'+(party?"政黨":"候選人")+'</th><th>得票數</th><th>得票率</th></tr></thead><tbody></tbody></table>';
  const tbody=dialog.querySelector("tbody");
  dialog.querySelectorAll("th").forEach((th,i)=>{
    const field=["rank","name","votes","share"][i];
    const btn=document.createElement("button");
    btn.textContent=th.textContent;
    th.replaceChildren(btn);
    btn.onclick=()=>sort(field,th.getAttribute("aria-sort")==="ascending"?-1:1);
  });
  function sort(field,dir){
    dialog.querySelectorAll("th").forEach((th,i)=>th.setAttribute("aria-sort",field===["rank","name","votes","share"][i]?dir===1?"ascending":"descending":"none"));
    tbody.innerHTML=datum.candidates.map((c,i)=>({...c,rank:i+1,name:party?c.party:c.name,share:100*c.votes/datum.total}))
      .sort((a,b)=>dir*(field==="name"?a.name.localeCompare(b.name,"zh-Hant"):a[field]-b[field]))
      .map(c=>'<tr><td>'+c.rank+'</td><td class="returns-person">'+(party?"":candidatePortrait(c.name,ctx.state.e,c.party))+partyIcon(c.party,ctx.state.e)+esc(c.name)+(pairs?.[c.name]?" ／ "+esc(pairs[c.name]):"")+'</td><td>'+fmt(c.votes)+'</td><td>'+c.share.toFixed(2)+'%</td></tr>').join("");
  }
  sort("rank",1);
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
}
