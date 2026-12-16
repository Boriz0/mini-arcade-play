/* Translate only rendered copy. The games continue to own their state and DOM. */
(() => {
  "use strict";
  const config = window.arcadeSlovak || {};
  const norm = s => s.trim().replace(/\s+/gu," ");
  const phrases = Object.assign(Object.create(null), Object.fromEntries(Object.entries(config.exact || {}).map(([key, value]) => [norm(key),value.trim()])));
  const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rules = Object.entries(config.templates || {}).sort(([a],[b])=>b.replace(/\{\w+\}/g,"").length-a.replace(/\{\w+\}/g,"").length).map(([source, result]) => {
    source=norm(source);
    const names = [], split = source.split(/(\{\w+\})/g);
    const regex = split.map((chunk, i) => {
      if (!(i % 2)) return escape(chunk);
      const name = chunk.slice(1, -1);
      const old = names.indexOf(name);
      if (old >= 0) return "\\" + (old + 1);
      names.push(name);
      return "(.+?)";
    }).join("");
    return {regex: new RegExp("^" + regex + "$", "su"), names, result};
  });
  const excluded = "script,style,code,pre,template,#arcade-language,[data-no-translate]";
  const attrs = ["aria-label","aria-description","aria-valuetext","title","alt","placeholder","content"];
  const textState = new WeakMap(), attrState = new WeakMap();
  const storageKey = "mini-arcade-language";
  function saved(){try{return localStorage.getItem(storageKey)}catch{return null}}
  let lang = saved() === "sk" ? "sk" : "en";
  function phrase(key){
    if (Object.hasOwn(phrases,key)) return phrases[key];
    if(key.startsWith("“") && key.endsWith("”") && Object.hasOwn(phrases,key.slice(1,-1)))return "„" + phrases[key.slice(1,-1)] + "“";
    for (const {regex,names,result} of rules) {
      const match = key.match(regex);
      if (!match) continue;
      const args = Object.fromEntries(names.map((name,i)=>[name,match[i+1]]));
      return result.replace(/\{(\w+)(?::(raw|p|list|moves|shots))?\}/g,
        (_, name, fmt) => {
          const value = args[name] ?? "";
          if (fmt === "p") return phrase(value);
          if (fmt === "list") return new Intl.ListFormat("sk").format(value.split(/, and | and |, /u).filter(Boolean).map(phrase));
          if (fmt === "shots" || fmt === "moves") {
            const forms = fmt === "moves" ? ["ťah","ťahy","ťahov"] : fmt === "shots" ? ["záber","zábery","záberov"] : ["","", ""];
            const n = Number(value); return value + " " + forms[n===1?0:n>=2&&n<=4?1:2];
          }
          return value;
        });
    }
    return key;
  }
  function display(value) {
    if(lang !== "sk") return value;
    const trimmed = value.trim(), key = norm(trimmed);
    if(!key) return value;
    const next = phrase(key);
    return next === key ? value : value.replace(trimmed, () => next);
  }
  function read(record,current) {return record && current===record.shown ? record.original : current}
  function localizeText(node) {
    if(!node.parentElement || node.parentElement.closest(excluded)) return;
    const current=node.nodeValue, original=read(textState.get(node),current), shown=display(original);
    if(shown === original && shown === current){textState.delete(node);return}
    textState.set(node,{original,shown});
    if(current!==shown)node.nodeValue=shown;
  }
  function localizeAttr(el,attr) {
    if(el.closest(excluded) || (attr==="content" && !el.matches("meta[name=description],meta[property='og:title'],meta[property='og:description']")))return;
    const current=el.getAttribute(attr); let state=attrState.get(el);
    if(current===null){state?.delete(attr);return}
    const original=read(state?.get(attr),current), shown=display(original);
    if(shown===original && shown===current){state?.delete(attr);return}
    if(!state){state=new Map();attrState.set(el,state);}
    state.set(attr,{original,shown});
    if(current!==shown)el.setAttribute(attr,shown);
  }
  function scan(node) {
    if (node.nodeType===3){localizeText(node);return;}
    if (node.nodeType!==1 || node.closest(excluded)) return;
    for(const attr of attrs)if(node.hasAttribute(attr))localizeAttr(node,attr);
    for(const child of node.childNodes)scan(child);
  }
  const style=document.createElement("style");
  style.textContent="#arcade-language{position:sticky;top:0;z-index:1000;isolation:isolate;display:flex;justify-content:center;align-items:center;gap:4px;padding:4px 8px;background:#1a1826;color:#f8f2ff;border-bottom:1px solid #625a73;font:600 14px/1.2 system-ui,sans-serif;box-sizing:border-box}#arcade-language button{appearance:none;display:inline-flex;align-items:center;justify-content:center;margin:0;padding:4px 12px;min-width:72px;min-height:44px;width:auto;height:auto;background:transparent;color:#f8f2ff;border:1px solid transparent;border-radius:8px;box-shadow:none;font:inherit;letter-spacing:normal;text-transform:none;cursor:pointer}#arcade-language button[aria-pressed=true]{background:#e8ddff;color:#241b35;border-color:#e8ddff}#arcade-language button:focus-visible{outline:2px solid #ffe4a0;outline-offset:1px}html{scroll-padding-top:55px}";
  document.head.append(style);
  const bar=document.createElement("div");bar.id="arcade-language";bar.setAttribute("role","group");
  const buttons={};
  for(const [code,label] of [["en","English"],["sk","Slovenčina"]]){
    const button=document.createElement("button");button.type="button";button.lang=code;button.textContent=label;
    button.addEventListener("click",()=>select(code,true));
    button.addEventListener("keydown",event=>event.stopPropagation());
    button.addEventListener("keyup",event=>event.stopPropagation());
    buttons[code]=button;bar.append(button);
  }
  document.body.prepend(bar);
  function select(code,persist){
    lang=code;document.documentElement.lang=lang;
    bar.setAttribute("aria-label",lang==="sk"?"Jazyk":"Language");
    for(const [id,button] of Object.entries(buttons))button.setAttribute("aria-pressed",id===lang?"true":"false");
    scan(document.documentElement);
    if(persist)try{localStorage.setItem(storageKey,lang)}catch{}
  }
  select(lang,false);
  const observer=new MutationObserver(records=>{
    for(const r of records){
      if(r.type==="characterData")localizeText(r.target);
      else if(r.type==="attributes")localizeAttr(r.target,r.attributeName);
      else for(const node of r.addedNodes)scan(node);
    }
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs});
  window.addEventListener("storage",event=>{if(event.key===storageKey)select(event.newValue==="sk"?"sk":"en",false)});
})();
