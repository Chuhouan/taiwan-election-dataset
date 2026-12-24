import {presentationAttributes as translatedAttributes} from "./presentation-attributes.js";
const hasHan = /\p{Script=Han}/u;
const preserved = "script, style, [contenteditable], [translate=no]";

export function installLanguage(ctx) {
  const button = ctx.$("#language-toggle");
  if (document.documentElement.dataset.page === "legacy" && !__ATLAS_MAINLAND__) return;
  const root = document.documentElement;
  const originalText = new Map();
  const originalAttributes = new Map();
  let convert, traditionalize, converterRequest, mainlandCopy = text => text;
  let simplifiedMode = false;
  const localeKey = __ATLAS_MAINLAND__ ? "atlas-mainland-language" : "atlas-language";
  const dictionary = new Map();
  const localize = text => {
    if (dictionary.has(text)) return dictionary.get(text);
    const adjusted = __ATLAS_MAINLAND__ ? mainlandCopy(text) : text;
    const result = simplifiedMode ? convert(adjusted) : traditionalize ? traditionalize(adjusted) : adjusted;
    if (dictionary.size >= 8192) dictionary.clear();
    dictionary.set(text, result);
    return result;
  };
  if (__ATLAS_MAINLAND__) ctx.editionText = localize;

  function replaceText(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(preserved)) return;
    const text = node.nodeValue;
    if (!hasHan.test(text)) return;
    const existing = originalText.get(node);
    if (existing?.translated === text) return;
    if (parent.tagName === "OPTION" && !parent.hasAttribute("value"))
      parent.value = parent.textContent;
    // Keep source paths usable even when the enclosing label is translated.
    const prefix = "來源資料夾：";
    const translated = __ATLAS_MAINLAND__ && text.startsWith(prefix)
      ? localize(prefix) + text.slice(prefix.length) : localize(text);
    if (translated !== text) {
      originalText.set(node, { text, translated });
      node.nodeValue = translated;
    }
  }
  function replaceAttributes(element) {
    let saved = originalAttributes.get(element);
    for (const name of translatedAttributes) {
      const value = element.getAttribute(name);
      if (!value || !hasHan.test(value) || saved?.get(name)?.translated === value) continue;
      if (element.closest(preserved)) return;
      const translated = localize(value);
      if (translated === value) continue;
      if (!saved) { saved = new Map(); originalAttributes.set(element, saved); }
      saved.set(name, { value, translated });
      if (translated !== value) element.setAttribute(name, translated);
    }
  }
  function replaceTree(node) {
    if (node.nodeType === Node.TEXT_NODE) { replaceText(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest("[translate=no]")) return;
    replaceAttributes(node);
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const item = walker.currentNode;
      if (item.nodeType === Node.TEXT_NODE) replaceText(item);
      else replaceAttributes(item);
    }
  }
  function update(mutations) {
    // A newly mounted SVG can produce thousands of child and attribute events.
    // Visit its finished, connected subtrees only once per batch.
    const roots = new Set(), changed = new Set();
    let removed = false;
    for (const mutation of mutations) {
      if (mutation.type !== "childList") changed.add(mutation.target);
      else {
        if (mutation.removedNodes.length) removed = true;
        for (const child of mutation.addedNodes) roots.add(child);
      }
    }
    function covered(node) {
      for (let p=node.parentNode; p; p=p.parentNode) if (roots.has(p)) return true;
      return false;
    }
    for (const node of roots) if (node.isConnected && !covered(node)) replaceTree(node);
    for (const node of changed) if (node.isConnected && !roots.has(node) && !covered(node)) {
      if (node.nodeType === Node.TEXT_NODE) replaceText(node);
      else replaceAttributes(node);
    }
    if (!removed) return;
    for (const node of originalText.keys()) if (!node.isConnected) originalText.delete(node);
    for (const node of originalAttributes.keys()) if (!node.isConnected) originalAttributes.delete(node);
  }
  const observer = new MutationObserver(update);
  function useTraditional() {
    update(observer.takeRecords());
    observer.disconnect();
    for (const [node, entry] of originalText)
      if (node.nodeValue === entry.translated) node.nodeValue = entry.text;
    for (const [node, attributes] of originalAttributes)
      for (const [name, entry] of attributes)
        if (node.getAttribute(name) === entry.translated) node.setAttribute(name, entry.value);
    originalText.clear();
    originalAttributes.clear();
  }
  async function setLanguage(simplified) {
    if (simplified || __ATLAS_MAINLAND__) {
      if (!converterRequest) converterRequest = Promise.all([
        import("opencc-js/t2cn"),
        __ATLAS_MAINLAND__ ? import("./edition-copy.js") : null,
      ])
        .then(([{ Converter }, edition]) => {
          if (edition) mainlandCopy = edition.mainlandCopy;
          return Converter({ from: "tw", to: "cn" });
        })
        .catch((error) => { converterRequest = null; throw error; });
      convert = await converterRequest;
    }
    if (__ATLAS_MAINLAND__ && !simplified && !traditionalize) {
      const {Converter} = await import("opencc-js/cn2t");
      traditionalize = Converter({from:"cn",to:"tw"});
    }
    if (simplifiedMode || __ATLAS_MAINLAND__) useTraditional();
    dictionary.clear();
    simplifiedMode = simplified;
    root.lang = simplified ? "zh-Hans" : "zh-Hant";
    const appName = document.querySelector('meta[name="application-name"]');
    if (appName) appName.content = simplified ? "台湾选举集" : "臺灣選舉集";
    if (simplified || __ATLAS_MAINLAND__) {
      replaceTree(root);
      observer.observe(root, {
        subtree: true, characterData: true, childList: true,
        attributes: true, attributeFilter: translatedAttributes,
      });
    }
    button.textContent = simplified ? "繁" : "簡";
    button.setAttribute("aria-label", simplified ? "切换繁体中文" : "切換簡體中文");
    button.setAttribute("aria-pressed", String(simplified));
    try { localStorage.setItem(localeKey, root.lang); } catch {}
  }
  ctx.normalizeSearchText = (text) => convert ? convert(__ATLAS_MAINLAND__ ? mainlandCopy(text) : text) : text;
  button.onclick = async () => {
    button.disabled = true;
    try {
      await setLanguage(root.lang !== "zh-Hans");
    } catch {
      ctx.toast("語言資源載入失敗，請再試一次。");
    } finally {
      button.disabled = false;
    }
  };
  let preference;
  try { preference = localStorage.getItem(localeKey); } catch {}
  if (__ATLAS_MAINLAND__ || preference === "zh-Hans")
    return setLanguage(preference !== "zh-Hant").catch(() => ctx.toast("語言資源載入失敗，請再試一次。"));
}
