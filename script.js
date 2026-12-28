const repo = "Play-Pocket/PlayPocket";
const releaseApiUrl = "https://api.github.com/repos/" + repo + "/releases/latest";
const CACHE_KEY = "playpocket_release_cache_v2";
const CACHE_TTL_MS = 60 * 60 * 1000;

let releaseData = null;

function getCachedJson(key, ttlMs) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (!Number.isFinite(parsed.time) || Date.now() - parsed.time > ttlMs) return null;

    return parsed.value ?? null;
  } catch {
    return null;
  }
}

function setCachedJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify({ time: Date.now(), value }));
  } catch {
  }
}

function detectOS() {
  const ua = (navigator.userAgent || "").toLowerCase();

  if (ua.includes("android")) return "Android";
  if (ua.includes("windows")) return "Windows";
  return "Other";
}

function normalizeReleaseData(data) {
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  const windowsAsset = assets.find((asset) => /(windows|\.exe$)/i.test(String(asset?.name || ""))) || null;
  const androidAsset = assets.find((asset) => /(android|\.apk$)/i.test(String(asset?.name || ""))) || null;

  return {
    tagName: typeof data?.tag_name === "string" ? data.tag_name : "",
    htmlUrl: typeof data?.html_url === "string" ? data.html_url : "https://github.com/" + repo + "/releases/latest",
    windowsUrl: typeof windowsAsset?.browser_download_url === "string" ? windowsAsset.browser_download_url : null,
    androidUrl: typeof androidAsset?.browser_download_url === "string" ? androidAsset.browser_download_url : null
  };
}

async function fetchLatestRelease() {
  const cached = getCachedJson(CACHE_KEY, CACHE_TTL_MS);
  if (cached) {
    releaseData = cached;
    return cached;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetch(releaseApiUrl, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error("GitHub API error: " + response.status);
    }

    const data = normalizeReleaseData(await response.json());
    setCachedJson(CACHE_KEY, data);
    releaseData = data;
    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}

function renderLatestVersion(release) {
  if (!release?.tagName) return;

  const versionElements = document.querySelectorAll("#latestVersion");
  versionElements.forEach((element) => {
    element.textContent = release.tagName;
  });
}

function setupDownloadButtons() {
  const winBtn = document.getElementById("winBtn");
  const androidBtn = document.getElementById("androidBtn");
  const osText = document.getElementById("osText");

  if (!winBtn || !androidBtn) return;

  const os = detectOS();
  const androidPreferred = os === "Android";

  winBtn.hidden = false;
  androidBtn.hidden = false;

  winBtn.classList.toggle("btn-primary", !androidPreferred);
  winBtn.classList.toggle("btn-secondary", androidPreferred);
  androidBtn.classList.toggle("btn-primary", androidPreferred);
  androidBtn.classList.toggle("btn-secondary", !androidPreferred);

  if (osText) {
    osText.textContent = os === "Other"
      ? "お使いのOSを判別できませんでした。利用する版を選択してください。"
      : os + "を使用中です。対応する版を先に表示しています。";
  }
}

async function openDownload(platform) {
  try {
    const release = releaseData || await fetchLatestRelease();
    const url = platform === "Windows" ? release?.windowsUrl : release?.androidUrl;
    window.location.href = url || "https://github.com/" + repo + "/releases/latest";
  } catch {
    window.location.href = "https://github.com/" + repo + "/releases/latest";
  }
}

function downloadWindows() {
  return openDownload("Windows");
}

function downloadAndroid() {
  return openDownload("Android");
}

document.addEventListener("DOMContentLoaded", async () => {
  setupDownloadButtons();

  const shouldLoadRelease = Boolean(document.getElementById("latestVersion")) ||
    document.body?.dataset?.page === "download";

  if (!shouldLoadRelease) return;

  try {
    const release = await fetchLatestRelease();
    renderLatestVersion(release);
  } catch (error) {
    console.error("最新リリース情報を取得できませんでした。", error);
  }
});