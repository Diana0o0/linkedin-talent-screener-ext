// LinkedIn Talent Screener - Background Service Worker
const DEFAULT_API_KEY = "";
const TYPESAFE_ENDPOINT = "https://api.typesafe.ai/v1/systemone";

chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get("jevApiKey");
  if (!data.jevApiKey) {
    await chrome.storage.local.set({ jevApiKey: DEFAULT_API_KEY });
  }
  console.log("[Jev Screener] Installed and initialized with TypeSafe API key.");
});

// Handle messages from content script & popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "CALL_JEV") {
    handleJevCall(request.payload)
      .then(res => sendResponse({ success: true, data: res }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keep message channel open for async response
  }

  if (request.type === "GET_API_KEY") {
    chrome.storage.local.get("jevApiKey").then(data => {
      sendResponse({ apiKey: data.jevApiKey || DEFAULT_API_KEY });
    });
    return true;
  }

  if (request.type === "SET_API_KEY") {
    chrome.storage.local.set({ jevApiKey: request.apiKey }).then(() => {
      sendResponse({ success: true });
    });
    return true;
  }
});

async function handleJevCall(payload) {
  const { jevApiKey } = await chrome.storage.local.get("jevApiKey");
  const key = jevApiKey || DEFAULT_API_KEY;

  const body = {
    model: "jev-latest",
    state: payload.state,
    questions: payload.questions
  };

  const response = await fetch(TYPESAFE_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`TypeSafe Jev API error (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  return result;
}

// Support LinkedIn SPA navigation (pushState)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url && changeInfo.url.includes("linkedin.com/in/")) {
    chrome.tabs.sendMessage(tabId, { type: "URL_CHANGED", url: changeInfo.url }).catch(() => {
      // Content script may not be injected yet
    });
  }
});
