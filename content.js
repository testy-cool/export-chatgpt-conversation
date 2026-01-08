(() => {
  const REMOVE_SELECTORS = [
    "button",
    "svg",
    "path",
    "textarea",
    "input",
    "select",
    "option",
    "nav",
    "aside",
    "[role='button']",
    "[data-testid*='copy']"
  ].join(", ");

  const ALLOWED_ATTRS = new Set([
    "href",
    "src",
    "alt",
    "title",
    "data-language",
    "colspan",
    "rowspan"
  ]);

  function getConversationTitle() {
    const rawTitle = document.title || "ChatGPT Conversation";
    const cleaned = rawTitle
      .replace(/\s*-\s*ChatGPT\s*$/i, "")
      .replace(/\s*\|\s*ChatGPT\s*$/i, "")
      .trim();
    return cleaned || "ChatGPT Conversation";
  }

  function isVisible(element) {
    if (!element) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findMessageNodes(root) {
    const primary = Array.from(root.querySelectorAll("[data-message-author-role]"));
    if (primary.length) {
      return primary;
    }
    return Array.from(root.querySelectorAll("[data-testid='conversation-turn']"));
  }

  function findContentNode(container) {
    if (!container || container.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    return (
      container.querySelector(".markdown") ||
      container.querySelector("[data-message-content]") ||
      container.querySelector("div[class*='whitespace-pre-wrap']") ||
      container
    );
  }

  function sanitizeClone(node, options) {
    const keepAttributes = options && options.keepAttributes;
    if (!node || node.nodeType !== Node.ELEMENT_NODE) {
      const fallback = document.createElement("div");
      fallback.textContent = node ? node.textContent : "";
      return fallback;
    }

    const clone = node.cloneNode(true);
    clone.querySelectorAll(REMOVE_SELECTORS).forEach((el) => el.remove());
    markCodeLanguages(clone);

    if (!keepAttributes) {
      const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT, null);
      while (walker.nextNode()) {
        const el = walker.currentNode;
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          if (!ALLOWED_ATTRS.has(attr.name.toLowerCase())) {
            el.removeAttribute(attr.name);
          }
        }
      }
    }

    return clone;
  }

  function normalizeText(text, inline) {
    if (!text) {
      return "";
    }
    if (inline) {
      return text.replace(/\s+/g, " ");
    }
    return text.replace(/\r\n/g, "\n");
  }

  function cleanupMarkdown(text) {
    return text
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function renderInlineCode(text) {
    const value = text.replace(/\n/g, " ");
    if (value.includes("`")) {
      return "``" + value + "``";
    }
    return "`" + value + "`";
  }

  function getCodeLanguage(codeEl, preEl) {
    const direct = codeEl?.getAttribute("data-language") || preEl?.getAttribute("data-language");
    if (direct) {
      return direct;
    }
    const className = codeEl?.className || "";
    const match = className.match(/language-([a-z0-9+-]+)/i);
    return match ? match[1] : "";
  }

  function markCodeLanguages(root) {
    if (!root || !root.querySelectorAll) {
      return;
    }
    const codeBlocks = root.querySelectorAll("pre code, code");
    codeBlocks.forEach((code) => {
      const pre = code.closest("pre");
      const language = getCodeLanguage(code, pre);
      if (language) {
        code.setAttribute("data-language", language);
      }
    });
  }

  function renderPre(pre) {
    const codeEl = pre.querySelector("code");
    let code = codeEl ? codeEl.textContent : pre.textContent;
    if (!code) {
      return "";
    }
    code = code.replace(/\n$/, "");
    const language = getCodeLanguage(codeEl, pre);
    const fence = code.includes("```") ? "````" : "```";
    const langInfo = language ? language : "";
    return fence + langInfo + "\n" + code + "\n" + fence + "\n\n";
  }

  function renderLink(node) {
    const href = node.getAttribute("href") || "";
    const text = renderChildren(node, { inline: true }).trim() || href;
    if (!href) {
      return text;
    }
    return "[" + text + "](" + href + ")";
  }

  function renderImage(node) {
    const alt = node.getAttribute("alt") || "image";
    const src = node.getAttribute("src") || "";
    if (!src) {
      return alt;
    }
    return "![" + alt + "](" + src + ")";
  }

  function renderList(listEl, ordered) {
    const items = Array.from(listEl.children).filter(
      (child) => child.tagName && child.tagName.toLowerCase() === "li"
    );
    const lines = items.map((li, index) => {
      const content = cleanupMarkdown(renderChildren(li, { inline: false }));
      const itemLines = content ? content.split("\n") : [""];
      const prefix = ordered ? (index + 1).toString() + ". " : "- ";
      const firstLine = prefix + (itemLines[0] || "");
      const rest = itemLines.slice(1).map((line) => "  " + line);
      return [firstLine].concat(rest).join("\n");
    });
    return lines.join("\n") + "\n\n";
  }

  function renderBlockquote(node) {
    const content = cleanupMarkdown(renderChildren(node, { inline: false }));
    if (!content) {
      return "";
    }
    const lines = content.split("\n");
    const quoted = lines.map((line) => (line ? "> " + line : ">"));
    return quoted.join("\n") + "\n\n";
  }

  function renderTable(table) {
    const rows = Array.from(table.querySelectorAll("tr"));
    if (!rows.length) {
      return renderChildren(table, { inline: false });
    }

    const parsedRows = rows.map((row) =>
      Array.from(row.children).map((cell) =>
        cleanupMarkdown(renderChildren(cell, { inline: true }))
      )
    );

    const header = parsedRows[0];
    const align = header.map(() => "---");
    const body = parsedRows.slice(1);

    const lines = [];
    lines.push("| " + header.join(" | ") + " |");
    lines.push("| " + align.join(" | ") + " |");
    for (const row of body) {
      lines.push("| " + row.join(" | ") + " |");
    }

    return lines.join("\n") + "\n\n";
  }

  function renderChildren(node, context) {
    return Array.from(node.childNodes)
      .map((child) => renderNode(child, context))
      .join("");
  }

  function renderNode(node, context) {
    if (node.nodeType === Node.TEXT_NODE) {
      return normalizeText(node.textContent, context.inline);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const tag = node.tagName.toLowerCase();
    switch (tag) {
      case "br":
        return "\n";
      case "p":
        return renderChildren(node, { inline: true }).trim() + "\n\n";
      case "pre":
        return renderPre(node);
      case "code":
        return renderInlineCode(node.textContent || "");
      case "strong":
      case "b":
        return "**" + renderChildren(node, { inline: true }).trim() + "**";
      case "em":
      case "i":
        return "*" + renderChildren(node, { inline: true }).trim() + "*";
      case "a":
        return renderLink(node);
      case "ul":
        return renderList(node, false);
      case "ol":
        return renderList(node, true);
      case "blockquote":
        return renderBlockquote(node);
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": {
        const level = Number(tag.substring(1));
        return "#".repeat(level) + " " + renderChildren(node, { inline: true }).trim() + "\n\n";
      }
      case "hr":
        return "---\n\n";
      case "table":
        return renderTable(node);
      case "img":
        return renderImage(node);
      default:
        return renderChildren(node, { inline: context.inline });
    }
  }

  function toMarkdown(node) {
    return cleanupMarkdown(renderNode(node, { inline: false }));
  }

  function buildMarkdown(title, messages) {
    const parts = ["# " + title, ""];
    for (const message of messages) {
      const roleLabel = message.role ? message.role : "message";
      parts.push("## " + roleLabel.charAt(0).toUpperCase() + roleLabel.slice(1));
      parts.push("");
      parts.push(message.markdown || "");
      parts.push("");
    }
    return parts.join("\n").trim() + "\n";
  }

  function buildHtml(messages) {
    return messages
      .map((message) => {
        const roleLabel = message.role ? message.role : "message";
        const label = roleLabel.charAt(0).toUpperCase() + roleLabel.slice(1);
        return (
          "<section class=\"msg msg--" +
          roleLabel +
          "\"><h2>" +
          label +
          "</h2><div class=\"msg-body\">" +
          message.html +
          "</div></section>"
        );
      })
      .join("");
  }

  function extractConversation() {
    const root = document.querySelector("main") || document.body;
    const rawNodes = findMessageNodes(root).filter(isVisible);

    if (!rawNodes.length) {
      return { error: "No messages found. Open a ChatGPT conversation first." };
    }

    const messages = rawNodes.map((node) => {
      const role = node.getAttribute("data-message-author-role") || "message";
      const contentNode = findContentNode(node);
      const cleanedForMarkdown = sanitizeClone(contentNode, { keepAttributes: true });
      const cleanedForHtml = sanitizeClone(contentNode, { keepAttributes: false });
      return {
        role,
        markdown: toMarkdown(cleanedForMarkdown),
        html: cleanedForHtml.outerHTML
      };
    });

    const title = getConversationTitle();
    return {
      title,
      markdown: buildMarkdown(title, messages),
      html: buildHtml(messages),
      messageCount: messages.length
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === "extract-conversation") {
      const data = extractConversation();
      if (data.error) {
        sendResponse({ ok: false, error: data.error });
      } else {
        sendResponse({ ok: true, data });
      }
      return true;
    }
    return false;
  });
})();
