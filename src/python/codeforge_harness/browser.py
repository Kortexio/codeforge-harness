"""Playwright browser tools. Missing Playwright ends NotRun."""

from __future__ import annotations

from typing import Any

_PW = None
_BROWSER = None
_CONTEXT = None
_PAGES: list[Any] = []
_PAGE = None


def _not_run(err: Exception) -> str:
    text = str(err)
    return text if text.startswith("NotRun:") else f"NotRun: {text}"


def _ensure():
    global _PW, _BROWSER, _CONTEXT, _PAGE, _PAGES
    if _PAGE is not None:
        return _PAGE
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as err:
        raise RuntimeError("NotRun: Playwright is not installed for the Python SDK") from err
    _PW = sync_playwright().start()
    _BROWSER = _PW.chromium.launch(headless=True)
    _CONTEXT = _BROWSER.new_context()
    _PAGE = _CONTEXT.new_page()
    _PAGES = [_PAGE]
    return _PAGE


def browser_navigate(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    url = str(args.get("url") or "")
    if not url:
        return "Error: url is required"
    page.goto(url, wait_until="domcontentloaded")
    return f"Opened {page.url}"


def browser_snapshot(_args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    text = page.inner_text("body") if page.query_selector("body") else page.content()
    return f"URL: {page.url}\nTitle: {page.title()}\n\n{text[:8000]}\n\n(Snapshot is the source of truth for the next click/type. Canvas and WebGL pixels are only in browser_screenshot.)"


def browser_click(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    selector = str(args.get("selector") or "")
    if not selector:
        return "Error: selector is required"
    page.click(selector)
    return f"Clicked {selector}"


def browser_type(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    selector = str(args.get("selector") or "")
    text = str(args.get("text") or "")
    if not selector:
        return "Error: selector is required"
    page.fill(selector, text)
    return f"Typed into {selector}"


def browser_screenshot(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    path = str(args.get("path") or "")
    png = page.screenshot(full_page=bool(args.get("full_page")))
    if path:
        from pathlib import Path

        Path(path).write_bytes(png)
        return f"Screenshot saved: {path} ({len(png)} bytes)"
    return f"Screenshot captured ({len(png)} bytes) of {page.url}"


def browser_hover(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    selector = str(args.get("selector") or "")
    if not selector:
        return "Error: selector is required"
    page.hover(selector)
    return f"Hovered {selector}"


def browser_key(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    key = str(args.get("key") or "")
    if not key:
        return "Error: key is required"
    times = int(args.get("times") or 1)
    for _ in range(max(1, times)):
        page.keyboard.press(key)
    return f"Pressed {key}"


def browser_mouse(args: dict[str, Any]) -> str:
    try:
        page = _ensure()
    except RuntimeError as err:
        return _not_run(err)
    action = str(args.get("action") or "click")
    x = float(args.get("x") or 0)
    y = float(args.get("y") or 0)
    if action == "move":
        page.mouse.move(x, y)
        return f"Moved mouse to {x},{y}"
    if action == "wheel":
        page.mouse.wheel(float(args.get("dx") or 0), float(args.get("dy") or 0))
        return "Mouse wheel"
    page.mouse.click(x, y, button=str(args.get("button") or "left"))
    return f"Mouse {action} at {x},{y}"


def browser_tabs(args: dict[str, Any]) -> str:
    global _PAGE, _PAGES
    try:
        _ensure()
    except RuntimeError as err:
        return _not_run(err)
    action = str(args.get("action") or "list")
    if action == "list":
        rows = [f"{i}: {page.url}" for i, page in enumerate(_PAGES)]
        return "\n".join(rows) if rows else "(no tabs)"
    if action == "new":
        assert _CONTEXT is not None
        page = _CONTEXT.new_page()
        _PAGES.append(page)
        _PAGE = page
        url = str(args.get("url") or "")
        if url:
            page.goto(url, wait_until="domcontentloaded")
        return f"Opened tab {len(_PAGES) - 1}: {page.url}"
    ident = args.get("id")
    idx = int(ident) if ident is not None and str(ident).isdigit() else 0
    if idx < 0 or idx >= len(_PAGES):
        return f"Error: unknown tab {ident}"
    if action == "select":
        _PAGE = _PAGES[idx]
        return f"Selected tab {idx}: {_PAGE.url}"
    if action == "close":
        page = _PAGES.pop(idx)
        page.close()
        _PAGE = _PAGES[-1] if _PAGES else None
        return f"Closed tab {idx}"
    return f"Error: unknown tabs action {action}"
