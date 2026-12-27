"""generate_image, canvas_write, voice_status — same behavior as Node mediaTools."""

from __future__ import annotations

import json
import os
import urllib.request
from pathlib import Path


def _escape_xml(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _svg_from_prompt(prompt: str, width: int = 1024, height: int = 1024) -> str:
    words = prompt.strip()[:280].split()
    wrapped: list[str] = []
    row = ""
    for word in words:
        if len((row + " " + word).strip()) > 36:
            wrapped.append(row.strip())
            row = word
        else:
            row = (row + " " + word).strip()
    if row:
        wrapped.append(row)
    text = "\n".join(
        f'<text x="50%" y="{42 + i * 7}%" text-anchor="middle" fill="#e8e6e3" font-size="28" font-family="Georgia, serif">{_escape_xml(line)}</text>'
        for i, line in enumerate(wrapped[:8])
    )
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1a2332"/>
      <stop offset="100%" stop-color="#3d5a4c"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  {text}
</svg>
"""


def generate_image(workspace: Path, prompt: str, filename: str | None = None) -> str:
    text = (prompt or "").strip()
    if not text:
        return "Error: prompt is required"
    folder = workspace / ".CodeForge" / "artifacts" / "images"
    folder.mkdir(parents=True, exist_ok=True)
    base = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in (filename or f"img-{os.getpid()}"))
    api_key = os.environ.get("OPENAI_API_KEY") or os.environ.get("CODEFORGE_IMAGES_API_KEY")
    api_base = os.environ.get("OPENAI_BASE_URL") or os.environ.get("CODEFORGE_IMAGES_BASE_URL")
    if api_key and api_base:
        try:
            req = urllib.request.Request(
                api_base.rstrip("/") + "/images/generations",
                data=json.dumps(
                    {"model": "dall-e-3", "prompt": text, "n": 1, "size": "1024x1024", "response_format": "b64_json"}
                ).encode("utf-8"),
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as res:
                payload = json.loads(res.read().decode("utf-8"))
            b64 = ((payload.get("data") or [{}])[0] or {}).get("b64_json")
            if b64:
                import base64

                file = folder / (base if base.endswith(".png") else f"{base}.png")
                file.write_bytes(base64.b64decode(b64))
                return f"Image saved: {file.relative_to(workspace).as_posix()}"
        except OSError:
            pass
    file = folder / (base if base.endswith(".svg") else f"{base}.svg")
    file.write_text(_svg_from_prompt(text), encoding="utf-8")
    rel = file.relative_to(workspace).as_posix()
    return "\n".join(
        [
            f"Image saved (SVG poster — configure an images API for photorealistic output): {rel}",
            f"Prompt: {text[:200]}",
        ]
    )


def canvas_write(workspace: Path, ident: str, title: str, content: str, fmt: str = "md") -> str:
    safe = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in (ident or "canvas"))
    kind = "html" if fmt == "html" else "md"
    folder = workspace / ".CodeForge" / "canvas"
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"{safe}.{kind}"
    if kind == "html":
        body = (
            f'<!DOCTYPE html><html><head><meta charset="utf-8"/><title>{_escape_xml(title)}</title>\n'
            "<style>body{font-family:Georgia,serif;max-width:52rem;margin:2rem auto;padding:0 1rem;line-height:1.5;background:#0f1419;color:#e8e6e3}\n"
            "h1{font-weight:600} pre{overflow:auto;background:#1a2332;padding:1rem}</style></head><body>\n"
            f"<h1>{_escape_xml(title)}</h1>\n{content}\n</body></html>"
        )
    else:
        body = f"# {title}\n\n{content}\n"
    file.write_text(body, encoding="utf-8")
    return f"Canvas written: {file.relative_to(workspace).as_posix()}"


def voice_status() -> str:
    return "\n".join(
        [
            "Voice input is not available in CodeForge yet (UX pending).",
            "Continue with typed chat, or attach an audio transcript as text.",
        ]
    )
