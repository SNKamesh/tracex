function normalizeHost(value) {
  try {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw) return "";
    const url = new URL(raw.includes("://") ? raw : "https://" + raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : "";
  } catch {
    return "";
  }
}

function matchesBlockedSite(url, blockedSites) {
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return blockedSites.some((site) => {
      const blockedHost = normalizeHost(site);
      return blockedHost && (hostname === blockedHost || hostname.endsWith("." + blockedHost));
    });
  } catch {
    return false;
  }
}

function isAllowedTraceXUrl(url) {
  try {
    const parsed = new URL(url);
    return (
      /(^|\.)tracex-gdbl\.vercel\.app$/i.test(parsed.hostname) ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

function readState(callback) {
  chrome.storage.sync.get(
    ["blockedSites", "beastMode", "timerUntil", "attemptsBlocked"],
    (data) => {
      chrome.extension.isAllowedIncognitoAccess((incognitoAllowed) => {
        callback({
          blockedSites: Array.isArray(data.blockedSites) ? data.blockedSites : [],
          beastMode: Boolean(data.beastMode),
          timerUntil: typeof data.timerUntil === "number" ? data.timerUntil : 0,
          attemptsBlocked: Number(data.attemptsBlocked) || 0,
          incognitoAllowed: Boolean(incognitoAllowed),
        });
      });
    }
  );
}

const recentBlocks = new Map();

function evaluateAndBlock(tabId, url) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  if (url.startsWith(chrome.runtime.getURL("blocked.html"))) return;
  if (isAllowedTraceXUrl(url)) return;

  const host = normalizeHost(url);
  if (!host) return;
  const dedupKey = `${tabId}:${host}`;
  const now = Date.now();
  const lastBlockedAt = recentBlocks.get(dedupKey) || 0;
  if (now - lastBlockedAt < 1500) return;

  readState((state) => {
    const timerActive = state.timerUntil > Date.now();
    const isListed = matchesBlockedSite(url, state.blockedSites);
    const shouldBlock = isListed || (state.beastMode && timerActive);

    if (shouldBlock) {
      recentBlocks.set(dedupKey, Date.now());
      chrome.storage.sync.get(["attemptsBlocked"], (fresh) => {
        const nextCount = (Number(fresh.attemptsBlocked) || 0) + 1;
        chrome.storage.sync.set({ attemptsBlocked: nextCount });
      });
      const target =
        chrome.runtime.getURL("blocked.html") + "?host=" + encodeURIComponent(host);
      chrome.tabs.update(tabId, { url: target });
    }
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "TRACEX_GET_BLOCKER_STATE") {
    readState((state) => sendResponse(state));
    return true;
  }

  if (message?.type === "TRACEX_SET_BLOCKER_STATE") {
    const payload = {};
    if (Array.isArray(message.state?.blockedSites)) {
      payload.blockedSites = Array.from(
        new Set(message.state.blockedSites.map(normalizeHost).filter(Boolean))
      ).slice(0, 150);
    }
    if (typeof message.state?.beastMode === "boolean") {
      payload.beastMode = message.state.beastMode;
    }
    if (typeof message.state?.timerUntil === "number") {
      payload.timerUntil = message.state.timerUntil > Date.now() ? message.state.timerUntil : 0;
    }
    chrome.storage.sync.set(payload, () => {
      sendResponse({
        success: !chrome.runtime.lastError,
        error: chrome.runtime.lastError?.message,
      });
    });
    return true;
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "loading") {
    evaluateAndBlock(tabId, changeInfo.url || tab.url);
  }
});

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId === 0) {
    evaluateAndBlock(details.tabId, details.url);
  }
});

chrome.alarms.create("tracex-timer-check", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "tracex-timer-check") return;
  chrome.storage.sync.get(["timerUntil"], (data) => {
    if (typeof data.timerUntil === "number" && data.timerUntil > 0 && data.timerUntil <= Date.now()) {
      chrome.storage.sync.set({ timerUntil: 0 });
    }
  });
});
