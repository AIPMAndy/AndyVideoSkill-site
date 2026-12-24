/* Aggregate page and control counts only. No text, form content, URL parameters or referrers. */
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
  function send(type, target) {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    fetch("https://metaver.vip/api/analytics/collect", {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
      headers: {"Content-Type": "text/plain;charset=UTF-8"},
      body: JSON.stringify({type, path: page, sessionId, target})
    }).catch(() => {});
  }
  send("PAGE_VIEW");
  document.addEventListener("click", event => {
    if (!event.isTrusted) return;
    const control = event.target.closest?.("a[href],button");
    if (control) send("CLICK", control.tagName === "A" ? "link" : "button");
  }, {capture: true, passive: true});
})();
