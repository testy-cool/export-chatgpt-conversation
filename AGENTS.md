# AGENTS.md

Project: ChatGPT Conversation Exporter

Key points
- Export formats: Markdown and HTML (no PDF).
- Content script only runs on `chat.openai.com` and `chatgpt.com`.
- Keep everything local: bundle all JS/CSS and include third-party licenses in `vendor/`.
- Avoid adding new permissions unless absolutely required.

Files
- `manifest.json`: MV3 config and permissions.
- `content.js`: DOM extraction + Markdown conversion; preserves code language metadata.
- `popup.html`, `popup.css`, `popup.js`: export UI and download logic.
- `export.css`: styles for HTML export; injected into exported HTML.
- `vendor/`: Highlight.js assets + license.
- `icons/`: extension icons.

Workflow
- Load unpacked extension in Chrome for manual testing.
- Open a ChatGPT conversation, then export Markdown/HTML from the popup.

Notes
- HTML export is self-contained (CSS/JS inlined at download time).
- If you change `export.css` or `vendor/` assets, update the HTML export builder accordingly.
