"""Windows desktop control with real screenshot capture and input."""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any


def _platform() -> str | None:
    if sys.platform == "win32":
        return None
    return "Not run: computer use is implemented on Windows only."


def _ps(script: str, timeout: int = 20) -> str:
    proc = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout or f"exit {proc.returncode}").strip())
    return (proc.stdout or "").strip()


def computer_screenshot(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    out = Path(tempfile.gettempdir()) / f"cf-screen-{os.getpid()}.png"
    script = f"""
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
$bmp = New-Object System.Drawing.Bitmap([Math]::Max(1, $vs.Width), [Math]::Max(1, $vs.Height))
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($vs.X, $vs.Y, 0, 0, $bmp.Size)
$bmp.Save('{str(out).replace("'", "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output ("virtual " + $vs.X + "," + $vs.Y + " " + $vs.Width + "x" + $vs.Height)
"""
    try:
        info = _ps(script)
    except (RuntimeError, subprocess.TimeoutExpired, OSError) as err:
        return f"NotRun: desktop capture failed: {err}"
    if not out.is_file() or out.stat().st_size <= 0:
        return "NotRun: desktop capture wrote no pixels"
    dest = args.get("path")
    data = out.read_bytes()
    out.unlink(missing_ok=True)
    if dest:
        Path(str(dest)).write_bytes(data)
        saved = str(dest)
    else:
        saved_path = Path(tempfile.gettempdir()) / f"cf-desktop-{os.getpid()}.png"
        saved_path.write_bytes(data)
        saved = str(saved_path)
    return "\n".join(
        [
            f"Desktop screenshot saved at {saved} ({len(data)} bytes)",
            f"Bounds: {info or 'virtual screen'}",
            "Coordinates for click/move are virtual-screen pixels (all monitors).",
        ]
    )


def computer_move(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    x = int(args.get("x") or 0)
    y = int(args.get("y") or 0)
    import ctypes

    ctypes.windll.user32.SetCursorPos(x, y)
    return f"Moved pointer to {x},{y} (virtual screen)."


def computer_click(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    import ctypes

    x = int(args.get("x") or 0)
    y = int(args.get("y") or 0)
    ctypes.windll.user32.SetCursorPos(x, y)
    button = str(args.get("button") or "left")
    down, up = (0x0008, 0x0010) if button == "right" else (0x0002, 0x0004)
    ctypes.windll.user32.mouse_event(down, 0, 0, 0, 0)
    ctypes.windll.user32.mouse_event(up, 0, 0, 0, 0)
    if args.get("double") is True:
        ctypes.windll.user32.mouse_event(down, 0, 0, 0, 0)
        ctypes.windll.user32.mouse_event(up, 0, 0, 0, 0)
    return f"Clicked {x},{y}"


def computer_drag(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    import ctypes

    x1, y1 = int(args.get("x1") or 0), int(args.get("y1") or 0)
    x2, y2 = int(args.get("x2") or 0), int(args.get("y2") or 0)
    ctypes.windll.user32.SetCursorPos(x1, y1)
    ctypes.windll.user32.mouse_event(0x0002, 0, 0, 0, 0)
    ctypes.windll.user32.SetCursorPos(x2, y2)
    ctypes.windll.user32.mouse_event(0x0004, 0, 0, 0, 0)
    return f"Dragged {x1},{y1} -> {x2},{y2}"


def computer_type(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    text = str(args.get("text") or "")
    quoted = text.replace("'", "''")
    try:
        _ps(
            "Add-Type -AssemblyName System.Windows.Forms; "
            f"[System.Windows.Forms.SendKeys]::SendWait('{quoted}')"
        )
    except (RuntimeError, subprocess.TimeoutExpired) as err:
        return f"Error: {err}"
    return f"Typed {len(text)} chars"


def computer_key(args: dict[str, Any]) -> str:
    return computer_hotkey({"keys": args.get("key") or args.get("keys") or ""})


def computer_hotkey(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    keys = str(args.get("keys") or "")
    if not keys:
        return "Error: keys is required"
    mapping = {"ctrl": "^", "control": "^", "alt": "%", "shift": "+", "win": "^{ESC}"}
    parts = [p.strip().lower() for p in keys.replace("+", " ").split() if p.strip()]
    send = ""
    for part in parts:
        send += mapping.get(part, part if len(part) > 1 else part)
    try:
        _ps(
            "Add-Type -AssemblyName System.Windows.Forms; "
            f"[System.Windows.Forms.SendKeys]::SendWait('{send.replace(chr(39), chr(39)+chr(39))}')"
        )
    except (RuntimeError, subprocess.TimeoutExpired) as err:
        return f"Error: {err}"
    return f"Sent hotkey {keys}"


def computer_scroll(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    import ctypes

    dy = int(args.get("dy") or 0)
    ctypes.windll.user32.mouse_event(0x0800, 0, 0, dy, 0)
    return f"Scrolled dy={dy}"


def computer_ocr(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    shot = computer_screenshot({})
    if shot.startswith("NotRun") or shot.startswith("Not run"):
        return shot
    path = ""
    for line in shot.splitlines():
        if "saved at " in line:
            path = line.split("saved at ", 1)[1].split(" (", 1)[0]
    if not path or not Path(path).is_file():
        return "NotRun: OCR needs a desktop screenshot"
    script = f"""
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]
Function Await($WinRtTask, $ResultType) {{
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}}
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{path.replace("'", "''")}')) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $engine) {{ throw 'OCR engine unavailable' }}
$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$result.Text
"""
    try:
        text = _ps(script, timeout=30)
    except (RuntimeError, subprocess.TimeoutExpired) as err:
        return f"NotRun: Windows OCR failed: {err}"
    find = str(args.get("find") or "").strip()
    if find and find.lower() not in text.lower():
        return f"OCR text did not contain {find!r}.\n{text[:4000]}"
    return text[:8000] or "(no OCR text)"


def computer_find_image(args: dict[str, Any]) -> str:
    blocked = _platform()
    if blocked:
        return blocked
    template = str(args.get("path") or "")
    if not template or not Path(template).is_file():
        return f"Error: template image not found: {template}"
    shot = computer_screenshot({})
    if shot.startswith("NotRun") or shot.startswith("Not run"):
        return shot
    screen = ""
    for line in shot.splitlines():
        if "saved at " in line:
            screen = line.split("saved at ", 1)[1].split(" (", 1)[0]
    script = f"""
Add-Type -AssemblyName System.Drawing
$screen = [System.Drawing.Bitmap]::FromFile('{screen.replace("'", "''")}')
$tpl = [System.Drawing.Bitmap]::FromFile('{template.replace("'", "''")}')
$best = 1e9; $bx = -1; $by = -1
for ($y = 0; $y -le $screen.Height - $tpl.Height; $y += 4) {{
  for ($x = 0; $x -le $screen.Width - $tpl.Width; $x += 4) {{
    $diff = 0
    for ($ty = 0; $ty -lt $tpl.Height; $ty += 6) {{
      for ($tx = 0; $tx -lt $tpl.Width; $tx += 6) {{
        $a = $screen.GetPixel($x+$tx, $y+$ty); $b = $tpl.GetPixel($tx, $ty)
        $diff += [Math]::Abs($a.R-$b.R)+[Math]::Abs($a.G-$b.G)+[Math]::Abs($a.B-$b.B)
      }}
    }}
    if ($diff -lt $best) {{ $best = $diff; $bx = $x; $by = $y }}
  }}
}}
$screen.Dispose(); $tpl.Dispose()
Write-Output ("match " + $bx + "," + $by + " score=" + $best)
"""
    try:
        result = _ps(script, timeout=60)
    except (RuntimeError, subprocess.TimeoutExpired) as err:
        return f"NotRun: find_image failed: {err}"
    return result
