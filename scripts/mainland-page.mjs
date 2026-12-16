import {parse, serialize} from "parse5";
import {Converter} from "opencc-js/t2cn";
import {mainlandCopy, presentationAttributes} from "../src/ui/edition-copy.js";

const simplify = Converter({from:"tw",to:"cn"});

export function mainlandPage(html) {
  const document = parse(html);
  function visit(node, preserveGeography = false) {
    if (["script","style"].includes(node.tagName) || node.attrs?.some(a=>a.name==="translate" && a.value==="no"))
      return;
    const classes = node.attrs?.find(a=>a.name==="class")?.value.split(/\s+/) || [];
    preserveGeography ||= classes.includes("cover-map");
    if (node.nodeName === "#text" && !preserveGeography) node.value = simplify(mainlandCopy(node.value));
    const attrs = node.attrs || [];
    if (node.tagName === "html") {
      attrs.find(a=>a.name==="lang").value="zh-Hans";
      attrs.push({name:"data-edition",value:"mainland"});
    }
    if (node.tagName === "option" && !attrs.some(a=>a.name==="value")) {
      const original = node.childNodes?.map(child=>child.value || "").join("").trim();
      if (original) attrs.push({name:"value",value:original});
    }
    const description = node.tagName==="meta" && attrs.some(a=>a.name==="name" && a.value==="description");
    for (const attr of attrs) {
      // Inset names are reproduced verbatim on the map and in the accessible link.
      if (preserveGeography && node.tagName==="a" && attr.name==="aria-label") continue;
      if (presentationAttributes.includes(attr.name) || (description && attr.name==="content"))
        attr.value=simplify(mainlandCopy(attr.value));
    }
    for (const child of node.childNodes || []) visit(child,preserveGeography);
  }
  visit(document);
  return serialize(document);
}
