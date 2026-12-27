"""System, interaction, and Windows admin tools. Missing capability ends NotRun."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any


def _windows_only(what: str) -> str | None:
    if sys.platform == "win32":
        return None
    return f"Not run: {what} is implemented on Windows only."


def _ps(script: str, timeout: int = 30) -> str:
    proc = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    out = (proc.stdout or "").strip()
    err = (proc.stderr or "").strip()
    if proc.returncode != 0:
        return f"Error: {err or out or proc.returncode}"
    return out or "(no output)"


def process_tool(args: dict[str, Any]) -> str:
    action = str(args.get("action") or "list")
    if action == "list":
        if sys.platform == "win32":
            return _ps(
                "Get-Process | Select-Object -First 40 Id,ProcessName,CPU,WorkingSet | ConvertTo-Json -Compress"
            )
        proc = subprocess.run(["ps", "-eo", "pid,comm"], capture_output=True, text=True, timeout=15)
        return (proc.stdout or proc.stderr or "").strip() or "(none)"
    pid = args.get("pid")
    name = str(args.get("name") or "").strip()
    if action == "kill":
        if pid is None and not name:
            return "Error: kill needs pid or name"
        if sys.platform == "win32":
            target = f"-Id {int(pid)}" if pid is not None else f"-Name {json.dumps(name)}"
            result = _ps(f"Stop-Process {target} -Force; 'killed'")
            if result.startswith("Error:"):
                return result
            check = _ps(
                f"@(Get-Process {target} -ErrorAction SilentlyContinue).Count"
            )
            if check.strip() not in {"0", ""}:
                return f"Error: still running after kill: {pid or name}"
            return f"Killed {pid or name}"
        if pid is None:
            return "Error: kill on this platform needs pid"
        os.kill(int(pid), 15)
        return f"Killed {pid}"
    return f"Error: unknown process action {action}"


def system_monitor(_args: dict[str, Any]) -> str:
    if sys.platform == "win32":
        return _ps(
            "$os = Get-CimInstance Win32_OperatingSystem; "
            "$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1; "
            "[pscustomobject]@{ cpu=$cpu.LoadPercentage; freeMemMB=[int]($os.FreePhysicalMemory/1024); "
            "totalMemMB=[int]($os.TotalVisibleMemorySize/1024) } | ConvertTo-Json -Compress"
        )
    load = os.getloadavg() if hasattr(os, "getloadavg") else (0, 0, 0)
    return json.dumps({"load": load})


def clipboard_tool(args: dict[str, Any]) -> str:
    action = str(args.get("action") or "")
    blocked = _windows_only("clipboard")
    if blocked:
        # Still try platform clipboards.
        pass
    if action == "read":
        if sys.platform == "win32":
            text = _ps("Get-Clipboard -Raw")
            if text.startswith("Error:"):
                return text
            if not text or text == "(no output)":
                return "The clipboard has no text."
            return text[:20_000]
        return "Not run: clipboard read is implemented on Windows only."
    if action == "write":
        text = args.get("text")
        if not isinstance(text, str):
            return "Error: write needs text"
        if sys.platform != "win32":
            return "Not run: clipboard write is implemented on Windows only."
        quoted = text.replace("'", "''")
        result = _ps(f"Set-Clipboard -Value '{quoted}'; Get-Clipboard -Raw")
        if result.startswith("Error:"):
            return result
        if result != text and result.strip() != text:
            return "Error: the clipboard does not hold the written text (another app may own it)."
        return f"Clipboard set ({len(text)} chars)."
    return "Error: unknown clipboard action. Use one of: read, write."


def notify_user(args: dict[str, Any], on_notify=None) -> str:
    message = str(args.get("message") or "").strip()
    if not message:
        return "Error: message is required"
    title = str(args.get("title") or "CodeForge").strip() or "CodeForge"
    level = str(args.get("level") or "info").lower()
    if on_notify:
        on_notify({"title": title, "message": message, "level": level})
        return "Notification delivered to the SDK host."
    if os.environ.get("CODEFORGE_HEADLESS") == "1" or os.environ.get("CODEFORGE_BENCH") == "1" or os.environ.get("CI") == "true":
        return "Not run: no interactive user in headless/bench runs."
    if sys.platform != "win32":
        return "Not run: tray notification is implemented on Windows only."
    icon = "Error" if level == "error" else "Warning" if level == "warning" else "Information"
    balloon = "Error" if level == "error" else "Warning" if level == "warning" else "Info"
    script = f"""
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::{icon}
$n.Text = 'CodeForge'
$n.BalloonTipTitle = '{title[:63].replace("'", "''")}'
$n.BalloonTipText = '{message[:255].replace("'", "''")}'
$n.BalloonTipIcon = '{balloon}'
$n.Visible = $true
$n.ShowBalloonTip(8000)
'shown'
Start-Sleep -Seconds 1
$n.Dispose()
"""
    result = _ps(script, timeout=20)
    if result.startswith("Error:"):
        return result
    return "Notification shown in the Windows tray."


def registry_tool(args: dict[str, Any]) -> str:
    blocked = _windows_only("registry")
    if blocked:
        return blocked
    action = str(args.get("action") or "get")
    path = str(args.get("path") or args.get("key") or "")
    if not path:
        return "Error: path is required"
    name = str(args.get("name") or "")
    if action in {"get", "read"}:
        if name:
            return _ps(f"(Get-ItemProperty -Path '{path}' -Name '{name}').'{name}'")
        return _ps(f"Get-ItemProperty -Path '{path}' | ConvertTo-Json -Compress")
    if action == "write":
        value = str(args.get("value") or "")
        kind = str(args.get("type") or "String")
        result = _ps(
            f"Set-ItemProperty -Path '{path}' -Name '{name}' -Value '{value.replace(chr(39), chr(39)+chr(39))}' -Type {kind}; "
            f"(Get-ItemProperty -Path '{path}' -Name '{name}').'{name}'"
        )
        return result
    if action == "create_key":
        return _ps(f"New-Item -Path '{path}' -Force | Out-Null; Test-Path '{path}'")
    if action in {"delete_value", "delete_key"}:
        if action == "delete_value":
            result = _ps(f"Remove-ItemProperty -Path '{path}' -Name '{name}' -ErrorAction Stop; 'deleted'")
        else:
            result = _ps(f"Remove-Item -Path '{path}' -Recurse -Force -ErrorAction Stop; 'deleted'")
        return result
    return f"Error: unknown registry action {action}"


def service_tool(args: dict[str, Any]) -> str:
    blocked = _windows_only("service")
    if blocked:
        return blocked
    action = str(args.get("action") or "status")
    name = str(args.get("name") or "")
    if not name:
        return "Error: name is required"
    if action in {"status", "get"}:
        return _ps(f"Get-Service -Name '{name}' | Select-Object Name,Status,StartType | ConvertTo-Json -Compress")
    if action == "start":
        return _ps(f"Start-Service -Name '{name}'; (Get-Service -Name '{name}').Status")
    if action == "stop":
        return _ps(f"Stop-Service -Name '{name}' -Force; (Get-Service -Name '{name}').Status")
    if action == "restart":
        return _ps(f"Restart-Service -Name '{name}' -Force; (Get-Service -Name '{name}').Status")
    return f"Error: unknown service action {action}"


def scheduled_task_tool(args: dict[str, Any]) -> str:
    blocked = _windows_only("scheduled_task")
    if blocked:
        return blocked
    action = str(args.get("action") or "list")
    name = str(args.get("name") or "")
    if action == "list":
        return _ps("Get-ScheduledTask | Select-Object -First 40 TaskName,State | ConvertTo-Json -Compress")
    if not name:
        return "Error: name is required"
    if action == "get":
        return _ps(f"Get-ScheduledTask -TaskName '{name}' | ConvertTo-Json -Compress")
    if action == "run":
        return _ps(f"Start-ScheduledTask -TaskName '{name}'; 'started'")
    if action == "delete":
        return _ps(f"Unregister-ScheduledTask -TaskName '{name}' -Confirm:$false; -not (Get-ScheduledTask -TaskName '{name}' -ErrorAction SilentlyContinue)")
    return f"Error: unknown scheduled_task action {action}"


def package_tool(args: dict[str, Any]) -> str:
    action = str(args.get("action") or "list")
    ident = str(args.get("id") or args.get("name") or "")
    manager = str(args.get("manager") or "winget")
    if action == "list":
        exe = "winget" if manager == "winget" else manager
        proc = subprocess.run([exe, "list"] if exe != "winget" else ["winget", "list", "--disable-interactivity"], capture_output=True, text=True, timeout=60)
        return ((proc.stdout or "") + (proc.stderr or "")).strip()[:8000] or "(none)"
    if not ident:
        return "Error: id is required"
    if action in {"install", "upgrade", "uninstall"}:
        verb = "install" if action == "install" else "upgrade" if action == "upgrade" else "uninstall"
        proc = subprocess.run(
            ["winget", verb, "--id", ident, "--disable-interactivity", "-e"],
            capture_output=True,
            text=True,
            timeout=300,
        )
        out = ((proc.stdout or "") + (proc.stderr or "")).strip()
        check = subprocess.run(["winget", "list", "--id", ident, "--disable-interactivity"], capture_output=True, text=True, timeout=60)
        listed = ident.lower() in ((check.stdout or "") + (check.stderr or "")).lower()
        if action in {"install", "upgrade"} and not listed:
            return f"Error: not installed afterwards (winget exit {proc.returncode})\n{out[:2000]}"
        if action == "uninstall" and listed:
            return f"Error: still installed afterwards (winget exit {proc.returncode})\n{out[:2000]}"
        return f"Verified: {ident} is {'installed' if listed else 'not installed'} (winget exit {proc.returncode}).\n{out[:2000]}"
    return f"Error: unknown package action {action}"


def windows_account_tool(args: dict[str, Any]) -> str:
    blocked = _windows_only("windows_account")
    if blocked:
        return blocked
    action = str(args.get("action") or "list")
    user = str(args.get("user") or args.get("name") or "")
    group = str(args.get("group") or "")
    if action == "list":
        return _ps("Get-LocalUser | Select-Object Name,Enabled | ConvertTo-Json -Compress")
    if action == "add_to_group":
        return _ps(f"Add-LocalGroupMember -Group '{group}' -Member '{user}'; 'added'")
    if action == "remove_from_group":
        return _ps(f"Remove-LocalGroupMember -Group '{group}' -Member '{user}'; 'removed'")
    if action == "enable_user":
        return _ps(f"Enable-LocalUser -Name '{user}'; (Get-LocalUser -Name '{user}').Enabled")
    if action == "disable_user":
        return _ps(f"Disable-LocalUser -Name '{user}'; (Get-LocalUser -Name '{user}').Enabled")
    if action == "delete_user":
        return _ps(f"Remove-LocalUser -Name '{user}'; -not (Get-LocalUser -Name '{user}' -ErrorAction SilentlyContinue)")
    return f"Error: unknown windows_account action {action}"


def run_elevated(args: dict[str, Any], workspace: Path) -> str:
    blocked = _windows_only("run_elevated")
    if blocked:
        return blocked
    command = str(args.get("command") or "").strip()
    if not command:
        return "Error: command is required"
    cwd = str(args.get("cwd") or workspace)
    timeout_ms = max(10_000, min(30 * 60_000, int(args.get("timeout_ms") or 5 * 60_000)))
    folder = Path(tempfile.mkdtemp(prefix="cf-elev-"))
    inner = folder / "inner.cmd"
    wrapper = folder / "run.cmd"
    out = folder / "out.txt"
    inner.write_text(f"@echo off\r\ncd /d \"{cwd}\"\r\n{command} > \"{out}\" 2>&1\r\nexit /b %ERRORLEVEL%\r\n", encoding="utf-8")
    wrapper.write_text(f'@echo off\r\ncall "{inner}"\r\nexit /b %ERRORLEVEL%\r\n', encoding="utf-8")
    script = (
        f"$p = Start-Process -FilePath '{wrapper}' -Verb RunAs -Wait -PassThru -WindowStyle Hidden; "
        "if (-not $p) { @{ denied = $true } | ConvertTo-Json -Compress } "
        "else { @{ denied = $false; exitCode = $p.ExitCode } | ConvertTo-Json -Compress }"
    )
    result = _ps(script, timeout=max(20, timeout_ms // 1000))
    output = out.read_text(encoding="utf-8", errors="replace") if out.is_file() else ""
    try:
        data = json.loads(result[result.find("{") :]) if "{" in result else {}
    except json.JSONDecodeError:
        data = {}
    if data.get("denied"):
        return "Not run: denied by user at the UAC prompt."
    if result.startswith("Error:"):
        return result
    code = data.get("exitCode")
    head = f"Exit code {code} (elevated via UAC)"
    clipped = output[:8000]
    return f"{head}\n{clipped}" if code == 0 else f"Error: {head}\n{clipped}"
