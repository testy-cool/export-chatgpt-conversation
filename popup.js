const statusEl = document.getElementById("status");
const exportMdBtn = document.getElementById("export-md");
const exportHtmlBtn = document.getElementById("export-html");

function setStatus(message, ok) {
  statusEl.textContent = message;
  statusEl.className = ok ? "ok" : "";
}

function setBusy(isBusy) {
  exportMdBtn.disabled = isBusy;
  exportHtmlBtn.disabled = isBusy;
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

function fetchResourceText(path) {
  return fetch(chrome.runtime.getURL(path)).then((response) => {
    if (!response.ok) {
      throw new Error("Failed to load resource: " + path);
    }
    return response.text();
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
}

function buildHtmlDocument(data, cssText, highlightText) {
  const title = escapeHtml(data.title || "ChatGPT Conversation");
  return (
    "<!doctype html>" +
    "<html>" +
    "<head>" +
    "<meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">" +
    "<title>" +
    title +
    "</title>" +
    "<style>" +
    cssText +
    "</style>" +
    "</head>" +
    "<body>" +
    "<header class=\"top\">" +
    "<div><h1 id=\"title\">" +
    title +
    "</h1><p class=\"subtitle\">Exported conversation.</p></div>" +
    "</header>" +
    "<main id=\"content\">" +
    (data.html || "") +
    "</main>" +
    "<script>" +
    highlightText +
    ";(function(){if(window.hljs){document.querySelectorAll(\"pre code\").forEach(function(block){" +
    "var lang=(block.getAttribute(\"data-language\")||\"\").toLowerCase().replace(/[^a-z0-9+-]/g,\"\");" +
    "if(lang){block.classList.add(\"language-\"+lang);}window.hljs.highlightElement(block);});}})();</script>" +
    "</body>" +
    "</html>"
  );
}

function downloadMarkdown(data) {
  const filename = safeFilename(data.title) + ".md";
  const blob = new Blob([data.markdown], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => {
    URL.revokeObjectURL(url);
  });
}

async function downloadHtml(data) {
  const [exportCss, highlightCss, highlightJs] = await Promise.all([
    fetchResourceText("export.css"),
    fetchResourceText("vendor/highlight.css"),
    fetchResourceText("vendor/highlight.min.js")
  ]);
  const html = buildHtmlDocument(data, exportCss + "\n" + highlightCss, highlightJs);
  const filename = safeFilename(data.title) + ".html";
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => {
    URL.revokeObjectURL(url);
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

exportHtmlBtn.addEventListener("click", async () => {
  setBusy(true);
  setStatus("Preparing HTML export...");
  try {
    const data = await fetchConversation();
    await downloadHtml(data);
    setStatus("HTML ready. Messages: " + data.messageCount, true);
  } catch (err) {
    setStatus(err.message || "Export failed.");
  } finally {
    setBusy(false);
  }
});
