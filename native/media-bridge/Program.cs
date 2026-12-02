using System.IO.MemoryMappedFiles;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace MediaBridge;

internal sealed record SessionSummary(
    string AppId,
    string Status
);

internal sealed record StatePayload(
    string Type,
    bool HasSession,
    string? AppId,
    string? Title,
    string? Artist,
    string? Album,
    string Status,
    double PositionMs,
    double DurationMs,
    long LastUpdatedUnixMs,
    double PlaybackRate,
    string? ArtworkDataUrl,
    bool ArtworkChanged,
    string SelectedSession,
    List<SessionSummary> Sessions
);

internal sealed record BridgeCommand(
    [property: JsonPropertyName("cmd")] string? Cmd,
    [property: JsonPropertyName("positionMs")] double? PositionMs,
    [property: JsonPropertyName("appId")] string? AppId,
    [property: JsonPropertyName("hwnd")] long? Hwnd
);

internal sealed record AimpSnapshot(
    bool HasTrack,
    string Title,
    string Artist,
    string Album,
    string FileName,
    string Status,
    double PositionMs,
    double DurationMs,
    bool HasHwnd
);

internal static class Win32Native
{
    public const uint WM_USER = 0x0400;
    public const uint WM_AIMP_COMMAND = WM_USER + 0x75;
    public const uint WM_AIMP_PROPERTY = WM_USER + 0x77;

    public const int AIMP_RA_CMD_PLAYPAUSE = 14;
    public const int AIMP_RA_CMD_NEXT = 17;
    public const int AIMP_RA_CMD_PREV = 18;

    public const int AIMP_RA_PROPID_PLAYER_POSITION = 0x20;
    public const int AIMP_RA_PROPID_PLAYER_DURATION = 0x30;
    public const int AIMP_RA_PROPID_PLAYER_STATE = 0x40;
    public const int AIMP_RA_PROPVALUE_GET = 0;
    public const int AIMP_RA_PROPVALUE_SET = 1;

    public const ushort VK_MEDIA_NEXT_TRACK = 0xB0;
    public const ushort VK_MEDIA_PREV_TRACK = 0xB1;
    public const ushort VK_MEDIA_PLAY_PAUSE = 0xB3;

    private const uint SMTO_ABORTIFHUNG = 0x0002;
    private const uint INPUT_KEYBOARD = 1;
    private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string? lpClassName, string? lpWindowName);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string? lpszClass, string? lpszWindow);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr SendMessageTimeout(
        IntPtr hWnd,
        uint Msg,
        IntPtr wParam,
        IntPtr lParam,
        uint fuFlags,
        uint uTimeout,
        out IntPtr lpdwResult);

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public INPUTUNION u;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct INPUTUNION
    {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

    public static bool TrySendMessage(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam, out long result)
    {
        if (hwnd == IntPtr.Zero)
        {
            result = 0;
            return false;
        }
        var ok = SendMessageTimeout(hwnd, msg, wParam, lParam, SMTO_ABORTIFHUNG, 250, out IntPtr res);
        result = res.ToInt64();
        return ok != IntPtr.Zero;
    }

    public static bool SendMediaKey(ushort vk)
    {
        var inputs = new INPUT[2];
        inputs[0] = new INPUT
        {
            type = INPUT_KEYBOARD,
            u = new INPUTUNION
            {
                ki = new KEYBDINPUT { wVk = vk, dwFlags = KEYEVENTF_EXTENDEDKEY }
            }
        };
        inputs[1] = new INPUT
        {
            type = INPUT_KEYBOARD,
            u = new INPUTUNION
            {
                ki = new KEYBDINPUT { wVk = vk, dwFlags = KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP }
            }
        };
        return SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<INPUT>()) > 0;
    }

    private const int GWL_STYLE = -16;
    private const int GWL_EXSTYLE = -20;
    private const uint WS_POPUP = 0x80000000;
    private const uint WS_CAPTION_FRAME_MASK = 0x00CF0000;
    private const uint WS_EX_TOOLWINDOW = 0x00000080;
    private const uint WS_EX_CHROME_MASK = 0x00060301;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOZORDER = 0x0004;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_FRAMECHANGED = 0x0020;
    private const uint SWP_ASYNCWINDOWPOS = 0x4000;

    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    private static extern uint SetWindowLong(IntPtr hWnd, int nIndex, uint dwNewLong);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

    public static bool StripOverlayWindowFrame(long hwndValue)
    {
        if (hwndValue == 0) return false;
        IntPtr hwnd = new IntPtr(hwndValue);
        if (!IsWindow(hwnd)) return false;

        uint style = GetWindowLong(hwnd, GWL_STYLE);
        uint nextStyle = (style & ~WS_CAPTION_FRAME_MASK) | WS_POPUP;
        if (nextStyle != style)
        {
            SetWindowLong(hwnd, GWL_STYLE, nextStyle);
        }

        uint exStyle = GetWindowLong(hwnd, GWL_EXSTYLE);
        uint nextExStyle = (exStyle & ~WS_EX_CHROME_MASK) | WS_EX_TOOLWINDOW;
        if (nextExStyle != exStyle)
        {
            SetWindowLong(hwnd, GWL_EXSTYLE, nextExStyle);
        }

        int ncrpDisabled = 1;
        DwmSetWindowAttribute(hwnd, 2, ref ncrpDisabled, sizeof(int));

        int transitionsDisabled = 1;
        DwmSetWindowAttribute(hwnd, 3, ref transitionsDisabled, sizeof(int));

        int cornerDoNotRound = 1;
        DwmSetWindowAttribute(hwnd, 33, ref cornerDoNotRound, sizeof(int));

        int colorNone = unchecked((int)0xFFFFFFFE);
        DwmSetWindowAttribute(hwnd, 34, ref colorNone, sizeof(int));
        DwmSetWindowAttribute(hwnd, 35, ref colorNone, sizeof(int));

        SetWindowPos(
            hwnd,
            IntPtr.Zero,
            0,
            0,
            0,
            0,
            SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS
        );
        return true;
    }
}

internal static class AimpClient
{
    private static readonly string[] CoverNames =
    {
        "cover.jpg", "folder.jpg", "front.jpg", "cover.png", "folder.png", "front.png", "album.jpg", "album.png"
    };

    public static IntPtr FindAimpWindow()
    {
        IntPtr hwnd = Win32Native.FindWindow("AIMP2_RemoteInfo", "AIMP2_RemoteInfo");
        if (hwnd != IntPtr.Zero) return hwnd;
        hwnd = Win32Native.FindWindow("AIMP2_RemoteInfo", null);
        if (hwnd != IntPtr.Zero) return hwnd;
        return Win32Native.FindWindowEx(new IntPtr(-3), IntPtr.Zero, "AIMP2_RemoteInfo", null);
    }

    public static AimpSnapshot? TryReadState()
    {
        try
        {
            using var mmf = MemoryMappedFile.OpenExisting("AIMP2_RemoteInfo", MemoryMappedFileRights.Read);
            using var acc = mmf.CreateViewAccessor(0, 4096, MemoryMappedFileAccess.Read);
            byte[] buf = new byte[4096];
            acc.ReadArray(0, buf, 0, buf.Length);

            int structSize = BitConverter.ToInt32(buf, 0);
            int active = BitConverter.ToInt32(buf, 4);
            if (structSize < 64 || structSize > 512) return null;

            int durationFromMmf = Math.Max(0, BitConverter.ToInt32(buf, 16));
            int albumLen = Math.Max(0, BitConverter.ToInt32(buf, 40));
            int artistLen = Math.Max(0, BitConverter.ToInt32(buf, 44));
            int dateLen = Math.Max(0, BitConverter.ToInt32(buf, 48));
            int fileNameLen = Math.Max(0, BitConverter.ToInt32(buf, 52));
            int genreLen = Math.Max(0, BitConverter.ToInt32(buf, 56));
            int titleLen = Math.Max(0, BitConverter.ToInt32(buf, 60));

            int offset = structSize;
            string ReadSlice(int charLen)
            {
                int byteLen = charLen * 2;
                if (charLen <= 0 || offset + byteLen > buf.Length)
                {
                    offset = Math.Min(buf.Length, offset + Math.Max(0, byteLen));
                    return "";
                }
                string s = Encoding.Unicode.GetString(buf, offset, byteLen).TrimEnd('\0').Trim();
                offset += byteLen;
                return s;
            }

            string album = ReadSlice(albumLen);
            string artist = ReadSlice(artistLen);
            _ = ReadSlice(dateLen);
            string fileName = ReadSlice(fileNameLen);
            _ = ReadSlice(genreLen);
            string title = ReadSlice(titleLen);

            if (active == 0 && string.IsNullOrWhiteSpace(title) && string.IsNullOrWhiteSpace(fileName))
            {
                return null;
            }

            if (string.IsNullOrWhiteSpace(title) && !string.IsNullOrWhiteSpace(fileName))
            {
                string stem = Path.GetFileNameWithoutExtension(fileName);
                int dash = stem.IndexOf(" - ", StringComparison.Ordinal);
                if (dash > 0)
                {
                    if (string.IsNullOrWhiteSpace(artist)) artist = stem[..dash].Trim();
                    title = stem[(dash + 3)..].Trim();
                }
                else
                {
                    title = stem;
                }
            }

            IntPtr hwnd = FindAimpWindow();
            string status = active != 0 ? "Playing" : "Stopped";
            double posMs = 0;
            double durMs = durationFromMmf;

            if (hwnd != IntPtr.Zero)
            {
                if (Win32Native.TrySendMessage(
                    hwnd,
                    Win32Native.WM_AIMP_PROPERTY,
                    (IntPtr)(Win32Native.AIMP_RA_PROPID_PLAYER_STATE | Win32Native.AIMP_RA_PROPVALUE_GET),
                    IntPtr.Zero,
                    out long stateCode))
                {
                    status = stateCode switch
                    {
                        2 => "Playing",
                        1 => "Paused",
                        _ => "Stopped"
                    };
                }

                if (Win32Native.TrySendMessage(
                    hwnd,
                    Win32Native.WM_AIMP_PROPERTY,
                    (IntPtr)(Win32Native.AIMP_RA_PROPID_PLAYER_POSITION | Win32Native.AIMP_RA_PROPVALUE_GET),
                    IntPtr.Zero,
                    out long posVal) && posVal >= 0)
                {
                    posMs = posVal;
                }

                if (Win32Native.TrySendMessage(
                    hwnd,
                    Win32Native.WM_AIMP_PROPERTY,
                    (IntPtr)(Win32Native.AIMP_RA_PROPID_PLAYER_DURATION | Win32Native.AIMP_RA_PROPVALUE_GET),
                    IntPtr.Zero,
                    out long durVal) && durVal > 0)
                {
                    durMs = durVal;
                }
            }

            bool hasTrack = !string.IsNullOrWhiteSpace(title) || active != 0;
            return new AimpSnapshot(
                HasTrack: hasTrack,
                Title: title,
                Artist: artist,
                Album: album,
                FileName: fileName,
                Status: status,
                PositionMs: posMs,
                DurationMs: durMs,
                HasHwnd: hwnd != IntPtr.Zero
            );
        }
        catch
        {
            return null;
        }
    }

    public static string? TryReadLocalCoverDataUrl(string? audioFilePath)
    {
        if (string.IsNullOrWhiteSpace(audioFilePath)) return null;
        try
        {
            string? dir = Path.GetDirectoryName(audioFilePath);
            if (string.IsNullOrWhiteSpace(dir) || !Directory.Exists(dir)) return null;

            foreach (string name in CoverNames)
            {
                string candidate = Path.Combine(dir, name);
                if (!File.Exists(candidate)) continue;
                var info = new FileInfo(candidate);
                if (info.Length <= 0 || info.Length > 4 * 1024 * 1024) continue;
                byte[] bytes = File.ReadAllBytes(candidate);
                string mime = name.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ? "image/png" : "image/jpeg";
                return $"data:{mime};base64,{Convert.ToBase64String(bytes)}";
            }
        }
        catch
        {
            // Ignore IO errors on protected/network paths
        }
        return null;
    }

    public static bool SendCommand(int commandId)
    {
        IntPtr hwnd = FindAimpWindow();
        if (hwnd == IntPtr.Zero) return false;
        return Win32Native.TrySendMessage(hwnd, Win32Native.WM_AIMP_COMMAND, (IntPtr)commandId, IntPtr.Zero, out _);
    }

    public static bool Seek(double positionMs)
    {
        IntPtr hwnd = FindAimpWindow();
        if (hwnd == IntPtr.Zero) return false;
        long ms = Math.Max(0L, (long)Math.Round(positionMs));
        return Win32Native.TrySendMessage(
            hwnd,
            Win32Native.WM_AIMP_PROPERTY,
            (IntPtr)(Win32Native.AIMP_RA_PROPID_PLAYER_POSITION | Win32Native.AIMP_RA_PROPVALUE_SET),
            (IntPtr)ms,
            out _);
    }
}

internal static class Program
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never
    };

    private static readonly SemaphoreSlim EmitLock = new(1, 1);
    private static GlobalSystemMediaTransportControlsSessionManager? _manager;
    private static GlobalSystemMediaTransportControlsSession? _activeSession;

    private static string _selectedSession = "auto";
    private static string _activeSourceKind = "none"; // "gsmtc" | "aimp" | "none"
    private static string? _lastTrackKey;
    private static string? _cachedArtworkDataUrl;
    private static string? _lastStateSignature;

    private static string? _aimpAnchorTrackKey;
    private static string _aimpAnchorStatus = "";
    private static double _aimpAnchorPosMs;
    private static long _aimpAnchorUnixMs;

    private static string? _gsmtcLastTrackKey;
    private static string _gsmtcLastStatus = "";
    private static double _gsmtcLastRawPosMs;
    private static long _gsmtcLastRawUpdatedUnixMs;
    private static long _gsmtcAnchorUnixMs;

    private static async Task Main()
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        Console.InputEncoding = new UTF8Encoding(false);

        try
        {
            _manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
            _manager.CurrentSessionChanged += (_, _) => _ = Task.Run(() => AttachAndEmitAsync(false));
            _manager.SessionsChanged += (_, _) => _ = Task.Run(() => AttachAndEmitAsync(false));
        }
        catch (Exception ex)
        {
            EmitError("GSMTC_INIT_WARN", ex.Message);
        }

        await AttachAndEmitAsync(forceEmit: true);

        using var cts = new CancellationTokenSource();
        _ = Task.Run(async () =>
        {
            while (!cts.Token.IsCancellationRequested)
            {
                int delayMs = _activeSourceKind == "aimp" ? 200 : 500;
                await Task.Delay(delayMs, cts.Token).ConfigureAwait(false);
                await AttachAndEmitAsync(forceEmit: false).ConfigureAwait(false);
            }
        }, cts.Token);

        await ReadCommandsLoopAsync();
        cts.Cancel();
    }

    private static async Task ReadCommandsLoopAsync()
    {
        using var reader = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        string? line;
        while ((line = await reader.ReadLineAsync()) != null)
        {
            line = line.Trim();
            if (line.Length == 0) continue;

            try
            {
                var cmd = JsonSerializer.Deserialize<BridgeCommand>(line, JsonOptions);
                if (cmd?.Cmd is null) continue;

                switch (cmd.Cmd)
                {
                    case "refresh":
                        await AttachAndEmitAsync(forceEmit: true);
                        break;

                    case "selectSession":
                        _selectedSession = string.IsNullOrWhiteSpace(cmd.AppId) ? "auto" : cmd.AppId.Trim();
                        _lastTrackKey = null;
                        _cachedArtworkDataUrl = null;
                        await AttachAndEmitAsync(forceEmit: true);
                        break;

                    case "togglePlayPause":
                        await ExecuteTogglePlayPauseAsync();
                        await Task.Delay(180);
                        await AttachAndEmitAsync(forceEmit: true);
                        break;

                    case "next":
                        await ExecuteNextAsync();
                        await Task.Delay(220);
                        await AttachAndEmitAsync(forceEmit: true);
                        break;

                    case "previous":
                        await ExecutePreviousAsync();
                        await Task.Delay(220);
                        await AttachAndEmitAsync(forceEmit: true);
                        break;

                    case "seek":
                        if (cmd.PositionMs.HasValue)
                        {
                            await ExecuteSeekAsync(cmd.PositionMs.Value);
                            await Task.Delay(120);
                            await AttachAndEmitAsync(forceEmit: true);
                        }
                        break;

                    case "fixOverlayWindow":
                        if (cmd.Hwnd.HasValue)
                        {
                            Win32Native.StripOverlayWindowFrame(cmd.Hwnd.Value);
                        }
                        break;
                }
            }
            catch (Exception ex)
            {
                EmitError("CMD_ERROR", ex.Message);
            }
        }
    }

    private static async Task ExecuteTogglePlayPauseAsync()
    {
        if (_activeSourceKind == "aimp")
        {
            if (AimpClient.SendCommand(Win32Native.AIMP_RA_CMD_PLAYPAUSE)) return;
            Win32Native.SendMediaKey(Win32Native.VK_MEDIA_PLAY_PAUSE);
            return;
        }

        if (_activeSession != null)
        {
            bool ok = false;
            try
            {
                var status = _activeSession.GetPlaybackInfo().PlaybackStatus;
                if (status == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)
                {
                    ok = await _activeSession.TryPauseAsync();
                    if (!ok) ok = await _activeSession.TryTogglePlayPauseAsync();
                }
                else
                {
                    ok = await _activeSession.TryPlayAsync();
                    if (!ok) ok = await _activeSession.TryTogglePlayPauseAsync();
                }
            }
            catch
            {
                ok = false;
            }
            if (ok) return;
        }

        Win32Native.SendMediaKey(Win32Native.VK_MEDIA_PLAY_PAUSE);
    }

    private static async Task ExecuteNextAsync()
    {
        if (_activeSourceKind == "aimp")
        {
            if (AimpClient.SendCommand(Win32Native.AIMP_RA_CMD_NEXT)) return;
            Win32Native.SendMediaKey(Win32Native.VK_MEDIA_NEXT_TRACK);
            return;
        }

        if (_activeSession != null)
        {
            bool ok = false;
            try { ok = await _activeSession.TrySkipNextAsync(); } catch { ok = false; }
            if (ok) return;
        }

        Win32Native.SendMediaKey(Win32Native.VK_MEDIA_NEXT_TRACK);
    }

    private static async Task ExecutePreviousAsync()
    {
        if (_activeSourceKind == "aimp")
        {
            if (AimpClient.SendCommand(Win32Native.AIMP_RA_CMD_PREV)) return;
            Win32Native.SendMediaKey(Win32Native.VK_MEDIA_PREV_TRACK);
            return;
        }

        if (_activeSession != null)
        {
            bool ok = false;
            try { ok = await _activeSession.TrySkipPreviousAsync(); } catch { ok = false; }
            if (ok) return;
        }

        Win32Native.SendMediaKey(Win32Native.VK_MEDIA_PREV_TRACK);
    }

    private static async Task ExecuteSeekAsync(double positionMs)
    {
        if (_activeSourceKind == "aimp")
        {
            AimpClient.Seek(positionMs);
            _aimpAnchorTrackKey = null;
            _aimpAnchorPosMs = Math.Max(0, positionMs);
            _aimpAnchorUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            return;
        }

        if (_activeSession != null)
        {
            try
            {
                long ticks = Math.Max(0L, (long)(positionMs * 10000.0));
                await _activeSession.TryChangePlaybackPositionAsync(ticks);
            }
            catch
            {
                // Ignore unsupported seek
            }
        }
    }

    private static GlobalSystemMediaTransportControlsSession? PickGsmtcSession(
        IReadOnlyList<GlobalSystemMediaTransportControlsSession>? sessions,
        GlobalSystemMediaTransportControlsSession? current)
    {
        if (sessions is null || sessions.Count == 0) return null;

        if (!string.Equals(_selectedSession, "auto", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(_selectedSession, "AIMP.exe", StringComparison.OrdinalIgnoreCase))
        {
            var matched = sessions.FirstOrDefault(s =>
                string.Equals(s.SourceAppUserModelId, _selectedSession, StringComparison.OrdinalIgnoreCase));
            if (matched != null) return matched;
        }

        if (current != null && current.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)
        {
            return current;
        }

        return sessions.FirstOrDefault(s =>
            s.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)
            ?? current
            ?? sessions[0];
    }

    private static void DetachActiveSession()
    {
        if (_activeSession is null) return;
        _activeSession.MediaPropertiesChanged -= OnSessionChanged;
        _activeSession.PlaybackInfoChanged -= OnSessionChanged;
        _activeSession.TimelinePropertiesChanged -= OnSessionChanged;
        _activeSession = null;
    }

    private static void OnSessionChanged(GlobalSystemMediaTransportControlsSession sender, object args)
    {
        _ = Task.Run(() => AttachAndEmitAsync(forceEmit: false));
    }

    private static async Task AttachAndEmitAsync(bool forceEmit)
    {
        await EmitLock.WaitAsync().ConfigureAwait(false);
        try
        {
            var sessions = _manager?.GetSessions();
            var current = _manager?.GetCurrentSession();
            var gsmtcTarget = PickGsmtcSession(sessions, current);
            var aimp = AimpClient.TryReadState();

            var sessionSummaries = new List<SessionSummary>();
            if (sessions != null)
            {
                foreach (var s in sessions)
                {
                    var info = s.GetPlaybackInfo();
                    sessionSummaries.Add(new SessionSummary(
                        s.SourceAppUserModelId ?? "Unknown",
                        info.PlaybackStatus.ToString()
                    ));
                }
            }
            if (aimp is { HasTrack: true })
            {
                sessionSummaries.Add(new SessionSummary("AIMP.exe", aimp.Status));
            }

            // Decide whether GSMTC or AIMP owns the active spotlight
            bool useAimp = false;
            if (string.Equals(_selectedSession, "AIMP.exe", StringComparison.OrdinalIgnoreCase))
            {
                useAimp = aimp is { HasTrack: true };
            }
            else if (string.Equals(_selectedSession, "auto", StringComparison.OrdinalIgnoreCase))
            {
                bool gsmtcPlaying = gsmtcTarget != null &&
                    gsmtcTarget.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
                bool aimpPlaying = aimp is { HasTrack: true, Status: "Playing" };

                if (!gsmtcPlaying && aimpPlaying)
                    useAimp = true;
                else if (gsmtcTarget is null && aimp is { HasTrack: true })
                    useAimp = true;
            }

            if (useAimp && aimp != null)
            {
                DetachActiveSession();
                _gsmtcLastTrackKey = null;
                _gsmtcLastStatus = "";
                _activeSourceKind = "aimp";
                EmitAimpState(aimp, sessionSummaries, forceEmit);
                return;
            }

            if (!ReferenceEquals(gsmtcTarget, _activeSession))
            {
                DetachActiveSession();
                _activeSession = gsmtcTarget;
                if (_activeSession != null)
                {
                    _activeSession.MediaPropertiesChanged += OnSessionChanged;
                    _activeSession.PlaybackInfoChanged += OnSessionChanged;
                    _activeSession.TimelinePropertiesChanged += OnSessionChanged;
                }
            }

            if (_activeSession is null)
            {
                _activeSourceKind = "none";
                _lastTrackKey = null;
                _cachedArtworkDataUrl = null;
                _gsmtcLastTrackKey = null;
                _gsmtcLastStatus = "";
                var emptyPayload = new StatePayload(
                    Type: "state",
                    HasSession: false,
                    AppId: null,
                    Title: null,
                    Artist: null,
                    Album: null,
                    Status: "Closed",
                    PositionMs: 0,
                    DurationMs: 0,
                    LastUpdatedUnixMs: 0,
                    PlaybackRate: 1.0,
                    ArtworkDataUrl: null,
                    ArtworkChanged: false,
                    SelectedSession: _selectedSession,
                    Sessions: sessionSummaries
                );

                var emptySig = $"none|{string.Join(",", sessionSummaries.Select(x => $"{x.AppId}:{x.Status}"))}";
                if (forceEmit || emptySig != _lastStateSignature)
                {
                    _lastStateSignature = emptySig;
                    WriteJsonLine(emptyPayload);
                }
                return;
            }

            _activeSourceKind = "gsmtc";
            var props = await _activeSession.TryGetMediaPropertiesAsync();
            var pb = _activeSession.GetPlaybackInfo();
            var tl = _activeSession.GetTimelineProperties();

            string title = props?.Title?.Trim() ?? "";
            string artist = props?.Artist?.Trim() ?? "";
            string album = props?.AlbumTitle?.Trim() ?? "";
            string appId = _activeSession.SourceAppUserModelId ?? "";
            string status = pb.PlaybackStatus.ToString();
            string trackKey = $"{appId}|{title}|{artist}|{album}";

            double startOffsetMs = Math.Max(0, tl.StartTime.TotalMilliseconds);
            double positionMs = Math.Max(0, tl.Position.TotalMilliseconds - startOffsetMs);
            double durationMs = Math.Max(0, tl.EndTime.TotalMilliseconds - startOffsetMs);
            double rawRate = pb.PlaybackRate ?? 1.0;
            double playbackRate = (rawRate >= 0.25 && rawRate <= 4.0) ? rawRate : 1.0;

            long nowUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            long rawUpdatedUnixMs = tl.LastUpdatedTime > DateTimeOffset.UnixEpoch
                ? tl.LastUpdatedTime.ToUnixTimeMilliseconds()
                : nowUnixMs;

            long lastUpdatedUnixMs;
            if (status != "Playing")
            {
                lastUpdatedUnixMs = nowUnixMs;
            }
            else if (trackKey != _gsmtcLastTrackKey)
            {
                if (rawUpdatedUnixMs > nowUnixMs + 200 || (positionMs < 1500 && nowUnixMs - rawUpdatedUnixMs > 2000))
                {
                    lastUpdatedUnixMs = nowUnixMs;
                }
                else
                {
                    lastUpdatedUnixMs = rawUpdatedUnixMs;
                }
            }
            else if (_gsmtcLastStatus != "Playing" && rawUpdatedUnixMs == _gsmtcLastRawUpdatedUnixMs)
            {
                // Resumed from Pause/Stop while GSMTC kept pre-pause LastUpdatedTime
                lastUpdatedUnixMs = nowUnixMs;
            }
            else if (rawUpdatedUnixMs == _gsmtcLastRawUpdatedUnixMs && Math.Abs(positionMs - _gsmtcLastRawPosMs) < 1)
            {
                lastUpdatedUnixMs = _gsmtcAnchorUnixMs > 0 ? _gsmtcAnchorUnixMs : nowUnixMs;
            }
            else
            {
                if (rawUpdatedUnixMs > nowUnixMs + 200 ||
                    (durationMs > 0 && positionMs + Math.Max(0, nowUnixMs - rawUpdatedUnixMs) * playbackRate > durationMs + 5000))
                {
                    lastUpdatedUnixMs = nowUnixMs;
                }
                else
                {
                    lastUpdatedUnixMs = rawUpdatedUnixMs;
                }
            }

            _gsmtcLastTrackKey = trackKey;
            _gsmtcLastStatus = status;
            _gsmtcLastRawPosMs = positionMs;
            _gsmtcLastRawUpdatedUnixMs = rawUpdatedUnixMs;
            _gsmtcAnchorUnixMs = lastUpdatedUnixMs;

            bool artworkChanged = false;
            if (trackKey != _lastTrackKey)
            {
                _lastTrackKey = trackKey;
                _cachedArtworkDataUrl = await ReadThumbnailDataUrlAsync(props?.Thumbnail).ConfigureAwait(false);
                artworkChanged = true;
            }
            else if (_cachedArtworkDataUrl is null && props?.Thumbnail != null)
            {
                var retryArt = await ReadThumbnailDataUrlAsync(props.Thumbnail).ConfigureAwait(false);
                if (retryArt != null)
                {
                    _cachedArtworkDataUrl = retryArt;
                    artworkChanged = true;
                }
            }

            string sessionsSig = string.Join(",", sessionSummaries.Select(x => $"{x.AppId}:{x.Status}"));
            string sig = $"{trackKey}|{status}|{Math.Round(positionMs, 1)}|{Math.Round(durationMs, 1)}|{lastUpdatedUnixMs}|{playbackRate}|{_selectedSession}|{sessionsSig}|{artworkChanged}";

            if (!forceEmit && sig == _lastStateSignature)
            {
                return;
            }
            _lastStateSignature = sig;

            var payload = new StatePayload(
                Type: "state",
                HasSession: true,
                AppId: appId,
                Title: title,
                Artist: artist,
                Album: album,
                Status: status,
                PositionMs: positionMs,
                DurationMs: durationMs,
                LastUpdatedUnixMs: lastUpdatedUnixMs,
                PlaybackRate: playbackRate,
                ArtworkDataUrl: (artworkChanged || forceEmit) ? _cachedArtworkDataUrl : null,
                ArtworkChanged: artworkChanged || forceEmit,
                SelectedSession: _selectedSession,
                Sessions: sessionSummaries
            );

            WriteJsonLine(payload);
        }
        catch (Exception ex)
        {
            EmitError("READ_STATE_ERROR", ex.Message);
        }
        finally
        {
            EmitLock.Release();
        }
    }

    private static void EmitAimpState(AimpSnapshot aimp, List<SessionSummary> sessionSummaries, bool forceEmit)
    {
        long nowUnixMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        string trackKey = $"AIMP.exe|{aimp.Title}|{aimp.Artist}|{aimp.Album}|{aimp.FileName}";

        bool artworkChanged = false;
        if (trackKey != _lastTrackKey)
        {
            _lastTrackKey = trackKey;
            _cachedArtworkDataUrl = AimpClient.TryReadLocalCoverDataUrl(aimp.FileName);
            artworkChanged = true;
        }

        if (trackKey != _aimpAnchorTrackKey || aimp.Status != _aimpAnchorStatus)
        {
            _aimpAnchorTrackKey = trackKey;
            _aimpAnchorStatus = aimp.Status;
            _aimpAnchorPosMs = aimp.PositionMs;
            _aimpAnchorUnixMs = nowUnixMs;
        }
        else if (aimp.Status == "Playing" && aimp.HasHwnd)
        {
            double expectedPos = _aimpAnchorPosMs + Math.Max(0, nowUnixMs - _aimpAnchorUnixMs);
            if (Math.Abs(aimp.PositionMs - expectedPos) > 120)
            {
                _aimpAnchorPosMs = aimp.PositionMs;
                _aimpAnchorUnixMs = nowUnixMs;
            }
        }
        else if (aimp.HasHwnd)
        {
            _aimpAnchorPosMs = aimp.PositionMs;
            _aimpAnchorUnixMs = nowUnixMs;
        }

        string sessionsSig = string.Join(",", sessionSummaries.Select(x => $"{x.AppId}:{x.Status}"));
        string sig = $"{trackKey}|{aimp.Status}|{Math.Round(_aimpAnchorPosMs, 0)}|{Math.Round(aimp.DurationMs, 0)}|{_aimpAnchorUnixMs}|{_selectedSession}|{sessionsSig}|{artworkChanged}";

        if (!forceEmit && sig == _lastStateSignature)
        {
            return;
        }
        _lastStateSignature = sig;

        var payload = new StatePayload(
            Type: "state",
            HasSession: true,
            AppId: "AIMP.exe",
            Title: aimp.Title,
            Artist: aimp.Artist,
            Album: aimp.Album,
            Status: aimp.Status,
            PositionMs: _aimpAnchorPosMs,
            DurationMs: aimp.DurationMs,
            LastUpdatedUnixMs: _aimpAnchorUnixMs,
            PlaybackRate: 1.0,
            ArtworkDataUrl: (artworkChanged || forceEmit) ? _cachedArtworkDataUrl : null,
            ArtworkChanged: artworkChanged || forceEmit,
            SelectedSession: _selectedSession,
            Sessions: sessionSummaries
        );

        WriteJsonLine(payload);
    }

    private static async Task<string?> ReadThumbnailDataUrlAsync(IRandomAccessStreamReference? thumbRef)
    {
        if (thumbRef is null) return null;
        try
        {
            using var winrtStream = await thumbRef.OpenReadAsync();
            if (winrtStream is null || winrtStream.Size == 0) return null;
            string contentType = string.IsNullOrWhiteSpace(winrtStream.ContentType)
                ? "image/png"
                : winrtStream.ContentType;

            using var netStream = winrtStream.AsStreamForRead();
            using var ms = new MemoryStream();
            await netStream.CopyToAsync(ms).ConfigureAwait(false);
            byte[] bytes = ms.ToArray();
            if (bytes.Length == 0) return null;

            return $"data:{contentType};base64,{Convert.ToBase64String(bytes)}";
        }
        catch
        {
            return null;
        }
    }

    private static void WriteJsonLine<T>(T value)
    {
        Console.WriteLine(JsonSerializer.Serialize(value, JsonOptions));
        Console.Out.Flush();
    }

    private static void EmitError(string code, string message)
    {
        WriteJsonLine(new { type = "error", code, message });
    }
}
