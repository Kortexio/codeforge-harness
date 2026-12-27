"""web_search / web_fetch / web_download matching Node webTools."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

MAX_FETCH_CHARS = 40_000
UA = "CodeForgeAgent/0.1 (compatible; +https://github.com/Kortexio/CodeForge)"


def web_fetch_blocked_reason(raw: str) -> str | None:
    try:
        parsed = urllib.parse.urlparse(raw)
    except ValueError:
        return "Error: invalid URL"
    if parsed.scheme not in {"http", "https"}:
        return "Error: only http and https URLs are allowed"
    host = (parsed.hostname or "").lower()
    if host == "metadata.google.internal" or host.startswith("169.254."):
        return "Error: link-local and metadata hosts are blocked"
    return None


def _strip_tags(html: str) -> str:
    text = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = (
        text.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
        .replace("&#39;", "'")
    )
    return re.sub(r"\s+", " ", text).strip()


def _readable_html(html: str) -> str:
    title = re.search(r"<title[^>]*>([\s\S]*?)</title>", html, flags=re.I)
    main = re.search(r"<main[^>]*>([\s\S]*?)</main>", html, flags=re.I) or re.search(
        r"<article[^>]*>([\s\S]*?)</article>", html, flags=re.I
    )
    body = _strip_tags(main.group(1) if main else html)
    heading = _strip_tags(title.group(1) if title else "")
    return f"{heading}\n\n{body}" if heading else body


def _decode_duck(raw: str) -> str:
    parsed = urllib.parse.urlparse(urllib.parse.urljoin("https://duckduckgo.com", raw))
    uddg = urllib.parse.parse_qs(parsed.query).get("uddg")
    if uddg:
        return urllib.parse.unquote(uddg[0])
    return raw if raw.startswith("http") else f"https://duckduckgo.com{raw}"


def _is_challenge(html: str) -> bool:
    text = html.lower()
    return any(
        token in text
        for token in (
            "anomaly-modal",
            "bots use duckduckgo",
            "unfortunately, bots",
            "challenge-form",
            "please complete the following challenge",
        )
    ) or ("anomaly" in text and "detected" in text)


def _parse_ddg(html: str, max_results: int) -> list[dict[str, str]]:
    hits: list[dict[str, str]] = []
    pattern = re.compile(
        r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)</a>',
        re.I,
    )
    for match in pattern.finditer(html):
        href = _decode_duck(match.group(1))
        title = _strip_tags(match.group(2))[:200]
        if title and href.startswith("http"):
            hits.append({"title": title, "url": href, "snippet": ""})
        if len(hits) >= max_results:
            break
    return hits


def _get(url: str, timeout: int = 20) -> tuple[int, str, bytes]:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, res.headers.get("content-type") or "", res.read()
    except urllib.error.HTTPError as err:
        return err.code, err.headers.get("content-type") if err.headers else "", err.read()


def web_search(query: str, max_results: int = 8) -> str:
    q = (query or "").strip()
    if not q:
        return "Error: query is required"
    url = f"https://html.duckduckgo.com/html/?q={urllib.parse.quote(q)}"
    try:
        status, _ctype, body = _get(url)
    except OSError as err:
        return f"Error: web_search failed: {err}"
    if status >= 400:
        return f"Error: web_search HTTP {status}"
    html = body.decode("utf-8", errors="replace")
    if _is_challenge(html):
        return "Error: web_search blocked by a DuckDuckGo challenge page."
    hits = _parse_ddg(html, min(20, max(1, max_results)))
    if hits:
        lines = [f"Web search: {q}", ""]
        for i, hit in enumerate(hits, 1):
            lines.append(f"{i}. {hit['title']}\n   {hit['url']}\n   {hit['snippet']}")
        return "\n".join(lines)
    ia_url = f"https://api.duckduckgo.com/?q={urllib.parse.quote(q)}&format=json&no_html=1&skip_disambig=1"
    try:
        _st, _ct, raw = _get(ia_url, timeout=15)
        data = json.loads(raw.decode("utf-8", errors="replace"))
        lines = [f"Web search: {q}", ""]
        if data.get("AbstractText"):
            lines.append(f"Summary: {data['AbstractText']}")
            if data.get("AbstractURL"):
                lines.append(f"URL: {data['AbstractURL']}")
            lines.append("")
        for topic in data.get("RelatedTopics") or []:
            if isinstance(topic, dict) and topic.get("Text") and topic.get("FirstURL"):
                lines.append(f"- {topic['Text']}\n  {topic['FirstURL']}")
        if len(lines) > 2:
            return "\n".join(lines)
    except (OSError, json.JSONDecodeError, ValueError):
        pass
    return f"No results for: {q}"


def web_fetch(url: str, max_chars: int = MAX_FETCH_CHARS) -> str:
    blocked = web_fetch_blocked_reason(url)
    if blocked:
        return blocked
    try:
        status, ctype, body = _get(url, timeout=25)
    except OSError as err:
        return f"Error: web_fetch failed: {err}"
    text = body.decode("utf-8", errors="replace")
    if status >= 400:
        return f"Error: HTTP {status}\n{text[:2000]}"
    if "html" in ctype.lower() or text.lstrip().startswith("<"):
        text = _readable_html(text)
    limit = min(MAX_FETCH_CHARS, max(1000, int(max_chars or MAX_FETCH_CHARS)))
    if len(text) > limit:
        text = text[:limit] + f"\n…[clipped {len(text) - limit} chars]"
    return "\n".join([f"URL: {url}", f"Status: {status}", f"Content-Type: {ctype or 'unknown'}", "", text])


def web_download(workspace: Path, url: str, dest: str, *, max_mb: float | None = None, overwrite: bool = False) -> str:
    blocked = web_fetch_blocked_reason(url)
    if blocked:
        return blocked
    if not dest:
        return "Error: path is required"
    target = Path(dest)
    path = target if target.is_absolute() else workspace / dest
    path = path.resolve()
    try:
        path.relative_to(workspace.resolve())
    except ValueError:
        return f"Error: path escapes workspace: {dest}"
    if path.exists() and not overwrite:
        return f"Error: file exists: {dest} (set overwrite=true)"
    try:
        status, _ctype, body = _get(url, timeout=30)
    except OSError as err:
        return f"Error: web_download failed: {err}"
    if status >= 400:
        return f"Error: HTTP {status}"
    limit = int((max_mb or 20) * 1024 * 1024)
    if len(body) > limit:
        return f"Error: download exceeds {max_mb or 20} MB"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    return f"Downloaded {url} -> {path.relative_to(workspace.resolve()).as_posix()} ({len(body)} bytes)"
