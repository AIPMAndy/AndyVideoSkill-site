/* Aggregate page and control counts only. No text, form content, query values or referral URLs. */
(() => {
  "use strict";
  if (navigator.globalPrivacyControl || navigator.doNotTrack === "1" || window.__andyWebVisit) return;
  const path = location.pathname;
  const host = location.hostname;
  const section = path.split("/")[1];
  const root = "AndyVideoSkill-site";
  if (location.protocol !== "https:" || host !== "aipmandy.github.io" || (root && root !== section)) return;
  if (window.siteAnalytics || window.__andyMatrix) return;
  window.__andyWebVisit = true;
  // Only record a fixed product path, never a dynamic document, invite, user or file name.
  const page = root ? "/" + root + "/" : "/";
  let sessionId;
  try {
    const key = "andyweb.visit." + (root || host);
    sessionId = sessionStorage.getItem(key);
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem(key, sessionId);
    }
  } catch {
    if (!sessionId) sessionId = crypto.randomUUID();
  }
  // Only transmit a fixed source category. No query, referrer URL, content or filename.
  function source() {
    try {
      if (new URLSearchParams(location.search).has("utm_source")) return "utm:campaign";
      if (!document.referrer) return;
      const h = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./,"");
      const known = ["google.com","google.cn","bing.com","baidu.com","duckduckgo.com","sogou.com",
        "chatgpt.com","perplexity.ai","doubao.com","claude.ai","deepseek.com","gemini.google.com",
        "weixin.qq.com","weibo.com","x.com","t.co","zhihu.com","xiaohongshu.com","douyin.com","linkedin.com","reddit.com",
        "github.com","aipmandy.github.io","metaver.vip","lovexff.vip","qileme.top","a6no1.cn","k.a6no1.cn","game.a6no1.cn"];
      const domain = known.find(d => h === d || h.endsWith("." + d));
      return "https://" + (domain || "external.invalid");
    } catch {}
  }
  function send(type, target) {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    fetch("https://metaver.vip/api/analytics/collect", {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
      headers: {"Content-Type": "text/plain;charset=UTF-8"},
      body: JSON.stringify({type, path: page, sessionId, target, referrer: type === "PAGE_VIEW" ? source() : undefined})
    }).catch(() => {});
  }
  send("PAGE_VIEW", "aw:v1");
  document.addEventListener("aw:copy", () => send("EVENT", "aw:copy"));
  document.addEventListener("click", event => {
    if (!event.isTrusted) return;
    const control = event.target.closest?.("a[href],button");
    if (control) send("CLICK", control.tagName === "A" ? "link" : "button");
  }, {capture: true, passive: true});
})();
