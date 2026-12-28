#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#include <spawn.h>
#include <signal.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <string.h>
#include <stdio.h>
#include <mach-o/dyld.h>
#include <sys/wait.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <netinet/in.h>
#include <arpa/inet.h>

enum { FEEGA_SLOTS = 4, PLAY_SLOT = 300 };
static const double kWidths[FEEGA_SLOTS] = {1440, 390, 768, 1920};
static const NSTimeInterval HOVER_TIMEOUT = 1.5;
static const NSTimeInterval READY_WAIT = 5.0;
static const NSTimeInterval STOP_WAIT = 4.0;
static const useconds_t POLL_USEC = 50000;

extern char **environ;

@interface FeegaPass : NSView
@end
@implementation FeegaPass
- (BOOL)isFlipped { return YES; }
- (NSView *)hitTest:(NSPoint)point { return nil; }
@end

@interface FeegaLive : NSView
@end
@implementation FeegaLive
- (BOOL)isFlipped { return YES; }
@end

typedef struct {
    double x, y, w, h, cx, cy, cw, ch;
    BOOL visible;
} FeegaPlaced;

static FeegaPass *clips[FEEGA_SLOTS];
static FeegaPass *frames[FEEGA_SLOTS];
static WKWebView *webs[FEEGA_SLOTS];
static NSSize sizes[FEEGA_SLOTS];
static FeegaPlaced placed[FEEGA_SLOTS];
static NSMutableArray<NSString *> *inbox;
static NSString *pageURL;
static NSString *engineRoute;
static NSString *bridgeURL;
static WKWebView *bridge;
static NSString *asked;
static FeegaLive *playClip;
static WKWebView *playWeb;
static NSButton *playClose;
static BOOL playSeen;
static BOOL playVisible;
static BOOL playShown;
static BOOL playFull;
static BOOL playSessionLoaded;
static FeegaPlaced playPlaced;
static NSMutableArray<NSValue *> *holes;
static uint32_t seen;
static int viewMode;
static NSString *hoverLastSent;
static BOOL hoverShown;
static BOOL hoverBusy;
static int hoverSlot;
static double hoverX, hoverY, hoverW, hoverH;
static int hoverWantSlot;
static double hoverWantX, hoverWantY;
static int hoverSeq;
static int hoverReq;
static BOOL movingLive;
static BOOL movedNow;
static double moveLast;
static FeegaPlaced prevPlaced[FEEGA_SLOTS];
static CAShapeLayer *clipMasks[FEEGA_SLOTS];
static CAShapeLayer *playMask;
static void moveTick(void);
static BOOL listening;
static BOOL runtimeStarted;
static BOOL runtimeReady;
static BOOL atexitDone;
static int enginePort;
static int bridgePort;
static pid_t enginePid = -1;
static pid_t servePid = -1;
static int engineStdin = -1;
static int serveStdin = -1;
static NSString *cliPath;
static NSString *servePath;
static NSString *distDir;


@interface FeegaMark : NSView
@property (nonatomic) BOOL hasHover;
@property (nonatomic) NSRect hoverRect;
@property (nonatomic) NSRect clipRect;
@end
@implementation FeegaMark
- (BOOL)isFlipped { return YES; }
- (BOOL)isOpaque { return NO; }
- (NSView *)hitTest:(NSPoint)point { return nil; }
- (void)drawRect:(NSRect)dirtyRect {
    if (!self.hasHover) { return; }
    NSRect clip = NSIntersectionRect(self.clipRect, self.bounds);
    if (NSIsEmptyRect(clip)) { return; }
    [NSGraphicsContext saveGraphicsState];
    [[NSBezierPath bezierPathWithRect:clip] addClip];
    NSRect r = NSInsetRect(self.hoverRect, 0.5, 0.5);
    if (r.size.width < 0.5 || r.size.height < 0.5) { [NSGraphicsContext restoreGraphicsState]; return; }
    NSBezierPath *path = [NSBezierPath bezierPathWithRect:r];
    path.lineWidth = 1.0;
    [[NSColor colorWithSRGBRed:31.0 / 255.0 green:94.0 / 255.0 blue:1.0 alpha:1.0] setStroke];
    [path stroke];
    [NSGraphicsContext restoreGraphicsState];
}
@end

static FeegaMark *mark;

static NSURL *resolvedURL(NSString *route);
static void reloadLive(NSString *route);
static void loadPlaySession(void);

static NSString *const kInspect = @"window.__feegaAt = (slot, x, y, hover, seq) => { const id = (window.__feegaId = (window.__feegaId || 0) + 1); const hear = (e) => { if (e.data?.type !== 'feega:inspect:result' || e.data.id !== id) return; removeEventListener('message', hear); webkit.messageHandlers.feega.postMessage({ slot, hover: !!hover, seq: seq || 0, result: JSON.stringify(e.data.result ?? null) }) }; addEventListener('message', hear); postMessage({ type: 'feega:inspect', id, x, y }, '*') }";

static NSView *root(void) {
    for (NSWindow *window in NSApp.windows) {
        if (window.isVisible && window.contentView) { return window.contentView; }
    }
    return nil;
}

static void say(NSString *text) {
    [inbox addObject:text];
    NSArray<NSString *> *parts = [text componentsSeparatedByString:@"\t"];
    if ([text hasPrefix:@"engine\napp\t"] && parts.count > 1) {
            NSString *oldURL = pageURL ?: @"";
        NSString *oldRoute = engineRoute ?: @"";
        NSString *nextURL = parts[1];
        NSString *nextRoute = parts.count > 3 && parts[3].length ? parts[3] : @"/";
        pageURL = nextURL.length ? nextURL : nil;
        engineRoute = nextRoute;
        if (![oldURL isEqualToString:(pageURL ?: @"")] || ![oldRoute isEqualToString:nextRoute]) {
            reloadLive(engineRoute);
            if (playShown && !playSessionLoaded) { loadPlaySession(); }
        }
    }
    if ([text hasPrefix:@"engine\nlink\t"] && parts.count > 1 && [parts[1] isEqualToString:@"closed"]) {
        pageURL = nil;
    }
    [NSApp postEvent:[NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint modifierFlags:0 timestamp:0 windowNumber:0 context:nil subtype:0 data1:0 data2:0] atStart:NO];
}

static void unlockRate(WKPreferences *preferences) {
    SEL list = NSSelectorFromString(@"_features"), set = NSSelectorFromString(@"_setEnabled:forFeature:");
    if (![WKPreferences respondsToSelector:list] || ![preferences respondsToSelector:set]) { return; }
    for (id feature in [WKPreferences performSelector:list]) {
        if ([[feature valueForKey:@"key"] isEqualToString:@"PreferPageRenderingUpdatesNear60FPSEnabled"]) {
            ((void (*)(id, SEL, BOOL, id))[preferences methodForSelector:set])(preferences, set, NO, feature);
        }
    }
}

static NSURL *resolvedURL(NSString *route) {
    if (!pageURL || !pageURL.length) { return nil; }
    NSString *r = (route && route.length) ? route : @"/";
    return [NSURL URLWithString:r relativeToURL:[NSURL URLWithString:pageURL]].absoluteURL;
}

static void reloadLive(NSString *route) {
    NSURL *url = resolvedURL(route);
    if (!url) { return; }
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
        WKWebView *web = webs[slot];
        if (!web) { continue; }
        if ([[web.URL absoluteString] isEqualToString:url.absoluteString]) { continue; }
        [web loadRequest:[NSURLRequest requestWithURL:url]];
    }
}

static void applyPlayGeometry(void) {
    NSView *host = root();
    if (!host || !playClip || !playWeb) { return; }
    if (playFull) {
        playClip.hidden = NO;
        playClip.frame = host.bounds;
        playWeb.frame = playClip.bounds;
        if (playClose) {
            playClose.hidden = NO;
            double top = host.isFlipped ? 14.0 : host.bounds.size.height - 46.0;
            playClose.frame = NSMakeRect(host.bounds.size.width - 46.0, top, 32.0, 32.0);
        }
        return;
    }
    double left = MAX(playPlaced.x, playPlaced.cx);
    double top = MAX(playPlaced.y, playPlaced.cy);
    double right = MIN(playPlaced.x + playPlaced.w, playPlaced.cx + playPlaced.cw);
    double bottom = MIN(playPlaced.y + playPlaced.h, playPlaced.cy + playPlaced.ch);
    if (right <= left || bottom <= top) { playClip.hidden = YES; return; }
    double w = right - left, h = bottom - top;
    double frameTop = host.isFlipped ? top : host.bounds.size.height - top - h;
    playClip.hidden = NO;
    playClip.frame = NSMakeRect(left, frameTop, w, h);
    playWeb.frame = NSMakeRect(0, 0, w, h);
    if (playClose) { playClose.hidden = YES; }
}

static void markFront(NSView *host) {
    if (!host) { return; }
    if (!mark) {
        mark = [[FeegaMark alloc] initWithFrame:host.bounds];
        mark.wantsLayer = YES;
        mark.layer.backgroundColor = NSColor.clearColor.CGColor;
        mark.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    }
    if (mark.superview != host) {
        [host addSubview:mark];
    } else if (host.subviews.lastObject != mark) {
        [host addSubview:mark positioned:NSWindowAbove relativeTo:nil];
    }
    mark.frame = host.bounds;
}

static void updateMark(void) {
    if (!mark) { return; }
    BOOL show = NO;
    NSRect r = NSZeroRect, c = NSZeroRect;
    if (hoverShown && hoverSlot >= 0 && hoverSlot < FEEGA_SLOTS && !movingLive) {
        FeegaPlaced p = placed[hoverSlot];
        if (p.visible && p.w > 0.0 && p.h > 0.0) {
            double s = p.w / kWidths[hoverSlot];
            r = NSMakeRect(p.x + hoverX * s, p.y + hoverY * s, hoverW * s, hoverH * s);
            c = NSMakeRect(p.cx, p.cy, p.cw, p.ch);
            show = YES;
        }
    }
    mark.hasHover = show;
    mark.hoverRect = r;
    mark.clipRect = c;
    mark.needsDisplay = YES;
}

static void clearHoverNative(BOOL notify) {
    hoverWantSlot = -1;
    hoverWantX = 0.0;
    hoverWantY = 0.0;
    hoverBusy = NO;
    hoverReq = ++hoverSeq;
    if (hoverShown) {
        hoverShown = NO;
        hoverLastSent = @"";
        if (notify) { say(@"page\nhover"); }
    }
    updateMark();
}

static void parseHoverResult(int slot, int seq, NSString *json);

static void pumpHover(void) {
    if (hoverBusy || playShown || viewMode != 1 || hoverWantSlot < 0 || hoverWantSlot >= FEEGA_SLOTS || !webs[hoverWantSlot]) { return; }
    int slot = hoverWantSlot;
    double x = hoverWantX, y = hoverWantY;
    hoverWantSlot = -1;
    hoverBusy = YES;
    int seq = ++hoverSeq;
    hoverReq = seq;
    NSString *js = [NSString stringWithFormat:@"window.__feegaAt && window.__feegaAt(%d,%.3f,%.3f,1,%d)", slot, x, y, seq];
    [webs[slot] evaluateJavaScript:js completionHandler:nil];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(HOVER_TIMEOUT * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        if (hoverReq == seq && hoverBusy) {
            hoverBusy = NO;
            parseHoverResult(slot, seq, nil);
        }
    });
}

static void parseHoverResult(int slot, int seq, NSString *json) {
    if (seq != hoverReq || seq <= 0) { return; }
    hoverBusy = NO;
    BOOL ok = NO;
    double x = 0.0, y = 0.0, w = 0.0, h = 0.0;
    if (json.length) {
        NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
        id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if ([obj isKindOfClass:NSDictionary.class]) {
            id source = obj[@"source"];
            id rect = obj[@"rect"];
            if ([source isKindOfClass:NSDictionary.class] && [rect isKindOfClass:NSDictionary.class]) {
                NSString *file = source[@"file"];
                if ([file isKindOfClass:NSString.class] && file.length && ![file hasPrefix:@"("]) {
                    x = [rect[@"x"] doubleValue];
                    y = [rect[@"y"] doubleValue];
                    w = [rect[@"width"] doubleValue];
                    h = [rect[@"height"] doubleValue];
                    ok = YES;
                }
            }
        }
    }
    if (ok && viewMode == 1 && !playShown) {
        hoverShown = YES;
        hoverSlot = slot;
        hoverX = x;
        hoverY = y;
        hoverW = w;
        hoverH = h;
        NSString *row = [NSString stringWithFormat:@"page\nhover\t%d\t%.2f\t%.2f\t%.2f\t%.2f", slot, x, y, w, h];
        if (![row isEqualToString:hoverLastSent]) {
            hoverLastSent = row;
            say(row);
        }
    } else if (hoverShown) {
        hoverShown = NO;
        hoverLastSent = @"";
        say(@"page\nhover");
    }
    updateMark();
    pumpHover();
}

static void sendPlayHist(void) {
    if (!playWeb) { return; }
    NSString *row = [NSString stringWithFormat:@"page\nplayhist\t%d\t%d", playWeb.canGoBack ? 1 : 0, playWeb.canGoForward ? 1 : 0];
    say(row);
}

static void loadPlaySession(void) {
    if (!playWeb || playSessionLoaded) { return; }
    NSURL *url = resolvedURL(engineRoute);
    if (!url) { return; }
    playSessionLoaded = YES;
    [playWeb loadRequest:[NSURLRequest requestWithURL:url]];
}

static void setPlayFull(BOOL on);

@interface FeegaLoad : NSObject <WKNavigationDelegate, WKScriptMessageHandler, WKUIDelegate>
@end
@implementation FeegaLoad
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.body isKindOfClass:NSString.class]) { say(message.body); return; }
    if (![message.body isKindOfClass:NSDictionary.class]) { return; }
    NSDictionary *body = message.body;
    int slot = [body[@"slot"] intValue];
    NSString *result = body[@"result"];
    if ([body[@"hover"] boolValue]) {
        parseHoverResult(slot, [body[@"seq"] intValue], result);
        return;
    }
    if (bridge) {
        [bridge evaluateJavaScript:[NSString stringWithFormat:@"feegaPick(%d, %@)", slot, result ?: @"null"] completionHandler:nil];
    }
}
- (void)webView:(WKWebView *)view didFinishNavigation:(WKNavigation *)navigation {
    if (view == playWeb) {
        sendPlayHist();
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        [view evaluateJavaScript:@"document.documentElement.scrollHeight" completionHandler:^(id height, NSError *error) {
            if (!height) { return; }
            for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
                if (webs[slot] == view) { say([NSString stringWithFormat:@"engine\nheight\t%d\t%d", slot, [height intValue]]); }
            }
        }];
    });
}
- (WKWebView *)webView:(WKWebView *)webView createWebViewWithConfiguration:(WKWebViewConfiguration *)configuration forNavigationAction:(WKNavigationAction *)navigationAction windowFeatures:(WKWindowFeatures *)windowFeatures {
    if (navigationAction.targetFrame == nil) { [webView loadRequest:navigationAction.request]; }
    return nil;
}
- (void)exitFull:(id)sender {
    setPlayFull(NO);
}
@end

static FeegaLoad *loader;

static void onSignal(int sig) {
    if (engineStdin >= 0) { close(engineStdin); engineStdin = -1; }
    if (serveStdin >= 0) { close(serveStdin); serveStdin = -1; }
    if (enginePid > 0) { kill(-enginePid, SIGTERM); kill(enginePid, SIGTERM); }
    if (servePid > 0) { kill(-servePid, SIGTERM); kill(servePid, SIGTERM); }
    _exit(128 + sig);
}

static void stopChild(pid_t *pidp, int *stdinp) {
    pid_t pid = *pidp;
    if (pid <= 0) { return; }
    if (*stdinp >= 0) { close(*stdinp); *stdinp = -1; }
    kill(-pid, SIGTERM);
    kill(pid, SIGTERM);
    NSTimeInterval deadline = [NSDate timeIntervalSinceReferenceDate] + STOP_WAIT;
    BOOL dead = NO;
    while ([NSDate timeIntervalSinceReferenceDate] < deadline) {
        int status = 0;
        pid_t w = waitpid(pid, &status, WNOHANG);
        if (w == pid || (w < 0 && errno == ECHILD)) { dead = YES; break; }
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

static void stopRuntime(void) {
    stopChild(&servePid, &serveStdin);
    stopChild(&enginePid, &engineStdin);
}

static void cleanupRuntime(void) {
    stopRuntime();
}

static NSArray<NSString *> *searchRoots(void) {
    NSMutableArray<NSString *> *roots = [NSMutableArray array];
    NSString *cwd = NSFileManager.defaultManager.currentDirectoryPath;
    if (cwd.length) { [roots addObject:cwd]; }
    uint32_t size = 4096;
    char buffer[4096];
    if (_NSGetExecutablePath(buffer, &size) == 0) {
        NSString *exe = [[NSString stringWithUTF8String:buffer] stringByResolvingSymlinksInPath];
        if (exe.length) { [roots addObject:[exe stringByDeletingLastPathComponent]]; }
    }
    NSString *res = [NSBundle mainBundle].resourcePath;
    if (res.length) { [roots addObject:res]; }
    return roots;
}

static NSString *findFile(NSArray<NSString *> *roots, NSArray<NSString *> *relatives) {
    NSFileManager *fm = NSFileManager.defaultManager;
    for (NSString *root in roots) {
        NSString *dir = root;
        for (int depth = 0; depth < 12 && dir.length > 1; depth++) {
            for (NSString *rel in relatives) {
                NSString *path = [[dir stringByAppendingPathComponent:rel] stringByStandardizingPath];
                BOOL isDir = NO;
                if ([fm fileExistsAtPath:path isDirectory:&isDir] && !isDir) { return path; }
            }
            NSString *parent = [dir stringByDeletingLastPathComponent];
            if ([parent isEqualToString:dir]) { break; }
            dir = parent;
        }
    }
    return nil;
}

static NSString *findDist(NSArray<NSString *> *roots, NSArray<NSString *> *relatives) {
    NSFileManager *fm = NSFileManager.defaultManager;
    for (NSString *root in roots) {
        NSString *dir = root;
        for (int depth = 0; depth < 12 && dir.length > 1; depth++) {
            for (NSString *rel in relatives) {
                NSString *path = [[dir stringByAppendingPathComponent:rel] stringByStandardizingPath];
                if ([fm fileExistsAtPath:[path stringByAppendingPathComponent:@"index.html"]]) { return path; }
            }
            NSString *parent = [dir stringByDeletingLastPathComponent];
            if ([parent isEqualToString:dir]) { break; }
            dir = parent;
        }
    }
    return nil;
}

static NSString *nodeBinary(void) {
    for (NSString *p in @[@"/usr/local/bin/node", @"/opt/homebrew/bin/node", @"/usr/bin/node"]) {
        if (access(p.fileSystemRepresentation, X_OK) == 0) { return p; }
    }
    return @"node";
}

static char **makeEnv(NSDictionary<NSString *, NSString *> *overrides) {
    NSMutableDictionary<NSString *, NSString *> *env = [NSMutableDictionary dictionary];
    for (char **p = environ; p && *p; p++) {
        NSString *line = [NSString stringWithUTF8String:*p];
        NSRange eq = [line rangeOfString:@"="];
        if (eq.location == NSNotFound) { continue; }
        env[[line substringToIndex:eq.location]] = [line substringFromIndex:NSMaxRange(eq)];
    }
    [env addEntriesFromDictionary:overrides];
    char **out = calloc(env.count + 1, sizeof(char *));
    size_t i = 0;
    for (NSString *key in env) {
        NSString *line = [NSString stringWithFormat:@"%@=%@", key, env[key]];
        out[i++] = strdup(line.UTF8String);
    }
    out[i] = NULL;
    return out;
}

static void freeEnv(char **env) {
    if (!env) { return; }
    for (char **p = env; *p; p++) { free(*p); }
    free(env);
}

static pid_t spawnProgram(NSArray<NSString *> *argv, NSDictionary<NSString *, NSString *> *env, int *stdinOut) {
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
    char **cargv = calloc(argv.count + 1, sizeof(char *));
    for (NSUInteger i = 0; i < argv.count; i++) { cargv[i] = strdup(argv[i].UTF8String); }
    cargv[argv.count] = NULL;
    char **cenv = makeEnv(env);
    pid_t pid = -1;
    int rc = posix_spawnp(&pid, [argv[0] UTF8String], &actions, &attr, cargv, cenv);
    for (NSUInteger i = 0; i < argv.count; i++) { free(cargv[i]); }
    free(cargv);
    freeEnv(cenv);
    posix_spawn_file_actions_destroy(&actions);
    posix_spawnattr_destroy(&attr);
    close(fds[0]);
    if (rc != 0) {
        close(fds[1]);
        fprintf(stderr, "blood: spawn %s: %s\n", argv[0].UTF8String, strerror(rc));
        return -1;
    }
    *stdinOut = fds[1];
    return pid;
}

static int listenPort(int *keepFd) {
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

static BOOL portOpen(int port) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) { return NO; }
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons((uint16_t)port);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    int rc = connect(fd, (struct sockaddr *)&addr, sizeof(addr));
    close(fd);
    return rc == 0;
}

static BOOL waitPort(int port, NSTimeInterval timeout, pid_t *pidp) {
    NSTimeInterval deadline = [NSDate timeIntervalSinceReferenceDate] + timeout;
    while ([NSDate timeIntervalSinceReferenceDate] < deadline) {
        if (portOpen(port)) { return YES; }
        if (pidp && *pidp > 0) {
            int status = 0;
            pid_t w = waitpid(*pidp, &status, WNOHANG);
            if (w == *pidp) { *pidp = -1; return NO; }
        }
        usleep(POLL_USEC);
    }
    return NO;
}

static NSString *folderFromArgs(void) {
    NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
    for (NSUInteger i = 1; i < args.count; i++) {
        if ([args[i] hasPrefix:@"-"]) { continue; }
        NSString *path = [args[i] stringByExpandingTildeInPath];
        if (![path isAbsolutePath]) {
            path = [[NSFileManager.defaultManager currentDirectoryPath] stringByAppendingPathComponent:path];
        }
        path = [path stringByStandardizingPath];
        BOOL isDir = NO;
        if ([[NSFileManager defaultManager] fileExistsAtPath:path isDirectory:&isDir] && isDir) { return path; }
        fprintf(stderr, "blood: not a folder: %s\n", path.UTF8String);
        return nil;
    }
    return nil;
}

static NSString *chooseFolder(void) {
    if (![NSThread isMainThread]) { return nil; }
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseDirectories = YES;
    panel.canChooseFiles = NO;
    panel.allowsMultipleSelection = NO;
    panel.prompt = @"Open";
    if ([panel runModal] != NSModalResponseOK) { return nil; }
    return panel.URL.path;
}

static BOOL startRuntime(void) {
    if (runtimeStarted) { return runtimeReady; }
    runtimeStarted = YES;
    const char *preset = getenv("FEEGA_BRIDGE");
    if (preset && strlen(preset)) {
        bridgeURL = [NSString stringWithUTF8String:preset];
        runtimeReady = YES;
        return YES;
    }
    NSArray<NSString *> *roots = searchRoots();
    cliPath = findFile(roots, @[@"npx/dist/cli.cjs", @"../../npx/dist/cli.cjs"]);
    servePath = findFile(roots, @[@"feega/web/serve.mjs", @"../feega/web/serve.mjs", @"serve.mjs"]);
    distDir = findDist(roots, @[@"feega/build/web/dist", @"experiments/blood/feega/build/web/dist", @"../feega/build/web/dist", @"web"]);
    if (!cliPath) { fprintf(stderr, "blood: npx/dist/cli.cjs not found\n"); return NO; }
    if (!servePath) { fprintf(stderr, "blood: feega/web/serve.mjs not found\n"); return NO; }
    if (!distDir) { fprintf(stderr, "blood: feega/build/web/dist not found\n"); return NO; }
    NSString *folder = folderFromArgs();
    if (!folder) { folder = chooseFolder(); }
    if (!folder) { fprintf(stderr, "blood: no project folder\n"); return NO; }
    int fd1 = -1, fd2 = -1;
    enginePort = listenPort(&fd1);
    bridgePort = listenPort(&fd2);
    if (fd1 >= 0) { close(fd1); }
    if (fd2 >= 0) { close(fd2); }
    if (!enginePort || !bridgePort || enginePort == bridgePort) {
        fprintf(stderr, "blood: no free port\n");
        return NO;
    }
    NSString *node = nodeBinary();
    NSDictionary<NSString *, NSString *> *env = @{
        @"FEEGA_STOP_ON_STDIN_END": @"1",
        @"FEEGA_TELEMETRY": @"0",
        @"DO_NOT_TRACK": @"1",
        @"FEEGA_ENGINE": [NSString stringWithFormat:@"http://127.0.0.1:%d", enginePort]
    };
    enginePid = spawnProgram(@[node, cliPath, folder, @"--no-open", @"--port", [NSString stringWithFormat:@"%d", enginePort]], env, &engineStdin);
    if (enginePid <= 0) { fprintf(stderr, "blood: engine did not start\n"); return NO; }
    servePid = spawnProgram(@[node, servePath, distDir, [NSString stringWithFormat:@"%d", bridgePort]], env, &serveStdin);
    if (servePid <= 0) { fprintf(stderr, "blood: bridge server did not start\n"); stopRuntime(); return NO; }
    if (!waitPort(bridgePort, READY_WAIT, &servePid)) { fprintf(stderr, "blood: bridge server did not answer\n"); stopRuntime(); return NO; }
    bridgeURL = [NSString stringWithFormat:@"http://127.0.0.1:%d/bridge.html", bridgePort];
    if (!atexitDone) {
        atexitDone = YES;
        atexit(cleanupRuntime);
        signal(SIGTERM, onSignal);
        signal(SIGINT, onSignal);
        signal(SIGHUP, onSignal);
        [[NSNotificationCenter defaultCenter] addObserverForName:NSApplicationWillTerminateNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
            stopRuntime();
        }];
    }
    runtimeReady = YES;
    return YES;
}

static void setPlayFull(BOOL on) {
    if (!playWeb) { return; }
    playFull = on;
    if (on && !playClose) {
        playClose = [[NSButton alloc] initWithFrame:NSZeroRect];
        playClose.bordered = NO;
        playClose.attributedTitle = [[NSAttributedString alloc] initWithString:@"×" attributes:@{
            NSForegroundColorAttributeName: NSColor.whiteColor,
            NSFontAttributeName: [NSFont systemFontOfSize:18.0]
        }];
        playClose.target = loader;
        playClose.action = @selector(exitFull:);
        playClose.wantsLayer = YES;
        playClose.layer.backgroundColor = [NSColor colorWithWhite:0.1 alpha:0.92].CGColor;
        playClose.layer.cornerRadius = 16.0;
        playClose.layer.zPosition = 1000.0;
    }
    if (on && playClose && root()) {
        [root() addSubview:playClose positioned:NSWindowAbove relativeTo:nil];
    }
    if (playClose) { playClose.hidden = !on; }
    applyPlayGeometry();
    updateMark();
}

static void ensurePlayWeb(void) {
    if (playClip) { return; }
    NSView *host = root();
    if (!host) { return; }
    playClip = [[FeegaLive alloc] initWithFrame:NSZeroRect];
    playClip.wantsLayer = YES;
    playClip.layer.masksToBounds = YES;
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    unlockRate(config.preferences);
    [host addSubview:playClip];
    playWeb = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 800, 600) configuration:config];
    playWeb.navigationDelegate = loader;
    playWeb.UIDelegate = loader;
    [playClip addSubview:playWeb];
    markFront(host);
}

static BOOL pointInHoles(double x, double y) {
    for (NSValue *value in holes) {
        NSRect r = value.rectValue;
        if (NSPointInRect(NSMakePoint(x, y), r)) { return YES; }
    }
    return NO;
}

static void updateHoverAt(NSEvent *event) {
    if (viewMode != 1 || playShown || movingLive) { clearHoverNative(YES); return; }
    NSView *host = root();
    if (!host || !event.window) { clearHoverNative(YES); return; }
    NSPoint p = [host convertPoint:event.locationInWindow fromView:nil];
    double py = host.isFlipped ? p.y : host.bounds.size.height - p.y;
    if (pointInHoles(p.x, py)) { clearHoverNative(YES); return; }
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
        FeegaPlaced q = placed[slot];
        if (!q.visible || q.w <= 0.0 || q.h <= 0.0) { continue; }
        if (!clips[slot] || clips[slot].hidden || !webs[slot]) { continue; }
        double left = MAX(q.x, q.cx);
        double top = MAX(q.y, q.cy);
        double right = MIN(q.x + q.w, q.cx + q.cw);
        double bottom = MIN(q.y + q.h, q.cy + q.ch);
        if (p.x < left || p.x >= right || py < top || py >= bottom) { continue; }
        double scale = kWidths[slot] / q.w;
        double cx = (p.x - q.x) * scale;
        double cy = (py - q.y) * scale;
        if (cx < 0.0 || cy < 0.0 || cx > kWidths[slot]) { continue; }
        hoverWantSlot = slot;
        hoverWantX = cx;
        hoverWantY = cy;
        pumpHover();
        return;
    }
    clearHoverNative(YES);
}

static void handlePlayOp(NSString *op) {
    if (!playWeb) { return; }
    if ([op isEqualToString:@"back"]) {
        if (playWeb.canGoBack) { [playWeb goBack]; }
        return;
    }
    if ([op isEqualToString:@"forward"]) {
        if (playWeb.canGoForward) { [playWeb goForward]; }
        return;
    }
    if ([op isEqualToString:@"reload"]) {
        [playWeb reload];
        return;
    }
    if ([op isEqualToString:@"full"]) {
        setPlayFull(!playFull);
        return;
    }
    if ([op isEqualToString:@"browser"]) {
        NSURL *url = playWeb.URL ?: resolvedURL(engineRoute);
        if (url) { [[NSWorkspace sharedWorkspace] openURL:url]; }
    }
}

static void handleCommand(NSString *what) {
    if ([what hasPrefix:@"page\t"]) {
        NSString *route = [what substringFromIndex:5];
        if (route.length && ![route isEqualToString:engineRoute]) {
            engineRoute = route;
            reloadLive(engineRoute);
        }
        return;
    }
    if ([what hasPrefix:@"send\t"]) {
        NSString *json = [what substringFromIndex:5];
        NSData *data = [json dataUsingEncoding:NSUTF8StringEncoding];
        id obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if ([obj isKindOfClass:NSDictionary.class] && [obj[@"kind"] isEqual:@"__page"]) {
            NSString *op = obj[@"op"];
            if ([op isKindOfClass:NSString.class]) { handlePlayOp(op); }
        }
        return;
    }
    if ([what hasPrefix:@"at\t"]) {
        NSArray<NSString *> *parts = [[what substringFromIndex:3] componentsSeparatedByString:@"\t"];
        if (parts.count < 3) { return; }
        int slot = parts[0].intValue;
        if (slot >= 0 && slot < FEEGA_SLOTS && webs[slot]) {
            [webs[slot] evaluateJavaScript:[NSString stringWithFormat:@"window.__feegaAt && window.__feegaAt(%d, %.3f, %.3f, 0, 0)", slot, parts[1].doubleValue, parts[2].doubleValue] completionHandler:nil];
        }
    }
}

static void feegaListenRuntime(void) {
    if (listening) { return; }
    listening = YES;
    inbox = [NSMutableArray new];
    loader = [FeegaLoad new];
    holes = [NSMutableArray new];
    engineRoute = @"/";
    startRuntime();
    NSView *host = root();
    if (host && host.window) { host.window.acceptsMouseMovedEvents = YES; }
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel | NSEventMaskMagnify handler:^NSEvent *(NSEvent *event) {
        NSView *top = event.window.contentView;
        NSPoint at = [top convertPoint:event.locationInWindow fromView:nil];
        double y = top.isFlipped ? at.y : top.bounds.size.height - at.y;
        BOOL pinch = event.type == NSEventTypeMagnify;
        if (pinch || (event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl))) {
            double by = pinch ? 1 + event.magnification : exp(event.scrollingDeltaY * 0.01);
            moveLast = CACurrentMediaTime();
            if (!movingLive) {
                movingLive = YES;
                say(@"page\nmoving\t1");
                moveTick();
            }
            say([NSString stringWithFormat:@"zoom\t%f\t%f\t%f", by, at.x, y]);
            return nil;
        }
        return event;
    }];
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskMouseMoved | NSEventMaskMouseExited handler:^NSEvent *(NSEvent *event) {
        if (event.type == NSEventTypeMouseExited) { clearHoverNative(YES); }
        else { updateHoverAt(event); }
        return event;
    }];
}

static void openBridge(void) {
    if (bridge || !bridgeURL || !root()) { return; }
    NSView *host = root();
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config.userContentController addScriptMessageHandler:loader name:@"feega"];
    bridge = [[WKWebView alloc] initWithFrame:NSMakeRect(-2, -2, 1, 1) configuration:config];
    [bridge loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:bridgeURL]]];
    [host addSubview:bridge];
}

void feega_mode(uint32_t m) {
    viewMode = (int)m;
    if (viewMode != 1) { clearHoverNative(YES); }
}

void feega_ask(const uint8_t *text, size_t n) {
    feegaListenRuntime();
    openBridge();
    NSString *ask = [[NSString alloc] initWithBytes:text length:n encoding:NSUTF8StringEncoding];
    if (!ask || [ask isEqualToString:asked]) { return; }
    if (!bridge || bridge.loading) { return; }
    asked = ask;
    NSString *what = ask;
    NSRange first = [ask rangeOfString:@"|"];
    if (first.location != NSNotFound) {
        NSUInteger start = NSMaxRange(first);
        NSRange second = [ask rangeOfString:@"|" options:0 range:NSMakeRange(start, ask.length - start)];
        if (second.location != NSNotFound) { what = [ask substringFromIndex:NSMaxRange(second)]; }
        else { what = [ask substringFromIndex:start]; }
    }
    handleCommand(what);
    NSData *json = [NSJSONSerialization dataWithJSONObject:@[ask] options:0 error:nil];
    NSString *args = [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding];
    [bridge evaluateJavaScript:[NSString stringWithFormat:@"turn(...%@)", args] completionHandler:nil];
}

uint32_t feega_input(uint8_t *out, size_t cap) {
    feegaListenRuntime();
    if (inbox.count == 0) { return 0; }
    NSData *data = [inbox[0] dataUsingEncoding:NSUTF8StringEncoding];
    [inbox removeObjectAtIndex:0];
    size_t n = MIN(data.length, cap);
    memcpy(out, data.bytes, n);
    return (uint32_t)n;
}

void feega_begin(void) {
    feegaListenRuntime();
    if (!holes) { holes = [NSMutableArray new]; }
    [holes removeAllObjects];
    seen = 0;
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) { placed[slot].visible = NO; }
    playSeen = NO;
    playVisible = NO;
}

void feega_hole(float x, float y, float w, float h) {
    [holes addObject:[NSValue valueWithRect:NSMakeRect(x, y, w, h)]];
}

static CAShapeLayer *applyMask(NSView *clip, NSView *host, CAShapeLayer *mask) {
    if (!clip || !host) { return mask; }
    CGMutablePathRef path = CGPathCreateMutable();
    CGPathAddRect(path, NULL, clip.bounds);
    double top = host.isFlipped ? clip.frame.origin.y : host.bounds.size.height - NSMaxY(clip.frame);
    for (NSValue *hole in holes) {
        NSRect r = NSIntersectionRect(NSOffsetRect(hole.rectValue, -clip.frame.origin.x, -top), clip.bounds);
        if (!NSIsEmptyRect(r)) { CGPathAddRect(path, NULL, r); }
    }
    if (!mask) { mask = [CAShapeLayer layer]; }
    mask.frame = clip.bounds;
    mask.fillRule = kCAFillRuleEvenOdd;
    mask.path = path;
    clip.layer.mask = mask;
    CGPathRelease(path);
    return mask;
}

static void touchNativeMove(void) {
    moveLast = CACurrentMediaTime();
    if (movingLive) { return; }
    movingLive = YES;
    say(@"page\nmoving\t1");
    moveTick();
}

static void moveTick(void) {
    if (!movingLive) { return; }
    if (CACurrentMediaTime() - moveLast >= 0.25) {
        movingLive = NO;
        clearHoverNative(YES);
        say(@"page\nmoving\t0");
        return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.05 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ moveTick(); });
}

void feega_end(void) {
    NSView *host = root();
    for (int slot = 0; host && slot < FEEGA_SLOTS; slot++) {
        NSView *clip = clips[slot];
        if (!clip) { continue; }
        if (!(seen & (1u << slot))) { clip.hidden = YES; continue; }
        clipMasks[slot] = applyMask(clip, host, clipMasks[slot]);
    }
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) { prevPlaced[slot] = placed[slot]; }
    if (movedNow) { movedNow = NO; touchNativeMove(); }
    if (playClip) {
        if (!playSeen || !playVisible || !pageURL) {
            playClip.hidden = YES;
            if (playShown) {
                playShown = NO;
                playSessionLoaded = NO;
                playFull = NO;
                if (playClose) { playClose.hidden = YES; }
                say(@"page\nplayhist\t0\t0");
                clearHoverNative(YES);
            }
        } else {
            playClip.hidden = NO;
            if (!playShown) {
                playShown = YES;
                clearHoverNative(YES);
                loadPlaySession();
            }
            applyPlayGeometry();
            if (playFull) { playClip.layer.mask = nil; }
            else { playMask = applyMask(playClip, host, playMask); }
        }
    }
    if (mark && host) {
        markFront(host);
        updateMark();
    }
}

void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible) {
    feegaListenRuntime();
    NSView *host = root();
    if (!host || w <= 0 || h <= 0) { return; }
    if (slot == PLAY_SLOT) {
        playPlaced = (FeegaPlaced){ x, y, w, h, cx, cy, cw, ch, visible ? YES : NO };
        playSeen = YES;
        playVisible = visible != 0;
        if (!playSeen || !playVisible || !pageURL) { return; }
        ensurePlayWeb();
        if (!playClip) { return; }
        if (!playShown) { playShown = YES; playSessionLoaded = NO; clearHoverNative(YES); loadPlaySession(); }
        applyPlayGeometry();
        markFront(host);
        return;
    }
    if (slot >= FEEGA_SLOTS) { return; }
    FeegaPlaced next = (FeegaPlaced){ x, y, w, h, cx, cy, cw, ch, visible ? YES : NO };
    FeegaPlaced old = prevPlaced[slot];
    if (old.visible != next.visible || fabs(old.x - next.x) > 0.25 || fabs(old.y - next.y) > 0.25 || fabs(old.w - next.w) > 0.25 || fabs(old.h - next.h) > 0.25 || fabs(old.cx - next.cx) > 0.25 || fabs(old.cy - next.cy) > 0.25 || fabs(old.cw - next.cw) > 0.25 || fabs(old.ch - next.ch) > 0.25) {
        movedNow = YES;
    }
    placed[slot] = next;
    if (!pageURL) { return; }
    if (!clips[slot]) {
        clips[slot] = [[FeegaPass alloc] initWithFrame:NSZeroRect];
        clips[slot].wantsLayer = YES;
        clips[slot].layer.masksToBounds = YES;
        frames[slot] = [[FeegaPass alloc] initWithFrame:NSZeroRect];
        frames[slot].wantsLayer = YES;
        WKWebViewConfiguration *config = [WKWebViewConfiguration new];
        unlockRate(config.preferences);
        [config.userContentController addScriptMessageHandler:loader name:@"feega"];
        [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:kInspect injectionTime:WKUserScriptInjectionTimeAtDocumentEnd forMainFrameOnly:YES]];
        WKWebView *web = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, kWidths[slot], 900) configuration:config];
        webs[slot] = web;
        web.navigationDelegate = loader;
        web.UIDelegate = loader;
        NSURL *url = resolvedURL(engineRoute);
        if (url) { [web loadRequest:[NSURLRequest requestWithURL:url]]; }
        [frames[slot] addSubview:web];
        [clips[slot] addSubview:frames[slot]];
        [host addSubview:clips[slot]];
        markFront(host);
    }
    seen |= 1u << slot;
    clips[slot].hidden = !visible;
    if (!visible) { return; }
    double top = host.isFlipped ? cy : host.bounds.size.height - cy - ch;
    NSRect clipFrame = NSMakeRect(cx, top, cw, ch);
    if (!NSEqualRects(clips[slot].frame, clipFrame)) { clips[slot].frame = clipFrame; }
    double tall = round(h * kWidths[slot] / w);
    if (fabs(tall - sizes[slot].height) > 2 * kWidths[slot] / w) {
        sizes[slot] = NSMakeSize(kWidths[slot], tall);
        NSRect webFrame = NSMakeRect(0, 0, sizes[slot].width, sizes[slot].height);
        if (!NSEqualRects(webs[slot].frame, webFrame)) { webs[slot].frame = webFrame; }
    }
    NSRect frameRect = NSMakeRect(x - cx, y - cy, w, h);
    if (!NSEqualRects(frames[slot].frame, frameRect)) { frames[slot].frame = frameRect; }
    if (!NSEqualSizes(frames[slot].bounds.size, sizes[slot])) { frames[slot].boundsSize = sizes[slot]; }
}
