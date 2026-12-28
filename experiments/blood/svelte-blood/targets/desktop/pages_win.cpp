#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif
#ifndef WINVER
#define WINVER 0x0A00
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <objbase.h>
#include <shellapi.h>
#include <shlobj.h>
#include <commctrl.h>
#include <WebView2.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cwchar>
#include <deque>
#include <functional>
#include <map>
#include <string>
#include <utility>
#include <vector>
#include "pages_win_json.h"

extern "C" uint64_t feega_ui_host = 0;
extern "C" void feega_attach(uint64_t host) { feega_ui_host = host; }
extern "C" void feega_cursor(uint32_t) {}
extern "C" uint32_t feega_ui_family(uint8_t *out, size_t cap) {
    static const char family[] = "Segoe UI";
    if (sizeof(family) - 1 > cap) { return 0; }
    memcpy(out, family, sizeof(family) - 1);
    return sizeof(family) - 1;
}
extern "C" uint64_t ui_win_post_wake(uint64_t host);
extern "C" {
void feega_begin(void);
void feega_end(void);
void feega_hole(float x, float y, float w, float h);
void feega_mode(uint32_t m);
void feega_ask(const uint8_t *text, size_t n);
uint32_t feega_input(uint8_t *out, size_t cap);
void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible);
}

namespace {

const int kSlots = 4;
const int kPlaySlot = 300;
const double kWidths[kSlots] = {1440.0, 390.0, 768.0, 1920.0};
const UINT kHoverTimeoutMs = 1500u;
const double kReadyWaitSeconds = 5.0;
const double kStopWaitSeconds = 4.0;
const DWORD kPollMs = 50u;
const UINT kWmAppWake = WM_APP + 1u;

enum class WebRole { Slot, Play, Bridge };

struct RectD {
    double x = 0.0, y = 0.0, w = 0.0, h = 0.0;
};

struct Placed {
    double x = 0.0, y = 0.0, w = 0.0, h = 0.0;
    double cx = 0.0, cy = 0.0, cw = 0.0, ch = 0.0;
    bool visible = false;
};

struct Clip {
    HWND container = nullptr;
    HWND frame = nullptr;
    ICoreWebView2Controller *controller = nullptr;
    ICoreWebView2 *web = nullptr;
    bool webReady = false;
    bool scriptPending = false;
    std::string pendingUrl;
    RECT lastClip{};
    bool hasClip = false;
    RECT lastFrame{};
    bool hasFrame = false;
    RECT lastBounds{};
    bool hasBounds = false;
    double lastScale = -1.0;
    double cssHeight = 0.0;
    double clipOriginX = 0.0;
    double clipOriginY = 0.0;
    bool lastVisible = false;
    bool hasVisible = false;
    std::string regionKey;
};

struct PlayState {
    HWND clip = nullptr;
    HWND close = nullptr;
    ICoreWebView2Controller *controller = nullptr;
    ICoreWebView2 *web = nullptr;
    bool webReady = false;
    Placed placed;
    bool seen = false;
    bool visible = false;
    bool shown = false;
    bool full = false;
    bool sessionLoaded = false;
    std::string pendingUrl;
    double originX = 0.0;
    double originY = 0.0;
    RECT lastClip{};
    bool hasClip = false;
    RECT lastBounds{};
    bool hasBounds = false;
    double lastScale = -1.0;
    bool closeShown = false;
    std::string regionKey;
};

struct BridgeState {
    HWND container = nullptr;
    ICoreWebView2Controller *controller = nullptr;
    ICoreWebView2 *web = nullptr;
    bool ready = false;
    bool loading = false;
    bool want = false;
    bool scriptPending = false;
    std::string pendingUrl;
    bool created = false;
};

struct ChildProc {
    HANDLE process = nullptr;
    HANDLE job = nullptr;
    HANDLE stdinWrite = nullptr;
    bool graceful = false;
};

struct TimerEntry {
    std::function<void()> fn;
};

HRESULT (STDAPICALLTYPE *g_createEnv)(PCWSTR, PCWSTR, void *, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler *) = nullptr;
HMODULE g_loader = nullptr;
ICoreWebView2Environment *g_env = nullptr;
bool g_envRequested = false;
bool g_envReady = false;
bool g_envFailed = false;
Clip g_clips[kSlots];
Placed g_placed[kSlots];
PlayState g_play;
BridgeState g_bridge;
HWND g_host = nullptr;
HWND g_mark = nullptr;
HWND g_timerWindow = nullptr;
HHOOK g_msgHook = nullptr;
HBRUSH g_whiteBrush = nullptr;
HBRUSH g_markBrush = nullptr;
HBRUSH g_closeBrush = nullptr;
HFONT g_closeFont = nullptr;
std::vector<RectD> g_holes;
uint32_t g_seen = 0;
int g_viewMode = 3;
bool g_listening = false;
bool g_runtimeStarted = false;
bool g_runtimeReady = false;
bool g_atexitDone = false;
bool g_hooksInstalled = false;
bool g_inHook = false;
bool g_gestureEnabled = false;
double g_gesturePrev = 0.0;
std::deque<std::string> g_inbox;
std::string g_pageUrl;
std::string g_engineRoute = "/";
std::string g_bridgeUrl;
std::string g_asked;
std::wstring g_cliPath;
std::wstring g_servePath;
std::wstring g_distDir;
int g_enginePort = 0;
int g_bridgePort = 0;
ChildProc g_engineProc;
ChildProc g_serveProc;
std::map<UINT, TimerEntry> g_timers;
UINT g_nextTimer = 1u;
bool g_hoverShown = false;
bool g_hoverBusy = false;
int g_hoverSlot = -1;
double g_hoverX = 0.0, g_hoverY = 0.0, g_hoverW = 0.0, g_hoverH = 0.0;
int g_hoverWantSlot = -1;
double g_hoverWantX = 0.0, g_hoverWantY = 0.0;
int g_hoverSeq = 0;
int g_hoverReq = 0;
std::string g_hoverLastSent;
bool g_markShown = false;
bool g_hoverTickPending = false;
bool g_wsaStarted = false;
bool g_cleanupDone = false;
bool g_hostSubclassed = false;

HWND rootedHost();
HWND root();
double dpiScale();
POINT clientOrigin();
HWND createOverlay(DWORD exStyle, const wchar_t *className, bool activate);
void refreshOverlays();
bool isOurWindow(HWND window);
void say(const std::string &text);
void loadPlaySession();
void onEnvironmentReady(HRESULT hr, ICoreWebView2Environment *env);
void onControllerCreated(WebRole role, int slot, HRESULT hr, ICoreWebView2Controller *controller);
void onWebMessage(WebRole role, int slot, ICoreWebView2 *sender, ICoreWebView2WebMessageReceivedEventArgs *args);
void onNavigationDone(WebRole role, int slot, ICoreWebView2 *sender);
void onNewWindow(WebRole role, int slot, ICoreWebView2 *sender, ICoreWebView2NewWindowRequestedEventArgs *args);
void onScriptAdded(WebRole role, int slot, HRESULT hr);
void setPlayFull(bool on);
void applyPlayGeometry();
void updateMark();
void clearHoverNative(bool notify);
void parseHoverResult(int slot, int seq, bool hasJson, const std::string &json);
void pumpHover();
void wakeHost();
void openBridge();
void ensureSlot(int slot);
void ensurePlayWeb();
void ensureTimerWindow();
void onTimer(UINT id);
void ensureClasses();
void onHoverTick();
void scheduleHoverTick();

std::wstring toWide(const std::string &text) {
    if (text.empty()) { return std::wstring(); }
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text.data(), static_cast<int>(text.size()), nullptr, 0);
    if (n <= 0) {
        n = MultiByteToWideChar(CP_UTF8, 0, text.data(), static_cast<int>(text.size()), nullptr, 0);
    }
    if (n <= 0) { return std::wstring(); }
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, text.data(), static_cast<int>(text.size()), out.data(), n);
    return out;
}

std::string toUtf8(const wchar_t *text, int len = -1) {
    if (!text) { return std::string(); }
    int n = WideCharToMultiByte(CP_UTF8, 0, text, len, nullptr, 0, nullptr, nullptr);
    if (n <= 0) { return std::string(); }
    std::string out(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, text, len, out.data(), n, nullptr, nullptr);
    return out;
}

void logLine(const std::string &text) {
    HANDLE err = GetStdHandle(STD_ERROR_HANDLE);
    DWORD written = 0;
    if (err && err != INVALID_HANDLE_VALUE) {
        WriteFile(err, text.data(), static_cast<DWORD>(text.size()), &written, nullptr);
    }
    std::wstring wide = toWide(text);
    if (!wide.empty()) { OutputDebugStringW(wide.c_str()); }
}

void logLine(const char *text) {
    if (text) { logLine(std::string(text)); }
}
template <typename I>
class HandlerBase : public I {
public:
    ULONG STDMETHODCALLTYPE AddRef() override { return static_cast<ULONG>(InterlockedIncrement(&refs_)); }
    ULONG STDMETHODCALLTYPE Release() override {
        ULONG n = static_cast<ULONG>(InterlockedDecrement(&refs_));
        if (n == 0u) { delete this; }
        return n;
    }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void **out) override {
        if (!out) { return E_POINTER; }
        if (riid == __uuidof(IUnknown) || riid == __uuidof(I)) {
            *out = static_cast<I *>(this);
            AddRef();
            return S_OK;
        }
        *out = nullptr;
        return E_NOINTERFACE;
    }
protected:
    virtual ~HandlerBase() = default;
private:
    LONG refs_ = 1;
};

class EnvHandler final : public HandlerBase<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler> {
public:
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT hr, ICoreWebView2Environment *env) override {
        onEnvironmentReady(hr, env);
        return S_OK;
    }
};

class ControllerHandler final : public HandlerBase<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler> {
public:
    ControllerHandler(WebRole role, int slot) : role_(role), slot_(slot) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT hr, ICoreWebView2Controller *controller) override {
        onControllerCreated(role_, slot_, hr, controller);
        return S_OK;
    }
private:
    WebRole role_;
    int slot_;
};

class MessageHandler final : public HandlerBase<ICoreWebView2WebMessageReceivedEventHandler> {
public:
    MessageHandler(WebRole role, int slot) : role_(role), slot_(slot) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2 *sender, ICoreWebView2WebMessageReceivedEventArgs *args) override {
        onWebMessage(role_, slot_, sender, args);
        return S_OK;
    }
private:
    WebRole role_;
    int slot_;
};

class NavigationHandler final : public HandlerBase<ICoreWebView2NavigationCompletedEventHandler> {
public:
    NavigationHandler(WebRole role, int slot) : role_(role), slot_(slot) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2 *sender, ICoreWebView2NavigationCompletedEventArgs *args) override {
        (void)args;
        onNavigationDone(role_, slot_, sender);
        return S_OK;
    }
private:
    WebRole role_;
    int slot_;
};

class NewWindowHandler final : public HandlerBase<ICoreWebView2NewWindowRequestedEventHandler> {
public:
    NewWindowHandler(WebRole role, int slot) : role_(role), slot_(slot) {}
    HRESULT STDMETHODCALLTYPE Invoke(ICoreWebView2 *sender, ICoreWebView2NewWindowRequestedEventArgs *args) override {
        onNewWindow(role_, slot_, sender, args);
        return S_OK;
    }
private:
    WebRole role_;
    int slot_;
};

class ScriptAddedHandler final : public HandlerBase<ICoreWebView2AddScriptToExecuteOnDocumentCreatedCompletedHandler> {
public:
    ScriptAddedHandler(WebRole role, int slot) : role_(role), slot_(slot) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT hr, LPCWSTR id) override {
        (void)id;
        onScriptAdded(role_, slot_, hr);
        return S_OK;
    }
private:
    WebRole role_;
    int slot_;
};

class ScriptDoneHandler final : public HandlerBase<ICoreWebView2ExecuteScriptCompletedHandler> {
public:
    explicit ScriptDoneHandler(std::function<void(bool, const std::string &)> done) : done_(std::move(done)) {}
    HRESULT STDMETHODCALLTYPE Invoke(HRESULT hr, LPCWSTR json) override {
        if (done_) {
            std::string text = json ? toUtf8(json) : std::string();
            done_(SUCCEEDED(hr), text);
        }
        return S_OK;
    }
private:
    std::function<void(bool, const std::string &)> done_;
};

std::wstring joinPath(const std::wstring &base, const std::wstring &rel) {
    if (rel.empty()) { return base; }
    std::wstring r = rel;
    for (auto &ch : r) {
        if (ch == L'/') { ch = L'\\'; }
    }
    if (base.empty()) { return r; }
    wchar_t last = base.back();
    if (last == L'\\' || last == L'/') { return base + r; }
    return base + L"\\" + r;
}

std::wstring parentPath(const std::wstring &path) {
    std::wstring dir = path;
    while (dir.size() > 1 && (dir.back() == L'\\' || dir.back() == L'/')) { dir.pop_back(); }
    size_t pos = dir.find_last_of(L"\\/");
    if (pos == std::wstring::npos) { return std::wstring(); }
    if (pos == 2 && dir.size() > 2 && dir[1] == L':') { return dir.substr(0, 3); }
    if (pos == 0) { return L"\\"; }
    return dir.substr(0, pos);
}

bool fileExists(const std::wstring &path) {
    DWORD attr = GetFileAttributesW(path.c_str());
    return attr != INVALID_FILE_ATTRIBUTES && !(attr & FILE_ATTRIBUTE_DIRECTORY);
}

bool dirExists(const std::wstring &path) {
    DWORD attr = GetFileAttributesW(path.c_str());
    return attr != INVALID_FILE_ATTRIBUTES && (attr & FILE_ATTRIBUTE_DIRECTORY);
}

std::wstring fullPath(const std::wstring &path) {
    wchar_t buffer[MAX_PATH * 4];
    DWORD n = GetFullPathNameW(path.c_str(), static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0])), buffer, nullptr);
    if (n == 0 || n >= sizeof(buffer) / sizeof(buffer[0])) { return path; }
    return std::wstring(buffer, n);
}

std::wstring exeDir() {
    wchar_t buffer[MAX_PATH * 4];
    DWORD n = GetModuleFileNameW(nullptr, buffer, static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0])));
    if (n == 0) { return std::wstring(); }
    return parentPath(std::wstring(buffer, n));
}

std::wstring currentDir() {
    wchar_t buffer[MAX_PATH * 4];
    DWORD n = GetCurrentDirectoryW(static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0])), buffer);
    if (n == 0) { return std::wstring(); }
    return std::wstring(buffer, n);
}

std::vector<std::wstring> searchRoots() {
    std::vector<std::wstring> roots;
    std::wstring cwd = currentDir();
    if (!cwd.empty()) { roots.push_back(cwd); }
    std::wstring exe = exeDir();
    if (!exe.empty()) {
        roots.push_back(exe);
        roots.push_back(joinPath(exe, L"resources"));
    }
    return roots;
}

std::wstring findFile(const std::vector<std::wstring> &roots, const std::vector<std::wstring> &relatives) {
    for (const auto &root : roots) {
        std::wstring dir = root;
        for (int depth = 0; depth < 12 && dir.size() > 3; depth++) {
            for (const auto &rel : relatives) {
                std::wstring path = joinPath(dir, rel);
                if (fileExists(path)) { return fullPath(path); }
            }
            std::wstring parent = parentPath(dir);
            if (parent.empty() || parent == dir) { break; }
            dir = parent;
        }
    }
    return std::wstring();
}

std::wstring findDist(const std::vector<std::wstring> &roots, const std::vector<std::wstring> &relatives) {
    for (const auto &root : roots) {
        std::wstring dir = root;
        for (int depth = 0; depth < 12 && dir.size() > 3; depth++) {
            for (const auto &rel : relatives) {
                std::wstring path = joinPath(dir, rel);
                if (fileExists(joinPath(path, L"index.html"))) { return fullPath(path); }
            }
            std::wstring parent = parentPath(dir);
            if (parent.empty() || parent == dir) { break; }
            dir = parent;
        }
    }
    return std::wstring();
}

std::wstring userDataFolder() {
    wchar_t buffer[MAX_PATH * 4];
    DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", buffer, static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0])));
    std::wstring base;
    if (n > 0 && n < sizeof(buffer) / sizeof(buffer[0])) {
        base.assign(buffer, n);
    } else {
        wchar_t temp[MAX_PATH * 4];
        DWORD tn = GetTempPathW(static_cast<DWORD>(sizeof(temp) / sizeof(temp[0])), temp);
        if (tn > 0) { base.assign(temp, tn); }
    }
    if (base.empty()) { base = L"."; }
    std::wstring dir = joinPath(joinPath(base, L"BloodExperiment"), L"WebView2");
    SHCreateDirectoryExW(nullptr, dir.c_str(), nullptr);
    return dir;
}
double dpiScaleFor(HWND window) {
    if (window) {
        HMODULE user = GetModuleHandleW(L"user32.dll");
        typedef UINT (WINAPI *DpiFn)(HWND);
        DpiFn fn = user ? reinterpret_cast<DpiFn>(reinterpret_cast<void *>(GetProcAddress(user, "GetDpiForWindow"))) : nullptr;
        if (fn) {
            UINT dpi = fn(window);
            if (dpi != 0u) { return static_cast<double>(dpi) / 96.0; }
        }
        HDC dc = GetDC(window);
        if (dc) {
            int dpi = GetDeviceCaps(dc, LOGPIXELSX);
            ReleaseDC(window, dc);
            if (dpi > 0) { return static_cast<double>(dpi) / 96.0; }
        }
    }
    return 1.0;
}

BOOL CALLBACK findHostProc(HWND hwnd, LPARAM param) {
    HWND *out = reinterpret_cast<HWND *>(param);
    DWORD pid = 0;
    GetWindowThreadProcessId(hwnd, &pid);
    if (pid != GetCurrentProcessId()) { return TRUE; }
    if (GetParent(hwnd) != nullptr) { return TRUE; }
    wchar_t cls[128];
    if (GetClassNameW(hwnd, cls, 128) <= 0) { return TRUE; }
    if (wcscmp(cls, L"BloodUiWindowClass") == 0) {
        *out = hwnd;
        return FALSE;
    }
    return TRUE;
}

HWND rootedHost() {
    if (g_host && IsWindow(g_host)) { return g_host; }
    g_host = nullptr;
    EnumWindows(findHostProc, reinterpret_cast<LPARAM>(&g_host));
    return g_host;
}

HWND root() { return rootedHost(); }

double dpiScale() { return dpiScaleFor(rootedHost()); }

POINT clientOrigin() {
    POINT origin{0, 0};
    HWND host = root();
    if (host) { ClientToScreen(host, &origin); }
    return origin;
}

HWND createOverlay(DWORD exStyle, const wchar_t *className, bool activate) {
    HWND host = root();
    if (!host) { return nullptr; }
    ensureClasses();
    DWORD style = exStyle | WS_EX_TOOLWINDOW;
    if (!activate) { style |= WS_EX_NOACTIVATE; }
    return CreateWindowExW(style, className, L"", WS_POPUP | WS_CLIPCHILDREN | WS_CLIPSIBLINGS, 0, 0, 1, 1, host, nullptr, GetModuleHandleW(nullptr), nullptr);
}

void wakeHost() {
    if (feega_ui_host != 0u) {
        ui_win_post_wake(feega_ui_host);
        return;
    }
    HWND host = root();
    if (host) { PostMessageW(host, kWmAppWake, 0u, 0); }
}

bool ensureWsa() {
    if (g_wsaStarted) { return true; }
    WSADATA data{};
    if (WSAStartup(MAKEWORD(2, 2), &data) != 0) { return false; }
    g_wsaStarted = true;
    return true;
}

int listenPort(SOCKET *keepFd) {
    if (!ensureWsa()) { return 0; }
    SOCKET fd = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (fd == INVALID_SOCKET) { return 0; }
    int yes = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char *>(&yes), sizeof(yes));
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = 0;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(fd, reinterpret_cast<sockaddr *>(&addr), sizeof(addr)) != 0 || listen(fd, 1) != 0) {
        closesocket(fd);
        return 0;
    }
    int len = sizeof(addr);
    if (getsockname(fd, reinterpret_cast<sockaddr *>(&addr), &len) != 0) {
        closesocket(fd);
        return 0;
    }
    if (keepFd) { *keepFd = fd; }
    else { closesocket(fd); }
    return ntohs(addr.sin_port);
}

bool portOpen(int port) {
    if (!ensureWsa()) { return false; }
    SOCKET fd = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (fd == INVALID_SOCKET) { return false; }
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(static_cast<unsigned short>(port));
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    int rc = connect(fd, reinterpret_cast<sockaddr *>(&addr), sizeof(addr));
    closesocket(fd);
    return rc == 0;
}

bool waitPort(int port, double timeout, ChildProc *proc) {
    ULONGLONG deadline = GetTickCount64() + static_cast<ULONGLONG>(timeout * 1000.0);
    while (GetTickCount64() < deadline) {
        if (portOpen(port)) { return true; }
        if (proc && proc->process) {
            DWORD wait = WaitForSingleObject(proc->process, 0);
            if (wait == WAIT_OBJECT_0) { return false; }
        }
        Sleep(kPollMs);
    }
    return false;
}

std::wstring resolveUrl(const std::string &route) {
    if (g_pageUrl.empty()) { return std::wstring(); }
    std::string r = route.empty() ? "/" : route;
    if (r.rfind("http://", 0) == 0 || r.rfind("https://", 0) == 0) { return toWide(r); }
    size_t scheme = g_pageUrl.find("://");
    if (scheme == std::string::npos) { return toWide(g_pageUrl); }
    size_t slash = g_pageUrl.find('/', scheme + 3);
    std::string origin = slash == std::string::npos ? g_pageUrl : g_pageUrl.substr(0, slash);
    if (r.size() >= 2 && r[0] == '/' && r[1] == '/') {
        return toWide(g_pageUrl.substr(0, scheme + 1) + r);
    }
    if (r[0] == '/') { return toWide(origin + r); }
    if (r[0] == '?') {
        std::string base = slash == std::string::npos ? g_pageUrl + "/" : g_pageUrl;
        size_t q = base.find('?');
        if (q != std::string::npos) { base = base.substr(0, q); }
        return toWide(base + r);
    }
    if (r[0] == '#') {
        std::string base = g_pageUrl;
        size_t h = base.find('#');
        if (h != std::string::npos) { base = base.substr(0, h); }
        return toWide(base + r);
    }
    std::string base = slash == std::string::npos ? origin + "/" : g_pageUrl.substr(0, g_pageUrl.find_last_of('/') + 1);
    return toWide(base + r);
}

std::string trimText(const std::string &text) {
    size_t a = 0, b = text.size();
    while (a < b && (text[a] == ' ' || text[a] == '\t' || text[a] == '\r' || text[a] == '\n')) { a++; }
    while (b > a && (text[b - 1] == ' ' || text[b - 1] == '\t' || text[b - 1] == '\r' || text[b - 1] == '\n')) { b--; }
    return text.substr(a, b - a);
}

std::vector<std::string> splitText(const std::string &text, char sep) {
    std::vector<std::string> parts;
    size_t start = 0;
    while (true) {
        size_t pos = text.find(sep, start);
        if (pos == std::string::npos) {
            parts.push_back(text.substr(start));
            break;
        }
        parts.push_back(text.substr(start, pos - start));
        start = pos + 1;
    }
    return parts;
}

std::string currentSource(ICoreWebView2 *web) {
    if (!web) { return std::string(); }
    LPWSTR source = nullptr;
    if (FAILED(web->get_Source(&source)) || !source) { return std::string(); }
    std::string out = toUtf8(source);
    CoTaskMemFree(source);
    return out;
}

void evalJs(ICoreWebView2 *web, const std::string &js, std::function<void(bool, const std::string &)> done = nullptr) {
    if (!web) { return; }
    std::wstring wide = toWide(js);
    ScriptDoneHandler *handler = new ScriptDoneHandler(std::move(done));
    HRESULT hr = web->ExecuteScript(wide.c_str(), handler);
    handler->Release();
    if (FAILED(hr)) { logLine("blood: evaluate script failed\n"); }
}

void navigateWeb(ICoreWebView2 *web, const std::wstring &url) {
    if (!web || url.empty()) { return; }
    std::wstring wide = url;
    HRESULT hr = web->Navigate(wide.c_str());
    if (FAILED(hr)) { logLine("blood: navigate failed\n"); }
}

void applyControllerScale(ICoreWebView2Controller *controller, double scale, double dpi) {
    if (!controller) { return; }
    ICoreWebView2Controller3 *c3 = nullptr;
    if (SUCCEEDED(controller->QueryInterface(__uuidof(ICoreWebView2Controller3), reinterpret_cast<void **>(&c3))) && c3) {
        c3->put_ShouldDetectMonitorScaleChanges(FALSE);
        c3->put_ZoomFactor(1.0);
        c3->put_RasterizationScale(scale);
        double got = 0.0;
        c3->get_RasterizationScale(&got);
        if (!(got > 0.0) || std::fabs(got - scale) > 0.002) {
            if (got > 0.0) {
                double wantZoom = scale / got;
                c3->put_ZoomFactor(wantZoom);
                double gotZoom = 0.0;
                c3->get_ZoomFactor(&gotZoom);
                if (gotZoom > 0.0) { c3->put_RasterizationScale(scale / gotZoom); }
            }
        }
        c3->Release();
        return;
    }
    double zoom = dpi > 0.0 ? scale / dpi : scale;
    controller->put_ZoomFactor(zoom);
}

void applyControllerBounds(ICoreWebView2Controller *controller, const RECT &bounds) {
    if (!controller) { return; }
    controller->put_Bounds(bounds);
}

UINT afterMs(UINT ms, std::function<void()> fn) {
    ensureTimerWindow();
    if (!g_timerWindow) { return 0u; }
    UINT id = g_nextTimer++;
    if (g_nextTimer == 0u) { g_nextTimer = 1u; }
    g_timers[id] = TimerEntry{std::move(fn)};
    SetTimer(g_timerWindow, id, ms, nullptr);
    return id;
}
void reloadLive() {
    std::wstring url = resolveUrl(g_engineRoute);
    if (url.empty()) { return; }
    std::string urlUtf8 = toUtf8(url.c_str());
    for (int i = 0; i < kSlots; i++) {
        Clip &c = g_clips[i];
        if (!c.web) { continue; }
        if (currentSource(c.web) == urlUtf8) { continue; }
        if (c.scriptPending) { c.pendingUrl = urlUtf8; }
        else { navigateWeb(c.web, url); }
    }
}

void say(const std::string &text) {
    g_inbox.push_back(text);
    if (text.rfind("engine\napp\t", 0) == 0) {
        std::vector<std::string> parts = splitText(text, '\t');
        if (parts.size() > 1) {
            std::string oldUrl = g_pageUrl;
            std::string oldRoute = g_engineRoute;
            std::string nextUrl = parts[1];
            std::string nextRoute = parts.size() > 3 && !parts[3].empty() ? parts[3] : "/";
            g_pageUrl = nextUrl;
            g_engineRoute = nextRoute;
            if (oldUrl != g_pageUrl || oldRoute != nextRoute) {
                reloadLive();
                if (g_play.shown && !g_play.sessionLoaded) { loadPlaySession(); }
            }
        }
    }
    if (text.rfind("engine\nlink\t", 0) == 0) {
        std::vector<std::string> parts = splitText(text, '\t');
        if (parts.size() > 1 && parts[1] == "closed") { g_pageUrl.clear(); }
    }
    wakeHost();
}

double jsonFieldNumber(const feega_json::Value &obj, const char *key, double fallback) {
    const feega_json::Value *v = obj.find(key);
    if (!v || v->kind != feega_json::Value::Number) { return fallback; }
    return v->number;
}

std::string jsonFieldString(const feega_json::Value &obj, const char *key, const char *fallback) {
    const feega_json::Value *v = obj.find(key);
    if (!v || v->kind != feega_json::Value::String) { return fallback; }
    return v->string;
}

void parseHoverResult(int slot, int seq, bool hasJson, const std::string &json) {
    if (seq != g_hoverReq || seq <= 0) { return; }
    g_hoverBusy = false;
    bool ok = false;
    double x = 0.0, y = 0.0, w = 0.0, h = 0.0;
    if (hasJson) {
        feega_json::Value rootValue;
        if (feega_json::parse(json, rootValue) && rootValue.kind == feega_json::Value::Object) {
            const feega_json::Value *source = rootValue.find("source");
            const feega_json::Value *rect = rootValue.find("rect");
            if (source && source->kind == feega_json::Value::Object && rect && rect->kind == feega_json::Value::Object) {
                const feega_json::Value *file = source->find("file");
                if (file && file->kind == feega_json::Value::String && !file->string.empty() && file->string[0] != '(') {
                    x = jsonFieldNumber(*rect, "x", 0.0);
                    y = jsonFieldNumber(*rect, "y", 0.0);
                    w = jsonFieldNumber(*rect, "width", 0.0);
                    h = jsonFieldNumber(*rect, "height", 0.0);
                    ok = true;
                }
            }
        }
    }
    if (ok && g_viewMode == 1 && !g_play.shown) {
        g_hoverShown = true;
        g_hoverSlot = slot;
        g_hoverX = x;
        g_hoverY = y;
        g_hoverW = w;
        g_hoverH = h;
        char row[160];
        std::snprintf(row, sizeof(row), "page\nhover\t%d\t%.2f\t%.2f\t%.2f\t%.2f", slot, x, y, w, h);
        std::string rowText = row;
        if (rowText != g_hoverLastSent) {
            g_hoverLastSent = rowText;
            say(rowText);
        }
    } else if (g_hoverShown) {
        g_hoverShown = false;
        g_hoverLastSent.clear();
        say("page\nhover");
    }
    updateMark();
    pumpHover();
}

void scheduleHoverTick() {
    if (g_hoverTickPending) { return; }
    g_hoverTickPending = true;
    afterMs(100u, []() {
        g_hoverTickPending = false;
        onHoverTick();
    });
}

void pumpHover() {
    if (g_hoverBusy || g_play.shown || g_viewMode != 1 || g_hoverWantSlot < 0 || g_hoverWantSlot >= kSlots || !g_clips[g_hoverWantSlot].web) { return; }
    scheduleHoverTick();
    int slot = g_hoverWantSlot;
    double x = g_hoverWantX;
    double y = g_hoverWantY;
    g_hoverWantSlot = -1;
    g_hoverBusy = true;
    int seq = ++g_hoverSeq;
    g_hoverReq = seq;
    char script[192];
    std::snprintf(script, sizeof(script), "window.__feegaAt && window.__feegaAt(%d,%.3f,%.3f,1,%d)", slot, x, y, seq);
    evalJs(g_clips[slot].web, script);
    afterMs(kHoverTimeoutMs, [slot, seq]() {
        if (g_hoverReq == seq && g_hoverBusy) {
            g_hoverBusy = false;
            parseHoverResult(slot, seq, false, std::string());
        }
    });
}

void clearHoverNative(bool notify) {
    g_hoverWantSlot = -1;
    g_hoverWantX = 0.0;
    g_hoverWantY = 0.0;
    g_hoverBusy = false;
    g_hoverReq = ++g_hoverSeq;
    if (g_hoverShown) {
        g_hoverShown = false;
        g_hoverLastSent.clear();
        if (notify) { say("page\nhover"); }
    }
    updateMark();
}

bool pointInHoles(double x, double y) {
    for (const auto &r : g_holes) {
        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) { return true; }
    }
    return false;
}

void updateHoverAtCursor() {
    if (g_viewMode != 1 || g_play.shown) { clearHoverNative(true); return; }
    HWND host = root();
    if (!host) { clearHoverNative(true); return; }
    POINT pt{};
    if (!GetCursorPos(&pt)) { clearHoverNative(true); return; }
    ScreenToClient(host, &pt);
    double scale = dpiScaleFor(host);
    double px = static_cast<double>(pt.x) / scale;
    double py = static_cast<double>(pt.y) / scale;
    if (pointInHoles(px, py)) { clearHoverNative(true); return; }
    for (int slot = 0; slot < kSlots; slot++) {
        const Placed &q = g_placed[slot];
        if (!q.visible || q.w <= 0.0 || q.h <= 0.0) { continue; }
        if (!g_clips[slot].container || !g_clips[slot].web) { continue; }
        if (!g_clips[slot].lastVisible) { continue; }
        double left = std::max(q.x, q.cx);
        double top = std::max(q.y, q.cy);
        double right = std::min(q.x + q.w, q.cx + q.cw);
        double bottom = std::min(q.y + q.h, q.cy + q.ch);
        if (px < left || px >= right || py < top || py >= bottom) { continue; }
        double s = kWidths[slot] / q.w;
        double cx = (px - q.x) * s;
        double cy = (py - q.y) * s;
        if (cx < 0.0 || cy < 0.0 || cx > kWidths[slot]) { continue; }
        g_hoverWantSlot = slot;
        g_hoverWantX = cx;
        g_hoverWantY = cy;
        scheduleHoverTick();
        pumpHover();
        return;
    }
    clearHoverNative(true);
}

bool isUnder(HWND ancestor, HWND window) {
    if (!ancestor || !window) { return false; }
    if (ancestor == window) { return true; }
    return IsChild(ancestor, window) != FALSE;
}

int slotForWindow(HWND window) {
    for (int i = 0; i < kSlots; i++) {
        if (isUnder(g_clips[i].container, window)) { return i; }
    }
    return -1;
}

void updateMark() {
    HWND host = root();
    if (!host) { return; }
    if (!g_mark) {
        g_mark = createOverlay(WS_EX_TRANSPARENT, L"FeegaMarkClass", false);
        if (!g_mark) { return; }
    }
    bool show = false;
    RectD rect{};
    RectD clipRect{};
    if (g_hoverShown && g_hoverSlot >= 0 && g_hoverSlot < kSlots) {
        const Placed &p = g_placed[g_hoverSlot];
        if (p.visible && p.w > 0.0 && p.h > 0.0) {
            double s = p.w / kWidths[g_hoverSlot];
            rect = RectD{p.x + g_hoverX * s, p.y + g_hoverY * s, g_hoverW * s, g_hoverH * s};
            clipRect = RectD{p.cx, p.cy, p.cw, p.ch};
            show = true;
        }
    }
    if (!show) {
        if (g_markShown) {
            ShowWindow(g_mark, SW_HIDE);
            g_markShown = false;
        }
        return;
    }
    double scale = dpiScaleFor(host);
    RECT client{};
    GetClientRect(host, &client);
    double hostW = static_cast<double>(client.right) / scale;
    double hostH = static_cast<double>(client.bottom) / scale;
    double left = std::max({rect.x, clipRect.x, 0.0});
    double top = std::max({rect.y, clipRect.y, 0.0});
    double right = std::min({rect.x + rect.w, clipRect.x + clipRect.w, hostW});
    double bottom = std::min({rect.y + rect.h, clipRect.y + clipRect.h, hostH});
    RECT outer{};
    outer.left = static_cast<LONG>(std::lround(left * scale));
    outer.top = static_cast<LONG>(std::lround(top * scale));
    outer.right = static_cast<LONG>(std::lround(right * scale));
    outer.bottom = static_cast<LONG>(std::lround(bottom * scale));
    if (outer.right - outer.left < 2 || outer.bottom - outer.top < 2) {
        if (g_markShown) {
            ShowWindow(g_mark, SW_HIDE);
            g_markShown = false;
        }
        return;
    }
    RECT inner = outer;
    inner.left += 1;
    inner.top += 1;
    inner.right -= 1;
    inner.bottom -= 1;
    HRGN outerRgn = CreateRectRgn(outer.left, outer.top, outer.right, outer.bottom);
    HRGN innerRgn = CreateRectRgn(inner.left, inner.top, inner.right, inner.bottom);
    CombineRgn(outerRgn, outerRgn, innerRgn, RGN_DIFF);
    DeleteObject(innerRgn);
    SetWindowRgn(g_mark, outerRgn, TRUE);
    POINT origin = clientOrigin();
    SetWindowPos(g_mark, HWND_TOP, origin.x, origin.y, client.right, client.bottom, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    if (!g_markShown) {
        ShowWindow(g_mark, SW_SHOWNA);
        g_markShown = true;
    }
    InvalidateRect(g_mark, nullptr, TRUE);
}

void markFront(HWND host) {
    if (!host) { return; }
    if (!g_mark) { updateMark(); }
    if (!g_mark) { return; }
    SetWindowPos(g_mark, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}
void applyMask(HWND clipWindow, double originX, double originY, std::string &cache) {
    if (!clipWindow) { return; }
    RECT rc{};
    GetClientRect(clipWindow, &rc);
    int cw = rc.right - rc.left;
    int ch = rc.bottom - rc.top;
    if (cw <= 0 || ch <= 0) { return; }
    if (g_holes.empty()) {
        if (!cache.empty()) {
            SetWindowRgn(clipWindow, nullptr, TRUE);
            cache.clear();
        }
        return;
    }
    double scale = dpiScale();
    std::string key;
    key.reserve(g_holes.size() * 28 + 32);
    HRGN base = CreateRectRgn(0, 0, cw, ch);
    bool any = false;
    for (const auto &hole : g_holes) {
        double hx = hole.x - originX;
        double hy = hole.y - originY;
        int l = static_cast<int>(std::lround(hx * scale));
        int t = static_cast<int>(std::lround(hy * scale));
        int r = static_cast<int>(std::lround((hx + hole.w) * scale));
        int b = static_cast<int>(std::lround((hy + hole.h) * scale));
        if (r <= 0 || b <= 0 || l >= cw || t >= ch) { continue; }
        l = std::max(l, 0);
        t = std::max(t, 0);
        r = std::min(r, cw);
        b = std::min(b, ch);
        if (r > l && b > t) {
            HRGN holeRgn = CreateRectRgn(l, t, r, b);
            CombineRgn(base, base, holeRgn, RGN_DIFF);
            DeleteObject(holeRgn);
            any = true;
        }
        char part[64];
        std::snprintf(part, sizeof(part), "%d,%d,%d,%d;", l, t, r, b);
        key += part;
    }
    char header[64];
    std::snprintf(header, sizeof(header), "%d:%d:%d|", cw, ch, any ? 1 : 0);
    key = std::string(header) + key;
    if (key == cache) {
        DeleteObject(base);
        return;
    }
    cache = key;
    SetWindowRgn(clipWindow, base, TRUE);
}

void applyClipGeometry(int slot) {
    Clip &c = g_clips[slot];
    if (!c.container || !c.frame) { return; }
    const Placed &q = g_placed[slot];
    HWND host = root();
    double scale = dpiScaleFor(host);
    RECT hostClient{};
    if (host) { GetClientRect(host, &hostClient); }
    double hostW = static_cast<double>(hostClient.right) / scale;
    double hostH = static_cast<double>(hostClient.bottom) / scale;
    double left = std::max(q.cx, 0.0);
    double top = std::max(q.cy, 0.0);
    double right = std::min(q.cx + q.cw, hostW);
    double bottom = std::min(q.cy + q.ch, hostH);
    if (right <= left || bottom <= top) {
        ShowWindow(c.container, SW_HIDE);
        c.lastVisible = false;
        c.hasVisible = true;
        return;
    }
    c.clipOriginX = left;
    c.clipOriginY = top;
    RECT clipRect{};
    clipRect.left = static_cast<LONG>(std::lround(left * scale));
    clipRect.top = static_cast<LONG>(std::lround(top * scale));
    clipRect.right = clipRect.left + std::max<LONG>(1, static_cast<LONG>(std::lround((right - left) * scale)));
    clipRect.bottom = clipRect.top + std::max<LONG>(1, static_cast<LONG>(std::lround((bottom - top) * scale)));
    RECT frameRect{};
    frameRect.left = static_cast<LONG>(std::lround((q.x - left) * scale));
    frameRect.top = static_cast<LONG>(std::lround((q.y - top) * scale));
    frameRect.right = frameRect.left + std::max<LONG>(1, static_cast<LONG>(std::lround(q.w * scale)));
    frameRect.bottom = frameRect.top + std::max<LONG>(1, static_cast<LONG>(std::lround(q.h * scale)));
    POINT origin = clientOrigin();
    RECT screenRect = clipRect;
    screenRect.left += origin.x;
    screenRect.top += origin.y;
    screenRect.right += origin.x;
    screenRect.bottom += origin.y;
    if (!c.hasClip || !EqualRect(&c.lastClip, &screenRect)) {
        c.lastClip = screenRect;
        c.hasClip = true;
        SetWindowPos(c.container, nullptr, screenRect.left, screenRect.top, screenRect.right - screenRect.left, screenRect.bottom - screenRect.top, SWP_NOZORDER | SWP_NOACTIVATE);
    }
    if (!c.hasFrame || !EqualRect(&c.lastFrame, &frameRect)) {
        c.lastFrame = frameRect;
        c.hasFrame = true;
        SetWindowPos(c.frame, nullptr, frameRect.left, frameRect.top, frameRect.right - frameRect.left, frameRect.bottom - frameRect.top, SWP_NOZORDER | SWP_NOACTIVATE);
    }
    RECT client{};
    GetClientRect(c.frame, &client);
    int frameW = std::max(1, static_cast<int>(client.right - client.left));
    double tall = q.w > 0.0 ? std::round(q.h * kWidths[slot] / q.w) : 0.0;
    if (c.cssHeight <= 0.0 || std::fabs(tall - c.cssHeight) > 2.0 * kWidths[slot] / q.w) {
        c.cssHeight = tall;
    }
    double webScale = static_cast<double>(frameW) / kWidths[slot];
    if (webScale <= 0.0) { webScale = 1.0; }
    int boundsH = std::max(1, static_cast<int>(std::lround(c.cssHeight * webScale)));
    RECT bounds{0, 0, frameW, boundsH};
    if (c.webReady && c.controller) {
        if (!c.hasBounds || !EqualRect(&c.lastBounds, &bounds)) {
            c.lastBounds = bounds;
            c.hasBounds = true;
            applyControllerBounds(c.controller, bounds);
        }
        if (std::fabs(c.lastScale - webScale) > 0.0005) {
            c.lastScale = webScale;
            applyControllerScale(c.controller, webScale, scale);
        }
    }
}

void applyPlayGeometry() {
    HWND host = root();
    if (!host || !g_play.clip) { return; }
    double scale = dpiScaleFor(host);
    RECT hostClient{};
    GetClientRect(host, &hostClient);
    int hostW = std::max(1, static_cast<int>(hostClient.right - hostClient.left));
    int hostH = std::max(1, static_cast<int>(hostClient.bottom - hostClient.top));
    if (g_play.full) {
        g_play.originX = 0.0;
        g_play.originY = 0.0;
        POINT origin = clientOrigin();
        g_play.lastClip = RECT{origin.x, origin.y, origin.x + hostW, origin.y + hostH};
        g_play.hasClip = true;
        SetWindowPos(g_play.clip, HWND_TOP, origin.x, origin.y, hostW, hostH, SWP_NOACTIVATE | SWP_SHOWWINDOW);
        if (g_play.controller) {
            RECT bounds{0, 0, hostW, hostH};
            if (!g_play.hasBounds || !EqualRect(&g_play.lastBounds, &bounds)) {
                g_play.lastBounds = bounds;
                g_play.hasBounds = true;
                applyControllerBounds(g_play.controller, bounds);
            }
            if (std::fabs(g_play.lastScale - scale) > 0.0005) {
                g_play.lastScale = scale;
                applyControllerScale(g_play.controller, scale, scale);
            }
        }
        if (g_play.close) {
            POINT origin = clientOrigin();
            int size = std::max(1, static_cast<int>(std::lround(32.0 * scale)));
            int left = origin.x + hostW - static_cast<int>(std::lround(46.0 * scale));
            int top = origin.y + static_cast<int>(std::lround(14.0 * scale));
            HRGN rgn = CreateEllipticRgn(0, 0, size, size);
            SetWindowRgn(g_play.close, rgn, TRUE);
            SetWindowPos(g_play.close, HWND_TOP, left, top, size, size, SWP_NOACTIVATE | SWP_SHOWWINDOW);
            if (!g_play.closeShown) {
                ShowWindow(g_play.close, SW_SHOWNA);
                g_play.closeShown = true;
            }
            InvalidateRect(g_play.close, nullptr, TRUE);
        }
        return;
    }
    double hostWLogical = static_cast<double>(hostW) / scale;
    double hostHLogical = static_cast<double>(hostH) / scale;
    double left = std::max({g_play.placed.x, g_play.placed.cx, 0.0});
    double top = std::max({g_play.placed.y, g_play.placed.cy, 0.0});
    double right = std::min({g_play.placed.x + g_play.placed.w, g_play.placed.cx + g_play.placed.cw, hostWLogical});
    double bottom = std::min({g_play.placed.y + g_play.placed.h, g_play.placed.cy + g_play.placed.ch, hostHLogical});
    if (right <= left || bottom <= top) {
        ShowWindow(g_play.clip, SW_HIDE);
        if (g_play.close) {
            ShowWindow(g_play.close, SW_HIDE);
            g_play.closeShown = false;
        }
        return;
    }
    g_play.originX = left;
    g_play.originY = top;
    RECT clipRect{};
    clipRect.left = static_cast<LONG>(std::lround(left * scale));
    clipRect.top = static_cast<LONG>(std::lround(top * scale));
    clipRect.right = clipRect.left + std::max<LONG>(1, static_cast<LONG>(std::lround((right - left) * scale)));
    clipRect.bottom = clipRect.top + std::max<LONG>(1, static_cast<LONG>(std::lround((bottom - top) * scale)));
    POINT origin = clientOrigin();
    g_play.lastClip = RECT{origin.x + clipRect.left, origin.y + clipRect.top, origin.x + clipRect.right, origin.y + clipRect.bottom};
    g_play.hasClip = true;
    SetWindowPos(g_play.clip, HWND_TOP, origin.x + clipRect.left, origin.y + clipRect.top, clipRect.right - clipRect.left, clipRect.bottom - clipRect.top, SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    if (g_play.controller) {
        RECT bounds{0, 0, clipRect.right - clipRect.left, clipRect.bottom - clipRect.top};
        if (!g_play.hasBounds || !EqualRect(&g_play.lastBounds, &bounds)) {
            g_play.lastBounds = bounds;
            g_play.hasBounds = true;
            applyControllerBounds(g_play.controller, bounds);
        }
        if (std::fabs(g_play.lastScale - scale) > 0.0005) {
            g_play.lastScale = scale;
            applyControllerScale(g_play.controller, scale, scale);
        }
    }
    if (g_play.close) {
        ShowWindow(g_play.close, SW_HIDE);
        g_play.closeShown = false;
    }
}

void setPlayFull(bool on) {
    if (!g_play.clip) { return; }
    g_play.full = on;
    if (on && !g_play.close) {
        g_play.close = createOverlay(0, L"FeegaCloseClass", false);
    }
    if (g_play.close) {
        if (on) {
            ShowWindow(g_play.close, SW_SHOWNA);
            g_play.closeShown = true;
        } else {
            ShowWindow(g_play.close, SW_HIDE);
            g_play.closeShown = false;
        }
    }
    applyPlayGeometry();
    updateMark();
}

void sendPlayHist() {
    if (!g_play.web) { return; }
    BOOL back = FALSE;
    BOOL forward = FALSE;
    g_play.web->get_CanGoBack(&back);
    g_play.web->get_CanGoForward(&forward);
    char row[64];
    std::snprintf(row, sizeof(row), "page\nplayhist\t%d\t%d", back ? 1 : 0, forward ? 1 : 0);
    say(row);
}

void loadPlaySession() {
    if (!g_play.clip || g_play.sessionLoaded) { return; }
    std::wstring url = resolveUrl(g_engineRoute);
    if (url.empty()) { return; }
    g_play.sessionLoaded = true;
    if (g_play.web) {
        navigateWeb(g_play.web, url);
    } else {
        g_play.pendingUrl = toUtf8(url.c_str());
    }
}

void handlePlayOp(const std::string &op) {
    if (!g_play.web) { return; }
    if (op == "back") {
        BOOL can = FALSE;
        g_play.web->get_CanGoBack(&can);
        if (can) { g_play.web->GoBack(); }
        return;
    }
    if (op == "forward") {
        BOOL can = FALSE;
        g_play.web->get_CanGoForward(&can);
        if (can) { g_play.web->GoForward(); }
        return;
    }
    if (op == "reload") {
        g_play.web->Reload();
        return;
    }
    if (op == "full") {
        setPlayFull(!g_play.full);
        return;
    }
    if (op == "browser") {
        std::string source = currentSource(g_play.web);
        if (source.empty()) { source = toUtf8(resolveUrl(g_engineRoute).c_str()); }
        if (!source.empty()) {
            std::wstring wide = toWide(source);
            ShellExecuteW(nullptr, L"open", wide.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
        }
    }
}

void handleCommand(const std::string &what) {
    if (what.rfind("page\t", 0) == 0) {
        std::string route = trimText(what.substr(5));
        if (!route.empty() && route != g_engineRoute) {
            g_engineRoute = route;
            reloadLive();
        }
        return;
    }
    if (what.rfind("send\t", 0) == 0) {
        std::string json = what.substr(5);
        feega_json::Value rootValue;
        if (feega_json::parse(json, rootValue) && rootValue.kind == feega_json::Value::Object) {
            if (jsonFieldString(rootValue, "kind", "") == "__page") {
                handlePlayOp(jsonFieldString(rootValue, "op", ""));
            }
        }
        return;
    }
    if (what.rfind("at\t", 0) == 0) {
        std::vector<std::string> parts = splitText(what.substr(3), '\t');
        if (parts.size() < 3) { return; }
        int slot = std::atoi(parts[0].c_str());
        if (slot < 0 || slot >= kSlots || !g_clips[slot].web) { return; }
        double x = std::atof(parts[1].c_str());
        double y = std::atof(parts[2].c_str());
        char script[192];
        std::snprintf(script, sizeof(script), "window.__feegaAt && window.__feegaAt(%d, %.3f, %.3f, 0, 0)", slot, x, y);
        evalJs(g_clips[slot].web, script);
    }
}
void onEnvironmentReady(HRESULT hr, ICoreWebView2Environment *env) {
    if (FAILED(hr) || !env) {
        char line[96];
        std::snprintf(line, sizeof(line), "blood: WebView2 environment failed 0x%08lx\n", static_cast<unsigned long>(hr));
        logLine(line);
        g_envFailed = true;
        return;
    }
    if (g_env) { g_env->Release(); }
    g_env = env;
    g_env->AddRef();
    g_envReady = true;
    if (g_bridge.want) { openBridge(); }
    wakeHost();
}

void installWebEvents(WebRole role, int slot, ICoreWebView2 *web) {
    if (!web) { return; }
    if (role != WebRole::Play) {
        MessageHandler *messageHandler = new MessageHandler(role, slot);
        EventRegistrationToken token{};
        web->add_WebMessageReceived(messageHandler, &token);
        messageHandler->Release();
    }
    NavigationHandler *navigationHandler = new NavigationHandler(role, slot);
    EventRegistrationToken token{};
    web->add_NavigationCompleted(navigationHandler, &token);
    navigationHandler->Release();
    if (role != WebRole::Bridge) {
        NewWindowHandler *newWindowHandler = new NewWindowHandler(role, slot);
        EventRegistrationToken newToken{};
        web->add_NewWindowRequested(newWindowHandler, &newToken);
        newWindowHandler->Release();
    }
}

void configureSettings(ICoreWebView2 *web) {
    if (!web) { return; }
    ICoreWebView2Settings *settings = nullptr;
    if (FAILED(web->get_Settings(&settings)) || !settings) { return; }
    settings->put_IsScriptEnabled(TRUE);
    settings->put_IsWebMessageEnabled(TRUE);
    settings->put_AreDefaultScriptDialogsEnabled(TRUE);
    settings->put_IsStatusBarEnabled(FALSE);
    settings->put_AreDevToolsEnabled(FALSE);
    settings->put_IsZoomControlEnabled(FALSE);
    settings->put_IsBuiltInErrorPageEnabled(TRUE);
    settings->Release();
}

const char *shimScript() {
    return "(function(){if(!window.webkit)window.webkit={};if(!window.webkit.messageHandlers)window.webkit.messageHandlers={};window.webkit.messageHandlers.feega={postMessage:function(m){if(window.chrome&&window.chrome.webview)window.chrome.webview.postMessage(m);}};})();";
}

const char *inspectScript() {
    return "window.__feegaAt=(slot,x,y,hover,seq)=>{const id=(window.__feegaId=(window.__feegaId||0)+1);const hear=(e)=>{if(e.data?.type!=='feega:inspect:result'||e.data.id!==id)return;removeEventListener('message',hear);webkit.messageHandlers.feega.postMessage({slot,hover:!!hover,seq:seq||0,result:JSON.stringify(e.data.result??null)})};addEventListener('message',hear);postMessage({type:'feega:inspect',id,x,y},'*')}";
}

ICoreWebView2 *webFor(WebRole role, int slot) {
    if (role == WebRole::Bridge) { return g_bridge.web; }
    if (role == WebRole::Play) { return g_play.web; }
    if (slot >= 0 && slot < kSlots) { return g_clips[slot].web; }
    return nullptr;
}

void addScript(WebRole role, int slot, const std::string &script) {
    ICoreWebView2 *web = webFor(role, slot);
    if (!web) { return; }
    std::wstring wide = toWide(script);
    ScriptAddedHandler *handler = new ScriptAddedHandler(role, slot);
    HRESULT hr = web->AddScriptToExecuteOnDocumentCreated(wide.c_str(), handler);
    handler->Release();
    if (FAILED(hr)) { onScriptAdded(role, slot, hr); }
}

void onControllerCreated(WebRole role, int slot, HRESULT hr, ICoreWebView2Controller *controller) {
    if (FAILED(hr) || !controller) {
        logLine("blood: WebView2 controller failed\n");
        return;
    }
    if (role == WebRole::Slot && (slot < 0 || slot >= kSlots)) {
        controller->Close();
        controller->Release();
        return;
    }
    if (role == WebRole::Slot) {
        Clip &c = g_clips[slot];
        c.controller = controller;
        ICoreWebView2 *web = nullptr;
        if (FAILED(controller->get_CoreWebView2(&web)) || !web) {
            controller->Close();
            controller->Release();
            c.controller = nullptr;
            return;
        }
        c.web = web;
        configureSettings(web);
        installWebEvents(role, slot, web);
        c.webReady = true;
        c.scriptPending = true;
        std::wstring url = resolveUrl(g_engineRoute);
        if (!url.empty()) { c.pendingUrl = toUtf8(url.c_str()); }
        addScript(role, slot, std::string(shimScript()) + inspectScript());
        applyClipGeometry(slot);
        return;
    }
    if (role == WebRole::Play) {
        g_play.controller = controller;
        ICoreWebView2 *web = nullptr;
        if (FAILED(controller->get_CoreWebView2(&web)) || !web) {
            controller->Close();
            controller->Release();
            g_play.controller = nullptr;
            return;
        }
        g_play.web = web;
        configureSettings(web);
        installWebEvents(role, slot, web);
        g_play.webReady = true;
        applyPlayGeometry();
        if (!g_play.pendingUrl.empty()) {
            std::string url = g_play.pendingUrl;
            g_play.pendingUrl.clear();
            navigateWeb(web, toWide(url));
        } else if (g_play.sessionLoaded) {
            std::wstring url = resolveUrl(g_engineRoute);
            if (!url.empty()) { navigateWeb(web, url); }
        }
        return;
    }
    g_bridge.controller = controller;
    ICoreWebView2 *web = nullptr;
    if (FAILED(controller->get_CoreWebView2(&web)) || !web) {
        controller->Close();
        controller->Release();
        g_bridge.controller = nullptr;
        return;
    }
    g_bridge.web = web;
    configureSettings(web);
    installWebEvents(role, slot, web);
    g_bridge.scriptPending = true;
    g_bridge.pendingUrl = g_bridgeUrl;
    addScript(role, slot, shimScript());
}

void onScriptAdded(WebRole role, int slot, HRESULT hr) {
    if (FAILED(hr)) { logLine("blood: script injection failed\n"); }
    if (role == WebRole::Slot && slot >= 0 && slot < kSlots) {
        Clip &c = g_clips[slot];
        c.scriptPending = false;
        if (!c.pendingUrl.empty() && c.web) {
            navigateWeb(c.web, toWide(c.pendingUrl));
            c.pendingUrl.clear();
        }
        return;
    }
    if (role == WebRole::Play) { return; }
    g_bridge.scriptPending = false;
    if (!g_bridge.pendingUrl.empty() && g_bridge.web) {
        g_bridge.loading = true;
        std::string url = g_bridge.pendingUrl;
        g_bridge.pendingUrl.clear();
        navigateWeb(g_bridge.web, toWide(url));
    }
}

void onWebMessage(WebRole role, int slot, ICoreWebView2 *sender, ICoreWebView2WebMessageReceivedEventArgs *args) {
    (void)sender;
    if (!args) { return; }
    LPWSTR raw = nullptr;
    if (FAILED(args->get_WebMessageAsJson(&raw)) || !raw) { return; }
    std::string json = toUtf8(raw);
    CoTaskMemFree(raw);
    feega_json::Value rootValue;
    if (!feega_json::parse(json, rootValue)) { return; }
    if (rootValue.kind == feega_json::Value::String) {
        say(rootValue.string);
        return;
    }
    if (rootValue.kind != feega_json::Value::Object) { return; }
    int msgSlot = static_cast<int>(jsonFieldNumber(rootValue, "slot", role == WebRole::Slot ? static_cast<double>(slot) : -1.0));
    const feega_json::Value *hoverVal = rootValue.find("hover");
    bool hover = hoverVal && hoverVal->kind == feega_json::Value::Bool && hoverVal->boolean;
    int seq = static_cast<int>(jsonFieldNumber(rootValue, "seq", 0.0));
    const feega_json::Value *resultVal = rootValue.find("result");
    bool hasResult = resultVal && resultVal->kind == feega_json::Value::String;
    std::string result = hasResult ? resultVal->string : std::string();
    if (hover) {
        parseHoverResult(msgSlot, seq, hasResult, result);
        return;
    }
    if (g_bridge.web) {
        if (result.empty()) { result = "null"; }
        char prefix[64];
        std::snprintf(prefix, sizeof(prefix), "feegaPick(%d, ", msgSlot);
        evalJs(g_bridge.web, std::string(prefix) + result + ")");
    }
}

void onNavigationDone(WebRole role, int slot, ICoreWebView2 *sender) {
    (void)sender;
    if (role == WebRole::Bridge) {
        g_bridge.loading = false;
        g_bridge.ready = true;
        wakeHost();
        return;
    }
    if (role == WebRole::Play) {
        sendPlayHist();
        return;
    }
    if (slot < 0 || slot >= kSlots) { return; }
    ICoreWebView2 *web = g_clips[slot].web;
    afterMs(2000u, [slot, web]() {
        if (!web || g_clips[slot].web != web) { return; }
        evalJs(web, "document.documentElement.scrollHeight", [slot, web](bool ok, const std::string &result) {
            if (!ok || !web || g_clips[slot].web != web) { return; }
            feega_json::Value value;
            if (!feega_json::parse(result, value)) { return; }
            if (value.kind != feega_json::Value::Number) { return; }
            int height = static_cast<int>(value.number);
            char row[64];
            std::snprintf(row, sizeof(row), "engine\nheight\t%d\t%d", slot, height);
            say(row);
        });
    });
}

void onNewWindow(WebRole role, int slot, ICoreWebView2 *sender, ICoreWebView2NewWindowRequestedEventArgs *args) {
    (void)slot;
    if (!args) { return; }
    LPWSTR uri = nullptr;
    std::wstring url;
    if (SUCCEEDED(args->get_Uri(&uri)) && uri) {
        url = uri;
        CoTaskMemFree(uri);
    }
    args->put_Handled(TRUE);
    if (url.empty()) { return; }
    ICoreWebView2 *target = nullptr;
    if (role == WebRole::Play) { target = g_play.web; }
    else if (role == WebRole::Slot) { target = sender; }
    if (target) { navigateWeb(target, url); }
}

void openBridge() {
    if (g_bridge.created || g_bridgeUrl.empty()) { return; }
    g_bridge.want = true;
    HWND host = root();
    if (!host) { return; }
    if (!g_envReady || g_envFailed) { return; }
    HINSTANCE inst = GetModuleHandleW(nullptr);
    g_bridge.container = CreateWindowExW(0, L"FeegaPageClass", L"", WS_CHILD | WS_CLIPCHILDREN | WS_VISIBLE, -2, -2, 1, 1, host, nullptr, inst, nullptr);
    if (!g_bridge.container) { return; }
    g_bridge.created = true;
    ControllerHandler *handler = new ControllerHandler(WebRole::Bridge, -1);
    HRESULT hr = g_env->CreateCoreWebView2Controller(g_bridge.container, handler);
    handler->Release();
    if (FAILED(hr)) { logLine("blood: bridge controller failed\n"); }
}

void ensureSlot(int slot) {
    Clip &c = g_clips[slot];
    if (c.container) { return; }
    if (g_pageUrl.empty() || !g_envReady || g_envFailed) { return; }
    HWND host = root();
    if (!host) { return; }
    HINSTANCE inst = GetModuleHandleW(nullptr);
    c.container = createOverlay(0, L"FeegaPageClass", false);
    if (!c.container) { return; }
    c.frame = CreateWindowExW(0, L"FeegaPageClass", L"", WS_CHILD | WS_CLIPCHILDREN, 0, 0, 1, 1, c.container, nullptr, inst, nullptr);
    if (!c.frame) {
        DestroyWindow(c.container);
        c.container = nullptr;
        return;
    }
    c.lastVisible = false;
    c.hasVisible = true;
    ControllerHandler *handler = new ControllerHandler(WebRole::Slot, slot);
    HRESULT hr = g_env->CreateCoreWebView2Controller(c.frame, handler);
    handler->Release();
    if (FAILED(hr)) { logLine("blood: page controller failed\n"); }
}

void ensurePlayWeb() {
    if (g_play.clip) { return; }
    if (!g_envReady || g_envFailed) { return; }
    HWND host = root();
    if (!host) { return; }
    g_play.clip = createOverlay(0, L"FeegaPageClass", true);
    if (!g_play.clip) { return; }
    ControllerHandler *handler = new ControllerHandler(WebRole::Play, kPlaySlot);
    HRESULT hr = g_env->CreateCoreWebView2Controller(g_play.clip, handler);
    handler->Release();
    if (FAILED(hr)) { logLine("blood: play controller failed\n"); }
}
void onTimer(UINT id) {
    auto it = g_timers.find(id);
    if (it == g_timers.end()) { return; }
    std::function<void()> fn = std::move(it->second.fn);
    g_timers.erase(it);
    if (fn) { fn(); }
}

void ensureTimerWindow() {
    if (g_timerWindow && IsWindow(g_timerWindow)) { return; }
    HINSTANCE inst = GetModuleHandleW(nullptr);
    g_timerWindow = CreateWindowExW(0, L"FeegaTimerClass", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, inst, nullptr);
}

void onHoverTick() {
    if (!g_hoverShown && g_hoverWantSlot < 0 && !g_hoverBusy) { return; }
    HWND host = root();
    if (!host) { clearHoverNative(true); return; }
    POINT pt{};
    if (!GetCursorPos(&pt)) { clearHoverNative(true); return; }
    ScreenToClient(host, &pt);
    RECT rc{};
    GetClientRect(host, &rc);
    if (pt.x < 0 || pt.y < 0 || pt.x >= rc.right || pt.y >= rc.bottom) {
        clearHoverNative(true);
        return;
    }
    if (g_hoverShown || g_hoverWantSlot >= 0 || g_hoverBusy) { scheduleHoverTick(); }
}

void setupGesture(HWND host) {
    if (!host || g_gestureEnabled) { return; }
    GESTURECONFIG config{};
    config.dwID = GID_ZOOM;
    config.dwWant = GC_ZOOM;
    config.dwBlock = 0;
    if (SetGestureConfig(host, 0, 1, &config, sizeof(config))) { g_gestureEnabled = true; }
}

LRESULT CALLBACK msgHookProc(int nCode, WPARAM wp, LPARAM lp) {
    if (nCode >= 0 && wp == PM_REMOVE && lp != 0 && !g_inHook) {
        g_inHook = true;
        MSG *msg = reinterpret_cast<MSG *>(lp);
        HWND host = root();
        if (host && msg->hwnd && isOurWindow(msg->hwnd)) {
            bool underPlay = isUnder(g_play.clip, msg->hwnd);
            int slot = slotForWindow(msg->hwnd);
            bool ctrl = (GetKeyState(VK_CONTROL) & 0x8000) != 0;
            if (msg->message == WM_MOUSEWHEEL || msg->message == WM_MOUSEHWHEEL) {
                if (msg->message == WM_MOUSEWHEEL && ctrl) {
                    short delta = static_cast<short>(HIWORD(msg->wParam));
                    double by = std::exp(static_cast<double>(delta) / 120.0 * 0.1);
                    POINT pt{};
                    pt.x = static_cast<short>(LOWORD(msg->lParam));
                    pt.y = static_cast<short>(HIWORD(msg->lParam));
                    ScreenToClient(host, &pt);
                    double scale = dpiScaleFor(host);
                    char row[96];
                    std::snprintf(row, sizeof(row), "zoom\t%f\t%f\t%f", by, static_cast<double>(pt.x) / scale, static_cast<double>(pt.y) / scale);
                    say(row);
                    msg->message = WM_NULL;
                    msg->hwnd = host;
                    msg->wParam = 0;
                    msg->lParam = 0;
                } else if (slot >= 0 && !underPlay) {
                    msg->hwnd = host;
                }
            } else if (msg->message == WM_MOUSEMOVE || msg->message == WM_LBUTTONDOWN || msg->message == WM_LBUTTONUP ||
                       msg->message == WM_LBUTTONDBLCLK || msg->message == WM_RBUTTONDOWN || msg->message == WM_RBUTTONUP ||
                       msg->message == WM_RBUTTONDBLCLK || msg->message == WM_MBUTTONDOWN || msg->message == WM_MBUTTONUP ||
                       msg->message == WM_MBUTTONDBLCLK || msg->message == WM_XBUTTONDOWN || msg->message == WM_XBUTTONUP ||
                       msg->message == WM_XBUTTONDBLCLK) {
                bool noButtons = (msg->wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON)) == 0;
                if (msg->message == WM_MOUSEMOVE && noButtons) { updateHoverAtCursor(); }
                if (slot >= 0 && !underPlay) {
                    HWND source = msg->hwnd;
                    POINT pt{};
                    pt.x = static_cast<short>(LOWORD(msg->lParam));
                    pt.y = static_cast<short>(HIWORD(msg->lParam));
                    ClientToScreen(source, &pt);
                    ScreenToClient(host, &pt);
                    UINT message = msg->message;
                    if (message == WM_LBUTTONDBLCLK) { message = WM_LBUTTONDOWN; }
                    else if (message == WM_RBUTTONDBLCLK) { message = WM_RBUTTONDOWN; }
                    else if (message == WM_MBUTTONDBLCLK) { message = WM_MBUTTONDOWN; }
                    else if (message == WM_XBUTTONDBLCLK) { message = WM_XBUTTONDOWN; }
                    msg->message = message;
                    msg->hwnd = host;
                    msg->lParam = MAKELPARAM(static_cast<short>(pt.x), static_cast<short>(pt.y));
                    if (message == WM_LBUTTONDOWN) { SetForegroundWindow(host); }
                }
            } else if (msg->message == WM_GESTURE) {
                HGESTUREINFO info = reinterpret_cast<HGESTUREINFO>(msg->lParam);
                GESTUREINFO gi{};
                gi.cbSize = sizeof(gi);
                if (info && GetGestureInfo(info, &gi)) {
                    if (gi.dwID == GID_ZOOM) {
                        if (gi.dwFlags & GF_BEGIN) {
                            g_gesturePrev = static_cast<double>(gi.ullArguments);
                        } else if (g_gesturePrev > 0.0 && gi.ullArguments > 0) {
                            double by = static_cast<double>(gi.ullArguments) / g_gesturePrev;
                            g_gesturePrev = static_cast<double>(gi.ullArguments);
                            POINT pt = gi.ptsLocation;
                            ScreenToClient(host, &pt);
                            double scale = dpiScaleFor(host);
                            char row[96];
                            std::snprintf(row, sizeof(row), "zoom\t%f\t%f\t%f", by, static_cast<double>(pt.x) / scale, static_cast<double>(pt.y) / scale);
                            say(row);
                        }
                    }
                    CloseGestureInfoHandle(info);
                    msg->message = WM_NULL;
                    msg->hwnd = host;
                    msg->wParam = 0;
                    msg->lParam = 0;
                }
            }
        }
        g_inHook = false;
    }
    return CallNextHookEx(g_msgHook, nCode, wp, lp);
}

bool isOurWindow(HWND window) {
    if (!window) { return false; }
    HWND host = root();
    if (host && (window == host || IsChild(host, window))) { return true; }
    for (int i = 0; i < kSlots; i++) {
        if (isUnder(g_clips[i].container, window)) { return true; }
    }
    if (isUnder(g_play.clip, window)) { return true; }
    if (isUnder(g_mark, window)) { return true; }
    if (isUnder(g_play.close, window)) { return true; }
    if (isUnder(g_bridge.container, window)) { return true; }
    return false;
}

void refreshOverlays() {
    for (int i = 0; i < kSlots; i++) {
        if (g_clips[i].container && g_placed[i].w > 0.0 && g_placed[i].h > 0.0) { applyClipGeometry(i); }
    }
    if (g_play.clip) { applyPlayGeometry(); }
    if (g_mark) {
        updateMark();
        markFront(root());
    }
}

LRESULT CALLBACK hostSubclassProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR ref) {
    (void)id;
    (void)ref;
    LRESULT result = DefSubclassProc(hwnd, msg, wp, lp);
    if (msg == WM_MOVE || msg == WM_SIZE || msg == WM_WINDOWPOSCHANGED || msg == WM_DPICHANGED || msg == WM_SHOWWINDOW) {
        refreshOverlays();
    }
    return result;
}

void setupHook(HWND host) {
    setupGesture(host);
    if (!g_hostSubclassed && host) {
        if (SetWindowSubclass(host, hostSubclassProc, 1u, 0u)) { g_hostSubclassed = true; }
    }
    if (g_hooksInstalled) { return; }
    g_hooksInstalled = true;
    g_msgHook = SetWindowsHookExW(WH_GETMESSAGE, msgHookProc, nullptr, GetCurrentThreadId());
    if (!g_msgHook) { logLine("blood: message hook failed\n"); }
}

LRESULT CALLBACK clipProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    return DefWindowProcW(hwnd, msg, wp, lp);
}

LRESULT CALLBACK markProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_ERASEBKGND) { return 1; }
    if (msg == WM_NCHITTEST) { return HTTRANSPARENT; }
    if (msg == WM_PAINT) {
        PAINTSTRUCT ps{};
        HDC dc = BeginPaint(hwnd, &ps);
        RECT rc{};
        GetClientRect(hwnd, &rc);
        FillRect(dc, &rc, g_markBrush ? g_markBrush : g_whiteBrush);
        EndPaint(hwnd, &ps);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

LRESULT CALLBACK closeProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_ERASEBKGND) { return 1; }
    if (msg == WM_SETCURSOR) {
        SetCursor(LoadCursorW(nullptr, IDC_HAND));
        return TRUE;
    }
    if (msg == WM_LBUTTONUP) {
        setPlayFull(false);
        return 0;
    }
    if (msg == WM_PAINT) {
        PAINTSTRUCT ps{};
        HDC dc = BeginPaint(hwnd, &ps);
        RECT rc{};
        GetClientRect(hwnd, &rc);
        FillRect(dc, &rc, g_closeBrush ? g_closeBrush : g_whiteBrush);
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, RGB(255, 255, 255));
        HFONT old = g_closeFont ? static_cast<HFONT>(SelectObject(dc, g_closeFont)) : nullptr;
        DrawTextW(dc, L"\u00D7", -1, &rc, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        if (old) { SelectObject(dc, old); }
        EndPaint(hwnd, &ps);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

LRESULT CALLBACK timerProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_TIMER) {
        UINT id = static_cast<UINT>(wp);
        if (id == 0u) {
            onHoverTick();
            return 0;
        }
        KillTimer(hwnd, id);
        onTimer(id);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

void registerClass(const wchar_t *name, WNDPROC proc, HBRUSH brush) {
    HINSTANCE inst = GetModuleHandleW(nullptr);
    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.style = CS_HREDRAW | CS_VREDRAW;
    wc.lpfnWndProc = proc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = brush;
    wc.lpszClassName = name;
    if (!RegisterClassExW(&wc) && GetLastError() != ERROR_CLASS_ALREADY_EXISTS) {
        logLine("blood: window class failed\n");
    }
}

void ensureClasses() {
    static bool done = false;
    if (done) { return; }
    done = true;
    g_whiteBrush = CreateSolidBrush(RGB(255, 255, 255));
    g_markBrush = CreateSolidBrush(RGB(31, 94, 255));
    g_closeBrush = CreateSolidBrush(RGB(38, 38, 38));
    g_closeFont = CreateFontW(-22, 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE, DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY, DEFAULT_PITCH | FF_SWISS, L"Segoe UI");
    registerClass(L"FeegaPageClass", clipProc, g_whiteBrush);
    registerClass(L"FeegaMarkClass", markProc, nullptr);
    registerClass(L"FeegaCloseClass", closeProc, nullptr);
    registerClass(L"FeegaTimerClass", timerProc, nullptr);
}
std::vector<wchar_t> environmentBlock(const std::map<std::wstring, std::wstring> &overrides) {
    std::map<std::wstring, std::wstring> values;
    LPWCH block = GetEnvironmentStringsW();
    if (block) {
        const wchar_t *p = block;
        while (*p) {
            std::wstring line(p);
            size_t eq = line.find(L'=');
            if (eq != std::wstring::npos && eq > 0) {
                values[line.substr(0, eq)] = line.substr(eq + 1);
            }
            p += line.size() + 1;
        }
        FreeEnvironmentStringsW(block);
    }
    for (const auto &item : overrides) { values[item.first] = item.second; }
    std::vector<std::wstring> lines;
    lines.reserve(values.size());
    for (const auto &item : values) { lines.push_back(item.first + L"=" + item.second); }
    std::sort(lines.begin(), lines.end(), [](const std::wstring &a, const std::wstring &b) {
        size_t ea = a.find(L'='), eb = b.find(L'=');
        std::wstring ka = ea == std::wstring::npos ? a : a.substr(0, ea);
        std::wstring kb = eb == std::wstring::npos ? b : b.substr(0, eb);
        return _wcsicmp(ka.c_str(), kb.c_str()) < 0;
    });
    std::vector<wchar_t> out;
    for (const auto &line : lines) {
        out.insert(out.end(), line.begin(), line.end());
        out.push_back(L'\0');
    }
    out.push_back(L'\0');
    return out;
}

std::wstring quoteArgument(const std::wstring &arg) {
    if (!arg.empty() && arg.find_first_of(L" \t\n\v\"") == std::wstring::npos) { return arg; }
    std::wstring out = L"\"";
    size_t backslashes = 0;
    for (wchar_t c : arg) {
        if (c == L'\\') { backslashes++; continue; }
        if (c == L'"') {
            out.append(backslashes * 2 + 1, L'\\');
            out.push_back(L'"');
            backslashes = 0;
            continue;
        }
        if (backslashes) { out.append(backslashes, L'\\'); backslashes = 0; }
        out.push_back(c);
    }
    if (backslashes) { out.append(backslashes * 2, L'\\'); }
    out.push_back(L'"');
    return out;
}

std::wstring quoteCommandLine(const std::vector<std::wstring> &argv) {
    std::wstring line;
    for (size_t i = 0; i < argv.size(); i++) {
        if (i > 0) { line.push_back(L' '); }
        line += quoteArgument(argv[i]);
    }
    return line;
}

HANDLE validStdHandle(DWORD which, std::vector<HANDLE> &temp) {
    HANDLE handle = GetStdHandle(which);
    if (handle && handle != INVALID_HANDLE_VALUE) { return handle; }
    SECURITY_ATTRIBUTES sa{};
    sa.nLength = sizeof(sa);
    sa.bInheritHandle = TRUE;
    HANDLE nul = CreateFileW(L"NUL", which == STD_INPUT_HANDLE ? GENERIC_READ : GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &sa, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (nul != INVALID_HANDLE_VALUE) { temp.push_back(nul); return nul; }
    return nullptr;
}

ChildProc spawnProgram(const std::vector<std::wstring> &argv, const std::map<std::wstring, std::wstring> &env, bool *ok) {
    ChildProc result;
    *ok = false;
    if (argv.empty()) { return result; }
    HANDLE readEnd = nullptr;
    HANDLE writeEnd = nullptr;
    if (!CreatePipe(&readEnd, &writeEnd, nullptr, 0)) {
        logLine("blood: pipe failed\n");
        return result;
    }
    SetHandleInformation(writeEnd, HANDLE_FLAG_INHERIT, 0);
    SetHandleInformation(readEnd, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT);
    std::vector<HANDLE> tempHandles;
    HANDLE stdOut = validStdHandle(STD_OUTPUT_HANDLE, tempHandles);
    HANDLE stdErr = validStdHandle(STD_ERROR_HANDLE, tempHandles);
    STARTUPINFOW si{};
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESTDHANDLES | STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    si.hStdInput = readEnd;
    si.hStdOutput = stdOut;
    si.hStdError = stdErr;
    PROCESS_INFORMATION pi{};
    std::wstring line = quoteCommandLine(argv);
    std::vector<wchar_t> envData = environmentBlock(env);
    std::vector<wchar_t> cmd(line.begin(), line.end());
    cmd.push_back(L'\0');
    HANDLE job = CreateJobObjectW(nullptr, nullptr);
    if (job) {
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof(limits));
    }
    BOOL created = CreateProcessW(nullptr, cmd.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT | CREATE_SUSPENDED, envData.data(), nullptr, &si, &pi);
    CloseHandle(readEnd);
    for (HANDLE handle : tempHandles) { CloseHandle(handle); }
    if (!created) {
        char lineErr[96];
        std::snprintf(lineErr, sizeof(lineErr), "blood: spawn failed %lu\n", static_cast<unsigned long>(GetLastError()));
        logLine(lineErr);
        CloseHandle(writeEnd);
        if (job) { CloseHandle(job); }
        return result;
    }
    if (job) {
        if (!AssignProcessToJobObject(job, pi.hProcess)) {
            CloseHandle(job);
            job = nullptr;
        }
    }
    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    result.process = pi.hProcess;
    result.job = job;
    result.stdinWrite = writeEnd;
    *ok = true;
    return result;
}

void stopChild(ChildProc &child) {
    if (!child.process) { return; }
    if (child.stdinWrite) {
        CloseHandle(child.stdinWrite);
        child.stdinWrite = nullptr;
    }
    bool killed = false;
    if (child.graceful) {
        DWORD wait = WaitForSingleObject(child.process, static_cast<DWORD>(kStopWaitSeconds * 1000.0));
        if (wait == WAIT_TIMEOUT) {
            if (child.job) { TerminateJobObject(child.job, 1u); }
            TerminateProcess(child.process, 1u);
            WaitForSingleObject(child.process, 2000u);
            killed = true;
        }
    } else {
        if (child.job) { TerminateJobObject(child.job, 1u); }
        TerminateProcess(child.process, 1u);
        WaitForSingleObject(child.process, 2000u);
        killed = true;
    }
    (void)killed;
    if (child.job) { TerminateJobObject(child.job, 1u); }
    if (child.job) {
        CloseHandle(child.job);
        child.job = nullptr;
    }
    CloseHandle(child.process);
    child.process = nullptr;
}

void stopRuntime() {
    if (g_cleanupDone) { return; }
    g_cleanupDone = true;
    stopChild(g_serveProc);
    stopChild(g_engineProc);
}

void cleanupRuntime() {
    stopRuntime();
    if (g_wsaStarted) {
        WSACleanup();
        g_wsaStarted = false;
    }
}

BOOL WINAPI consoleCtrl(DWORD event) {
    (void)event;
    stopRuntime();
    return FALSE;
}

std::wstring chooseFolder() {
    BROWSEINFOW info{};
    info.hwndOwner = root();
    info.lpszTitle = L"Open a project folder";
    info.ulFlags = BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE;
    LPITEMIDLIST pidl = SHBrowseForFolderW(&info);
    if (!pidl) { return std::wstring(); }
    wchar_t path[MAX_PATH * 4];
    bool ok = SHGetPathFromIDListW(pidl, path) != FALSE;
    CoTaskMemFree(pidl);
    return ok ? std::wstring(path) : std::wstring();
}

std::wstring folderFromArgs() {
    int argc = 0;
    LPWSTR *argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    if (!argv) { return std::wstring(); }
    std::wstring found;
    for (int i = 1; i < argc; i++) {
        if (argv[i][0] == L'-') { continue; }
        wchar_t expanded[MAX_PATH * 4];
        DWORD n = ExpandEnvironmentStringsW(argv[i], expanded, static_cast<DWORD>(sizeof(expanded) / sizeof(expanded[0])));
        std::wstring path = (n > 0 && n < sizeof(expanded) / sizeof(expanded[0])) ? std::wstring(expanded, n - 1) : std::wstring(argv[i]);
        if (path.empty()) { continue; }
        if (!(path.size() >= 2 && path[1] == L':')) {
            std::wstring cwd = currentDir();
            if (!cwd.empty()) { path = joinPath(cwd, path); }
        }
        path = fullPath(path);
        if (!dirExists(path)) {
            std::string message = "blood: not a folder: " + toUtf8(path.c_str()) + "\n";
            logLine(message);
            break;
        }
        found = path;
        break;
    }
    LocalFree(argv);
    return found;
}

std::wstring nodeBinary() {
    wchar_t buffer[MAX_PATH * 4];
    DWORD n = SearchPathW(nullptr, L"node.exe", nullptr, static_cast<DWORD>(sizeof(buffer) / sizeof(buffer[0])), buffer, nullptr);
    if (n > 0 && n < sizeof(buffer) / sizeof(buffer[0])) { return std::wstring(buffer, n); }
    const wchar_t *candidates[] = {L"C:\\Program Files\\nodejs\\node.exe", L"C:\\Program Files (x86)\\nodejs\\node.exe"};
    for (const wchar_t *candidate : candidates) {
        if (fileExists(candidate)) { return std::wstring(candidate); }
    }
    return L"node";
}

void ensureEnv();

bool startRuntime() {
    if (g_runtimeStarted) { return g_runtimeReady; }
    g_runtimeStarted = true;
    wchar_t preset[2048];
    DWORD presetLen = GetEnvironmentVariableW(L"FEEGA_BRIDGE", preset, static_cast<DWORD>(sizeof(preset) / sizeof(preset[0])));
    if (presetLen > 0 && presetLen < sizeof(preset) / sizeof(preset[0])) {
        g_bridgeUrl = toUtf8(std::wstring(preset, presetLen).c_str());
        g_runtimeReady = true;
        return true;
    }
    std::vector<std::wstring> roots = searchRoots();
    g_cliPath = findFile(roots, {L"npx/dist/cli.cjs", L"../../npx/dist/cli.cjs"});
    g_servePath = findFile(roots, {L"feega/web/serve.mjs", L"../feega/web/serve.mjs", L"serve.mjs"});
    g_distDir = findDist(roots, {L"feega/build/web/dist", L"experiments/blood/feega/build/web/dist", L"../feega/build/web/dist", L"web"});
    if (g_cliPath.empty()) { logLine("blood: npx/dist/cli.cjs not found\n"); return false; }
    if (g_servePath.empty()) { logLine("blood: feega/web/serve.mjs not found\n"); return false; }
    if (g_distDir.empty()) { logLine("blood: feega/build/web/dist not found\n"); return false; }
    std::wstring folder = folderFromArgs();
    if (folder.empty()) { folder = chooseFolder(); }
    if (folder.empty()) { logLine("blood: no project folder\n"); return false; }
    SOCKET fd1 = INVALID_SOCKET;
    SOCKET fd2 = INVALID_SOCKET;
    for (int attempt = 0; attempt < 8; attempt++) {
        g_enginePort = listenPort(&fd1);
        g_bridgePort = listenPort(&fd2);
        if (g_enginePort && g_bridgePort && g_enginePort != g_bridgePort) { break; }
        if (fd1 != INVALID_SOCKET) { closesocket(fd1); fd1 = INVALID_SOCKET; }
        if (fd2 != INVALID_SOCKET) { closesocket(fd2); fd2 = INVALID_SOCKET; }
        g_enginePort = 0;
        g_bridgePort = 0;
    }
    if (fd1 != INVALID_SOCKET) { closesocket(fd1); }
    if (fd2 != INVALID_SOCKET) { closesocket(fd2); }
    if (!g_enginePort || !g_bridgePort || g_enginePort == g_bridgePort) {
        logLine("blood: no free port\n");
        return false;
    }
    std::wstring node = nodeBinary();
    std::map<std::wstring, std::wstring> env;
    env[L"FEEGA_STOP_ON_STDIN_END"] = L"1";
    env[L"FEEGA_TELEMETRY"] = L"0";
    env[L"DO_NOT_TRACK"] = L"1";
    env[L"FEEGA_ENGINE"] = L"http://127.0.0.1:" + std::to_wstring(g_enginePort);
    std::vector<std::wstring> engineArgs = {node, g_cliPath, folder, L"--no-open", L"--port", std::to_wstring(g_enginePort)};
    bool ok = false;
    g_engineProc = spawnProgram(engineArgs, env, &ok);
    if (!ok) { logLine("blood: engine did not start\n"); return false; }
    g_engineProc.graceful = true;
    std::vector<std::wstring> serveArgs = {node, g_servePath, g_distDir, std::to_wstring(g_bridgePort)};
    ok = false;
    g_serveProc = spawnProgram(serveArgs, env, &ok);
    if (!ok) { logLine("blood: bridge server did not start\n"); stopRuntime(); return false; }
    if (!waitPort(g_bridgePort, kReadyWaitSeconds, &g_serveProc)) {
        logLine("blood: bridge server did not answer\n");
        stopRuntime();
        return false;
    }
    g_bridgeUrl = "http://127.0.0.1:" + std::to_string(g_bridgePort) + "/bridge.html";
    if (!g_atexitDone) {
        g_atexitDone = true;
        atexit(cleanupRuntime);
        SetConsoleCtrlHandler(consoleCtrl, TRUE);
    }
    g_runtimeReady = true;
    return true;
}

void ensureEnv() {
    if (g_envRequested) { return; }
    g_envRequested = true;
    g_loader = LoadLibraryW(L"WebView2Loader.dll");
    if (!g_loader) {
        logLine("blood: WebView2Loader.dll not found\n");
        g_envFailed = true;
        return;
    }
    g_createEnv = reinterpret_cast<decltype(g_createEnv)>(reinterpret_cast<void *>(GetProcAddress(g_loader, "CreateCoreWebView2EnvironmentWithOptions")));
    if (!g_createEnv) {
        logLine("blood: WebView2Loader entry not found\n");
        g_envFailed = true;
        return;
    }
    std::wstring folder = userDataFolder();
    EnvHandler *handler = new EnvHandler();
    HRESULT hr = g_createEnv(nullptr, folder.c_str(), nullptr, handler);
    handler->Release();
    if (FAILED(hr)) {
        char line[96];
        std::snprintf(line, sizeof(line), "blood: WebView2 environment failed 0x%08lx\n", static_cast<unsigned long>(hr));
        logLine(line);
        g_envFailed = true;
    }
}

void listenRuntime() {
    if (g_listening) { return; }
    g_listening = true;
    ensureWsa();
    CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    ensureClasses();
    ensureTimerWindow();
    startRuntime();
    ensureEnv();
    HWND host = root();
    if (host) { setupHook(host); }
}

void clearRegion(HWND window, std::string &cache) {
    if (!window) { return; }
    SetWindowRgn(window, nullptr, TRUE);
    cache.clear();
}
}

extern "C" uint32_t feega_bench(void) {
    wchar_t value[16];
    DWORD n = GetEnvironmentVariableW(L"FEEGA_BENCH", value, static_cast<DWORD>(sizeof(value) / sizeof(value[0])));
    return (n > 0 && n < sizeof(value) / sizeof(value[0]) && value[0] != L'0') ? 1u : 0u;
}

extern "C" int32_t feega_secret_store(const uint8_t *key, size_t kn, const uint8_t *val, size_t vn) {
    (void)key; (void)kn; (void)val; (void)vn;
    return -1;
}

extern "C" int64_t feega_secret_read(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) {
    (void)key; (void)kn; (void)out; (void)cap;
    return -1;
}

extern "C" int32_t feega_secret_delete(const uint8_t *key, size_t kn) {
    (void)key; (void)kn;
    return -1;
}

extern "C" void feega_mode(uint32_t m) {
    g_viewMode = static_cast<int>(m);
    if (g_viewMode != 1) { clearHoverNative(true); }
}

extern "C" void feega_ask(const uint8_t *text, size_t n) {
    listenRuntime();
    if (HWND host = root()) { setupHook(host); }
    openBridge();
    if (!text || n == 0) { return; }
    std::string ask(reinterpret_cast<const char *>(text), n);
    if (ask.empty() || ask == g_asked) { return; }
    if (!g_bridge.web || !g_bridge.ready || g_bridge.loading) { return; }
    g_asked = ask;
    std::string what = ask;
    size_t first = ask.find('|');
    if (first != std::string::npos) {
        size_t start = first + 1;
        size_t second = ask.find('|', start);
        if (second != std::string::npos) { what = ask.substr(second + 1); }
        else { what = ask.substr(start); }
    }
    handleCommand(what);
    std::string args = "[" + feega_json::quote(ask) + "]";
    evalJs(g_bridge.web, "turn(..." + args + ")");
}

extern "C" uint32_t feega_input(uint8_t *out, size_t cap) {
    listenRuntime();
    if (HWND host = root()) { setupHook(host); }
    if (g_inbox.empty() || !out || cap == 0) { return 0u; }
    if (g_inbox.front().size() > cap) { return static_cast<uint32_t>(g_inbox.front().size()); }
    std::string row = std::move(g_inbox.front());
    g_inbox.pop_front();
    std::memcpy(out, row.data(), row.size());
    return static_cast<uint32_t>(row.size());
}

extern "C" void feega_begin(void) {
    listenRuntime();
    g_holes.clear();
    g_seen = 0u;
    for (int i = 0; i < kSlots; i++) { g_placed[i].visible = false; }
    g_play.seen = false;
    g_play.visible = false;
}

extern "C" void feega_hole(float x, float y, float w, float h) {
    g_holes.push_back(RectD{static_cast<double>(x), static_cast<double>(y), static_cast<double>(w), static_cast<double>(h)});
}

extern "C" void feega_end(void) {
    HWND host = root();
    for (int i = 0; i < kSlots; i++) {
        Clip &c = g_clips[i];
        if (!c.container) { continue; }
        if (!(g_seen & (1u << i))) {
            ShowWindow(c.container, SW_HIDE);
            c.lastVisible = false;
            c.hasVisible = true;
            continue;
        }
        if (host) { applyMask(c.container, c.clipOriginX, c.clipOriginY, c.regionKey); }
    }
    if (g_play.clip) {
        if (!g_play.seen || !g_play.visible || g_pageUrl.empty()) {
            ShowWindow(g_play.clip, SW_HIDE);
            if (g_play.close) {
                ShowWindow(g_play.close, SW_HIDE);
                g_play.closeShown = false;
            }
            if (g_play.shown) {
                g_play.shown = false;
                g_play.sessionLoaded = false;
                g_play.full = false;
                if (g_play.close) { ShowWindow(g_play.close, SW_HIDE); g_play.closeShown = false; }
                say("page\nplayhist\t0\t0");
                clearHoverNative(true);
            }
        } else {
            ShowWindow(g_play.clip, SW_SHOWNA);
            if (!g_play.shown) {
                g_play.shown = true;
                clearHoverNative(true);
                loadPlaySession();
            }
            applyPlayGeometry();
            if (g_play.full) { clearRegion(g_play.clip, g_play.regionKey); }
            else if (host) { applyMask(g_play.clip, g_play.originX, g_play.originY, g_play.regionKey); }
        }
    }
    if (g_mark && host) {
        markFront(host);
        updateMark();
    }
}

extern "C" void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible) {
    listenRuntime();
    HWND host = root();
    if (!host || w <= 0.0f || h <= 0.0f) { return; }
    if (!g_hooksInstalled) { setupHook(host); }
    if (slot == static_cast<uint32_t>(kPlaySlot)) {
        g_play.placed = Placed{x, y, w, h, cx, cy, cw, ch, visible != 0};
        g_play.seen = true;
        g_play.visible = visible != 0;
        if (!g_play.seen || !g_play.visible || g_pageUrl.empty()) { return; }
        ensurePlayWeb();
        if (!g_play.clip) { return; }
        if (!g_play.shown) {
            g_play.shown = true;
            g_play.sessionLoaded = false;
            clearHoverNative(true);
            loadPlaySession();
        }
        applyPlayGeometry();
        markFront(host);
        return;
    }
    if (slot >= static_cast<uint32_t>(kSlots)) { return; }
    int index = static_cast<int>(slot);
    g_placed[index] = Placed{x, y, w, h, cx, cy, cw, ch, visible != 0};
    if (g_pageUrl.empty()) { return; }
    ensureSlot(index);
    g_seen |= (1u << index);
    Clip &c = g_clips[index];
    if (!c.container) { return; }
    if (!visible) {
        ShowWindow(c.container, SW_HIDE);
        c.lastVisible = false;
        c.hasVisible = true;
        return;
    }
    ShowWindow(c.container, SW_SHOWNA);
    c.lastVisible = true;
    c.hasVisible = true;
    applyClipGeometry(index);
    if (c.lastVisible) { markFront(host); }
}

