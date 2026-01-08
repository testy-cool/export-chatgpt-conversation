const titleEl = document.getElementById("title");
const contentEl = document.getElementById("content");
const printBtn = document.getElementById("print");

printBtn.addEventListener("click", () => {
  window.print();
});

chrome.storage.local.get("lastExport", (result) => {
  const data = result.lastExport;
  if (!data) {
    titleEl.textContent = "No export data";
    contentEl.textContent = "Go back to ChatGPT and export again.";
    return;
  }

  const title = data.title || "ChatGPT Conversation";
  titleEl.textContent = title;
  document.title = title;
  contentEl.innerHTML = data.html || "";

  chrome.storage.local.remove("lastExport");
});
