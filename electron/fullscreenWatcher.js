import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';

export const DEFAULT_POLL_INTERVAL_MS = 2500;
export const DEFAULT_PROBE_TIMEOUT_MS = 5000;

export const IGNORED_WINDOW_CLASSES = Object.freeze([
    'Progman',
    'WorkerW',
    'Shell_TrayWnd',
    'Shell_SecondaryTrayWnd',
]);

export function buildPowerShellScript(ignorePid = process.pid) {
    const safePid = Number.isSafeInteger(ignorePid) && ignorePid > 0 ? ignorePid : 0;
    const ignoredClasses = IGNORED_WINDOW_CLASSES.map((c) => `"${c}"`).join(', ');
    return [
        '$ErrorActionPreference = "SilentlyContinue"',
        '$src = @"',
        'using System;',
        'using System.Collections.Generic;',
        'using System.Runtime.InteropServices;',
        'using System.Text;',
        'public static class AiPetFullscreenProbe {',
        '  [StructLayout(LayoutKind.Sequential)]',
        '  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }',
        '  [StructLayout(LayoutKind.Sequential)]',
        '  public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }',
        '  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();',
        '  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);',
        '  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);',
        '  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hWnd);',
        '  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hWnd, int nIndex);',
        '  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);',
        '  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int maxCount);',
        '  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);',
        '  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint dwFlags);',
        '  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);',
        '  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);',
        `  private static readonly HashSet<string> Ignored = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ${ignoredClasses} };`,
        '  public static int IsFullscreen(uint ignorePid) {',
        '    int quns = 0;',
        '    if (SHQueryUserNotificationState(out quns) == 0 && quns == 3) return 1;',
        '    IntPtr hwnd = GetForegroundWindow();',
        '    if (hwnd == IntPtr.Zero || !IsWindowVisible(hwnd) || IsIconic(hwnd)) return 0;',
        '    uint pid = 0;',
        '    GetWindowThreadProcessId(hwnd, out pid);',
        '    if (ignorePid != 0 && pid == ignorePid) return 0;',
        '    var sb = new StringBuilder(256);',
        '    if (GetClassName(hwnd, sb, sb.Capacity) > 0 && Ignored.Contains(sb.ToString())) return 0;',
        '    if (IsZoomed(hwnd)) return 0;',
        '    int style = GetWindowLong(hwnd, -16);',
        '    if ((style & 0x00C00000) == 0x00C00000) return 0;',
        '    RECT rect;',
        '    if (!GetWindowRect(hwnd, out rect)) return 0;',
        '    if (rect.Right <= rect.Left || rect.Bottom <= rect.Top) return 0;',
        '    IntPtr mon = MonitorFromWindow(hwnd, 2u);',
        '    if (mon == IntPtr.Zero) return 0;',
        '    MONITORINFO mi = new MONITORINFO();',
        '    mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));',
        '    if (!GetMonitorInfo(mon, ref mi)) return 0;',
        '    const int tol = 2;',
        '    bool covers = rect.Left <= mi.rcMonitor.Left + tol && rect.Top <= mi.rcMonitor.Top + tol && rect.Right >= mi.rcMonitor.Right - tol && rect.Bottom >= mi.rcMonitor.Bottom - tol;',
        '    return covers ? 1 : 0;',
        '  }',
        '}',
        '"@',
        'if (-not ("AiPetFullscreenProbe" -as [type])) { Add-Type -TypeDefinition $src -Language CSharp | Out-Null }',
        `[uint32]$ignorePid = ${safePid}`,
        'while (($line = [Console]::In.ReadLine()) -ne $null) {',
        '  if ($line -eq "QUIT") { break }',
        '  [Console]::Out.WriteLine([AiPetFullscreenProbe]::IsFullscreen($ignorePid))',
        '  [Console]::Out.Flush()',
        '}',
    ].join('\n');
}

export class FullscreenWatcher extends EventEmitter {
    constructor({
        intervalMs = DEFAULT_POLL_INTERVAL_MS,
        probeTimeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
        enabled = false,
        platform = process.platform,
        ignorePid = process.pid,
        spawnImpl = spawn,
        probeFn = null,
    } = {}) {
        super();
        this._intervalMs = Number.isFinite(intervalMs) && intervalMs >= 250
            ? Math.round(intervalMs)
            : DEFAULT_POLL_INTERVAL_MS;
        this._probeTimeoutMs = Number.isFinite(probeTimeoutMs) && probeTimeoutMs >= 500
            ? Math.round(probeTimeoutMs)
            : DEFAULT_PROBE_TIMEOUT_MS;
        this._enabled = Boolean(enabled);
        this._platform = platform;
        this._ignorePid = ignorePid;
        this._spawn = spawnImpl;
        this._probeFn = typeof probeFn === 'function' ? probeFn : null;

        this._running = false;
        this._isFullscreen = false;
        this._timer = null;
        this._inFlight = false;
        this._child = null;
        this._stdoutBuffer = '';
        this._pendingResolve = null;
        this._pendingTimeout = null;
    }

    get isFullscreen() {
        return this._isFullscreen;
    }

    get enabled() {
        return this._enabled;
    }

    get running() {
        return this._running;
    }

    setEnabled(enabled) {
        const next = Boolean(enabled);
        if (next === this._enabled) {
            return;
        }
        this._enabled = next;
        if (next) {
            this.start();
        } else {
            const wasFullscreen = this._isFullscreen;
            this.stop();
            if (wasFullscreen) {
                this._isFullscreen = false;
                this.emit('change', false);
            }
        }
    }

    start() {
        if (this._platform !== 'win32' || !this._enabled || this._running) {
            return false;
        }
        this._running = true;
        this._scheduleNext(0);
        return true;
    }

    stop() {
        this._running = false;
        if (this._timer !== null) {
            clearTimeout(this._timer);
            this._timer = null;
        }
        this._cancelPendingProbe(false);
        this._killWorker();
        this._inFlight = false;
    }

    _scheduleNext(delayMs = this._intervalMs) {
        if (!this._running || !this._enabled || this._platform !== 'win32') {
            return;
        }
        if (this._timer !== null) {
            clearTimeout(this._timer);
        }
        this._timer = setTimeout(() => {
            this._timer = null;
            this._pollOnce();
        }, delayMs);
        if (typeof this._timer?.unref === 'function') {
            this._timer.unref();
        }
    }

    async _pollOnce() {
        if (!this._running || !this._enabled || this._inFlight) {
            return;
        }
        this._inFlight = true;
        try {
            const detected = await this._runProbe();
            if (!this._running || !this._enabled) {
                return;
            }
            const nextState = Boolean(detected);
            if (nextState !== this._isFullscreen) {
                this._isFullscreen = nextState;
                this.emit('change', nextState);
            }
        } catch {
            // Swallow transient probe errors; worker will be respawned on next tick if needed.
        } finally {
            this._inFlight = false;
            if (this._running && this._enabled) {
                this._scheduleNext(this._intervalMs);
            }
        }
    }

    _ensureWorker() {
        if (this._child && !this._child.killed && this._child.exitCode === null) {
            return this._child;
        }
        this._killWorker();

        const script = buildPowerShellScript(this._ignorePid);
        const encoded = Buffer.from(script, 'utf16le').toString('base64');
        const child = this._spawn(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-WindowStyle',
                'Hidden',
                '-ExecutionPolicy',
                'Bypass',
                '-EncodedCommand',
                encoded,
            ],
            {
                windowsHide: true,
                stdio: ['pipe', 'pipe', 'ignore'],
            },
        );

        this._child = child;
        this._stdoutBuffer = '';

        child.stdout?.on('data', (chunk) => {
            this._stdoutBuffer += chunk.toString('utf8');
            const newlineIdx = this._stdoutBuffer.indexOf('\n');
            if (newlineIdx === -1) {
                return;
            }
            const line = this._stdoutBuffer.slice(0, newlineIdx).trim();
            this._stdoutBuffer = this._stdoutBuffer.slice(newlineIdx + 1);
            this._resolvePendingProbe(line === '1');
        });

        const onExit = () => {
            if (this._child === child) {
                this._child = null;
            }
            this._cancelPendingProbe(false);
        };
        child.once('exit', onExit);
        child.once('error', onExit);

        return child;
    }

    _resolvePendingProbe(result) {
        if (this._pendingTimeout !== null) {
            clearTimeout(this._pendingTimeout);
            this._pendingTimeout = null;
        }
        const resolve = this._pendingResolve;
        this._pendingResolve = null;
        if (resolve) {
            resolve(Boolean(result));
        }
    }

    _cancelPendingProbe(fallbackValue) {
        this._resolvePendingProbe(fallbackValue);
    }

    _killWorker() {
        const child = this._child;
        this._child = null;
        this._stdoutBuffer = '';
        if (!child) {
            return;
        }
        try {
            if (child.stdin && !child.stdin.destroyed) {
                child.stdin.end('QUIT\n');
            }
        } catch {
            // Ignore write errors on closing stream.
        }
        try {
            if (!child.killed && child.exitCode === null) {
                child.kill();
            }
        } catch {
            // Ignore kill errors if process already exited.
        }
    }

    _runProbe() {
        if (this._probeFn) {
            return Promise.resolve(this._probeFn());
        }
        return new Promise((resolve) => {
            const child = this._ensureWorker();
            if (!child || !child.stdin || child.stdin.destroyed) {
                resolve(false);
                return;
            }

            this._pendingResolve = resolve;
            this._pendingTimeout = setTimeout(() => {
                this._pendingTimeout = null;
                this._killWorker();
                this._cancelPendingProbe(false);
            }, this._probeTimeoutMs);
            if (typeof this._pendingTimeout?.unref === 'function') {
                this._pendingTimeout.unref();
            }

            try {
                child.stdin.write('CHECK\n');
            } catch {
                this._killWorker();
                this._cancelPendingProbe(false);
            }
        });
    }
}

export default FullscreenWatcher;
