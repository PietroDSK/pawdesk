import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  DesktopCapabilities,
  DesktopIntegrationProvider,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../types.js";

const execFileAsync = promisify(execFile);

type PowerShellWindow = {
  id: string;
  title: string;
  processName: string | null;
  className: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
};

const USER32_SCRIPT = `
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class PawdeskWin32 {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }
}
"@

function Get-WindowTitle([IntPtr]$Handle) {
  $length = [PawdeskWin32]::GetWindowTextLength($Handle)
  if ($length -le 0) { return "" }
  $builder = New-Object System.Text.StringBuilder ($length + 1)
  [void][PawdeskWin32]::GetWindowText($Handle, $builder, $builder.Capacity)
  return $builder.ToString()
}

function Get-WindowProcessName([IntPtr]$Handle) {
  $processId = 0
  [void][PawdeskWin32]::GetWindowThreadProcessId($Handle, [ref]$processId)
  if ($processId -le 0) { return $null }
  try {
    return (Get-Process -Id $processId -ErrorAction Stop).ProcessName
  } catch {
    return $null
  }
}

function Get-WindowClassName([IntPtr]$Handle) {
  $builder = New-Object System.Text.StringBuilder 512
  [void][PawdeskWin32]::GetClassName($Handle, $builder, $builder.Capacity)
  $value = $builder.ToString()
  if ([string]::IsNullOrWhiteSpace($value)) { return $null }
  return $value
}

function Get-WindowRectObject([IntPtr]$Handle) {
  $rect = New-Object PawdeskWin32+RECT
  if (-not [PawdeskWin32]::GetWindowRect($Handle, [ref]$rect)) {
    return $null
  }

  return @{
    x = $rect.Left
    y = $rect.Top
    width = [Math]::Max(0, $rect.Right - $rect.Left)
    height = [Math]::Max(0, $rect.Bottom - $rect.Top)
  }
}
`;

async function runPowerShellJson<T>(scriptBody: string): Promise<T> {
  const { stdout } = await execFileAsync("powershell.exe", [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    `${USER32_SCRIPT}\n${scriptBody}`
  ], {
    windowsHide: true,
    maxBuffer: 1024 * 1024
  });

  return JSON.parse(stdout.trim()) as T;
}

function inferTargetKind(item: PowerShellWindow): DesktopTarget["kind"] {
  if (item.className === "Shell_TrayWnd") {
    return "taskbar";
  }

  if (item.className === "Progman" || item.className === "WorkerW" || item.processName === "explorer") {
    return "desktop-icon";
  }

  return "application-window";
}

export class WindowsDesktopProvider implements DesktopIntegrationProvider {
  async getCapabilities(): Promise<DesktopCapabilities> {
    return {
      platform: "win32",
      provider: "powershell-win32",
      canListDesktopTargets: true,
      canInspectForegroundWindow: true,
      canTrackWindowBounds: false,
      requiresNativeBridge: false,
      accessStatus: "granted",
      accessHint: null
    };
  }

  async listDesktopTargets(): Promise<DesktopTarget[]> {
    const script = `
$windows = New-Object System.Collections.Generic.List[object]
[PawdeskWin32]::EnumWindows({
  param($hWnd, $lParam)
  if (-not [PawdeskWin32]::IsWindowVisible($hWnd)) { return $true }

  $title = Get-WindowTitle $hWnd
  $rect = Get-WindowRectObject $hWnd
  if ($null -eq $rect) { return $true }
  if ($rect.width -lt 80 -or $rect.height -lt 60) { return $true }
  $className = Get-WindowClassName $hWnd
  $processName = Get-WindowProcessName $hWnd
  if ([string]::IsNullOrWhiteSpace($title) -and $className -ne "Shell_TrayWnd" -and $className -ne "Progman" -and $className -ne "WorkerW") { return $true }

  $windows.Add([pscustomobject]@{
    id = $hWnd.ToInt64().ToString()
    title = $title
    processName = $processName
    className = $className
    x = $rect.x
    y = $rect.y
    width = $rect.width
    height = $rect.height
  }) | Out-Null
  return $true
}, [IntPtr]::Zero) | Out-Null

$windows | ConvertTo-Json -Depth 3
`;

    const raw = await runPowerShellJson<PowerShellWindow[] | PowerShellWindow>(script);
    const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const mapped = items.map((item) => ({
      id: item.id,
      kind: inferTargetKind(item),
      title:
        item.className === "Shell_TrayWnd"
          ? "Windows taskbar"
          : item.className === "Progman" || item.className === "WorkerW"
            ? "Desktop"
            : item.processName
              ? `${item.title} (${item.processName})`
              : item.title,
      processName: item.processName,
      className: item.className,
      bounds: {
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height
      },
      isInteractive: true
    }));

    const desktopShell = mapped
      .filter((item) => item.kind === "desktop-icon")
      .sort((left, right) => (right.bounds.width * right.bounds.height) - (left.bounds.width * left.bounds.height))[0];

    if (desktopShell) {
      return [
        {
          ...desktopShell,
          id: `desktop-surface-${desktopShell.id}`,
          title: "Desktop",
          kind: "desktop-icon"
        },
        ...mapped.filter((item) => item.id !== desktopShell.id)
      ];
    }

    return mapped;
  }

  async getForegroundWindow(): Promise<ForegroundWindowSnapshot> {
    const script = `
$handle = [PawdeskWin32]::GetForegroundWindow()
if ($handle -eq [IntPtr]::Zero) {
  [pscustomobject]@{
    title = $null
    processName = $null
    bounds = $null
  } | ConvertTo-Json -Depth 3
  return
}

$title = Get-WindowTitle $handle
$rect = Get-WindowRectObject $handle
[pscustomobject]@{
  title = $(if ([string]::IsNullOrWhiteSpace($title)) { $null } else { $title })
  processName = Get-WindowProcessName $handle
  className = Get-WindowClassName $handle
  kind = "application-window"
  bounds = $rect
} | ConvertTo-Json -Depth 3
`;

    return runPowerShellJson<ForegroundWindowSnapshot>(script);
  }
}
