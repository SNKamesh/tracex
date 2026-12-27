const form = document.getElementById("addForm");
const siteInput = document.getElementById("siteInput");
const list = document.getElementById("siteList");
const beastToggle = document.getElementById("beastToggle");
const timerText = document.getElementById("timerText");
const attemptCount = document.getElementById("attemptCount");
const statusBadge = document.getElementById("statusBadge");
const incognitoNote = document.getElementById("incognitoNote");

let state = {
  blockedSites: [],
  beastMode: false,
  timerUntil: 0,
  attemptsBlocked: 0,
  incognitoAllowed: false,
};

function normalizeHost(value) {
  try {
    const raw = value.trim().toLowerCase();
    if (!raw) return "";
    const url = new URL(raw.includes("://") ? raw : "https://" + raw);
    const host = url.hostname.replace(/^www\./, "");
    return host.includes(".") ? host : "";
  } catch {
    return "";
  }
}

function render() {
  beastToggle.checked = state.beastMode;
  attemptCount.textContent = String(state.attemptsBlocked);
  const remaining = Math.max(0, Math.floor((state.timerUntil - Date.now()) / 1000));
  timerText.textContent =
    remaining > 0 ? `Locked for ${Math.ceil(remaining / 60)} min remaining` : "No active timer";
  statusBadge.textContent = state.beastMode && remaining > 0 ? "Locked" : "Active";
  incognitoNote.textContent = state.incognitoAllowed
    ? "Incognito blocking enabled."
    : "Enable 'Allow in Incognito' in Chrome extension settings for private tabs.";

  list.innerHTML = "";
  if (state.blockedSites.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No sites blocked yet.";
    list.appendChild(empty);
    return;
  }

  state.blockedSites.forEach((site) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = site;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "remove";
    btn.textContent = "Remove";
    btn.disabled = state.beastMode && remaining > 0;
    btn.onclick = () => {
      const next = state.blockedSites.filter((item) => item !== site);
      chrome.storage.sync.set({ blockedSites: next }, loadState);
    };
    li.appendChild(span);
    li.appendChild(btn);
    list.appendChild(li);
  });
}

function loadState() {
  chrome.runtime.sendMessage({ type: "TRACEX_GET_BLOCKER_STATE" }, (next) => {
    if (next) state = next;
    render();
  });
}

form.onsubmit = (event) => {
  event.preventDefault();
  const host = normalizeHost(siteInput.value);
  if (!host || state.blockedSites.includes(host)) return;
  const next = [...state.blockedSites, host];
  chrome.storage.sync.set({ blockedSites: next }, () => {
    siteInput.value = "";
    loadState();
  });
};

document.querySelectorAll(".chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mins = Number(btn.getAttribute("data-mins"));
    if (!mins) return;
    chrome.storage.sync.set({ timerUntil: Date.now() + mins * 60 * 1000 }, loadState);
  });
});

beastToggle.onchange = () => {
  const timerActive = state.timerUntil > Date.now();
  if (!beastToggle.checked && state.beastMode && timerActive) {
    beastToggle.checked = true;
    return;
  }
  chrome.storage.sync.set({ beastMode: beastToggle.checked }, loadState);
};

loadState();