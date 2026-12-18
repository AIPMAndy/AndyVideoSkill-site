/*
 * 独立站通用访问与行为埋点 —— 上报到 metaver.vip 后台统计（/admin/analytics）
 *
 * 用法：把本文件放到站点根目录，在每个 HTML 页面的 </head> 前加：
 *   <script src="/site-analytics.js" defer></script>
 * 子路径站点（如 GitHub Pages 的 /FreePhoto/）也可以用绝对路径 /site-analytics.js。
 * 单文件小游戏可以把整段内容直接内联进 <script> 标签。
 *
 * 事件类型（服务端按 Origin 白名单判定站点，不传 site）：
 * - PAGE_VIEW：页面浏览。path=页面路径，referrer=本次标签页会话的首次来源
 *   （UTM 归一化为 utm:<source>[/<medium>]；外部 referrer 为完整 URL；直接访问为空）。
 * - CLICK：点击 <a>/<button>，target=链接或 data-analytics-target，label=文案。
 * - EVENT：游戏与业务事件，调用 window.siteAnalytics.track(name, detail)。
 *   例如 game:start / game:finish / game:share_copy / challenge:arrive。
 *
 * 设计要点：
 * - 无框架依赖，兼容静态页与 Vite SPA；拦截 history.pushState/replaceState 与 popstate/hashchange。
 * - 用 text/plain 发送 JSON：CORS 简单请求，不触发预检，页面卸载时上报成功率更高。
 * - sessionId 存在 localStorage（同一浏览器跨天不变），后台据此计算 UV 与 D1/D7 留存。
 * - 所有异常静默处理，埋点失败绝不影响页面。
 */
(function () {
  "use strict";

  var ENDPOINT = "https://metaver.vip/api/analytics/collect";
  var SESSION_KEY = "site_analytics_session";
  var SOURCE_KEY = "site_analytics_source";
  var PLAIN_TEXT = "text/plain;charset=UTF-8";

  function storageOf(kind) {
    try {
      return window[kind];
    } catch (e) {
      return null;
    }
  }

  function sessionId() {
    var storage = storageOf("localStorage");
    if (!storage) return undefined;
    try {
      var value = storage.getItem(SESSION_KEY);
      if (!value) {
        value =
          window.crypto && typeof window.crypto.randomUUID === "function"
            ? window.crypto.randomUUID()
            : "s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
        storage.setItem(SESSION_KEY, value);
      }
      return value;
    } catch (e) {
      return undefined;
    }
  }

  // 首次进入来源（同一标签页会话内固定）：UTM > 外部 referrer > 直接访问。
  var sourceCache;
  function firstSource() {
    if (sourceCache !== undefined) return sourceCache || undefined;
    var storage = storageOf("sessionStorage");
    var cached = null;
    try {
      cached = storage && storage.getItem(SOURCE_KEY);
    } catch (e) {
      cached = null;
    }
    if (cached) {
      sourceCache = cached === "direct" ? "" : cached;
      return sourceCache || undefined;
    }
    var value = "";
    try {
      var url = new URL(window.location.href);
      var utm = (url.searchParams.get("utm_source") || "").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 32);
      var medium = (url.searchParams.get("utm_medium") || "").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 24);
      if (utm) {
        value = "utm:" + utm + (medium ? "/" + medium : "");
      } else if (document.referrer) {
        try {
          var ref = new URL(document.referrer);
          value = ref.origin === url.origin ? "" : ref.href;
        } catch (e2) {
          value = document.referrer;
        }
      }
    } catch (e) {
      value = document.referrer || "";
    }
    value = String(value || "").slice(0, 512);
    sourceCache = value;
    try {
      if (storage) storage.setItem(SOURCE_KEY, value || "direct");
    } catch (e) {
      /* 忽略存储被拒 */
    }
    return value || undefined;
  }

  function currentPath() {
    return window.location.pathname || "/";
  }

  function send(payload) {
    var body;
    try {
      body = JSON.stringify(payload);
    } catch (e) {
      return;
    }

    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: PLAIN_TEXT });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }
    } catch (e) {
      /* 降级到 fetch */
    }

    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": PLAIN_TEXT },
        body: body,
        keepalive: true,
        mode: "cors",
        credentials: "omit"
      }).catch(function () {});
    } catch (e) {
      /* 埋点失败不影响页面 */
    }
  }

  var lastPath = null;

  function trackPageView() {
    var path = currentPath();
    if (path === lastPath) return;
    lastPath = path;
    send({
      type: "PAGE_VIEW",
      path: path,
      sessionId: sessionId(),
      referrer: firstSource()
    });
  }

  // 游戏 / 业务事件：name 为事件名（如 game:start），detail 为 128 字以内的简短说明。
  function track(name, detail) {
    if (!name) return;
    var label = detail === undefined || detail === null || detail === "" ? undefined : String(detail).slice(0, 128);
    send({
      type: "EVENT",
      path: currentPath(),
      target: String(name).slice(0, 128),
      label: label,
      sessionId: sessionId(),
      referrer: firstSource()
    });
  }

  window.siteAnalytics = window.siteAnalytics || {};
  window.siteAnalytics.track = track;
  window.siteAnalytics.firstSource = firstSource;

  // SPA 路由：pushState/replaceState 不会触发任何原生事件，需要包装。
  ["pushState", "replaceState"].forEach(function (name) {
    var original = window.history && window.history[name];
    if (typeof original !== "function") return;
    window.history[name] = function () {
      var result = original.apply(this, arguments);
      trackPageView();
      return result;
    };
  });
  window.addEventListener("popstate", trackPageView);
  window.addEventListener("hashchange", trackPageView);

  document.addEventListener(
    "click",
    function (event) {
      var node = event.target;
      var element =
        node && typeof node.closest === "function"
          ? node.closest("a, button")
          : null;
      if (!element) return;

      var target =
        element.tagName === "A" && element.href
          ? element.href
          : element.getAttribute("data-analytics-target") ||
            element.getAttribute("aria-label") ||
            element.getAttribute("type") ||
            "button";
      var label = (
        element.getAttribute("data-analytics-label") ||
        element.getAttribute("aria-label") ||
        element.getAttribute("title") ||
        element.textContent ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 128);

      send({
        type: "CLICK",
        path: currentPath(),
        target: String(target).slice(0, 512),
        label: label || undefined,
        sessionId: sessionId()
      });
    },
    true
  );

  trackPageView();
})();