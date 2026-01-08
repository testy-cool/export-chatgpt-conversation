const statusEl = document.getElementById("status");
const exportMdBtn = document.getElementById("export-md");
const exportPdfBtn = document.getElementById("export-pdf");

function setStatus(message, ok) {
  statusEl.textContent = message;
  statusEl.className = ok ? "ok" : "";
}

function setBusy(isBusy) {
  exportMdBtn.disabled = isBusy;
  exportPdfBtn.disabled = isBusy;
}

function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0]);
    });
  });
}

function sendMessageToTab(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        const details = chrome.runtime.lastError.message || "";
        if (details.includes("Receiving end does not exist")) {
          reject(new Error("Open a ChatGPT conversation in the active tab."));
          return;
        }
        reject(new Error(details));
        return;
      }
      resolve(response);
    });
  });
}

async function fetchConversation() {
  const tab = await getActiveTab();
  if (!tab || typeof tab.id !== "number") {
    throw new Error("No active tab found.");
  }
  const url = tab.url || "";
  if (!url.includes("chat.openai.com") && !url.includes("chatgpt.com")) {
    throw new Error("Open a ChatGPT conversation in the active tab.");
  }
  const response = await sendMessageToTab(tab.id, { type: "extract-conversation" });
  if (!response || !response.ok) {
    throw new Error((response && response.error) || "Unable to read the conversation.");
  }
  return response.data;
}

function safeFilename(title) {
  const cleaned = (title || "chatgpt-conversation")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? cleaned.slice(0, 120) : "chatgpt-conversation";
}

function downloadMarkdown(data) {
  const filename = safeFilename(data.title) + ".md";
  const blob = new Blob([data.markdown], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => {
    URL.revokeObjectURL(url);
  });
}

function openPdfView(data) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(
      {
        lastExport: {
          title: data.title,
          html: data.html
        }
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message || "Storage failed."));
          return;
        }
        chrome.tabs.create({ url: chrome.runtime.getURL("export.html") }, () => resolve());
      }
    );
  });
}

exportMdBtn.addEventListener("click", async () => {
  setBusy(true);
  setStatus("Extracting conversation...");
  try {
    const data = await fetchConversation();
    downloadMarkdown(data);
    setStatus("Markdown ready. Messages: " + data.messageCount, true);
  } catch (err) {
    setStatus(err.message || "Export failed.");
  } finally {
    setBusy(false);
  }
});

exportPdfBtn.addEventListener("click", async () => {
  setBusy(true);
  setStatus("Preparing PDF view...");
  try {
    const data = await fetchConversation();
    await openPdfView(data);
    setStatus("PDF view opened in a new tab.", true);
  } catch (err) {
    setStatus(err.message || "Export failed.");
  } finally {
    setBusy(false);
  }
});
