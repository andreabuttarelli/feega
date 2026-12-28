#define _GNU_SOURCE
#include <gtk/gtk.h>
#include <gdk/gdkx.h>
#include <gio/gio.h>
#include <glib/guri.h>
#include <webkit2/webkit2.h>
#if defined(__has_include)
# if __has_include(<jsc/jsc.h>)
#  include <jsc/jsc.h>
# elif __has_include(<jsc/JSCValue.h>)
#  include <jsc/JSCValue.h>
# endif
#endif
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/extensions/shape.h>
#include <spawn.h>
#include <signal.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdarg.h>
#include <math.h>
#include <ctype.h>
#include <sys/wait.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <netinet/in.h>
#include <arpa/inet.h>

enum { FEEGA_SLOTS = 4, PLAY_SLOT = 300 };
static const double kWidths[FEEGA_SLOTS] = {1440.0, 390.0, 768.0, 1920.0};
static const guint HOVER_TIMEOUT_MS = 1500;
static const int READY_WAIT_MS = 5000;
static const int STOP_WAIT_MS = 4000;
static const useconds_t POLL_USEC = 50000;
static const int HEIGHT_WAIT_MS = 2000;

typedef struct {
    double x, y, w, h;
} FeegaRect;

typedef struct {
    double x, y, w, h, cx, cy, cw, ch;
    int visible;
} FeegaPlaced;

typedef struct {
    GtkWidget *win;
    GtkWidget *web;
    GtkWidget *overlay;
    GtkWidget *close_btn;
    GdkWindow *gdk;
    Window xid;
    char *url;
    double zoom_set;
    int gx, gy, gw, gh;
    int mapped;
} PageView;

typedef struct {
    char **v;
    size_t head;
    size_t len;
    size_t cap;
} StrQueue;

typedef struct {
    FeegaRect *v;
    size_t n;
    size_t cap;
} RectList;

typedef void (*JsDone)(JSCValue *value, void *data);

typedef struct {
    JsDone done;
    void *data;
} JsReq;

typedef struct {
    int slot;
    int seq;
} HoverTimer;

static PageView slots[FEEGA_SLOTS];
static PageView play;
static PageView bridge;
static FeegaPlaced placed[FEEGA_SLOTS];
static FeegaPlaced playPlaced;
static StrQueue inbox;
static FeegaRect *holes;
static size_t holes_len;
static size_t holes_cap;
static char *pageURL;
static char *engineRoute;
static char *bridgeURL;
static char *asked;
static char *hoverLastSent;
static uint32_t seen;
static int viewMode;
static int playSeen;
static int playVisible;
static int playShown;
static int playFull;
static int playSessionLoaded;
static int bridgeLoading;
static int playCssReady;
static int hoverShown;
static int hoverBusy;
static int hoverSlot = -1;
static double hoverX, hoverY, hoverW, hoverH;
static int hoverWantSlot = -1;
static double hoverWantX, hoverWantY;
static int hoverSeq;
static int hoverReq;
static Display *xdpy;
static Window parent_xid;
static Atom wm_pid_atom;
static double blood_scale = 1.0;
static int shape_ok;
static int shape_ev;
static int shape_err;
static int init_done;
static int gtk_ok;
static int filter_once;
static int listening;
static int runtimeStarted;
static int runtimeReady;
static int atexitDone;
static int enginePort;
static int bridgePort;
static pid_t enginePid = -1;
static pid_t servePid = -1;
static int engineStdin = -1;
static int serveStdin = -1;
static char *cliPath;
static char *servePath;
static char *distDir;
static Window hoverWin;
static int hoverWinMapped;
static int lastPtrValid;
static double lastPtrX;
static double lastPtrY;

static void ensure_init(void);
static void ensure_listen(void);
static int ensure_parent(void);
static void pump_gtk(void);
static void say(const char *text);
static void sayf(const char *fmt, ...);
static void reload_live(const char *route);
static void load_play_session(void);
static void apply_play(void);
static void set_play_full(int on);
static void update_mark(void);
static void clear_hover(int notify);
static void pump_hover(void);
static void parse_hover_result(int slot, int seq, int ok, double x, double y, double w, double h);
static void raise_order(void);
static void open_bridge(void);
static GdkFilterReturn gdk_filter(GdkXEvent *xevent, GdkEvent *event, gpointer data);
static void eval_js(GtkWidget *web, const char *script, JsDone done, void *data);
static void on_script_message(WebKitUserContentManager *manager, WebKitJavascriptResult *result, gpointer data);
static void on_load_changed(WebKitWebView *web, WebKitLoadEvent ev, gpointer data);
static GtkWidget *on_create_web_view(WebKitWebView *web, WebKitNavigationAction *action, gpointer data);
static GtkWidget *make_webview(const char *inspect);
static gboolean height_timer(gpointer data);
static void on_height_result(JSCValue *value, void *data);
static gboolean hover_timeout_cb(gpointer data);
static void update_hover_at(double x, double y);
static void poll_hover(void);
static void page_show(PageView *p);
static void page_hide(PageView *p);
static int make_shell_window(PageView *p, GtkWidget *content);
static void ensure_slot(int i);
static void ensure_play(void);
static void slot_apply_geometry(int i);
static void slot_apply_shape(int i);
static void on_play_close(GtkButton *b, gpointer data);
static void handle_play_op(const char *op);
static void handle_command(const char *what);
static int start_runtime(void);
static void stop_runtime(void);
static void cleanup_runtime(void);
static void on_signal(int sig);
static void install_gdk_filter(void);

static const char *kInspect =
"window.__feegaAt = (slot, x, y, hover, seq) => {"
" const id = (window.__feegaId = (window.__feegaId || 0) + 1);"
" const hear = (e) => {"
"  if (e.data?.type !== 'feega:inspect:result' || e.data.id !== id) return;"
"  removeEventListener('message', hear);"
"  const r = e.data.result ?? null;"
"  window.webkit.messageHandlers.feega.postMessage({"
"   slot, hover: !!hover, seq: seq || 0, result: JSON.stringify(r),"
"   has: !!(r && r.source && r.rect),"
"   file: (r && r.source && r.source.file) || '',"
"   x: (r && r.rect && typeof r.rect.x === 'number') ? r.rect.x : 0,"
"   y: (r && r.rect && typeof r.rect.y === 'number') ? r.rect.y : 0,"
"   w: (r && r.rect && typeof r.rect.width === 'number') ? r.rect.width : 0,"
"   h: (r && r.rect && typeof r.rect.height === 'number') ? r.rect.height : 0"
"  });"
" };"
" addEventListener('message', hear);"
" postMessage({ type: 'feega:inspect', id, x, y }, '*');"
"};";

static void queue_push(StrQueue *q, const char *s) {
    if (q->len == q->cap) {
        if (q->head > 0) {
            size_t live = q->len - q->head;
            memmove(q->v, q->v + q->head, live * sizeof(char *));
            q->len = live;
            q->head = 0;
        }
        if (q->len == q->cap) {
            size_t next = q->cap ? q->cap * 2 : 16;
            q->v = g_renew(char *, q->v, next);
            q->cap = next;
        }
    }
    q->v[q->len++] = g_strdup(s);
}

static char *queue_pop(StrQueue *q) {
    if (q->head >= q->len) { return NULL; }
    char *s = q->v[q->head];
    q->v[q->head++] = NULL;
    if (q->head == q->len) { q->head = 0; q->len = 0; }
    return s;
}

static void set_str(char **dst, const char *src) {
    g_free(*dst);
    *dst = (src && *src) ? g_strdup(src) : NULL;
}

static void holes_add(double x, double y, double w, double h) {
    if (holes_len == holes_cap) {
        holes_cap = holes_cap ? holes_cap * 2 : 16;
        holes = g_renew(FeegaRect, holes, holes_cap);
    }
    holes[holes_len++] = (FeegaRect){x, y, w, h};
}

static void rl_add(RectList *l, FeegaRect r) {
    if (r.w <= 0.0 || r.h <= 0.0) { return; }
    if (l->n == l->cap) {
        l->cap = l->cap ? l->cap * 2 : 8;
        l->v = g_renew(FeegaRect, l->v, l->cap);
    }
    l->v[l->n++] = r;
}

static void rl_free(RectList *l) {
    g_free(l->v);
    l->v = NULL;
    l->n = 0;
    l->cap = 0;
}

static void rl_subtract(RectList *l, FeegaRect h) {
    if (h.w <= 0.0 || h.h <= 0.0) { return; }
    RectList out = {0};
    for (size_t i = 0; i < l->n; i++) {
        FeegaRect r = l->v[i];
        double x0 = fmax(r.x, h.x);
        double y0 = fmax(r.y, h.y);
        double x1 = fmin(r.x + r.w, h.x + h.w);
        double y1 = fmin(r.y + r.h, h.y + h.h);
        if (x1 <= x0 || y1 <= y0) { rl_add(&out, r); continue; }
        rl_add(&out, (FeegaRect){r.x, r.y, r.w, y0 - r.y});
        rl_add(&out, (FeegaRect){r.x, y1, r.w, (r.y + r.h) - y1});
        rl_add(&out, (FeegaRect){r.x, y0, x0 - r.x, y1 - y0});
        rl_add(&out, (FeegaRect){x1, y0, (r.x + r.w) - x1, y1 - y0});
    }
    rl_free(l);
    *l = out;
}

static FeegaRect rect_intersect(FeegaRect a, FeegaRect b) {
    double x0 = fmax(a.x, b.x);
    double y0 = fmax(a.y, b.y);
    double x1 = fmin(a.x + a.w, b.x + b.w);
    double y1 = fmin(a.y + a.h, b.y + b.h);
    if (x1 <= x0 || y1 <= y0) { return (FeegaRect){0.0, 0.0, 0.0, 0.0}; }
    return (FeegaRect){x0, y0, x1 - x0, y1 - y0};
}

static void subtract_holes(RectList *rl) {
    for (size_t i = 0; i < holes_len; i++) { rl_subtract(rl, holes[i]); }
}

static int build_xrects(const RectList *rl, double ox, double oy, double scale, XRectangle **out) {
    XRectangle *arr = g_new0(XRectangle, rl->n ? rl->n : 1);
    int n = 0;
    for (size_t i = 0; i < rl->n; i++) {
        FeegaRect r = rl->v[i];
        int l = (int)lround((r.x - ox) * scale);
        int t = (int)lround((r.y - oy) * scale);
        int rr = (int)lround((r.x + r.w - ox) * scale);
        int bb = (int)lround((r.y + r.h - oy) * scale);
        if (rr <= l) { rr = l + 1; }
        if (bb <= t) { bb = t + 1; }
        if (rr <= 0 || bb <= 0) { continue; }
        if (l < 0) { l = 0; }
        if (t < 0) { t = 0; }
        if (l > 32767 || t > 32767) { continue; }
        if (rr > 32767) { rr = 32767; }
        if (bb > 32767) { bb = 32767; }
        if (rr <= l || bb <= t) { continue; }
        arr[n].x = (short)l;
        arr[n].y = (short)t;
        arr[n].width = (unsigned short)(rr - l);
        arr[n].height = (unsigned short)(bb - t);
        n++;
    }
    *out = arr;
    return n;
}

static void shape_both(Window xid, const XRectangle *arr, int n) {
    if (!shape_ok) { return; }
    XShapeCombineRectangles(xdpy, xid, ShapeBounding, 0, 0, (XRectangle *)arr, n, ShapeSet, Unsorted);
    XShapeCombineRectangles(xdpy, xid, ShapeInput, 0, 0, (XRectangle *)arr, n, ShapeSet, Unsorted);
}

static void shape_bounding(Window xid, const XRectangle *arr, int n) {
    if (!shape_ok) { return; }
    XShapeCombineRectangles(xdpy, xid, ShapeBounding, 0, 0, (XRectangle *)arr, n, ShapeSet, Unsorted);
}

static void shape_empty_input(Window xid) {
    if (!shape_ok) { return; }
    XRectangle none = {0, 0, 0, 0};
    XShapeCombineRectangles(xdpy, xid, ShapeInput, 0, 0, &none, 0, ShapeSet, Unsorted);
}

static void wake_ui(void) {
    if (!xdpy || !parent_xid) { return; }
    XEvent ev;
    memset(&ev, 0, sizeof(ev));
    ev.type = Expose;
    ev.xexpose.display = xdpy;
    ev.xexpose.window = parent_xid;
    ev.xexpose.count = 0;
    XSendEvent(xdpy, parent_xid, False, ExposureMask, &ev);
    XFlush(xdpy);
}

static void say_track_route(const char *text) {
    if (strncmp(text, "engine\napp\t", 11) == 0) {
        char *copy = g_strdup(text + 11);
        char *nl = strchr(copy, '\n');
        if (nl) { *nl = '\0'; }
        char *save = NULL;
        char *url = strtok_r(copy, "\t", &save);
        char *name = url ? strtok_r(NULL, "\t", &save) : NULL;
        char *route = name ? strtok_r(NULL, "\t", &save) : NULL;
        const char *nextURL = url ? url : "";
        const char *nextRoute = (route && *route) ? route : "/";
        const char *oldURL = pageURL ? pageURL : "";
        const char *oldRoute = engineRoute ? engineRoute : "";
        int changed = strcmp(oldURL, nextURL) != 0 || strcmp(oldRoute, nextRoute) != 0;
        set_str(&pageURL, nextURL);
        set_str(&engineRoute, nextRoute);
        if (changed) {
            reload_live(engineRoute);
            if (playShown && !playSessionLoaded) { load_play_session(); }
        }
        g_free(copy);
        return;
    }
    if (strncmp(text, "engine\nlink\t", 12) == 0) {
        if (strncmp(text + 12, "closed", 6) == 0) { set_str(&pageURL, NULL); }
    }
}

static void say(const char *text) {
    if (!text) { return; }
    queue_push(&inbox, text);
    say_track_route(text);
    wake_ui();
}

static void sayf(const char *fmt, ...) {
    va_list ap;
    va_start(ap, fmt);
    char *text = g_strdup_vprintf(fmt, ap);
    va_end(ap);
    say(text);
    g_free(text);
}

static char *resolved_url(const char *route) {
    if (!pageURL || !*pageURL) { return NULL; }
    const char *r = (route && *route) ? route : "/";
    return g_uri_resolve_relative(pageURL, r, G_URI_FLAGS_PARSE_RELAXED, NULL);
}

static void reload_live(const char *route) {
    char *url = resolved_url(route);
    if (!url) { return; }
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
        PageView *p = &slots[slot];
        if (!p->win || !p->web) { continue; }
        if (p->url && strcmp(p->url, url) == 0) { continue; }
        set_str(&p->url, url);
        webkit_web_view_load_uri(WEBKIT_WEB_VIEW(p->web), url);
    }
    g_free(url);
}

static void load_play_session(void) {
    if (!play.web || playSessionLoaded) { return; }
    char *url = resolved_url(engineRoute);
    if (!url) { return; }
    playSessionLoaded = 1;
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(play.web), url);
    g_free(url);
}

static void send_play_hist(void) {
    if (!play.web) { return; }
    int back = webkit_web_view_can_go_back(WEBKIT_WEB_VIEW(play.web)) ? 1 : 0;
    int fwd = webkit_web_view_can_go_forward(WEBKIT_WEB_VIEW(play.web)) ? 1 : 0;
    sayf("page\nplayhist\t%d\t%d", back, fwd);
}

static void pump_gtk(void) {
    if (!gtk_ok) { return; }
    int guard = 0;
    while (gtk_events_pending() && guard++ < 256) { gtk_main_iteration_do(FALSE); }
}

static void force_x11(void) {
    if (getenv("DISPLAY")) {
        if (getenv("WAYLAND_DISPLAY")) { unsetenv("WAYLAND_DISPLAY"); }
        setenv("GDK_BACKEND", "x11", 1);
    }
}

static double read_scale(void) {
    double dpi = 96.0;
    Window root = DefaultRootWindow(xdpy);
    Atom res = XInternAtom(xdpy, "RESOURCE_MANAGER", False);
    Atom type;
    int fmt;
    unsigned long n = 0, after = 0;
    unsigned char *data = NULL;
    if (XGetWindowProperty(xdpy, root, res, 0, 8192, False, XA_STRING, &type, &fmt, &n, &after, &data) == Success && data) {
        char *p = strstr((char *)data, "Xft.dpi");
        if (p) {
            p += 7;
            while (*p == ' ' || *p == '\t' || *p == ':') { p++; }
            char *end = NULL;
            double v = strtod(p, &end);
            if (end != p && v > 0.0) { dpi = v; }
        }
        XFree(data);
    }
    double sc = dpi / 96.0;
    if (!(sc >= 1.0)) { sc = 1.0; }
    if (sc > 4.0) { sc = 4.0; }
    return sc;
}

static int window_owned(Window w) {
    if (w == 0) { return 0; }
    if (hoverWin && w == hoverWin) { return 1; }
    if (bridge.xid && w == bridge.xid) { return 1; }
    if (play.xid && w == play.xid) { return 1; }
    for (int i = 0; i < FEEGA_SLOTS; i++) { if (slots[i].xid && w == slots[i].xid) { return 1; } }
    return 0;
}

static int window_has_pid(Display *d, Window w, Atom pid_atom) {
    Atom type;
    int fmt;
    unsigned long n = 0, after = 0;
    unsigned char *data = NULL;
    if (XGetWindowProperty(d, w, pid_atom, 0, 1, False, XA_CARDINAL, &type, &fmt, &n, &after, &data) != Success || !data) { return 0; }
    int match = type == XA_CARDINAL && fmt == 32 && n == 1 && *(unsigned long *)data == (unsigned long)getpid();
    XFree(data);
    return match;
}

static Window find_parent_rec(Display *d, Window w, Atom pid_atom, int depth) {
    if (depth > 8) { return 0; }
    Window root_ret, parent_ret;
    Window *kids = NULL;
    unsigned int n = 0;
    if (!XQueryTree(d, w, &root_ret, &parent_ret, &kids, &n)) { return 0; }
    Window found = 0;
    for (unsigned int i = 0; i < n && !found; i++) {
        Window c = kids[i];
        if (!window_owned(c) && window_has_pid(d, c, pid_atom)) {
            XWindowAttributes a;
            if (XGetWindowAttributes(d, c, &a) && a.map_state == IsViewable && a.width >= 100 && a.height >= 100) { found = c; }
        }
        if (!found) { found = find_parent_rec(d, c, pid_atom, depth + 1); }
    }
    if (kids) { XFree(kids); }
    return found;
}

static int ensure_parent(void) {
    if (parent_xid) { return 1; }
    if (!xdpy) { return 0; }
    if (!wm_pid_atom) { wm_pid_atom = XInternAtom(xdpy, "_NET_WM_PID", False); }
    Window root = DefaultRootWindow(xdpy);
    Window found = find_parent_rec(xdpy, root, wm_pid_atom, 0);
    if (!found) { return 0; }
    parent_xid = found;
    blood_scale = read_scale();
    return 1;
}

static void ensure_init(void) {
    if (init_done) { return; }
    init_done = 1;
    force_x11();
    if (!gtk_init_check(NULL, NULL)) {
        fprintf(stderr, "blood: GTK could not open a display\n");
        return;
    }
    gtk_ok = 1;
    xdpy = XOpenDisplay(NULL);
    if (!xdpy) {
        fprintf(stderr, "blood: X11 display unavailable; live pages need X11 or XWayland\n");
        return;
    }
    shape_ok = XShapeQueryExtension(xdpy, &shape_ev, &shape_err);
}

static void install_gdk_filter(void) {
    if (filter_once || !gtk_ok) { return; }
    filter_once = 1;
    gdk_window_add_filter(NULL, gdk_filter, NULL);
}

static void ensure_listen(void) {
    if (listening) { return; }
    listening = 1;
    ensure_init();
    if (!engineRoute) { engineRoute = g_strdup("/"); }
    if (!gtk_ok || !xdpy) { return; }
    install_gdk_filter();
    start_runtime();
}

static char *node_binary(void) {
    const char *cands[] = {"/usr/bin/node", "/usr/local/bin/node", NULL};
    for (int i = 0; cands[i]; i++) {
        if (access(cands[i], X_OK) == 0) { return g_strdup(cands[i]); }
    }
    return g_strdup("node");
}

static int is_regular_file(const char *path) {
    struct stat st;
    return stat(path, &st) == 0 && S_ISREG(st.st_mode);
}

static int is_dir_path(const char *path) {
    struct stat st;
    return stat(path, &st) == 0 && S_ISDIR(st.st_mode);
}

static char *exe_dir(void) {
    char buf[4096];
    ssize_t n = readlink("/proc/self/exe", buf, sizeof(buf) - 1);
    if (n <= 0) { return NULL; }
    buf[n] = '\0';
    char *slash = strrchr(buf, '/');
    if (!slash) { return NULL; }
    *slash = '\0';
    return g_strdup(buf);
}

static char *find_file(const char * const *relatives, int nrel) {
    char *roots[2] = {g_get_current_dir(), exe_dir()};
    char *found = NULL;
    for (int ri = 0; ri < 2 && !found; ri++) {
        if (!roots[ri]) { continue; }
        char *dir = g_strdup(roots[ri]);
        for (int depth = 0; depth < 12 && dir; depth++) {
            for (int k = 0; k < nrel; k++) {
                char *path = g_build_filename(dir, relatives[k], NULL);
                if (is_regular_file(path)) { found = path; break; }
                g_free(path);
            }
            if (found) { break; }
            char *parent = g_path_get_dirname(dir);
            if (strcmp(parent, dir) == 0) { g_free(parent); g_free(dir); dir = NULL; break; }
            g_free(dir);
            dir = parent;
        }
        g_free(dir);
    }
    g_free(roots[0]);
    g_free(roots[1]);
    return found;
}

static char *find_dist(const char * const *relatives, int nrel) {
    char *roots[2] = {g_get_current_dir(), exe_dir()};
    char *found = NULL;
    for (int ri = 0; ri < 2 && !found; ri++) {
        if (!roots[ri]) { continue; }
        char *dir = g_strdup(roots[ri]);
        for (int depth = 0; depth < 12 && dir; depth++) {
            for (int k = 0; k < nrel; k++) {
                char *path = g_build_filename(dir, relatives[k], NULL);
                char *index = g_build_filename(path, "index.html", NULL);
                int ok = is_regular_file(index);
                g_free(index);
                if (ok) { found = path; break; }
                g_free(path);
            }
            if (found) { break; }
            char *parent = g_path_get_dirname(dir);
            if (strcmp(parent, dir) == 0) { g_free(parent); g_free(dir); dir = NULL; break; }
            g_free(dir);
            dir = parent;
        }
        g_free(dir);
    }
    g_free(roots[0]);
    g_free(roots[1]);
    return found;
}

static pid_t spawn_program(char **argv, char **envp, int *stdin_out) {
    int fds[2];
    if (pipe(fds) != 0) { return -1; }
    fcntl(fds[1], F_SETFD, FD_CLOEXEC);
    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, fds[0], STDIN_FILENO);
    posix_spawn_file_actions_addclose(&actions, fds[0]);
    posix_spawn_file_actions_addclose(&actions, fds[1]);
    posix_spawnattr_t attr;
    posix_spawnattr_init(&attr);
    posix_spawnattr_setflags(&attr, POSIX_SPAWN_SETPGROUP);
    posix_spawnattr_setpgroup(&attr, 0);
    pid_t pid = -1;
    int rc = posix_spawnp(&pid, argv[0], &actions, &attr, argv, envp);
    posix_spawn_file_actions_destroy(&actions);
    posix_spawnattr_destroy(&attr);
    close(fds[0]);
    if (rc != 0) {
        close(fds[1]);
        fprintf(stderr, "blood: spawn %s: %s\n", argv[0], strerror(rc));
        return -1;
    }
    *stdin_out = fds[1];
    return pid;
}

static int listen_port(int *keepFd) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) { return 0; }
    int yes = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = 0;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0 || listen(fd, 1) != 0) {
        close(fd);
        return 0;
    }
    socklen_t len = sizeof(addr);
    if (getsockname(fd, (struct sockaddr *)&addr, &len) != 0) { close(fd); return 0; }
    if (keepFd) { *keepFd = fd; } else { close(fd); }
    return ntohs(addr.sin_port);
}

static int port_open(int port) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) { return 0; }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    int rc = connect(fd, (struct sockaddr *)&addr, sizeof(addr));
    close(fd);
    return rc == 0;
}

static int wait_port(int port, int timeout_ms, pid_t *pidp) {
    gint64 deadline = g_get_monotonic_time() + (gint64)timeout_ms * 1000;
    while (g_get_monotonic_time() < deadline) {
        if (port_open(port)) { return 1; }
        if (pidp && *pidp > 0) {
            int status = 0;
            pid_t w = waitpid(*pidp, &status, WNOHANG);
            if (w == *pidp) { *pidp = -1; return 0; }
        }
        usleep(POLL_USEC);
    }
    return 0;
}

static char *expand_tilde(const char *arg) {
    if (arg[0] == '~' && (arg[1] == '/' || arg[1] == '\0')) {
        const char *home = getenv("HOME");
        if (home) { return g_build_filename(home, arg[1] ? arg + 2 : "", NULL); }
    }
    return g_strdup(arg);
}

static char *folder_from_args(void) {
    char buf[65536];
    int fd = open("/proc/self/cmdline", O_RDONLY);
    if (fd < 0) { return NULL; }
    ssize_t n = read(fd, buf, sizeof(buf) - 1);
    close(fd);
    if (n <= 0) { return NULL; }
    buf[n] = '\0';
    char *cwd = g_get_current_dir();
    int idx = 0;
    char *p = buf;
    while (p < buf + n) {
        size_t len = strlen(p);
        if (idx > 0 && len > 0 && p[0] != '-') {
            char *exp = expand_tilde(p);
            char *path = g_path_is_absolute(exp) ? g_strdup(exp) : g_build_filename(cwd, exp, NULL);
            g_free(exp);
            char *canon = g_canonicalize_filename(path, NULL);
            g_free(path);
            if (is_dir_path(canon)) {
                g_free(cwd);
                return canon;
            }
            fprintf(stderr, "blood: not a folder: %s\n", canon);
            g_free(canon);
            g_free(cwd);
            return NULL;
        }
        idx++;
        p += len + 1;
    }
    g_free(cwd);
    return NULL;
}

static char *choose_folder(void) {
    if (!gtk_ok) { return NULL; }
    GtkWidget *dlg = gtk_file_chooser_dialog_new("Open", NULL, GTK_FILE_CHOOSER_ACTION_SELECT_FOLDER,
        "_Cancel", GTK_RESPONSE_CANCEL, "_Open", GTK_RESPONSE_ACCEPT, NULL);
    gtk_file_chooser_set_local_only(GTK_FILE_CHOOSER(dlg), TRUE);
    gtk_file_chooser_set_select_multiple(GTK_FILE_CHOOSER(dlg), FALSE);
    GtkWidget *confirm = gtk_dialog_get_widget_for_response(GTK_DIALOG(dlg), GTK_RESPONSE_ACCEPT);
    if (confirm) { gtk_button_set_label(GTK_BUTTON(confirm), "Open"); }
    char *path = NULL;
    if (gtk_dialog_run(GTK_DIALOG(dlg)) == GTK_RESPONSE_ACCEPT) {
        path = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dlg));
    }
    gtk_widget_destroy(dlg);
    return path;
}

static void on_signal(int sig) {
    if (engineStdin >= 0) { close(engineStdin); engineStdin = -1; }
    if (serveStdin >= 0) { close(serveStdin); serveStdin = -1; }
    if (enginePid > 0) { kill(-enginePid, SIGTERM); kill(enginePid, SIGTERM); }
    if (servePid > 0) { kill(-servePid, SIGTERM); kill(servePid, SIGTERM); }
    _exit(128 + sig);
}

static void stop_child(pid_t *pidp, int *stdinp) {
    pid_t pid = *pidp;
    if (pid <= 0) { return; }
    if (*stdinp >= 0) { close(*stdinp); *stdinp = -1; }
    kill(-pid, SIGTERM);
    kill(pid, SIGTERM);
    gint64 deadline = g_get_monotonic_time() + (gint64)STOP_WAIT_MS * 1000;
    int dead = 0;
    while (g_get_monotonic_time() < deadline) {
        int status = 0;
        pid_t w = waitpid(pid, &status, WNOHANG);
        if (w == pid || (w < 0 && errno == ECHILD)) { dead = 1; break; }
        usleep(POLL_USEC);
    }
    if (!dead) {
        kill(-pid, SIGKILL);
        kill(pid, SIGKILL);
        int status = 0;
        waitpid(pid, &status, 0);
    }
    kill(-pid, SIGKILL);
    *pidp = -1;
}

static void stop_runtime(void) {
    stop_child(&servePid, &serveStdin);
    stop_child(&enginePid, &engineStdin);
}

static void cleanup_runtime(void) {
    stop_runtime();
}

static int start_runtime(void) {
    if (runtimeStarted) { return runtimeReady; }
    runtimeStarted = 1;
    const char *preset = getenv("FEEGA_BRIDGE");
    if (preset && *preset) {
        set_str(&bridgeURL, preset);
        runtimeReady = 1;
        return 1;
    }
    const char *file_rels[] = {"npx/dist/cli.cjs", "../../npx/dist/cli.cjs"};
    const char *serve_rels[] = {"feega/web/serve.mjs", "../feega/web/serve.mjs", "serve.mjs"};
    const char *dist_rels[] = {"feega/build/web/dist", "experiments/blood/feega/build/web/dist", "../feega/build/web/dist", "web"};
    cliPath = find_file(file_rels, 2);
    servePath = find_file(serve_rels, 3);
    distDir = find_dist(dist_rels, 4);
    if (!cliPath) { fprintf(stderr, "blood: npx/dist/cli.cjs not found\n"); return 0; }
    if (!servePath) { fprintf(stderr, "blood: feega/web/serve.mjs not found\n"); return 0; }
    if (!distDir) { fprintf(stderr, "blood: feega/build/web/dist not found\n"); return 0; }
    char *folder = folder_from_args();
    if (!folder) { folder = choose_folder(); }
    if (!folder) { fprintf(stderr, "blood: no project folder\n"); return 0; }
    int fd1 = -1, fd2 = -1;
    enginePort = listen_port(&fd1);
    bridgePort = listen_port(&fd2);
    if (fd1 >= 0) { close(fd1); }
    if (fd2 >= 0) { close(fd2); }
    if (!enginePort || !bridgePort || enginePort == bridgePort) {
        fprintf(stderr, "blood: no free port\n");
        g_free(folder);
        return 0;
    }
    char *node = node_binary();
    char *engine_url = g_strdup_printf("http://127.0.0.1:%d", enginePort);
    gchar **envp = g_get_environ();
    envp = g_environ_setenv(envp, "FEEGA_STOP_ON_STDIN_END", "1", TRUE);
    envp = g_environ_setenv(envp, "FEEGA_TELEMETRY", "0", TRUE);
    envp = g_environ_setenv(envp, "DO_NOT_TRACK", "1", TRUE);
    envp = g_environ_setenv(envp, "FEEGA_ENGINE", engine_url, TRUE);
    char port1[16], port2[16];
    snprintf(port1, sizeof(port1), "%d", enginePort);
    snprintf(port2, sizeof(port2), "%d", bridgePort);
    char *engine_argv[] = {node, cliPath, folder, "--no-open", "--port", port1, NULL};
    char *serve_argv[] = {node, servePath, distDir, port2, NULL};
    enginePid = spawn_program(engine_argv, envp, &engineStdin);
    if (enginePid <= 0) {
        fprintf(stderr, "blood: engine did not start\n");
        g_strfreev(envp);
        g_free(node);
        g_free(engine_url);
        g_free(folder);
        return 0;
    }
    servePid = spawn_program(serve_argv, envp, &serveStdin);
    if (servePid <= 0) {
        fprintf(stderr, "blood: bridge server did not start\n");
        stop_runtime();
        g_strfreev(envp);
        g_free(node);
        g_free(engine_url);
        g_free(folder);
        return 0;
    }
    if (!wait_port(bridgePort, READY_WAIT_MS, &servePid)) {
        fprintf(stderr, "blood: bridge server did not answer\n");
        stop_runtime();
        g_strfreev(envp);
        g_free(node);
        g_free(engine_url);
        g_free(folder);
        return 0;
    }
    char *burl = g_strdup_printf("http://127.0.0.1:%d/bridge.html", bridgePort);
    set_str(&bridgeURL, burl);
    g_free(burl);
    if (!atexitDone) {
        atexitDone = 1;
        atexit(cleanup_runtime);
        signal(SIGTERM, on_signal);
        signal(SIGINT, on_signal);
        signal(SIGHUP, on_signal);
    }
    g_strfreev(envp);
    g_free(node);
    g_free(engine_url);
    g_free(folder);
    runtimeReady = 1;
    return 1;
}

static void eval_done(GObject *object, GAsyncResult *result, gpointer data) {
    JsReq *req = data;
    GError *error = NULL;
    JSCValue *value = webkit_web_view_evaluate_javascript_finish(WEBKIT_WEB_VIEW(object), result, &error);
    if (error) { g_error_free(error); }
    if (req->done) { req->done(value, req->data); }
    if (value) { g_object_unref(value); }
    g_free(req);
}

static void eval_js(GtkWidget *web, const char *script, JsDone done, void *data) {
    if (!web) { return; }
    JsReq *req = g_new0(JsReq, 1);
    req->done = done;
    req->data = data;
    webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(web), script, -1, NULL, NULL, NULL, eval_done, req);
}

static char *js_string_prop(JSCValue *obj, const char *name) {
    JSCValue *p = jsc_value_object_get_property(obj, name);
    if (!p) { return NULL; }
    char *out = NULL;
    if (jsc_value_is_string(p)) { out = jsc_value_to_string(p); }
    g_object_unref(p);
    return out;
}

static double js_number_prop(JSCValue *obj, const char *name) {
    JSCValue *p = jsc_value_object_get_property(obj, name);
    if (!p) { return 0.0; }
    double v = 0.0;
    if (jsc_value_is_number(p)) { v = jsc_value_to_double(p); }
    g_object_unref(p);
    return v;
}

static int js_int_prop(JSCValue *obj, const char *name) {
    JSCValue *p = jsc_value_object_get_property(obj, name);
    if (!p) { return 0; }
    int v = 0;
    if (jsc_value_is_number(p)) { v = jsc_value_to_int32(p); }
    g_object_unref(p);
    return v;
}

static int js_bool_prop(JSCValue *obj, const char *name) {
    JSCValue *p = jsc_value_object_get_property(obj, name);
    if (!p) { return 0; }
    int v = 0;
    if (jsc_value_is_boolean(p)) { v = jsc_value_to_boolean(p) ? 1 : 0; }
    g_object_unref(p);
    return v;
}

static void on_script_message(WebKitUserContentManager *manager, WebKitJavascriptResult *result, gpointer data) {
    (void)manager;
    (void)data;
    if (!result) { return; }
    JSCValue *body = webkit_javascript_result_get_js_value(result);
    if (!body) { return; }
    if (jsc_value_is_string(body)) {
        char *s = jsc_value_to_string(body);
        if (s) { say(s); g_free(s); }
        return;
    }
    if (!jsc_value_is_object(body)) { return; }
    int hover = js_bool_prop(body, "hover");
    int slot = js_int_prop(body, "slot");
    if (hover) {
        int seq = js_int_prop(body, "seq");
        int has = js_bool_prop(body, "has");
        char *file = js_string_prop(body, "file");
        int ok = has && file && file[0] && file[0] != '(';
        double x = js_number_prop(body, "x");
        double y = js_number_prop(body, "y");
        double w = js_number_prop(body, "w");
        double h = js_number_prop(body, "h");
        g_free(file);
        parse_hover_result(slot, seq, ok, x, y, w, h);
        return;
    }
    char *res = js_string_prop(body, "result");
    if (bridge.web) {
        char *script = g_strdup_printf("feegaPick(%d, %s)", slot, (res && *res) ? res : "null");
        eval_js(bridge.web, script, NULL, NULL);
        g_free(script);
    }
    g_free(res);
}

static void on_load_changed(WebKitWebView *web, WebKitLoadEvent ev, gpointer data) {
    (void)data;
    if (bridge.web && (GtkWidget *)web == bridge.web) {
        if (ev == WEBKIT_LOAD_FINISHED) { bridgeLoading = 0; }
        else if (ev == WEBKIT_LOAD_STARTED) { bridgeLoading = 1; }
        return;
    }
    if (play.web && (GtkWidget *)web == play.web) {
        if (ev == WEBKIT_LOAD_FINISHED) { send_play_hist(); }
        return;
    }
    for (int i = 0; i < FEEGA_SLOTS; i++) {
        if (slots[i].web && (GtkWidget *)web == slots[i].web) {
            if (ev == WEBKIT_LOAD_FINISHED) { g_timeout_add(HEIGHT_WAIT_MS, height_timer, GINT_TO_POINTER(i)); }
            return;
        }
    }
}

static GtkWidget *on_create_web_view(WebKitWebView *web, WebKitNavigationAction *action, gpointer data) {
    (void)data;
    WebKitURIRequest *req = webkit_navigation_action_get_request(action);
    if (req) {
        const char *uri = webkit_uri_request_get_uri(req);
        if (uri) { webkit_web_view_load_uri(web, uri); }
    }
    return NULL;
}

static gboolean height_timer(gpointer data) {
    int slot = GPOINTER_TO_INT(data);
    if (slot >= 0 && slot < FEEGA_SLOTS && slots[slot].web) {
        eval_js(slots[slot].web, "document.documentElement.scrollHeight", on_height_result, data);
    }
    return G_SOURCE_REMOVE;
}

static void on_height_result(JSCValue *value, void *data) {
    if (!value || !jsc_value_is_number(value)) { return; }
    double h = jsc_value_to_double(value);
    if (!(h > 0.0) || !isfinite(h)) { return; }
    sayf("engine\theight\t%d\t%d", GPOINTER_TO_INT(data), (int)lround(h));
}

static GtkWidget *make_webview(const char *inspect) {
    WebKitUserContentManager *uc = webkit_user_content_manager_new();
    g_signal_connect(uc, "script-message-received::feega", G_CALLBACK(on_script_message), NULL);
    webkit_user_content_manager_register_script_message_handler(uc, "feega");
    if (inspect) {
        WebKitUserScript *us = webkit_user_script_new(inspect, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_END, NULL, NULL);
        webkit_user_content_manager_add_script(uc, us);
        webkit_user_script_unref(us);
    }
    GtkWidget *web = webkit_web_view_new_with_user_content_manager(uc);
    g_object_unref(uc);
    g_signal_connect(web, "load-changed", G_CALLBACK(on_load_changed), NULL);
    g_signal_connect(web, "create", G_CALLBACK(on_create_web_view), NULL);
    return web;
}

static void clear_hover(int notify) {
    hoverWantSlot = -1;
    hoverWantX = 0.0;
    hoverWantY = 0.0;
    hoverBusy = 0;
    hoverReq = ++hoverSeq;
    lastPtrValid = 0;
    if (hoverShown) {
        hoverShown = 0;
        g_free(hoverLastSent);
        hoverLastSent = NULL;
        if (notify) { say("page\nhover"); }
    }
    update_mark();
}

static void parse_hover_result(int slot, int seq, int ok, double x, double y, double w, double h) {
    if (seq != hoverReq || seq <= 0) { return; }
    hoverBusy = 0;
    if (ok && viewMode == 1 && !playShown) {
        hoverShown = 1;
        hoverSlot = slot;
        hoverX = x;
        hoverY = y;
        hoverW = w;
        hoverH = h;
        char *row = g_strdup_printf("page\nhover\t%d\t%.2f\t%.2f\t%.2f\t%.2f", slot, x, y, w, h);
        if (!hoverLastSent || strcmp(row, hoverLastSent) != 0) {
            g_free(hoverLastSent);
            hoverLastSent = row;
            say(row);
        } else {
            g_free(row);
        }
    } else if (hoverShown) {
        hoverShown = 0;
        g_free(hoverLastSent);
        hoverLastSent = NULL;
        say("page\nhover");
    }
    update_mark();
    pump_hover();
}

static gboolean hover_timeout_cb(gpointer data) {
    HoverTimer *t = data;
    if (t->seq == hoverReq && hoverBusy) {
        hoverBusy = 0;
        parse_hover_result(t->slot, t->seq, 0, 0.0, 0.0, 0.0, 0.0);
    }
    g_free(t);
    return G_SOURCE_REMOVE;
}

static void pump_hover(void) {
    if (hoverBusy || playShown || viewMode != 1 || hoverWantSlot < 0 || hoverWantSlot >= FEEGA_SLOTS || !slots[hoverWantSlot].web) { return; }
    int slot = hoverWantSlot;
    double x = hoverWantX, y = hoverWantY;
    hoverWantSlot = -1;
    hoverBusy = 1;
    int seq = ++hoverSeq;
    hoverReq = seq;
    char *script = g_strdup_printf("window.__feegaAt && window.__feegaAt(%d,%.3f,%.3f,1,%d)", slot, x, y, seq);
    eval_js(slots[slot].web, script, NULL, NULL);
    g_free(script);
    HoverTimer *t = g_new(HoverTimer, 1);
    t->slot = slot;
    t->seq = seq;
    g_timeout_add(HOVER_TIMEOUT_MS, hover_timeout_cb, t);
}

static int point_in_holes(double x, double y) {
    for (size_t i = 0; i < holes_len; i++) {
        FeegaRect r = holes[i];
        if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) { return 1; }
    }
    return 0;
}

static void update_hover_at(double x, double y) {
    if (viewMode != 1 || playShown) { clear_hover(1); return; }
    if (point_in_holes(x, y)) { clear_hover(1); return; }
    for (int i = 0; i < FEEGA_SLOTS; i++) {
        FeegaPlaced q = placed[i];
        if (!q.visible || q.w <= 0.0 || q.h <= 0.0) { continue; }
        if (!slots[i].win || !slots[i].web) { continue; }
        double left = fmax(q.x, q.cx);
        double top = fmax(q.y, q.cy);
        double right = fmin(q.x + q.w, q.cx + q.cw);
        double bottom = fmin(q.y + q.h, q.cy + q.ch);
        if (x < left || x >= right || y < top || y >= bottom) { continue; }
        double scale = kWidths[i] / q.w;
        double cx = (x - q.x) * scale;
        double cy = (y - q.y) * scale;
        if (cx < 0.0 || cy < 0.0 || cx > kWidths[i]) { continue; }
        hoverWantSlot = i;
        hoverWantX = cx;
        hoverWantY = cy;
        pump_hover();
        return;
    }
    clear_hover(1);
}

static Window window_top(Window w) {
    Window cur = w;
    if (!xdpy) { return 0; }
    for (int i = 0; i < 32; i++) {
        Window rr = 0, pr = 0;
        Window *kids = NULL;
        unsigned int n = 0;
        if (!XQueryTree(xdpy, cur, &rr, &pr, &kids, &n)) { return cur; }
        if (kids) { XFree(kids); }
        if (!pr || pr == rr) { return cur; }
        cur = pr;
    }
    return cur;
}

static void poll_hover(void) {
    if (viewMode != 1 || playShown || !xdpy || !parent_xid) {
        lastPtrValid = 0;
        if (hoverShown || hoverBusy || hoverWantSlot >= 0) { clear_hover(1); }
        return;
    }
    Window root = DefaultRootWindow(xdpy);
    Window root_ret = 0, child_ret = 0;
    int rx = 0, ry = 0, wx = 0, wy = 0;
    unsigned int mask = 0;
    if (!XQueryPointer(xdpy, root, &root_ret, &child_ret, &rx, &ry, &wx, &wy, &mask)) {
        lastPtrValid = 0;
        if (hoverShown || hoverBusy || hoverWantSlot >= 0) { clear_hover(1); }
        return;
    }
    if (child_ret != window_top(parent_xid)) {
        lastPtrValid = 0;
        if (hoverShown || hoverBusy || hoverWantSlot >= 0) { clear_hover(1); }
        return;
    }
    int px = 0, py = 0;
    Window child = 0;
    if (!XTranslateCoordinates(xdpy, root, parent_xid, rx, ry, &px, &py, &child)) {
        lastPtrValid = 0;
        if (hoverShown || hoverBusy || hoverWantSlot >= 0) { clear_hover(1); }
        return;
    }
    XWindowAttributes attr;
    if (!XGetWindowAttributes(xdpy, parent_xid, &attr) || px < 0 || py < 0 || px >= attr.width || py >= attr.height) {
        lastPtrValid = 0;
        if (hoverShown || hoverBusy || hoverWantSlot >= 0) { clear_hover(1); }
        return;
    }
    double lx = px / blood_scale;
    double ly = py / blood_scale;
    if (lastPtrValid && fabs(lx - lastPtrX) < 0.001 && fabs(ly - lastPtrY) < 0.001) { return; }
    lastPtrValid = 1;
    lastPtrX = lx;
    lastPtrY = ly;
    update_hover_at(lx, ly);
}

static void ensure_hover_win(void) {
    if (hoverWin || !xdpy || !parent_xid) { return; }
    XColor c;
    memset(&c, 0, sizeof(c));
    c.red = 31 * 257;
    c.green = 94 * 257;
    c.blue = 255 * 257;
    c.flags = DoRed | DoGreen | DoBlue;
    unsigned long pixel = 0x1F5EFF;
    if (XAllocColor(xdpy, DefaultColormap(xdpy, DefaultScreen(xdpy)), &c)) { pixel = c.pixel; }
    XSetWindowAttributes a;
    memset(&a, 0, sizeof(a));
    a.override_redirect = True;
    a.background_pixel = pixel;
    a.border_pixel = 0;
    hoverWin = XCreateWindow(xdpy, parent_xid, 0, 0, 1, 1, 0, CopyFromParent, InputOutput, CopyFromParent,
        CWOverrideRedirect | CWBackPixel | CWBorderPixel, &a);
    shape_empty_input(hoverWin);
    if (shape_ok) {
        XRectangle none = {0, 0, 0, 0};
        XShapeCombineRectangles(xdpy, hoverWin, ShapeBounding, 0, 0, &none, 0, ShapeSet, Unsorted);
    }
}

static void hide_hover_win(void) {
    if (hoverWin && hoverWinMapped) {
        XUnmapWindow(xdpy, hoverWin);
        hoverWinMapped = 0;
    }
}

static void update_mark(void) {
    if (!hoverShown || hoverSlot < 0 || hoverSlot >= FEEGA_SLOTS) { hide_hover_win(); return; }
    FeegaPlaced q = placed[hoverSlot];
    if (!q.visible || q.w <= 0.0 || q.h <= 0.0) { hide_hover_win(); return; }
    double s = q.w / kWidths[hoverSlot];
    double rx = q.x + hoverX * s;
    double ry = q.y + hoverY * s;
    double rw = hoverW * s;
    double rh = hoverH * s;
    if (rw <= 0.5 || rh <= 0.5) { hide_hover_win(); return; }
    if (!xdpy || !parent_xid) { return; }
    ensure_hover_win();
    if (!hoverWin) { return; }
    int px = (int)lround(rx * blood_scale);
    int py = (int)lround(ry * blood_scale);
    int pw = (int)lround(rw * blood_scale);
    int ph = (int)lround(rh * blood_scale);
    if (pw < 1) { pw = 1; }
    if (ph < 1) { ph = 1; }
    XMoveResizeWindow(xdpy, hoverWin, px, py, pw, ph);
    RectList rl = {0};
    FeegaRect clip = {q.cx, q.cy, q.cw, q.ch};
    FeegaRect borders[4] = {
        {rx, ry, rw, 1.0},
        {rx, ry + rh - 1.0, rw, 1.0},
        {rx, ry, 1.0, rh},
        {rx + rw - 1.0, ry, 1.0, rh}
    };
    for (int i = 0; i < 4; i++) {
        FeegaRect in = rect_intersect(borders[i], clip);
        if (in.w > 0.0 && in.h > 0.0) { rl_add(&rl, in); }
    }
    subtract_holes(&rl);
    XRectangle *arr = NULL;
    int n = build_xrects(&rl, rx, ry, blood_scale, &arr);
    rl_free(&rl);
    if (n <= 0 || !shape_ok) {
        g_free(arr);
        hide_hover_win();
        return;
    }
    shape_bounding(hoverWin, arr, n);
    g_free(arr);
    if (!hoverWinMapped) {
        XMapWindow(xdpy, hoverWin);
        hoverWinMapped = 1;
    }
}

static void page_show(PageView *p) {
    if (!p->win || p->mapped) { return; }
    gtk_widget_show(p->win);
    p->mapped = 1;
}

static void page_hide(PageView *p) {
    if (!p->win || !p->mapped) { return; }
    gtk_widget_hide(p->win);
    p->mapped = 0;
}

static int make_shell_window(PageView *p, GtkWidget *content) {
    p->win = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(p->win), "Blood page");
    gtk_window_set_decorated(GTK_WINDOW(p->win), FALSE);
    gtk_window_set_resizable(GTK_WINDOW(p->win), FALSE);
    gtk_window_set_skip_taskbar_hint(GTK_WINDOW(p->win), TRUE);
    gtk_window_set_skip_pager_hint(GTK_WINDOW(p->win), TRUE);
    gtk_window_set_accept_focus(GTK_WINDOW(p->win), TRUE);
    gtk_window_set_type_hint(GTK_WINDOW(p->win), GDK_WINDOW_TYPE_HINT_POPUP_MENU);
    gtk_window_set_default_size(GTK_WINDOW(p->win), 1, 1);
    gtk_container_add(GTK_CONTAINER(p->win), content);
    gtk_widget_realize(p->win);
    p->gdk = gtk_widget_get_window(p->win);
    if (!p->gdk) { return 0; }
    p->xid = gdk_x11_window_get_xid(p->gdk);
    XSetWindowAttributes swa;
    memset(&swa, 0, sizeof(swa));
    swa.override_redirect = True;
    XChangeWindowAttributes(xdpy, p->xid, CWOverrideRedirect, &swa);
    XReparentWindow(xdpy, p->xid, parent_xid, 0, 0);
    if (shape_ok) {
        XRectangle none = {0, 0, 0, 0};
        XShapeCombineRectangles(xdpy, p->xid, ShapeBounding, 0, 0, &none, 0, ShapeSet, Unsorted);
        XShapeCombineRectangles(xdpy, p->xid, ShapeInput, 0, 0, &none, 0, ShapeSet, Unsorted);
    }
    gtk_widget_show_all(p->win);
    gtk_widget_hide(p->win);
    p->mapped = 0;
    return 1;
}

static void ensure_slot(int i) {
    PageView *p = &slots[i];
    if (p->win) { return; }
    if (!pageURL || !ensure_parent() || !xdpy) { return; }
    GtkWidget *web = make_webview(kInspect);
    p->web = web;
    if (!make_shell_window(p, web)) { p->web = NULL; return; }
    char *url = resolved_url(engineRoute);
    if (url) {
        set_str(&p->url, url);
        webkit_web_view_load_uri(WEBKIT_WEB_VIEW(p->web), url);
        g_free(url);
    }
}

static void on_play_close(GtkButton *b, gpointer data) {
    (void)b;
    (void)data;
    set_play_full(0);
}

static void ensure_play(void) {
    PageView *p = &play;
    if (p->win) { return; }
    if (!ensure_parent() || !xdpy) { return; }
    p->web = make_webview(NULL);
    p->overlay = gtk_overlay_new();
    gtk_container_add(GTK_CONTAINER(p->overlay), p->web);
    p->close_btn = gtk_button_new_with_label("\xC3\x97");
    gtk_button_set_relief(GTK_BUTTON(p->close_btn), GTK_RELIEF_NONE);
    gtk_widget_set_name(p->close_btn, "feega-play-close");
    gtk_widget_set_halign(p->close_btn, GTK_ALIGN_END);
    gtk_widget_set_valign(p->close_btn, GTK_ALIGN_START);
    gtk_widget_set_margin_end(p->close_btn, 14);
    gtk_widget_set_margin_top(p->close_btn, 14);
    gtk_widget_set_size_request(p->close_btn, 32, 32);
    gtk_widget_set_no_show_all(p->close_btn, TRUE);
    g_signal_connect(p->close_btn, "clicked", G_CALLBACK(on_play_close), NULL);
    gtk_overlay_add_overlay(GTK_OVERLAY(p->overlay), p->close_btn);
    if (!playCssReady) {
        playCssReady = 1;
        GtkCssProvider *css = gtk_css_provider_new();
        gtk_css_provider_load_from_data(css,
            "#feega-play-close { background-image: none; background-color: rgba(26,26,26,0.92); border: none; border-radius: 16px; min-width: 32px; min-height: 32px; padding: 0; color: #ffffff; font-size: 18px; box-shadow: none; text-shadow: none; } #feega-play-close:hover { background-color: rgba(42,42,42,0.95); }",
            -1, NULL);
        GdkScreen *screen = gdk_screen_get_default();
        if (screen) { gtk_style_context_add_provider_for_screen(screen, GTK_STYLE_PROVIDER(css), GTK_STYLE_PROVIDER_PRIORITY_APPLICATION); }
        g_object_unref(css);
    }
    if (!make_shell_window(p, p->overlay)) { p->web = NULL; return; }
    gtk_widget_set_visible(p->close_btn, FALSE);
}

static void slot_apply_geometry(int i) {
    PageView *p = &slots[i];
    if (!p->win || !p->web) { return; }
    FeegaPlaced q = placed[i];
    int px = (int)lround(q.x * blood_scale);
    int py = (int)lround(q.y * blood_scale);
    int pw = (int)lround(q.w * blood_scale);
    int ph = (int)lround(q.h * blood_scale);
    if (pw < 1) { pw = 1; }
    if (ph < 1) { ph = 1; }
    if (p->gx != px || p->gy != py || p->gw != pw || p->gh != ph) {
        p->gx = px;
        p->gy = py;
        p->gw = pw;
        p->gh = ph;
        XMoveResizeWindow(xdpy, p->xid, px, py, pw, ph);
    }
    int gs = gdk_window_get_scale_factor(p->gdk);
    if (gs < 1) { gs = 1; }
    double zoom = ((double)pw / (double)gs) / kWidths[i];
    if (zoom < 0.01) { zoom = 0.01; }
    if (fabs(zoom - p->zoom_set) > 0.0005) {
        p->zoom_set = zoom;
        webkit_web_view_set_zoom_level(WEBKIT_WEB_VIEW(p->web), zoom);
    }
}

static void slot_apply_shape(int i) {
    PageView *p = &slots[i];
    if (!p->win) { return; }
    FeegaPlaced q = placed[i];
    if (!q.visible) { page_hide(p); return; }
    FeegaRect frame = {q.x, q.y, q.w, q.h};
    FeegaRect clip = {q.cx, q.cy, q.cw, q.ch};
    FeegaRect in = rect_intersect(frame, clip);
    RectList rl = {0};
    if (in.w > 0.0 && in.h > 0.0) { rl_add(&rl, in); }
    subtract_holes(&rl);
    if (!shape_ok) {
        int full = holes_len == 0 && in.w >= q.w - 0.001 && in.h >= q.h - 0.001;
        rl_free(&rl);
        if (full) { page_show(p); } else { page_hide(p); }
        return;
    }
    XRectangle *arr = NULL;
    int n = build_xrects(&rl, frame.x, frame.y, blood_scale, &arr);
    rl_free(&rl);
    if (n <= 0) {
        g_free(arr);
        page_hide(p);
        return;
    }
    shape_both(p->xid, arr, n);
    g_free(arr);
    page_show(p);
}

static void apply_play(void) {
    PageView *p = &play;
    if (!p->win) { return; }
    double left = 0.0, top = 0.0, w = 0.0, h = 0.0;
    int full = playFull;
    if (full) {
        XWindowAttributes a;
        if (!XGetWindowAttributes(xdpy, parent_xid, &a)) { page_hide(p); return; }
        w = (double)a.width / blood_scale;
        h = (double)a.height / blood_scale;
    } else {
        double l = fmax(playPlaced.x, playPlaced.cx);
        double t = fmax(playPlaced.y, playPlaced.cy);
        double r = fmin(playPlaced.x + playPlaced.w, playPlaced.cx + playPlaced.cw);
        double b = fmin(playPlaced.y + playPlaced.h, playPlaced.cy + playPlaced.ch);
        if (r <= l || b <= t) { page_hide(p); return; }
        left = l;
        top = t;
        w = r - l;
        h = b - t;
    }
    int px = (int)lround(left * blood_scale);
    int py = (int)lround(top * blood_scale);
    int pw = (int)lround(w * blood_scale);
    int ph = (int)lround(h * blood_scale);
    if (pw < 1) { pw = 1; }
    if (ph < 1) { ph = 1; }
    if (p->gx != px || p->gy != py || p->gw != pw || p->gh != ph) {
        p->gx = px;
        p->gy = py;
        p->gw = pw;
        p->gh = ph;
        XMoveResizeWindow(xdpy, p->xid, px, py, pw, ph);
    }
    int gs = gdk_window_get_scale_factor(p->gdk);
    if (gs < 1) { gs = 1; }
    double zoom = blood_scale / (double)gs;
    if (zoom < 0.01) { zoom = 0.01; }
    if (fabs(zoom - p->zoom_set) > 0.0005) {
        p->zoom_set = zoom;
        webkit_web_view_set_zoom_level(WEBKIT_WEB_VIEW(p->web), zoom);
    }
    if (p->close_btn) { gtk_widget_set_visible(p->close_btn, full ? TRUE : FALSE); }
    RectList rl = {0};
    rl_add(&rl, (FeegaRect){left, top, w, h});
    if (!full) { subtract_holes(&rl); }
    if (!shape_ok) {
        int okrect = rl.n > 0 && (full || holes_len == 0);
        rl_free(&rl);
        if (okrect) { page_show(p); } else { page_hide(p); }
        return;
    }
    XRectangle *arr = NULL;
    int n = build_xrects(&rl, left, top, blood_scale, &arr);
    rl_free(&rl);
    if (n <= 0) {
        g_free(arr);
        page_hide(p);
        return;
    }
    shape_both(p->xid, arr, n);
    g_free(arr);
    page_show(p);
}

static void set_play_full(int on) {
    if (!play.web) { return; }
    playFull = on ? 1 : 0;
    apply_play();
    update_mark();
    raise_order();
}

static void raise_order(void) {
    if (!xdpy || !parent_xid) { return; }
    Window list[8];
    int n = 0;
    if (hoverWin && hoverWinMapped) { list[n++] = hoverWin; }
    if (play.xid && play.mapped) { list[n++] = play.xid; }
    for (int i = 0; i < FEEGA_SLOTS; i++) {
        if (slots[i].xid && slots[i].mapped) { list[n++] = slots[i].xid; }
    }
    if (bridge.xid && bridge.mapped) { list[n++] = bridge.xid; }
    if (n > 1) { XRestackWindows(xdpy, list, n); }
    else if (n == 1) { XRaiseWindow(xdpy, list[0]); }
}

static void open_bridge(void) {
    PageView *p = &bridge;
    if (p->win) { return; }
    if (!bridgeURL || !ensure_parent() || !xdpy) { return; }
    p->web = make_webview(NULL);
    if (!make_shell_window(p, p->web)) { p->web = NULL; return; }
    page_show(p);
    bridgeLoading = 1;
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(p->web), bridgeURL);
    raise_order();
}

static const char *skip_ws(const char *p) {
    while (*p && isspace((unsigned char)*p)) { p++; }
    return p;
}

static const char *json_string_end(const char *p, GString *out) {
    if (*p != '"') { return NULL; }
    p++;
    while (*p && *p != '"') {
        if (*p == '\\') {
            p++;
            if (!*p) { return NULL; }
            char c = *p++;
            switch (c) {
                case 'n': c = '\n'; break;
                case 'r': c = '\r'; break;
                case 't': c = '\t'; break;
                case 'b': c = '\b'; break;
                case 'f': c = '\f'; break;
                case 'u': {
                    unsigned int v = 0;
                    for (int i = 0; i < 4; i++) {
                        if (!p[i] || !isxdigit((unsigned char)p[i])) { return NULL; }
                        char h = p[i];
                        v <<= 4;
                        if (h >= '0' && h <= '9') { v |= (unsigned int)(h - '0'); }
                        else if (h >= 'a' && h <= 'f') { v |= (unsigned int)(h - 'a' + 10); }
                        else { v |= (unsigned int)(h - 'A' + 10); }
                    }
                    p += 4;
                    c = v < 0x80 ? (char)v : '?';
                    break;
                }
                default: break;
            }
            if (out) { g_string_append_c(out, c); }
        } else {
            if (out) { g_string_append_c(out, *p); }
            p++;
        }
    }
    if (*p != '"') { return NULL; }
    return p + 1;
}

static const char *json_skip_value(const char *p) {
    p = skip_ws(p);
    if (*p == '"') {
        GString *tmp = g_string_new(NULL);
        const char *e = json_string_end(p, tmp);
        g_string_free(tmp, TRUE);
        return e ? e : p + 1;
    }
    if (*p == '{' || *p == '[') {
        char open = *p;
        char close = open == '{' ? '}' : ']';
        int depth = 0;
        while (*p) {
            if (*p == '"') {
                GString *tmp = g_string_new(NULL);
                const char *e = json_string_end(p, tmp);
                g_string_free(tmp, TRUE);
                if (!e) { return p + 1; }
                p = e;
                continue;
            }
            if (*p == open) { depth++; }
            else if (*p == close) {
                depth--;
                if (depth == 0) { return p + 1; }
            }
            p++;
        }
        return p;
    }
    while (*p && *p != ',' && *p != '}' && *p != ']' && !isspace((unsigned char)*p)) { p++; }
    return p;
}

static char *json_object_get_string(const char *json, const char *key) {
    const char *p = skip_ws(json);
    if (*p != '{') { return NULL; }
    p++;
    while (*p) {
        p = skip_ws(p);
        if (*p == '}') { return NULL; }
        if (*p != '"') { return NULL; }
        GString *k = g_string_new(NULL);
        const char *e = json_string_end(p, k);
        if (!e) { g_string_free(k, TRUE); return NULL; }
        p = skip_ws(e);
        if (*p != ':') { g_string_free(k, TRUE); return NULL; }
        p = skip_ws(p + 1);
        int match = strcmp(k->str, key) == 0;
        g_string_free(k, TRUE);
        if (*p == '"') {
            GString *v = g_string_new(NULL);
            const char *ve = json_string_end(p, v);
            if (!ve) { g_string_free(v, TRUE); return NULL; }
            if (match) {
                char *out = g_strdup(v->str);
                g_string_free(v, TRUE);
                return out;
            }
            g_string_free(v, TRUE);
            p = ve;
        } else {
            p = json_skip_value(p);
        }
        p = skip_ws(p);
        if (*p == ',') { p++; continue; }
        return NULL;
    }
    return NULL;
}

static void handle_play_op(const char *op) {
    if (!play.web || !op) { return; }
    if (strcmp(op, "back") == 0) {
        if (webkit_web_view_can_go_back(WEBKIT_WEB_VIEW(play.web))) { webkit_web_view_go_back(WEBKIT_WEB_VIEW(play.web)); }
        return;
    }
    if (strcmp(op, "forward") == 0) {
        if (webkit_web_view_can_go_forward(WEBKIT_WEB_VIEW(play.web))) { webkit_web_view_go_forward(WEBKIT_WEB_VIEW(play.web)); }
        return;
    }
    if (strcmp(op, "reload") == 0) {
        webkit_web_view_reload(WEBKIT_WEB_VIEW(play.web));
        return;
    }
    if (strcmp(op, "full") == 0) {
        set_play_full(!playFull);
        return;
    }
    if (strcmp(op, "browser") == 0) {
        const char *cur = webkit_web_view_get_uri(WEBKIT_WEB_VIEW(play.web));
        char *url = NULL;
        if (cur && *cur) { url = g_strdup(cur); }
        else { url = resolved_url(engineRoute); }
        if (url) {
            GError *err = NULL;
            g_app_info_launch_default_for_uri(url, NULL, &err);
            if (err) { g_error_free(err); }
            g_free(url);
        }
    }
}

static void handle_command(const char *what) {
    if (!what) { return; }
    if (strncmp(what, "page\t", 5) == 0) {
        const char *route = what + 5;
        if (*route) {
            const char *old = engineRoute ? engineRoute : "";
            if (strcmp(route, old) != 0) {
                set_str(&engineRoute, route);
                reload_live(engineRoute);
            }
        }
        return;
    }
    if (strncmp(what, "send\t", 5) == 0) {
        const char *json = what + 5;
        char *kind = json_object_get_string(json, "kind");
        if (kind && strcmp(kind, "__page") == 0) {
            char *op = json_object_get_string(json, "op");
            if (op) {
                handle_play_op(op);
                g_free(op);
            }
        }
        g_free(kind);
        return;
    }
    if (strncmp(what, "at\t", 3) == 0) {
        int slot = 0;
        double x = 0.0, y = 0.0;
        if (sscanf(what + 3, "%d\t%lf\t%lf", &slot, &x, &y) == 3) {
            if (slot >= 0 && slot < FEEGA_SLOTS && slots[slot].web) {
                char *js = g_strdup_printf("window.__feegaAt && window.__feegaAt(%d, %.3f, %.3f, 0, 0)", slot, x, y);
                eval_js(slots[slot].web, js, NULL, NULL);
                g_free(js);
            }
        }
    }
}

static void append_json_string(GString *g, const char *s) {
    g_string_append_c(g, '"');
    for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
        unsigned char c = *p;
        if (c == '"') { g_string_append(g, "\\\""); }
        else if (c == '\\') { g_string_append(g, "\\\\"); }
        else if (c == '\n') { g_string_append(g, "\\n"); }
        else if (c == '\r') { g_string_append(g, "\\r"); }
        else if (c == '\t') { g_string_append(g, "\\t"); }
        else if (c == '\b') { g_string_append(g, "\\b"); }
        else if (c == '\f') { g_string_append(g, "\\f"); }
        else if (c < 0x20) { g_string_append_printf(g, "\\u%04x", c); }
        else { g_string_append_c(g, (char)c); }
    }
    g_string_append_c(g, '"');
}

static int page_gdk_info(GdkWindow *w, Window *xid) {
    if (!w) { return 0; }
    GdkWindow *top = gdk_window_get_toplevel(w);
    if (!top) { return 0; }
    for (int i = 0; i < FEEGA_SLOTS; i++) {
        if (slots[i].gdk == top) {
            if (xid) { *xid = slots[i].xid; }
            return 1;
        }
    }
    if (play.gdk == top) {
        if (xid) { *xid = play.xid; }
        return 1;
    }
    return 0;
}

static int root_to_parent(double rx, double ry, double *lx, double *ly) {
    if (!xdpy || !parent_xid) { return 0; }
    Window child = 0;
    int x = 0, y = 0;
    if (!XTranslateCoordinates(xdpy, DefaultRootWindow(xdpy), parent_xid, (int)lround(rx), (int)lround(ry), &x, &y, &child)) { return 0; }
    *lx = x / blood_scale;
    *ly = y / blood_scale;
    return 1;
}

static GdkFilterReturn gdk_filter(GdkXEvent *xevent, GdkEvent *event, gpointer data) {
    (void)xevent;
    (void)data;
    if (!event) { return GDK_FILTER_CONTINUE; }
    GdkEventType type = event->type;
    if (type == GDK_BUTTON_PRESS) {
        Window xid = 0;
        if (page_gdk_info(event->any.window, &xid) && xdpy) {
            XSetInputFocus(xdpy, xid, RevertToParent, CurrentTime);
            XFlush(xdpy);
        }
        return GDK_FILTER_CONTINUE;
    }
    if (type == GDK_SCROLL) {
        Window xid = 0;
        if (!page_gdk_info(event->any.window, &xid)) { return GDK_FILTER_CONTINUE; }
        GdkEventScroll *se = &event->scroll;
        if (!(se->state & (GDK_CONTROL_MASK | GDK_SUPER_MASK))) { return GDK_FILTER_CONTINUE; }
        double dx = 0.0, dy = 0.0;
        if (!gdk_event_get_scroll_deltas(event, &dx, &dy)) {
            if (se->direction == GDK_SCROLL_UP) { dy = -1.0; }
            else if (se->direction == GDK_SCROLL_DOWN) { dy = 1.0; }
            else { return GDK_FILTER_CONTINUE; }
        }
        if (fabs(dy) < 1e-6) { return GDK_FILTER_REMOVE; }
        double by = exp(-dy * 0.01);
        if (by < 0.8) { by = 0.8; }
        if (by > 1.25) { by = 1.25; }
        double lx = 0.0, ly = 0.0;
        if (!root_to_parent(se->x_root, se->y_root, &lx, &ly)) { return GDK_FILTER_REMOVE; }
        sayf("zoom\t%f\t%f\t%f", by, lx, ly);
        return GDK_FILTER_REMOVE;
    }
    if (type == GDK_TOUCHPAD_PINCH) {
        Window xid = 0;
        if (!page_gdk_info(event->any.window, &xid)) { return GDK_FILTER_CONTINUE; }
        GdkEventTouchpadPinch *pp = &event->touchpad_pinch;
        double by = pp->scale;
        if (!(by > 0.0)) { return GDK_FILTER_REMOVE; }
        if (by < 0.2) { by = 0.2; }
        if (by > 5.0) { by = 5.0; }
        double lx = 0.0, ly = 0.0;
        if (root_to_parent(pp->x_root, pp->y_root, &lx, &ly)) {
            if (fabs(by - 1.0) > 0.0001) { sayf("zoom\t%f\t%f\t%f", by, lx, ly); }
        }
        return GDK_FILTER_REMOVE;
    }
    return GDK_FILTER_CONTINUE;
}

uint32_t feega_bench(void) {
    const char *value = getenv("FEEGA_BENCH");
    return (value && *value && strcmp(value, "0") != 0) ? 1u : 0u;
}

int32_t feega_secret_store(const uint8_t *key, size_t kn, const uint8_t *val, size_t vn) {
    (void)key; (void)kn; (void)val; (void)vn;
    return -1;
}

int64_t feega_secret_read(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) {
    (void)key; (void)kn; (void)out; (void)cap;
    return -1;
}

int32_t feega_secret_delete(const uint8_t *key, size_t kn) {
    (void)key; (void)kn;
    return -1;
}

void feega_mode(uint32_t m) {
    int next = (int)m;
    if (next != viewMode) { lastPtrValid = 0; }
    viewMode = next;
    if (viewMode != 1) { clear_hover(1); }
}

void feega_ask(const uint8_t *text, size_t n) {
    ensure_listen();
    pump_gtk();
    open_bridge();
    if (!text || n == 0) { return; }
    char *ask = g_strndup((const char *)text, n);
    if (!ask) { return; }
    if (asked && strcmp(ask, asked) == 0) { g_free(ask); return; }
    if (!bridge.web || bridgeLoading) { g_free(ask); return; }
    g_free(asked);
    asked = g_strdup(ask);
    const char *what = ask;
    const char *first = strchr(ask, '|');
    if (first) {
        const char *start = first + 1;
        const char *second = strchr(start, '|');
        what = second ? second + 1 : start;
    }
    handle_command(what);
    GString *arr = g_string_new("[");
    append_json_string(arr, ask);
    g_string_append_c(arr, ']');
    char *script = g_strdup_printf("turn(...%s)", arr->str);
    eval_js(bridge.web, script, NULL, NULL);
    g_free(script);
    g_string_free(arr, TRUE);
    g_free(ask);
}

uint32_t feega_input(uint8_t *out, size_t cap) {
    ensure_listen();
    pump_gtk();
    if (inbox.head >= inbox.len) { return 0; }
    size_t len = strlen(inbox.v[inbox.head]);
    if (len > cap) { return (uint32_t)len; }
    char *msg = queue_pop(&inbox);
    if (out && len) { memcpy(out, msg, len); }
    g_free(msg);
    return (uint32_t)len;
}

void feega_begin(void) {
    ensure_listen();
    ensure_parent();
    pump_gtk();
    holes_len = 0;
    seen = 0;
    for (int i = 0; i < FEEGA_SLOTS; i++) { placed[i].visible = 0; }
    playSeen = 0;
    playVisible = 0;
}

void feega_hole(float x, float y, float w, float h) {
    holes_add((double)x, (double)y, (double)w, (double)h);
}

void feega_end(void) {
    ensure_listen();
    ensure_parent();
    pump_gtk();
    for (int i = 0; i < FEEGA_SLOTS; i++) {
        PageView *p = &slots[i];
        if (!p->win) { continue; }
        if (!(seen & (1u << i)) || !placed[i].visible) {
            page_hide(p);
            continue;
        }
        slot_apply_shape(i);
    }
    if (play.win) {
        if (!playSeen || !playVisible || !pageURL) {
            page_hide(&play);
            if (playShown) {
                playShown = 0;
                playSessionLoaded = 0;
                playFull = 0;
                if (play.close_btn) { gtk_widget_set_visible(play.close_btn, FALSE); }
                say("page\nplayhist\t0\t0");
                clear_hover(1);
            }
        } else {
            if (!playShown) {
                playShown = 1;
                clear_hover(1);
                load_play_session();
            }
            apply_play();
        }
    }
    poll_hover();
    update_mark();
    raise_order();
}

void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible) {
    ensure_listen();
    ensure_parent();
    pump_gtk();
    if (!xdpy || !parent_xid) { return; }
    if (w <= 0.0f || h <= 0.0f) { return; }
    if (slot == (uint32_t)PLAY_SLOT) {
        playPlaced = (FeegaPlaced){x, y, w, h, cx, cy, cw, ch, visible ? 1 : 0};
        playSeen = 1;
        playVisible = visible != 0;
        if (!playVisible || !pageURL) { return; }
        ensure_play();
        if (!play.win) { return; }
        if (!playShown) {
            playShown = 1;
            clear_hover(1);
            load_play_session();
        }
        apply_play();
        raise_order();
        return;
    }
    if (slot >= (uint32_t)FEEGA_SLOTS) { return; }
    placed[slot] = (FeegaPlaced){x, y, w, h, cx, cy, cw, ch, visible ? 1 : 0};
    if (!pageURL) { return; }
    if (!visible) {
        if (slots[slot].win) { page_hide(&slots[slot]); }
        return;
    }
    ensure_slot((int)slot);
    if (!slots[slot].win) { return; }
    seen |= 1u << slot;
    slot_apply_geometry((int)slot);
}
