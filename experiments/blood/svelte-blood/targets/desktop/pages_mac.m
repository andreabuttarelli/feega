#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>
#import <Security/Security.h>
#import <CommonCrypto/CommonDigest.h>
#import <CoreVideo/CoreVideo.h>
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
static const NSUInteger FE_MAX_RECENTS = 12u;
static const NSTimeInterval FE_UPDATE_FIRST = 10.0;
static const NSTimeInterval FE_UPDATE_EVERY = 6.0 * 60.0 * 60.0;
static const NSTimeInterval FE_PROPOSAL_EVERY = 5.0;
static const int FE_BENCH_FRAMES = 240;
static const CGFloat FE_TOP_STRIP = 28.0;
static const NSUInteger FE_ENGINE_RETRIES = 3u;
static const NSTimeInterval FE_ENGINE_WINDOW = 60.0;
static const NSTimeInterval FE_ENGINE_DRAIN = 0.2;
static const NSUInteger FE_ENGINE_TAIL = 20u;
static NSString *const FE_STOPPED_EARLY = @"it stopped before it was ready.";
static NSString *const FE_KEEPS_STOPPING = @"Feega keeps stopping on this project. Your saved edits are in your files. Retry, or see why in the log.";
static NSString *const FE_SCHEME = @"feega-blood";
static NSString *const FE_LINK_PREFIX = @"feega-blood://";
static NSString *const FE_UPDATE_MANIFEST = @"https://github.com/andreabuttarelli/feega/releases/download/desktop-latest/latest-mac.json";
static NSString *const FE_BUNDLE_IDENTIFIER = @"app.feega.desktop";
static NSString *const FE_UPDATE_ENV = @"FEEGA_UPDATE_MANIFEST_URL";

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
static BOOL engineAnswered;
static NSMutableArray<NSString *> *engineTail;
static NSMutableArray<NSDate *> *engineExits;
static NSString *cliPath;
static NSString *servePath;
static NSString *distDir;
static NSString *currentFolder;
static BOOL pageLoaded[FEEGA_SLOTS];
static BOOL shellBooted;
static BOOL shellTracingOn;

static void shellBoot(void);
static void shellPageLoaded(int slot);
static void shellAfterFrame(void);
static NSString *shellBenchInput(void);
static void shellHandleCommand(NSString *what);
static BOOL feBridgeAct(NSDictionary *body);
static NSString *shellStartFolder(void);
static NSDictionary *shellEnv(void);
static void shellRuntimeReady(void);
static void feTraceLine(NSString *text);
static BOOL feBenchOnValue(void);
static void feEnsureMenu(void);
static void feDeskSet(NSString *mode, NSString *name, NSString *folder, NSString *message);
static void feDeskReady(void);
static NSString *feFolderProblem(NSString *dir);
static void feWatchEngine(void);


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
static const CGFloat FRAME_CORNER = 10.0;

static NSURL *resolvedURL(NSString *route);
static void reloadLive(NSString *route);
static void loadPlaySession(void);

static NSString *const kInspect = @"window.__feegaAt = (slot, x, y, hover, seq) => { const id = `at-${window.__feegaId = (window.__feegaId || 0) + 1}`; const hear = (e) => { if (e.data?.type !== 'feega:inspect:result' || e.data.id !== id) return; removeEventListener('message', hear); webkit.messageHandlers.feega.postMessage({ slot, hover: !!hover, seq: seq || 0, result: JSON.stringify(e.data.result ?? null) }) }; addEventListener('message', hear); postMessage({ type: 'feega:inspect', id, x, y, fromHost: true }, '*') }";
static NSString *const kRelay = @"addEventListener('message', (e) => { const d = e.data; if (typeof d?.type !== 'string' || !d.type.startsWith('feega:') || d.fromHost || String(d.id).startsWith('at-')) return; webkit.messageHandlers.feega.postMessage({ page: JSON.stringify(d) }) })";

static NSView *feContent;

static NSView *feContentOf(NSWindow *window) {
    return feContent && window.contentView == feContent.superview ? feContent : window.contentView;
}

static NSView *root(void) {
    for (NSWindow *window in NSApp.windows) {
        if (window.isVisible && window.contentView) { return feContentOf(window); }
    }
    return nil;
}

static void say(NSString *text);
static void feRestartEngine(NSString *folder);
static void feChooseFolderAsync(void);

static BOOL feFail(NSString *reason) {
    fprintf(stderr, "blood: %s\n", reason.UTF8String);
    feDeskSet(@"failed", currentFolder.lastPathComponent, currentFolder, reason);
    return NO;
}

static void feKeepOutput(NSString *text) {
    NSRegularExpression *colours = [NSRegularExpression regularExpressionWithPattern:@"\x1b\\[[0-9;]*[A-Za-z]|\t" options:0 error:nil];
    for (NSString *raw in [text componentsSeparatedByString:@"\n"]) {
        NSString *line = [colours stringByReplacingMatchesInString:raw options:0 range:NSMakeRange(0, raw.length) withTemplate:@""];
        line = [line stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
        if ([line hasPrefix:@"feega: "]) { line = [line substringFromIndex:7]; }
        if (!line.length) { continue; }
        if ([line containsString:@"editor ready on"]) { engineAnswered = YES; }
        @synchronized (engineTail) {
            [engineTail addObject:line];
            if (engineTail.count > FE_ENGINE_TAIL) { [engineTail removeObjectAtIndex:0]; }
        }
    }
}

static void feTeeEngine(int fd) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        char chunk[4096];
        ssize_t n = 0;
        while ((n = read(fd, chunk, sizeof(chunk))) > 0) {
            fwrite(chunk, 1, (size_t)n, stderr);
            feKeepOutput([[NSString alloc] initWithBytes:chunk length:(NSUInteger)n encoding:NSUTF8StringEncoding] ?: @"");
        }
        close(fd);
    });
}

static NSString *feEngineReason(void) {
    NSArray<NSString *> *lines = nil;
    @synchronized (engineTail) { lines = [engineTail copy]; }
    NSString *all = [lines componentsJoinedByString:@" "].lowercaseString;
    if ([all containsString:@"eaddrinuse"] || [all containsString:@"address already in use"]) {
        return @"another program is using the port this project asks for. close it, then try again.";
    }
    for (NSString *line in lines.reverseObjectEnumerator) {
        if ([line containsString:@"Error"]) { return line; }
    }
    return lines.lastObject ?: FE_STOPPED_EARLY;
}

static void say(NSString *text) {
    [inbox addObject:text];
    if (shellTracingOn) { feTraceLine(text); }
    NSArray<NSString *> *parts = [text componentsSeparatedByString:@"\t"];
    if ([text hasPrefix:@"engine\napp\t"] && parts.count > 1) {
            NSString *oldURL = pageURL ?: @"";
        NSString *oldRoute = engineRoute ?: @"";
        NSString *nextURL = parts[1];
        NSString *nextRoute = parts.count > 3 && parts[3].length ? parts[3] : @"/";
        pageURL = nextURL.length ? nextURL : nil;
        engineRoute = nextRoute;
        if (pageURL.length) { feDeskReady(); }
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
        pageLoaded[slot] = NO;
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
    if (message.webView == bridge && feBridgeAct(body)) { return; }
    if ([body[@"page"] isKindOfClass:NSString.class]) {
        for (int i = 0; i < FEEGA_SLOTS && bridge; i++) {
            if (webs[i] == message.webView) { [bridge evaluateJavaScript:[NSString stringWithFormat:@"feegaPageSaid(%d, %@)", i, body[@"page"]] completionHandler:nil]; }
        }
        return;
    }
    int slot = [body[@"slot"] intValue];
    if ([body[@"post"] isKindOfClass:NSString.class]) {
        if (message.webView == bridge && slot >= 0 && slot < FEEGA_SLOTS) {
            [webs[slot] evaluateJavaScript:[NSString stringWithFormat:@"postMessage({ ...%@, fromHost: true }, '*')", body[@"post"]] completionHandler:nil];
        }
        return;
    }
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
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
        if (webs[slot] == view) { pageLoaded[slot] = YES; shellPageLoaded(slot); }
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
    extern void feegaShellCleanup(void);
    feegaShellCleanup();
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
    extern void feegaShellCleanup(void);
    feegaShellCleanup();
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

static pid_t spawnProgram(NSArray<NSString *> *argv, NSDictionary<NSString *, NSString *> *env, int *stdinOut, int *outputOut) {
    int fds[2];
    if (pipe(fds) != 0) { return -1; }
    fcntl(fds[1], F_SETFD, FD_CLOEXEC);
    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, fds[0], STDIN_FILENO);
    posix_spawn_file_actions_addclose(&actions, fds[0]);
    posix_spawn_file_actions_addclose(&actions, fds[1]);
    int said[2] = {-1, -1};
    if (outputOut && pipe(said) == 0) {
        fcntl(said[0], F_SETFD, FD_CLOEXEC);
        posix_spawn_file_actions_adddup2(&actions, said[1], STDOUT_FILENO);
        posix_spawn_file_actions_adddup2(&actions, said[1], STDERR_FILENO);
        posix_spawn_file_actions_addclose(&actions, said[1]);
    }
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
    if (said[1] >= 0) { close(said[1]); }
    if (rc != 0) {
        if (said[0] >= 0) { close(said[0]); }
        close(fds[1]);
        fprintf(stderr, "blood: spawn %s: %s\n", argv[0].UTF8String, strerror(rc));
        return -1;
    }
    *stdinOut = fds[1];
    if (outputOut) { *outputOut = said[0]; }
    return pid;
}

static void feEngineExited(void) {
    if (!engineAnswered) {
        feFail(feEngineReason());
        return;
    }
    NSDate *now = NSDate.date;
    if (!engineExits) { engineExits = [NSMutableArray new]; }
    while (engineExits.count && [now timeIntervalSinceDate:engineExits.firstObject] > FE_ENGINE_WINDOW) { [engineExits removeObjectAtIndex:0]; }
    [engineExits addObject:now];
    if (engineExits.count > FE_ENGINE_RETRIES) {
        feFail(FE_KEEPS_STOPPING);
        return;
    }
    feRestartEngine(currentFolder);
}

static BOOL feStartEngine(NSString *folder) {
    feDeskSet(@"starting", folder.lastPathComponent, folder, @"Starting the editor");
    engineAnswered = NO;
    engineTail = [NSMutableArray new];
    int said = -1;
    NSArray<NSString *> *argv = @[nodeBinary(), cliPath, folder, @"--no-open", @"--port", [NSString stringWithFormat:@"%d", enginePort]];
    enginePid = spawnProgram(argv, shellEnv(), &engineStdin, &said);
    if (enginePid <= 0) { return feFail(@"Node.js could not be started."); }
    if (said >= 0) { feTeeEngine(said); }
    pid_t pid = enginePid;
    dispatch_source_t watch = dispatch_source_create(DISPATCH_SOURCE_TYPE_PROC, (uintptr_t)pid, DISPATCH_PROC_EXIT, dispatch_get_main_queue());
    dispatch_source_set_event_handler(watch, ^{
        dispatch_source_cancel(watch);
        if (enginePid != pid) { return; }
        int status = 0;
        waitpid(pid, &status, 0);
        enginePid = -1;
        if (engineStdin >= 0) { close(engineStdin); engineStdin = -1; }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(FE_ENGINE_DRAIN * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ feEngineExited(); });
    });
    dispatch_resume(watch);
    feWatchEngine();
    return YES;
}

static const int BRIDGE_PORT = 24790;

static int listenPort(int preferred, int *keepFd) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) { return 0; }
    int yes = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_port = htons(preferred);
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (bind(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0 || listen(fd, 1) != 0) {
        close(fd);
        return preferred ? listenPort(0, keepFd) : 0;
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
        if ([args[i] hasPrefix:@"-"] || [args[i] hasPrefix:FE_LINK_PREFIX]) { continue; }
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
    const char *cliOverride = getenv("FEEGA_CLI_PATH");
    cliPath = (cliOverride && strlen(cliOverride)) ? [NSString stringWithUTF8String:cliOverride] : findFile(roots, @[@"npx/dist/cli.cjs", @"../../npx/dist/cli.cjs"]);
    servePath = findFile(roots, @[@"feega/web/serve.mjs", @"../feega/web/serve.mjs", @"serve.mjs"]);
    distDir = findDist(roots, @[@"feega/build/web/dist", @"experiments/blood/feega/build/web/dist", @"../feega/build/web/dist", @"web"]);
    NSString *folder = currentFolder ?: shellStartFolder();
    if (!folder && feBenchOnValue()) { printf("bench: no project folder\n"); fflush(stdout); exit(2); }
    if (!cliPath) { return feFail(@"the Feega engine (npx/dist/cli.cjs) was not found."); }
    if (!servePath) { return feFail(@"the bridge server (serve.mjs) was not found."); }
    if (!distDir) { return feFail(@"the editor files (web) were not found."); }
    NSString *problem = folder ? feFolderProblem(folder) : nil;
    if (problem) {
        feDeskSet(@"failed", folder.lastPathComponent, folder, problem);
        folder = nil;
    }
    currentFolder = folder;
    int fd1 = -1, fd2 = -1;
    enginePort = listenPort(0, &fd1);
    bridgePort = listenPort(BRIDGE_PORT, &fd2);
    if (fd1 >= 0) { close(fd1); }
    if (fd2 >= 0) { close(fd2); }
    if (!enginePort || !bridgePort || enginePort == bridgePort) {
        return feFail(@"no free port on this Mac.");
    }
    NSString *node = nodeBinary();
    NSDictionary<NSString *, NSString *> *env = shellEnv();
    if (folder) { feStartEngine(folder); }
    servePid = spawnProgram(@[node, servePath, distDir, [NSString stringWithFormat:@"%d", bridgePort]], env, &serveStdin, NULL);
    if (servePid <= 0) { stopRuntime(); return feFail(@"the bridge server did not start."); }
    if (!waitPort(bridgePort, READY_WAIT, &servePid)) { stopRuntime(); return feFail(@"the bridge server did not answer."); }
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
    shellRuntimeReady();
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

static void feDeskAct(NSDictionary *ask);
static void feInstallDrop(NSView *host);

static BOOL feDeskHandles(NSString *what) {
    if (![what hasPrefix:@"send\t"]) { return NO; }
    id obj = [NSJSONSerialization JSONObjectWithData:[[what substringFromIndex:5] dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![obj isKindOfClass:NSDictionary.class] || ![obj[@"kind"] isEqual:@"welcome-desktop"]) { return NO; }
    feDeskAct(obj);
    return YES;
}

static void handleCommand(NSString *what) {
    if ([what hasPrefix:@"shell\t"]) { shellHandleCommand(what); return; }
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
    shellBoot();
    say(@"rail\ndesk\t0");
    startRuntime();
    NSView *host = root();
    if (host && host.window) { host.window.acceptsMouseMovedEvents = YES; }
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel | NSEventMaskMagnify handler:^NSEvent *(NSEvent *event) {
        NSView *top = feContentOf(event.window);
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
    NSString *what = ask;
    NSRange first = [ask rangeOfString:@"|"];
    if (first.location != NSNotFound) {
        NSUInteger start = NSMaxRange(first);
        NSRange second = [ask rangeOfString:@"|" options:0 range:NSMakeRange(start, ask.length - start)];
        if (second.location != NSNotFound) { what = [ask substringFromIndex:NSMaxRange(second)]; }
        else { what = [ask substringFromIndex:start]; }
    }
    if (feDeskHandles(what)) {
        asked = ask;
        return;
    }
    if (!bridge || bridge.loading) { return; }
    asked = ask;
    handleCommand(what);
    NSData *json = [NSJSONSerialization dataWithJSONObject:@[ask] options:0 error:nil];
    NSString *args = [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding];
    [bridge evaluateJavaScript:[NSString stringWithFormat:@"turn(...%@)", args] completionHandler:nil];
}

static NSSize staged;

static void tellStage(void) {
    NSSize size = root().bounds.size;
    if (!bridge || bridge.loading || NSEqualSizes(size, staged)) { return; }
    staged = size;
    [bridge evaluateJavaScript:[NSString stringWithFormat:@"feegaStage(%.0f, %.0f)", size.width, size.height] completionHandler:^(id result, NSError *error) {
        if (error) { staged = NSZeroSize; }
    }];
}

uint32_t feega_input(uint8_t *out, size_t cap) {
    feegaListenRuntime();
    tellStage();
    NSString *benchLine = shellBenchInput();
    if (benchLine) {
        NSData *data = [benchLine dataUsingEncoding:NSUTF8StringEncoding];
        size_t n = MIN(data.length, cap);
        memcpy(out, data.bytes, n);
        return (uint32_t)n;
    }
    while (inbox.count > 0 && inbox[0].length == 0) { [inbox removeObjectAtIndex:0]; }
    if (inbox.count == 0) { return 0; }
    NSData *data = [inbox[0] dataUsingEncoding:NSUTF8StringEncoding];
    if (data.length > cap) { return (uint32_t)data.length; }
    [inbox removeObjectAtIndex:0];
    memcpy(out, data.bytes, data.length);
    return (uint32_t)data.length;
}

void feega_begin(void) {
    feegaListenRuntime();
    shellBoot();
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
    double top = host.isFlipped ? clip.frame.origin.y : host.bounds.size.height - NSMaxY(clip.frame);
    for (NSValue *hole in holes) {
        NSRect r = NSIntersectionRect(NSOffsetRect(hole.rectValue, -clip.frame.origin.x, -top), clip.bounds);
        if (!NSIsEmptyRect(r)) { CGPathAddRect(path, NULL, r); }
    }
    CGPathRef whole = CGPathCreateWithRect(clip.bounds, NULL);
    CGPathRef shape = CGPathCreateCopyBySubtractingPath(whole, path, false);
    if (!mask) { mask = [CAShapeLayer layer]; }
    mask.frame = clip.bounds;
    mask.path = shape;
    clip.layer.mask = mask;
    CGPathRelease(shape);
    CGPathRelease(whole);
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
    feInstallDrop(host);
    shellAfterFrame();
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
        frames[slot].layer.cornerRadius = FRAME_CORNER;
        frames[slot].layer.masksToBounds = YES;
        WKWebViewConfiguration *config = [WKWebViewConfiguration new];
        unlockRate(config.preferences);
        [config.userContentController addScriptMessageHandler:loader name:@"feega"];
        [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:kRelay injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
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

static NSString *feHome(void) {
    const char *home = getenv("FEEGA_HOME");
    if (home && *home) { return [NSString stringWithUTF8String:home]; }
    const char *real = getenv("HOME");
    if (real && *real) { return [NSString stringWithUTF8String:real]; }
    return NSHomeDirectory();
}

static NSString *feUserData(void) {
    const char *dir = getenv("FEEGA_USER_DATA");
    if (dir && *dir) { return [NSString stringWithUTF8String:dir]; }
    return [feHome() stringByAppendingPathComponent:@"Library/Application Support/Feega Blood"];
}

static NSString *feBundleId(void) {
    NSString *bundleId = [NSBundle mainBundle].bundleIdentifier;
    return bundleId.length ? bundleId : @"app.feega.blood.experiment";
}

static NSString *feSessionPath(void) {
    return [feHome() stringByAppendingPathComponent:@".config/feega-blood/session.json"];
}

static NSString *feEditorSettingsPath(void) {
    return [feUserData() stringByAppendingPathComponent:@"editor-settings.json"];
}

static void feWriteFile(NSString *path, NSData *data, BOOL privateMode) {
    NSFileManager *fm = NSFileManager.defaultManager;
    [fm createDirectoryAtPath:[path stringByDeletingLastPathComponent] withIntermediateDirectories:YES attributes:nil error:nil];
    [data writeToFile:path atomically:YES];
    if (privateMode) { chmod(path.fileSystemRepresentation, 0600); }
}

static NSMutableDictionary *feSettings;
static NSMutableDictionary *fePrefs;
static BOOL feLegacyTelemetryOff;

static void feLoadSettings(void) {
    feSettings = [NSMutableDictionary dictionary];
    fePrefs = [NSMutableDictionary dictionaryWithDictionary:@{@"editorPort": @0, @"reopenOnLaunch": @YES, @"automaticUpdates": @YES, @"cloud": @NO}];
    feLegacyTelemetryOff = NO;
    NSDictionary *stored = nil;
    NSString *text = [NSString stringWithContentsOfFile:[feUserData() stringByAppendingPathComponent:@"settings.json"] encoding:NSUTF8StringEncoding error:nil];
    if (text.length) {
        id parsed = [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if ([parsed isKindOfClass:NSDictionary.class]) { stored = parsed; }
    }
    if (stored[@"agent"]) { feSettings[@"agent"] = stored[@"agent"]; }
    feSettings[@"sessionSaved"] = @([stored[@"sessionSaved"] boolValue]);
    NSMutableArray *recents = [NSMutableArray array];
    id storedRecents = stored[@"recents"];
    if ([storedRecents isKindOfClass:NSArray.class]) {
        for (id entry in (NSArray *)storedRecents) {
            if ([entry isKindOfClass:NSString.class]) {
                if ([(NSString *)entry length]) { [recents addObject:@{@"dir": entry, @"at": @0}]; }
            } else if ([entry isKindOfClass:NSDictionary.class] && [entry[@"dir"] isKindOfClass:NSString.class]) {
                double at = [entry[@"at"] doubleValue];
                [recents addObject:@{@"dir": entry[@"dir"], @"at": @(at)}];
            }
        }
    }
    feSettings[@"recents"] = recents;
    feSettings[@"skipped"] = @([stored[@"skipped"] boolValue]);
    NSMutableArray *openDirs = [NSMutableArray array];
    id storedOpen = stored[@"openDirs"];
    if ([storedOpen isKindOfClass:NSArray.class]) {
        for (id entry in (NSArray *)storedOpen) {
            if ([entry isKindOfClass:NSString.class] && [(NSString *)entry length]) { [openDirs addObject:entry]; }
        }
    }
    feSettings[@"openDirs"] = openDirs;
    id active = stored[@"activeDir"];
    feSettings[@"activeDir"] = [active isKindOfClass:NSString.class] ? active : NSNull.null;
    id storedPrefs = stored[@"preferences"];
    if ([storedPrefs isKindOfClass:NSDictionary.class]) {
        NSDictionary *raw = storedPrefs;
        if (raw[@"editorPort"] && [raw[@"editorPort"] isKindOfClass:NSNumber.class]) { fePrefs[@"editorPort"] = raw[@"editorPort"]; }
        if (raw[@"reopenOnLaunch"] && [raw[@"reopenOnLaunch"] isKindOfClass:NSNumber.class]) { fePrefs[@"reopenOnLaunch"] = raw[@"reopenOnLaunch"]; }
        if (raw[@"automaticUpdates"] && [raw[@"automaticUpdates"] isKindOfClass:NSNumber.class]) { fePrefs[@"automaticUpdates"] = raw[@"automaticUpdates"]; }
        if (raw[@"cloud"] && [raw[@"cloud"] isKindOfClass:NSNumber.class]) { fePrefs[@"cloud"] = raw[@"cloud"]; }
        if ([raw[@"telemetry"] isKindOfClass:NSNumber.class]) {
            feLegacyTelemetryOff = ![raw[@"telemetry"] boolValue];
            fePrefs[@"telemetry"] = raw[@"telemetry"];
        }
    }
    if (fePrefs[@"editorPort"] && ![fePrefs[@"editorPort"] isKindOfClass:NSNumber.class]) { fePrefs[@"editorPort"] = @0; }
    if (fePrefs[@"reopenOnLaunch"] && ![fePrefs[@"reopenOnLaunch"] isKindOfClass:NSNumber.class]) { fePrefs[@"reopenOnLaunch"] = @YES; }
    if (fePrefs[@"automaticUpdates"] && ![fePrefs[@"automaticUpdates"] isKindOfClass:NSNumber.class]) { fePrefs[@"automaticUpdates"] = @YES; }
    if (fePrefs[@"cloud"] && ![fePrefs[@"cloud"] isKindOfClass:NSNumber.class]) { fePrefs[@"cloud"] = @NO; }
    feSettings[@"preferences"] = [fePrefs mutableCopy];
    feSettings[@"createdProject"] = @([stored[@"createdProject"] boolValue]);
    feSettings[@"inviteDismissed"] = @([stored[@"inviteDismissed"] boolValue]);
    id win = stored[@"window"];
    if ([win isKindOfClass:NSDictionary.class]) { feSettings[@"window"] = win; }
}

static void feSaveSettings(void) {
    if (!feSettings) { feLoadSettings(); }
    feSettings[@"preferences"] = [fePrefs mutableCopy];
    NSData *data = [NSJSONSerialization dataWithJSONObject:feSettings options:NSJSONWritingPrettyPrinted error:nil];
    if (data) {
        NSMutableData *out = [data mutableCopy];
        [out appendBytes:"\n" length:1];
        feWriteFile([feUserData() stringByAppendingPathComponent:@"settings.json"], out, NO);
    }
}

static BOOL fePrefBool(NSString *key) {
    if (!fePrefs) { feLoadSettings(); }
    id value = fePrefs[key];
    return [value isKindOfClass:NSNumber.class] ? [value boolValue] : NO;
}

static void feSetPref(NSString *key, id value) {
    if (!fePrefs) { feLoadSettings(); }
    fePrefs[key] = value;
    feSaveSettings();
}

static NSDictionary *feEditorSettingsRead(void) {
    NSString *text = [NSString stringWithContentsOfFile:feEditorSettingsPath() encoding:NSUTF8StringEncoding error:nil];
    if (!text.length) { return @{}; }
    id parsed = [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    return [parsed isKindOfClass:NSDictionary.class] ? parsed : @{};
}

static void feEditorSettingsWrite(NSDictionary *dict) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:dict options:NSJSONWritingPrettyPrinted error:nil];
    if (data) {
        NSMutableData *out = [data mutableCopy];
        [out appendBytes:"\n" length:1];
        feWriteFile(feEditorSettingsPath(), out, NO);
    }
}

static void feAdoptTelemetry(void) {
    if (!feLegacyTelemetryOff) { return; }
    NSMutableDictionary *ed = [feEditorSettingsRead() mutableCopy];
    if (!ed[@"feegaInspect.telemetry"]) {
        ed[@"feegaInspect.telemetry"] = @NO;
        feEditorSettingsWrite(ed);
    }
}

static NSArray<NSString *> *feRecentDirs(void) {
    NSMutableArray<NSString *> *dirs = [NSMutableArray array];
    NSArray *recents = feSettings[@"recents"];
    for (id entry in recents) {
        if ([entry isKindOfClass:NSDictionary.class] && [entry[@"dir"] isKindOfClass:NSString.class]) { [dirs addObject:entry[@"dir"]]; }
    }
    return dirs;
}

static NSString *feStoredEmail(void);

static void feShellSayStatus(void) {
    NSMutableArray<NSString *> *rows = [NSMutableArray arrayWithObject:@"shell"];
    [rows addObject:@"host\tmacos"];
    if (currentFolder.length) { [rows addObject:[NSString stringWithFormat:@"folder\t%@", currentFolder]]; }
    [rows addObject:@"recents"];
    for (NSString *dir in feRecentDirs()) { [rows addObject:[NSString stringWithFormat:@"recent\t%@", dir]]; }
    NSString *email = feStoredEmail();
    [rows addObject:email.length ? [NSString stringWithFormat:@"signin\tsigned-in\t%@", email] : @"signin\tsigned-out\t"];
    say([rows componentsJoinedByString:@"\n"]);
}

static void feVisitRecent(NSString *dir) {
    if (!dir.length || !feSettings) { return; }
    NSMutableArray *next = [NSMutableArray arrayWithObject:@{@"dir": dir, @"at": @((long long)([NSDate timeIntervalSinceReferenceDate] * 1000.0))}];
    for (id entry in (NSArray *)feSettings[@"recents"]) {
        if ([entry isKindOfClass:NSDictionary.class] && [entry[@"dir"] isKindOfClass:NSString.class] && ![entry[@"dir"] isEqualToString:dir]) { [next addObject:entry]; }
    }
    if (next.count > FE_MAX_RECENTS) { [next removeObjectsInRange:NSMakeRange(FE_MAX_RECENTS, next.count - FE_MAX_RECENTS)]; }
    feSettings[@"recents"] = next;
    feSaveSettings();
}

static void feRememberOpen(NSString *dir) {
    if (!feSettings) { return; }
    feSettings[@"openDirs"] = dir.length ? [@[dir] mutableCopy] : [NSMutableArray array];
    feSettings[@"activeDir"] = dir.length ? dir : NSNull.null;
    feSettings[@"sessionSaved"] = @YES;
    feSaveSettings();
}

static NSString *feRepoOfRemote(NSString *remote) {
    if (!remote.length) { return nil; }
    NSString *trimmed = [remote stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    NSRegularExpression *rx = [NSRegularExpression regularExpressionWithPattern:@"github\\.com[:/]([^/\\s]+)/([^/\\s]+?)(?:\\.git)?/?$" options:NSRegularExpressionCaseInsensitive error:nil];
    NSTextCheckingResult *m = [rx firstMatchInString:trimmed options:0 range:NSMakeRange(0, trimmed.length)];
    if (!m || m.numberOfRanges < 3) { return nil; }
    NSString *owner = [trimmed substringWithRange:[m rangeAtIndex:1]];
    NSString *name = [trimmed substringWithRange:[m rangeAtIndex:2]];
    return [NSString stringWithFormat:@"%@/%@", owner, name].lowercaseString;
}

static NSString *feRepoOfDir(NSString *dir) {
    NSString *config = [NSString stringWithContentsOfFile:[dir stringByAppendingPathComponent:@".git/config"] encoding:NSUTF8StringEncoding error:nil];
    if (!config.length) { return nil; }
    NSRange origin = [config rangeOfString:@"[remote \"origin\"]"];
    if (origin.location == NSNotFound) { return nil; }
    NSString *after = [config substringFromIndex:NSMaxRange(origin)];
    NSRange next = [after rangeOfString:@"["];
    if (next.location != NSNotFound) { after = [after substringToIndex:next.location]; }
    NSRegularExpression *rx = [NSRegularExpression regularExpressionWithPattern:@"\\burl\\s*=\\s*(\\S+)" options:0 error:nil];
    NSTextCheckingResult *m = [rx firstMatchInString:after options:0 range:NSMakeRange(0, after.length)];
    if (!m || m.numberOfRanges < 2) { return nil; }
    return feRepoOfRemote([after substringWithRange:[m rangeAtIndex:1]]);
}

static void feFocusWindow(void) {
    for (NSWindow *window in NSApp.windows) {
        if (!window.isMiniaturized && window.isVisible) {
            [window makeKeyAndOrderFront:nil];
            [NSApp activateIgnoringOtherApps:YES];
            return;
        }
    }
    for (NSWindow *window in NSApp.windows) {
        if (window.contentView) {
            if (window.isMiniaturized) { [window deminiaturize:nil]; }
            [window makeKeyAndOrderFront:nil];
            [NSApp activateIgnoringOtherApps:YES];
            return;
        }
    }
}

static BOOL feLoopbackHost(NSString *host) {
    NSString *lower = host.lowercaseString;
    return [lower isEqualToString:@"127.0.0.1"] || [lower isEqualToString:@"localhost"] || [lower isEqualToString:@"::1"] || [lower isEqualToString:@"[::1]"];
}

static BOOL feUrlAllowed(NSString *raw) {
    NSURL *url = raw.length ? [NSURL URLWithString:raw] : nil;
    if (!url) { return NO; }
    if ([url.scheme.lowercaseString isEqualToString:@"https"]) { return YES; }
    return [url.scheme.lowercaseString isEqualToString:@"http"] && url.host && feLoopbackHost(url.host);
}

static NSData *feKeychainGet(NSString *service, NSString *account) {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrService: service,
        (__bridge id)kSecAttrAccount: account,
        (__bridge id)kSecReturnData: @YES,
        (__bridge id)kSecMatchLimit: (__bridge id)kSecMatchLimitOne
    };
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
    if (status != errSecSuccess || !result) { return nil; }
    return (__bridge_transfer NSData *)result;
}

static BOOL feKeychainSet(NSString *service, NSString *account, NSData *data) {
    if (!data) { return NO; }
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrService: service,
        (__bridge id)kSecAttrAccount: account
    };
    SecItemDelete((__bridge CFDictionaryRef)query);
    NSMutableDictionary *add = [query mutableCopy];
    add[(__bridge id)kSecValueData] = data;
    add[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleAfterFirstUnlock;
    return SecItemAdd((__bridge CFDictionaryRef)add, NULL) == errSecSuccess;
}

static BOOL feKeychainDelete(NSString *service, NSString *account) {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrService: service,
        (__bridge id)kSecAttrAccount: account
    };
    return SecItemDelete((__bridge CFDictionaryRef)query) == errSecSuccess;
}

static NSData *feHexData(NSString *hex) {
    if (!hex.length || hex.length % 2 != 0) { return nil; }
    NSMutableData *out = [NSMutableData dataWithCapacity:hex.length / 2];
    for (NSUInteger i = 0; i < hex.length; i += 2) {
        unsigned int byte = 0;
        NSScanner *scanner = [NSScanner scannerWithString:[hex substringWithRange:NSMakeRange(i, 2)]];
        if (![scanner scanHexInt:&byte]) { return nil; }
        unsigned char b = (unsigned char)byte;
        [out appendBytes:&b length:1];
    }
    return out;
}

static NSString *feHexEncode(NSData *data) {
    NSMutableString *out = [NSMutableString stringWithCapacity:data.length * 2];
    const unsigned char *bytes = data.bytes;
    for (NSUInteger i = 0; i < data.length; i++) { [out appendFormat:@"%02x", bytes[i]]; }
    return out;
}

static BOOL feAccountValid(NSData *data);

static NSString *feStoredEmail(void) {
    NSData *data = [NSData dataWithContentsOfFile:feSessionPath()];
    if (!feAccountValid(data)) { return nil; }
    id parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    if (![parsed isKindOfClass:NSDictionary.class] || ![parsed[@"user"] isKindOfClass:NSDictionary.class]) { return nil; }
    id email = parsed[@"user"][@"email"];
    return [email isKindOfClass:NSString.class] && [(NSString *)email length] ? email : nil;
}

static BOOL feAccountValid(NSData *data) {
    if (!data.length) { return NO; }
    id parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    if (![parsed isKindOfClass:NSDictionary.class]) { return NO; }
    id token = parsed[@"refresh_token"];
    id user = parsed[@"user"];
    return [token isKindOfClass:NSString.class] && [(NSString *)token length] && [user isKindOfClass:NSDictionary.class] && [user[@"email"] isKindOfClass:NSString.class] && [(NSString *)user[@"email"] length];
}

static void feAdoptStoredAccount(void) {
    NSString *service = feBundleId();
    NSString *path = feSessionPath();
    NSData *fileData = [NSData dataWithContentsOfFile:path];
    if (feAccountValid(fileData)) {
        feKeychainSet(service, @"account-session", fileData);
        return;
    }
    NSData *stored = feKeychainGet(service, @"account-session");
    if (feAccountValid(stored)) {
        feWriteFile(path, stored, YES);
    }
}

static void feSaveAccount(NSData *data) {
    if (!feAccountValid(data)) { return; }
    feWriteFile(feSessionPath(), data, YES);
    feKeychainSet(feBundleId(), @"account-session", data);
}

int32_t feega_secret_store(const uint8_t *key, size_t kn, const uint8_t *val, size_t vn) {
    NSString *account = [[NSString alloc] initWithBytes:key length:kn encoding:NSUTF8StringEncoding];
    if (!account.length) { return -1; }
    NSData *data = [NSData dataWithBytes:val length:vn];
    return feKeychainSet(feBundleId(), account, data) ? 0 : -1;
}

int64_t feega_secret_read(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) {
    NSString *account = [[NSString alloc] initWithBytes:key length:kn encoding:NSUTF8StringEncoding];
    if (!account.length) { return -1; }
    NSData *data = feKeychainGet(feBundleId(), account);
    if (!data) { return -1; }
    size_t n = MIN(data.length, cap);
    memcpy(out, data.bytes, n);
    return (int64_t)data.length;
}

int32_t feega_secret_delete(const uint8_t *key, size_t kn) {
    NSString *account = [[NSString alloc] initWithBytes:key length:kn encoding:NSUTF8StringEncoding];
    if (!account.length) { return -1; }
    return feKeychainDelete(feBundleId(), account) ? 0 : -1;
}

@interface FeegaShell : NSObject <NSUserNotificationCenterDelegate>
- (void)handleLink:(NSString *)raw;
- (void)installMenu;
@end
static FeegaShell *feShell;
static NSString *feActiveTracePath;
static NSFileHandle *feTraceHandle;
static BOOL feWindowApplied;
static NSString *feWindowSavedFrame;
static BOOL feWindowSavedFull;
static NSTimeInterval feWindowSavedAt;
static NSString *fePendingSignInState;

static void feTrackSay(NSString *line);
static void feTraceLine(NSString *text);

static void feTraceStart(void) {
    NSString *dir = [feHome() stringByAppendingPathComponent:@"Library/Logs/Feega"];
    [[NSFileManager defaultManager] createDirectoryAtPath:dir withIntermediateDirectories:YES attributes:nil error:nil];
    NSDateFormatter *fmt = [NSDateFormatter new];
    fmt.dateFormat = @"yyyy-MM-dd-HH-mm-ss";
    fmt.locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
    NSString *name = [NSString stringWithFormat:@"feega-trace-%@.log", [fmt stringFromDate:[NSDate date]]];
    feActiveTracePath = [dir stringByAppendingPathComponent:name];
    [[NSFileManager defaultManager] createFileAtPath:feActiveTracePath contents:[NSData data] attributes:nil];
    feTraceHandle = [NSFileHandle fileHandleForWritingAtPath:feActiveTracePath];
    shellTracingOn = YES;
    feTraceLine(@"trace-start");
}

static void feTraceStop(void) {
    shellTracingOn = NO;
    [feTraceHandle closeFile];
    feTraceHandle = nil;
    if (feActiveTracePath.length) {
        [[NSWorkspace sharedWorkspace] activateFileViewerSelectingURLs:@[[NSURL fileURLWithPath:feActiveTracePath]]];
    }
    feActiveTracePath = nil;
}

static void feTraceLine(NSString *text) {
    if (!shellTracingOn || !feTraceHandle) { return; }
    NSString *clean = [text stringByReplacingOccurrencesOfString:@"\n" withString:@" | "];
    NSString *row = [NSString stringWithFormat:@"%.3f %@\n", [NSDate timeIntervalSinceReferenceDate], clean];
    [feTraceHandle writeData:[row dataUsingEncoding:NSUTF8StringEncoding]];
}

static void feWriteDiagnostics(NSString *event, NSString *detail) {
    NSString *dir = [feHome() stringByAppendingPathComponent:@"Library/Logs/Feega"];
    [[NSFileManager defaultManager] createDirectoryAtPath:dir withIntermediateDirectories:YES attributes:nil error:nil];
    NSString *path = [dir stringByAppendingPathComponent:@"diagnostics.log"];
    NSString *row = [NSString stringWithFormat:@"%@ %@ %@\n", [[NSDate date] descriptionWithLocale:nil], event, detail ?: @""];
    NSFileHandle *handle = [NSFileHandle fileHandleForWritingAtPath:path];
    if (!handle) {
        [[NSFileManager defaultManager] createFileAtPath:path contents:[NSData data] attributes:nil];
        handle = [NSFileHandle fileHandleForWritingAtPath:path];
    }
    [handle seekToEndOfFile];
    [handle writeData:[row dataUsingEncoding:NSUTF8StringEncoding]];
    [handle closeFile];
}

static void feNotify(NSString *body, NSString *identifier, NSDictionary *info) {
    if (!body.length) { return; }
    NSUserNotification *note = [[NSUserNotification alloc] init];
    note.title = @"Feega";
    note.informativeText = body;
    if (identifier.length) { note.identifier = identifier; }
    if (info) { note.userInfo = info; }
    NSUserNotificationCenter *center = NSUserNotificationCenter.defaultUserNotificationCenter;
    center.delegate = feShell;
    [center deliverNotification:note];
}

static void feSetBadge(NSInteger count) {
    [NSApp.dockTile setBadgeLabel:count > 0 ? [NSString stringWithFormat:@"%ld", (long)count] : nil];
    [NSApp.dockTile display];
}

static void feOpenFolder(NSString *raw);

static void feOpenRecentDir(NSString *dir) {
    if (!dir.length) { return; }
    BOOL isDir = NO;
    if (![[NSFileManager defaultManager] fileExistsAtPath:dir isDirectory:&isDir] || !isDir) {
        [[NSFileManager defaultManager] removeItemAtPath:dir error:nil];
        feSaveSettings();
        return;
    }
    feOpenFolder(dir);
}

static NSArray<NSString *> *feStartupDirs(NSString *folder) {
    if (folder.length) { return @[folder]; }
    if (!fePrefBool(@"reopenOnLaunch")) { return @[]; }
    NSMutableArray<NSString *> *dirs = [NSMutableArray array];
    BOOL sessionSaved = [feSettings[@"sessionSaved"] boolValue];
    NSArray *openDirs = feSettings[@"openDirs"];
    if (sessionSaved) {
        for (id entry in openDirs) {
            if ([entry isKindOfClass:NSString.class] && [[NSFileManager defaultManager] fileExistsAtPath:entry]) { [dirs addObject:entry]; }
        }
    } else if ([openDirs isKindOfClass:NSArray.class] && openDirs.count > 0) {
        for (id entry in openDirs) {
            if ([entry isKindOfClass:NSString.class] && [[NSFileManager defaultManager] fileExistsAtPath:entry]) { [dirs addObject:entry]; }
        }
    }
    if (dirs.count == 0) {
        for (NSString *dir in feRecentDirs()) {
            if ([[NSFileManager defaultManager] fileExistsAtPath:dir]) { [dirs addObject:dir]; break; }
        }
    }
    return dirs;
}

static NSString *shellStartFolder(void) {
    NSString *given = folderFromArgs();
    if (given.length) { return given; }
    if (!fePrefBool(@"reopenOnLaunch")) { return nil; }
    id last = feSettings[@"activeDir"];
    BOOL isDir = NO;
    if ([last isKindOfClass:NSString.class] && [[NSFileManager defaultManager] fileExistsAtPath:last isDirectory:&isDir] && isDir) { return last; }
    return nil;
}

static NSString *feClean(NSString *text) {
    NSString *flat = [[text stringByReplacingOccurrencesOfString:@"\t" withString:@" "] stringByReplacingOccurrencesOfString:@"\n" withString:@" "];
    return flat ?: @"";
}

static NSString *feAgo(long long at) {
    if (at <= 0) { return @"today"; }
    if (at > 1200000000000LL) { at -= 978307200000LL; }
    long long days = ((long long)([NSDate timeIntervalSinceReferenceDate] * 1000.0) - at) / 86400000LL;
    if (days < 1) { return @"today"; }
    if (days == 1) { return @"yesterday"; }
    if (days < 14) { return [NSString stringWithFormat:@"%lld days ago", days]; }
    return [NSString stringWithFormat:@"%lld weeks ago", days / 7];
}

static NSString *deskMode = @"home";
static NSString *deskName = @"";
static NSString *deskFolder = @"";
static NSString *deskMessage = @"";
static NSUInteger deskRun;

static void feDeskSay(void) {
    NSMutableArray<NSString *> *rows = [NSMutableArray arrayWithObject:@"welcome"];
    [rows addObject:[NSString stringWithFormat:@"desktop\t%@\t%@\t%@\t%@\t\t", deskMode, feClean(deskName), feClean(deskFolder), feClean(deskMessage)]];
    for (id entry in (NSArray *)feSettings[@"recents"]) {
        if (![entry isKindOfClass:NSDictionary.class] || ![entry[@"dir"] isKindOfClass:NSString.class]) { continue; }
        NSString *dir = entry[@"dir"];
        BOOL isDir = NO;
        BOOL there = [[NSFileManager defaultManager] fileExistsAtPath:dir isDirectory:&isDir] && isDir;
        [rows addObject:[NSString stringWithFormat:@"recent\t%@\t%@\t%@\t%@", feClean(dir.lastPathComponent), feClean(dir), feAgo([entry[@"at"] longLongValue]), there ? @"1" : @"0"]];
    }
    say([rows componentsJoinedByString:@"\n"]);
}

static void feDeskSet(NSString *mode, NSString *name, NSString *folder, NSString *message) {
    deskRun += 1;
    deskMode = mode;
    deskName = name ?: @"";
    deskFolder = folder ?: @"";
    deskMessage = message ?: @"";
    if (!feSettings) { feLoadSettings(); }
    feDeskSay();
}

static void feDeskReady(void) {
    if (![deskMode isEqualToString:@"starting"]) { return; }
    feDeskSet(@"ready", deskName, deskFolder, @"");
}

static NSString *feFolderProblem(NSString *dir) {
    NSFileManager *fm = NSFileManager.defaultManager;
    BOOL isDir = NO;
    if (![fm fileExistsAtPath:dir isDirectory:&isDir] || !isDir) { return @"That folder is not there anymore."; }
    NSArray<NSString *> *markers = @[@"package.json", @"index.html"];
    NSMutableArray<NSString *> *places = [NSMutableArray arrayWithObject:dir];
    for (NSString *name in [fm contentsOfDirectoryAtPath:dir error:nil]) {
        BOOL sub = NO;
        NSString *path = [dir stringByAppendingPathComponent:name];
        if (![name hasPrefix:@"."] && ![name isEqualToString:@"node_modules"] && [fm fileExistsAtPath:path isDirectory:&sub] && sub) { [places addObject:path]; }
    }
    for (NSString *place in places) {
        for (NSString *marker in markers) {
            if ([fm fileExistsAtPath:[place stringByAppendingPathComponent:marker]]) { return nil; }
        }
    }
    return @"No package.json or index.html here, so this is not a web project. Pick the folder of your app.";
}

static const NSTimeInterval ENGINE_START_LIMIT = 90.0;

static void feWatchEngine(void) {
    NSUInteger run = deskRun;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(ENGINE_START_LIMIT * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        if (run != deskRun || ![deskMode isEqualToString:@"starting"]) { return; }
        feDeskSet(@"failed", deskName, deskFolder, @"The editor did not answer in time. Try again, or pick another folder.");
    });
}

static void feRestartEngine(NSString *folder) {
    if (!runtimeReady || bridgePort <= 0) {
        runtimeStarted = NO;
        runtimeReady = NO;
        startRuntime();
        return;
    }
    if (enginePid > 0) { stopChild(&enginePid, &engineStdin); }
    pageURL = nil;
    engineRoute = @"/";
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) { pageLoaded[slot] = NO; }
    if (!cliPath.length) { cliPath = findFile(searchRoots(), @[@"npx/dist/cli.cjs", @"../../npx/dist/cli.cjs"]); }
    if (!cliPath.length) { feFail(@"the Feega engine (npx/dist/cli.cjs) was not found."); return; }
    if (!feStartEngine(folder)) { return; }
    if (bridge) { [bridge reload]; }
    feWriteDiagnostics(@"engine-restart", folder);
}

static void feOpenFolder(NSString *raw) {
    if (!raw.length) { return; }
    NSString *dir = [raw stringByExpandingTildeInPath];
    if (![dir isAbsolutePath]) { dir = [[NSFileManager.defaultManager currentDirectoryPath] stringByAppendingPathComponent:dir]; }
    dir = [dir stringByStandardizingPath];
    NSString *problem = feFolderProblem(dir);
    if (problem) {
        feDeskSet(@"failed", dir.lastPathComponent, dir, problem);
        feFocusWindow();
        return;
    }
    BOOL running = [deskMode isEqualToString:@"ready"] || [deskMode isEqualToString:@"starting"];
    if (running && currentFolder.length && [currentFolder isEqualToString:dir]) { feFocusWindow(); return; }
    currentFolder = dir;
    if (!feSettings) { feLoadSettings(); }
    feVisitRecent(dir);
    feRememberOpen(dir);
    feFocusWindow();
    feShellSayStatus();
    if (getenv("FEEGA_BENCH")) { return; }
    feRestartEngine(dir);
}

static void feChooseFolderAsync(void) {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseDirectories = YES;
    panel.canChooseFiles = NO;
    panel.allowsMultipleSelection = NO;
    panel.prompt = @"Open";
    [panel beginWithCompletionHandler:^(NSModalResponse response) {
        if (response == NSModalResponseOK && panel.URL.path.length) { feOpenFolder(panel.URL.path); }
    }];
}

static int feRunTool(NSString *command, NSArray<NSString *> *args, NSString **output) {
    int fds[2];
    if (pipe(fds) != 0) { return -1; }
    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, fds[1], STDOUT_FILENO);
    posix_spawn_file_actions_adddup2(&actions, fds[1], STDERR_FILENO);
    posix_spawn_file_actions_addclose(&actions, fds[0]);
    posix_spawn_file_actions_addclose(&actions, fds[1]);
    char **argv = calloc(args.count + 2, sizeof(char *));
    argv[0] = strdup(command.UTF8String);
    for (NSUInteger i = 0; i < args.count; i++) { argv[i + 1] = strdup(args[i].UTF8String); }
    pid_t pid = -1;
    int rc = posix_spawnp(&pid, command.UTF8String, &actions, NULL, argv, environ);
    for (NSUInteger i = 0; i <= args.count; i++) { free(argv[i]); }
    free(argv);
    posix_spawn_file_actions_destroy(&actions);
    close(fds[1]);
    if (rc != 0) { close(fds[0]); return -1; }
    NSMutableData *data = [NSMutableData data];
    char buf[4096];
    ssize_t n;
    while ((n = read(fds[0], buf, sizeof(buf))) > 0) { [data appendBytes:buf length:(NSUInteger)n]; }
    close(fds[0]);
    int status = 0;
    waitpid(pid, &status, 0);
    if (output) { *output = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] ?: @""; }
    return WIFEXITED(status) ? WEXITSTATUS(status) : -1;
}

static void feRunToolAsync(NSString *command, NSArray<NSString *> *args, void (^done)(int status, NSString *output)) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSString *out = @"";
        int status = feRunTool(command, args, &out);
        dispatch_async(dispatch_get_main_queue(), ^{ if (done) { done(status, out); } });
    });
}

static NSString *feWakeFile(void) {
    return [currentFolder stringByAppendingPathComponent:@".feega/signals/wake.json"];
}

static void feShowWakeSettings(void) {
    if (!currentFolder.length) {
        NSAlert *alert = [[NSAlert alloc] init];
        alert.messageText = @"Wake settings";
        alert.informativeText = @"Open a project first.";
        [alert addButtonWithTitle:@"OK"];
        [alert runModal];
        return;
    }
    NSString *path = feWakeFile();
    NSMutableDictionary *settings = [NSMutableDictionary dictionaryWithDictionary:@{@"enabled": @YES, @"dailyBudget": @3, @"tokenCap": @200000, @"autoOpen": @NO, @"data": @NO, @"skipped": @[]}];
    NSString *text = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
    if (text.length) {
        id parsed = [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if ([parsed isKindOfClass:NSDictionary.class]) { [settings addEntriesFromDictionary:parsed]; }
    }
    double now = [[NSDate date] timeIntervalSince1970] * 1000.0;
    double paused = [settings[@"pausedUntil"] isKindOfClass:NSNumber.class] ? [settings[@"pausedUntil"] doubleValue] : 0.0;
    BOOL enabled = [settings[@"enabled"] isKindOfClass:NSNumber.class] ? [settings[@"enabled"] boolValue] : YES;
    NSMutableArray<NSString *> *lines = [NSMutableArray array];
    [lines addObject:[NSString stringWithFormat:@"wakeups: %@", enabled ? @"on" : @"off"]];
    [lines addObject:[NSString stringWithFormat:@"daily budget: %@", settings[@"dailyBudget"] ?: @3]];
    [lines addObject:[NSString stringWithFormat:@"token cap per run: %@", settings[@"tokenCap"] ?: @200000]];
    if (paused > now) { [lines addObject:[NSString stringWithFormat:@"paused until %@", [NSDate dateWithTimeIntervalSince1970:paused / 1000.0]]]; }
    if ([settings[@"autoOpen"] boolValue]) { [lines addObject:@"open Feega automatically when a proposal is ready"]; }
    NSSet *skipped = [settings[@"skipped"] isKindOfClass:NSArray.class] ? [NSSet setWithArray:settings[@"skipped"]] : [NSSet set];
    if (skipped.count) { [lines addObject:[NSString stringWithFormat:@"skipped signals: %@", [[skipped allObjects] componentsJoinedByString:@", "]]]; }
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = @"Wake settings";
    alert.informativeText = [lines componentsJoinedByString:@"\n"];
    if (paused > now) {
        [alert addButtonWithTitle:@"Resume"];
        [alert addButtonWithTitle:@"Close"];
    } else {
        [alert addButtonWithTitle:@"Pause 1 hour"];
        [alert addButtonWithTitle:@"Pause until tomorrow"];
        [alert addButtonWithTitle:@"Close"];
    }
    NSModalResponse response = [alert runModal];
    if (paused > now && response == NSAlertFirstButtonReturn) {
        settings[@"pausedUntil"] = NSNull.null;
    } else if (paused <= now && response == NSAlertFirstButtonReturn) {
        settings[@"pausedUntil"] = @(now + 3600.0 * 1000.0);
    } else if (paused <= now && response == NSAlertSecondButtonReturn) {
        NSCalendar *cal = NSCalendar.currentCalendar;
        NSDate *tomorrow = [cal startOfDayForDate:[NSDate dateWithTimeIntervalSinceNow:86400.0]];
        settings[@"pausedUntil"] = @([tomorrow timeIntervalSince1970] * 1000.0);
    } else {
        return;
    }
    NSData *data = [NSJSONSerialization dataWithJSONObject:settings options:NSJSONWritingPrettyPrinted error:nil];
    if (data) {
        NSMutableData *out = [data mutableCopy];
        [out appendBytes:"\n" length:1];
        feWriteFile(path, out, NO);
    }
}

static void fePollProposals(void) {
    if (!currentFolder.length) { return; }
    NSString *dir = [currentFolder stringByAppendingPathComponent:@".feega/proposals"];
    NSArray<NSString *> *names = [[NSFileManager defaultManager] contentsOfDirectoryAtPath:dir error:nil];
    if (!names.count) { return; }
    NSString *notifiedPath = [currentFolder stringByAppendingPathComponent:@".feega/signals/notified.json"];
    NSMutableArray<NSString *> *notified = [NSMutableArray array];
    NSString *notifiedText = [NSString stringWithContentsOfFile:notifiedPath encoding:NSUTF8StringEncoding error:nil];
    if (notifiedText.length) {
        id parsed = [NSJSONSerialization JSONObjectWithData:[notifiedText dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if ([parsed isKindOfClass:NSArray.class]) {
            for (id entry in (NSArray *)parsed) { if ([entry isKindOfClass:NSString.class]) { [notified addObject:entry]; } }
        }
    }
    BOOL changed = NO;
    BOOL autoOpen = NO;
    NSString *wakeText = [NSString stringWithContentsOfFile:feWakeFile() encoding:NSUTF8StringEncoding error:nil];
    if (wakeText.length) {
        id parsed = [NSJSONSerialization JSONObjectWithData:[wakeText dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if ([parsed isKindOfClass:NSDictionary.class]) { autoOpen = [parsed[@"autoOpen"] boolValue]; }
    }
    NSArray<NSString *> *sorted = [names sortedArrayUsingSelector:@selector(compare:)];
    for (NSString *name in sorted) {
        if (![name.pathExtension isEqualToString:@"json"]) { continue; }
        NSString *path = [dir stringByAppendingPathComponent:name];
        NSString *text = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
        if (!text.length) { continue; }
        id parsed = [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
        if (![parsed isKindOfClass:NSDictionary.class]) { continue; }
        NSDictionary *proposal = parsed;
        if (![proposal[@"state"] isEqual:@"ready"]) { continue; }
        NSString *pid = [proposal[@"id"] isKindOfClass:NSString.class] ? proposal[@"id"] : nil;
        if (!pid.length || [notified containsObject:pid]) { continue; }
        [notified addObject:pid];
        changed = YES;
        if (autoOpen) { feFocusWindow(); continue; }
        NSString *agent = [proposal[@"agent"] isKindOfClass:NSString.class] ? proposal[@"agent"] : @"agent";
        NSString *line = [proposal[@"line"] isKindOfClass:NSString.class] ? proposal[@"line"] : @"proposal ready";
        NSString *link = [NSString stringWithFormat:@"feega-blood://proposal?dir=%@&id=%@", [currentFolder stringByAddingPercentEncodingWithAllowedCharacters:NSCharacterSet.URLQueryAllowedCharacterSet], [pid stringByAddingPercentEncodingWithAllowedCharacters:NSCharacterSet.URLQueryAllowedCharacterSet]];
        feNotify([NSString stringWithFormat:@"%@: %@", agent, line], [NSString stringWithFormat:@"proposal-%@", pid], @{@"link": link});
    }
    if (changed) {
        NSData *data = [NSJSONSerialization dataWithJSONObject:notified options:0 error:nil];
        if (data) { feWriteFile(notifiedPath, data, NO); }
    }
}

@implementation FeegaShell

- (void)userNotificationCenter:(NSUserNotificationCenter *)center didActivateNotification:(NSUserNotification *)notification {
    feFocusWindow();
    id link = notification.userInfo[@"link"];
    if ([link isKindOfClass:NSString.class]) {
        [self handleLink:link];
    }
}

- (BOOL)userNotificationCenter:(NSUserNotificationCenter *)center shouldPresentNotification:(NSUserNotification *)notification {
    return YES;
}

static void feHandleOpenLink(NSString *repo) {
    for (NSString *dir in feRecentDirs()) {
        if ([[feRepoOfDir(dir) lowercaseString] isEqualToString:repo.lowercaseString]) { feOpenFolder(dir); return; }
    }
    NSAlert *alert = [[NSAlert alloc] init];
    alert.messageText = [NSString stringWithFormat:@"%@ is not on this computer", repo];
    alert.informativeText = @"Clone it to open it here.";
    [alert addButtonWithTitle:@"Clone"];
    [alert addButtonWithTitle:@"Cancel"];
    if ([alert runModal] != NSAlertFirstButtonReturn) { return; }
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseDirectories = YES;
    panel.canChooseFiles = NO;
    panel.canCreateDirectories = YES;
    panel.prompt = @"Clone Here";
    [panel beginWithCompletionHandler:^(NSModalResponse response) {
        if (response != NSModalResponseOK || !panel.URL.path.length) { return; }
        NSString *target = [panel.URL.path stringByAppendingPathComponent:[repo lastPathComponent]];
        feRunToolAsync(@"/usr/bin/git", @[@"clone", [NSString stringWithFormat:@"https://github.com/%@.git", repo], target], ^(int status, NSString *output) {
            if (status != 0) {
                NSAlert *error = [[NSAlert alloc] init];
                error.messageText = @"Clone failed";
                error.informativeText = output.length ? output : @"git could not clone it";
                [error addButtonWithTitle:@"OK"];
                [error runModal];
                return;
            }
            feOpenFolder(target);
        });
    }];
}

void feegaHandleLink(NSString *raw) {
    if (!raw.length) { return; }
    if ([feShell respondsToSelector:@selector(handleLink:)]) {
        [feShell performSelector:@selector(handleLink:) withObject:raw];
    }
}

void feegaHandleLinkExternal(NSString *raw) {
    if (!feShell) { return; }
    [feShell handleLink:raw];
}

- (void)handleLink:(NSString *)raw {
    NSURLComponents *components = [NSURLComponents componentsWithString:raw];
    if (!components || ![components.scheme.lowercaseString isEqualToString:FE_SCHEME]) { return; }
    NSString *host = components.host.lowercaseString;
    NSMutableDictionary<NSString *, NSString *> *query = [NSMutableDictionary dictionary];
    for (NSURLQueryItem *item in components.queryItems) {
        if (item.name.length) { query[item.name] = item.value ?: @""; }
    }
    if ([host isEqualToString:@"open"]) {
        NSString *repo = query[@"repo"] ?: @"";
        NSArray<NSString *> *parts = [repo componentsSeparatedByString:@"/"];
        BOOL valid = parts.count == 2;
        for (NSString *part in parts) {
            if (!part.length || [part isEqualToString:@"."] || [part isEqualToString:@".."]) { valid = NO; }
            if (valid) {
                NSCharacterSet *bad = [[NSCharacterSet characterSetWithCharactersInString:@"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-"] invertedSet];
                if ([part rangeOfCharacterFromSet:bad].location != NSNotFound) { valid = NO; }
            }
        }
        if (valid) { feHandleOpenLink(repo); }
        return;
    }
    if ([host isEqualToString:@"proposal"]) {
        NSString *dir = query[@"dir"] ?: @"";
        NSString *pid = query[@"id"] ?: @"";
        NSCharacterSet *bad = [[NSCharacterSet characterSetWithCharactersInString:@"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-"] invertedSet];
        if ([dir isAbsolutePath] && pid.length && [pid rangeOfCharacterFromSet:bad].location == NSNotFound) {
            feOpenFolder(dir);
            feFocusWindow();
        }
        return;
    }
    if ([host isEqualToString:@"signin"]) {
        if (fePendingSignInState.length && [query[@"state"] isEqualToString:fePendingSignInState]) {
            NSDictionary *account = @{
                @"access_token": query[@"access_token"] ?: @"",
                @"refresh_token": query[@"refresh_token"] ?: @"",
                @"expires_at": @([query[@"expires_at"] doubleValue]),
                @"user": @{@"id": query[@"sub"] ?: @"", @"email": query[@"email"] ?: @""}
            };
            NSData *data = [NSJSONSerialization dataWithJSONObject:account options:0 error:nil];
            feSaveAccount(data);
            fePendingSignInState = nil;
            feFocusWindow();
            say([NSString stringWithFormat:@"shell\nsignin\tsigned-in\t%@", query[@"email"] ?: @""]);
        }
        return;
    }
}

- (void)actAbout:(id)sender {
    NSDictionary *info = [NSBundle mainBundle].infoDictionary;
    NSString *version = info[@"CFBundleShortVersionString"] ?: @"0.0.1";
    NSMutableDictionary *options = [@{NSAboutPanelOptionApplicationName: @"Feega", NSAboutPanelOptionApplicationVersion: version, NSAboutPanelOptionVersion: version} mutableCopy];
    options[NSAboutPanelOptionCredits] = [[NSAttributedString alloc] initWithString:@"Copyright 2026 Feega\nhttps://feega.app"];
    [NSApp orderFrontStandardAboutPanelWithOptions:options];
}

- (void)actSettings:(id)sender {
    say(@"start\nopen-editor-menu");
}

- (void)actWake:(id)sender {
    feShowWakeSettings();
}

- (void)actCheckUpdates:(id)sender {
    extern void feegaUpdateCheckManual(void);
    feegaUpdateCheckManual();
}

- (void)actCloud:(NSMenuItem *)sender {
    feSetPref(@"cloud", @(sender.state != NSControlStateValueOn));
    [self installMenu];
}

- (void)actOpenFolder:(id)sender {
    feChooseFolderAsync();
}

- (void)actOpenRecent:(NSMenuItem *)sender {
    if ([sender.representedObject isKindOfClass:NSString.class]) { feOpenRecentDir(sender.representedObject); }
}

- (void)actClearRecents:(id)sender {
    if (!feSettings) { feLoadSettings(); }
    feSettings[@"recents"] = [NSMutableArray array];
    feSaveSettings();
    [self installMenu];
}

- (void)actNewWindow:(id)sender {
    NSString *folder = currentFolder;
    NSBundle *bundle = [NSBundle mainBundle];
    if ([bundle.bundlePath hasSuffix:@".app"]) {
        NSWorkspaceOpenConfiguration *config = [NSWorkspaceOpenConfiguration configuration];
        config.createsNewApplicationInstance = YES;
        config.arguments = folder.length ? @[@"--", folder] : @[];
        config.environment = NSProcessInfo.processInfo.environment;
        [[NSWorkspace sharedWorkspace] openApplicationAtURL:bundle.bundleURL configuration:config completionHandler:nil];
        return;
    }
    uint32_t size = 4096;
    char path[4096];
    if (_NSGetExecutablePath(path, &size) != 0) { return; }
    NSString *exe = [[NSString stringWithUTF8String:path] stringByResolvingSymlinksInPath];
    NSArray<NSString *> *args = folder.length ? @[folder] : @[];
    char **argv = calloc(args.count + 2, sizeof(char *));
    argv[0] = strdup(exe.UTF8String);
    for (NSUInteger i = 0; i < args.count; i++) { argv[i + 1] = strdup(args[i].UTF8String); }
    pid_t pid = -1;
    posix_spawn(&pid, exe.UTF8String, NULL, NULL, argv, environ);
    for (NSUInteger i = 0; i <= args.count; i++) { free(argv[i]); }
    free(argv);
}

- (void)actCloseWindow:(id)sender {
    [NSApp.mainWindow performClose:nil];
}

- (void)actToggleTrace:(id)sender {
    if (shellTracingOn) { feTraceStop(); }
    else { feTraceStart(); }
}

- (void)handleOpenDocs:(NSAppleEventDescriptor *)event withReplyEvent:(NSAppleEventDescriptor *)reply {
    NSAppleEventDescriptor *list = [event paramDescriptorForKeyword:keyDirectObject];
    for (NSInteger i = 1; i <= list.numberOfItems; i++) {
        NSAppleEventDescriptor *item = [list descriptorAtIndex:i];
        NSURL *url = item.fileURLValue;
        if (!url) {
            NSString *raw = [[item coerceToDescriptorType:typeFileURL] stringValue];
            if (raw.length) { url = [NSURL URLWithString:raw]; }
        }
        if (!url) {
            NSString *raw = item.stringValue;
            if (raw.length) { url = [NSURL fileURLWithPath:raw]; }
        }
        if (!url || !url.isFileURL) { continue; }
        BOOL isDir = NO;
        if ([[NSFileManager defaultManager] fileExistsAtPath:url.path isDirectory:&isDir] && isDir) {
            feOpenFolder(url.path);
            break;
        }
    }
}

- (void)handleGetURL:(NSAppleEventDescriptor *)event withReplyEvent:(NSAppleEventDescriptor *)reply {
    NSString *raw = [[event paramDescriptorForKeyword:keyDirectObject] stringValue];
    if (raw.length) { [self handleLink:raw]; }
}

- (void)tick:(NSTimer *)timer {
    extern void feShellTick(void);
    feShellTick();
}

- (void)installMenu {
    NSMenu *main = [[NSMenu alloc] initWithTitle:@"Main"];
    NSMenuItem *appItem = [[NSMenuItem alloc] init];
    NSMenu *appMenu = [[NSMenu alloc] initWithTitle:@"Feega"];
    NSMenuItem *about = [[NSMenuItem alloc] initWithTitle:@"About Feega" action:@selector(actAbout:) keyEquivalent:@""];
    about.target = self;
    [appMenu addItem:about];
    NSMenuItem *updates = [[NSMenuItem alloc] initWithTitle:@"Check for Updates…" action:@selector(actCheckUpdates:) keyEquivalent:@""];
    updates.target = self;
    [appMenu addItem:updates];
    [appMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *settings = [[NSMenuItem alloc] initWithTitle:@"Settings…" action:@selector(actSettings:) keyEquivalent:@","];
    settings.target = self;
    [appMenu addItem:settings];
    NSMenuItem *wake = [[NSMenuItem alloc] initWithTitle:@"Wake settings…" action:@selector(actWake:) keyEquivalent:@""];
    wake.target = self;
    [appMenu addItem:wake];
    NSMenuItem *cloud = [[NSMenuItem alloc] initWithTitle:@"Feega Cloud (beta)" action:@selector(actCloud:) keyEquivalent:@""];
    cloud.target = self;
    cloud.state = fePrefBool(@"cloud") ? NSControlStateValueOn : NSControlStateValueOff;
    [appMenu addItem:cloud];
    [appMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *hide = [[NSMenuItem alloc] initWithTitle:@"Hide Feega" action:@selector(hide:) keyEquivalent:@"h"];
    hide.target = NSApp;
    [appMenu addItem:hide];
    NSMenuItem *hideOthers = [[NSMenuItem alloc] initWithTitle:@"Hide Others" action:@selector(hideOtherApplications:) keyEquivalent:@"h"];
    hideOthers.target = NSApp;
    hideOthers.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagOption;
    [appMenu addItem:hideOthers];
    NSMenuItem *unhide = [[NSMenuItem alloc] initWithTitle:@"Show All" action:@selector(unhideAllApplications:) keyEquivalent:@""];
    unhide.target = NSApp;
    [appMenu addItem:unhide];
    [appMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *quit = [[NSMenuItem alloc] initWithTitle:@"Quit Feega" action:@selector(terminate:) keyEquivalent:@"q"];
    quit.target = NSApp;
    [appMenu addItem:quit];
    appItem.submenu = appMenu;
    [main addItem:appItem];

    NSMenuItem *fileItem = [[NSMenuItem alloc] init];
    NSMenu *fileMenu = [[NSMenu alloc] initWithTitle:@"File"];
    NSMenuItem *newWindow = [[NSMenuItem alloc] initWithTitle:@"New Window" action:@selector(actNewWindow:) keyEquivalent:@"n"];
    newWindow.target = self;
    [fileMenu addItem:newWindow];
    NSMenuItem *open = [[NSMenuItem alloc] initWithTitle:@"Open Folder…" action:@selector(actOpenFolder:) keyEquivalent:@"o"];
    open.target = self;
    [fileMenu addItem:open];
    NSMenuItem *recentItem = [[NSMenuItem alloc] initWithTitle:@"Open Recent" action:nil keyEquivalent:@""];
    NSMenu *recentMenu = [[NSMenu alloc] initWithTitle:@"Open Recent"];
    for (NSString *dir in feRecentDirs()) {
        NSString *title = dir.lastPathComponent.length ? dir.lastPathComponent : dir;
        NSMenuItem *row = [[NSMenuItem alloc] initWithTitle:title action:@selector(actOpenRecent:) keyEquivalent:@""];
        row.target = self;
        row.representedObject = dir;
        row.toolTip = dir;
        if (currentFolder.length && [currentFolder isEqualToString:dir]) { row.state = NSControlStateValueOn; }
        [recentMenu addItem:row];
    }
    if (recentMenu.numberOfItems > 0) { [recentMenu addItem:NSMenuItem.separatorItem]; }
    NSMenuItem *clear = [[NSMenuItem alloc] initWithTitle:@"Clear Menu" action:@selector(actClearRecents:) keyEquivalent:@""];
    clear.target = self;
    clear.enabled = feRecentDirs().count > 0;
    [recentMenu addItem:clear];
    recentItem.submenu = recentMenu;
    [fileMenu addItem:recentItem];
    [fileMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *close = [[NSMenuItem alloc] initWithTitle:@"Close Window" action:@selector(actCloseWindow:) keyEquivalent:@"w"];
    close.target = self;
    [fileMenu addItem:close];
    fileItem.submenu = fileMenu;
    [main addItem:fileItem];

    NSMenuItem *editItem = [[NSMenuItem alloc] init];
    NSMenu *editMenu = [[NSMenu alloc] initWithTitle:@"Edit"];
    NSArray<NSArray<NSString *> *> *editRows = @[
        @[@"Cut", @"cut:", @"x"], @[@"Copy", @"copy:", @"c"], @[@"Paste", @"paste:", @"v"], @[@"Delete", @"delete:", @""], @[@"Select All", @"selectAll:", @"a"]
    ];
    for (NSUInteger i = 0; i < editRows.count; i++) {
        if (i == 3) { [editMenu addItem:NSMenuItem.separatorItem]; }
        NSMenuItem *row = [[NSMenuItem alloc] initWithTitle:editRows[i][0] action:NSSelectorFromString(editRows[i][1]) keyEquivalent:editRows[i][2]];
        [editMenu addItem:row];
    }
    editItem.submenu = editMenu;
    [main addItem:editItem];

    NSMenuItem *winItem = [[NSMenuItem alloc] init];
    NSMenu *winMenu = [[NSMenu alloc] initWithTitle:@"Window"];
    NSMenuItem *min = [[NSMenuItem alloc] initWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [winMenu addItem:min];
    NSMenuItem *zoom = [[NSMenuItem alloc] initWithTitle:@"Zoom" action:@selector(performZoom:) keyEquivalent:@""];
    [winMenu addItem:zoom];
    [winMenu addItem:NSMenuItem.separatorItem];
    NSMenuItem *front = [[NSMenuItem alloc] initWithTitle:@"Bring All to Front" action:@selector(arrangeInFront:) keyEquivalent:@""];
    front.target = NSApp;
    [winMenu addItem:front];
    winItem.submenu = winMenu;
    [main addItem:winItem];
    [NSApp setWindowsMenu:winMenu];

    NSMenuItem *diagItem = [[NSMenuItem alloc] init];
    NSMenu *diagMenu = [[NSMenu alloc] initWithTitle:@"Diagnostics"];
    NSMenuItem *trace = [[NSMenuItem alloc] initWithTitle:@"Toggle trace" action:@selector(actToggleTrace:) keyEquivalent:@"t"];
    trace.target = self;
    trace.keyEquivalentModifierMask = NSEventModifierFlagCommand | NSEventModifierFlagOption | NSEventModifierFlagShift;
    [diagMenu addItem:trace];
    diagItem.submenu = diagMenu;
    diagItem.hidden = YES;
    [main addItem:diagItem];

    [NSApp setMainMenu:main];
}

@end

static void feSaveWindowState(BOOL force);

static void feLayoutContent(NSWindow *window) {
    BOOL full = (window.styleMask & NSWindowStyleMaskFullScreen) != 0;
    NSSize size = feContent.superview.bounds.size;
    feContent.frame = NSMakeRect(0.0, 0.0, size.width, size.height - (full ? 0.0 : FE_TOP_STRIP));
}

static void feInsetContent(NSWindow *window) {
    NSView *content = window.contentView;
    NSView *frame = [[NSView alloc] initWithFrame:content.frame];
    frame.wantsLayer = YES;
    frame.layer.backgroundColor = [NSColor colorWithSRGBRed:8.0 / 255.0 green:8.0 / 255.0 blue:8.0 / 255.0 alpha:1.0].CGColor;
    window.contentView = frame;
    content.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    [frame addSubview:content];
    [window makeFirstResponder:content];
    feContent = content;
    feLayoutContent(window);
    for (NSNotificationName name in @[NSWindowDidEnterFullScreenNotification, NSWindowDidExitFullScreenNotification]) {
        [[NSNotificationCenter defaultCenter] addObserverForName:name object:window queue:nil usingBlock:^(NSNotification *note) {
            feLayoutContent(window);
        }];
    }
}

static void feApplyWindowState(void) {
    if (feWindowApplied) { return; }
    NSView *host = root();
    NSWindow *window = host.window;
    if (!window) { return; }
    feWindowApplied = YES;
    feInsetContent(window);
    [window setMinSize:NSMakeSize(900.0, 600.0)];
    NSDictionary *saved = feSettings[@"window"];
    if ([saved isKindOfClass:NSDictionary.class] && [saved[@"w"] doubleValue] > 200.0 && [saved[@"h"] doubleValue] > 200.0) {
        NSRect frame = NSMakeRect([saved[@"x"] doubleValue], [saved[@"y"] doubleValue], [saved[@"w"] doubleValue], [saved[@"h"] doubleValue]);
        BOOL onScreen = NO;
        for (NSScreen *screen in NSScreen.screens) {
            if (NSIntersectsRect(frame, screen.visibleFrame)) { onScreen = YES; break; }
        }
        if (onScreen) { [window setFrame:frame display:YES]; }
        if ([saved[@"fullscreen"] boolValue]) {
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.3 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
                if (!(window.styleMask & NSWindowStyleMaskFullScreen)) { [window toggleFullScreen:nil]; }
            });
        }
    } else {
        [window center];
    }
    feWindowSavedFrame = nil;
    feWindowSavedFull = (window.styleMask & NSWindowStyleMaskFullScreen) != 0;
    feWindowSavedAt = 0;
    feSaveWindowState(YES);
    feWriteDiagnostics(@"window-state", NSStringFromRect(window.frame));
}

static void feSaveWindowState(BOOL force) {
    NSView *host = root();
    NSWindow *window = host.window;
    if (!window || !feSettings) { return; }
    BOOL full = (window.styleMask & NSWindowStyleMaskFullScreen) != 0;
    NSString *frame = NSStringFromRect(window.frame);
    if (!force && [frame isEqualToString:feWindowSavedFrame] && full == feWindowSavedFull) { return; }
    NSTimeInterval now = [NSDate timeIntervalSinceReferenceDate];
    if (!force && now - feWindowSavedAt < 0.45) { return; }
    NSDictionary *previous = [feSettings[@"window"] isKindOfClass:NSDictionary.class] ? feSettings[@"window"] : nil;
    NSMutableDictionary *stored = previous ? [previous mutableCopy] : [NSMutableDictionary dictionary];
    if (!full) {
        NSRect r = window.frame;
        stored[@"x"] = @(r.origin.x);
        stored[@"y"] = @(r.origin.y);
        stored[@"w"] = @(r.size.width);
        stored[@"h"] = @(r.size.height);
    }
    stored[@"fullscreen"] = @(full);
    feSettings[@"window"] = stored;
    feSaveSettings();
    feWindowSavedFrame = frame;
    feWindowSavedFull = full;
    feWindowSavedAt = now;
}

static NSMutableArray<NSString *> *fePendingLinks;
static NSTimeInterval feNextUpdateCheck;
static NSTimeInterval feNextProposalCheck;
static BOOL feUpdateApplying;

static void feProcessPendingLinks(void) {
    if (!fePendingLinks.count || !root()) { return; }
    while (fePendingLinks.count) {
        NSString *link = fePendingLinks.firstObject;
        [fePendingLinks removeObjectAtIndex:0];
        if (feShell) { [feShell handleLink:link]; }
    }
}

void feShellTick(void) {
    feEnsureMenu();
    feApplyWindowState();
    feProcessPendingLinks();
    NSTimeInterval now = CACurrentMediaTime();
    if (!feNextProposalCheck) { feNextProposalCheck = now + FE_PROPOSAL_EVERY; }
    if (now >= feNextProposalCheck) {
        feNextProposalCheck = now + FE_PROPOSAL_EVERY;
        fePollProposals();
    }
    if (!feNextUpdateCheck) { feNextUpdateCheck = now + FE_UPDATE_FIRST; }
    if (now >= feNextUpdateCheck) {
        feNextUpdateCheck = now + FE_UPDATE_EVERY;
        extern void feegaUpdateCheckBackground(void);
        feegaUpdateCheckBackground();
    }
    feSaveWindowState(NO);
}

static NSDictionary *shellEnv(void) {
    NSMutableDictionary<NSString *, NSString *> *env = [NSMutableDictionary dictionary];
    env[@"FEEGA_STOP_ON_STDIN_END"] = @"1";
    env[@"FEEGA_TELEMETRY"] = @"0";
    env[@"DO_NOT_TRACK"] = @"1";
    env[@"FEEGA_ENGINE"] = [NSString stringWithFormat:@"http://127.0.0.1:%d", enginePort];
    env[@"FORCE_COLOR"] = @"0";
    env[@"FEEGA_AWAKE_HOST"] = @"1";
    env[@"FEEGA_HEALTH_HOST"] = @"1";
    env[@"FEEGA_SURFACE"] = @"desktop";
    env[@"XDG_CACHE_HOME"] = [feUserData() stringByAppendingPathComponent:@"editor-data"];
    env[@"FEEGA_SETTINGS_FILE"] = feEditorSettingsPath();
    NSDictionary *editor = feEditorSettingsRead();
    id relay = editor[@"feegaInspect.relayUrl"];
    if ([relay isKindOfClass:NSString.class] && [(NSString *)relay length]) { env[@"FEEGA_RELAY_URL"] = relay; }
    if (fePrefBool(@"cloud")) { env[@"FEEGA_CLOUD"] = @"1"; }
    return env;
}

static void shellPageLoaded(int slot) {
    (void)slot;
}

static void shellRuntimeReady(void) {
    if (currentFolder.length) {
        feVisitRecent(currentFolder);
        feRememberOpen(currentFolder);
    }
    feShellSayStatus();
    feDeskSay();
    feShellTick();
    feEnsureMenu();
    feWriteDiagnostics(@"runtime-ready", currentFolder ?: @"");
    fePollProposals();
}

static void feForgetRecent(NSString *dir) {
    if (!feSettings) { feLoadSettings(); }
    NSMutableArray *next = [NSMutableArray array];
    for (id entry in (NSArray *)feSettings[@"recents"]) {
        if ([entry isKindOfClass:NSDictionary.class] && [entry[@"dir"] isKindOfClass:NSString.class] && ![entry[@"dir"] isEqualToString:dir]) { [next addObject:entry]; }
    }
    feSettings[@"recents"] = next;
    feSaveSettings();
    if (feShell) { [feShell installMenu]; }
    feDeskSay();
}

static void feDeskAct(NSDictionary *ask) {
    NSString *act = [ask[@"act"] isKindOfClass:NSString.class] ? ask[@"act"] : @"";
    NSString *arg = [ask[@"arg"] isKindOfClass:NSString.class] ? ask[@"arg"] : @"";
    if ([act isEqualToString:@"pick"]) { feChooseFolderAsync(); }
    else if ([act isEqualToString:@"open"]) { feOpenFolder(arg); }
    else if ([act isEqualToString:@"forget"]) { feForgetRecent(arg); }
    else if ([act isEqualToString:@"retry"]) { [engineExits removeAllObjects]; if (deskFolder.length) { feOpenFolder(deskFolder); } }
    else if ([act isEqualToString:@"quit"]) { [NSApp terminate:nil]; }
    else { say([NSString stringWithFormat:@"welcome\nmsg\t%@ is not connected in this build", feClean(act)]); }
}

static NSArray<NSString *> *feDroppedFolders(NSPasteboard *board) {
    NSMutableArray<NSString *> *dirs = [NSMutableArray array];
    NSArray *urls = [board readObjectsForClasses:@[NSURL.class] options:@{NSPasteboardURLReadingFileURLsOnlyKey: @YES}];
    for (NSURL *url in urls) {
        BOOL isDir = NO;
        if ([[NSFileManager defaultManager] fileExistsAtPath:url.path isDirectory:&isDir] && isDir) { [dirs addObject:url.path]; }
    }
    return dirs;
}

@interface FeegaDrop : NSView
@end
@implementation FeegaDrop
- (NSView *)hitTest:(NSPoint)point { return nil; }
- (NSDragOperation)draggingEntered:(id<NSDraggingInfo>)info {
    return feDroppedFolders(info.draggingPasteboard).count > 0 ? NSDragOperationCopy : NSDragOperationNone;
}
- (BOOL)performDragOperation:(id<NSDraggingInfo>)info {
    NSArray<NSString *> *dirs = feDroppedFolders(info.draggingPasteboard);
    if (dirs.count == 0) { return NO; }
    feOpenFolder(dirs.firstObject);
    return YES;
}
@end

static FeegaDrop *dropView;

static void feInstallDrop(NSView *host) {
    if (!host) { return; }
    if (!dropView) {
        dropView = [[FeegaDrop alloc] initWithFrame:host.bounds];
        dropView.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
        [dropView registerForDraggedTypes:@[NSPasteboardTypeFileURL]];
    }
    if (dropView.superview != host) { [host addSubview:dropView]; }
    else if (host.subviews.lastObject != dropView) { [host addSubview:dropView positioned:NSWindowAbove relativeTo:nil]; }
    dropView.frame = host.bounds;
}

static void shellHandleCommand(NSString *what) {
    NSString *body = [what hasPrefix:@"shell\t"] ? [what substringFromIndex:6] : what;
    NSArray<NSString *> *parts = [body componentsSeparatedByString:@"\t"];
    NSString *verb = parts.count ? parts[0] : @"";
    if ([verb isEqualToString:@"open-folder"]) {
        if (parts.count > 1 && parts[1].length) { feOpenFolder(parts[1]); }
        else { feChooseFolderAsync(); }
    } else if ([verb isEqualToString:@"check-updates"]) {
        extern void feegaUpdateCheckManual(void);
        feegaUpdateCheckManual();
    } else if ([verb isEqualToString:@"install-update"]) {
        extern void feegaUpdateInstall(void);
        feegaUpdateInstall();
    } else if ([verb isEqualToString:@"notify"] && parts.count > 1) {
        feNotify(parts[1], nil, nil);
        say(@"shell\nnotice\tNotification sent.");
    } else if ([verb isEqualToString:@"badge"] && parts.count > 1) {
        feSetBadge([parts[1] integerValue]);
    } else if ([verb isEqualToString:@"forget-recent"] && parts.count > 1) {
        feForgetRecent(parts[1]);
    } else if ([verb isEqualToString:@"new-window"]) {
        if (feShell) { [feShell performSelector:@selector(actNewWindow:) withObject:nil]; }
    } else if ([verb isEqualToString:@"wake-settings"]) {
        feShowWakeSettings();
    } else if ([verb isEqualToString:@"reveal-folder"]) {
        if (currentFolder.length) {
            [[NSWorkspace sharedWorkspace] activateFileViewerSelectingURLs:@[[NSURL fileURLWithPath:currentFolder]]];
        } else {
            say(@"shell\nnotice\tOpen a folder first.");
        }
    } else if ([verb isEqualToString:@"signin"]) {
        fePendingSignInState = [@"desktop." stringByAppendingString:NSUUID.UUID.UUIDString.lowercaseString];
        say(@"shell\nsignin\twaiting\t");
        NSString *state = [fePendingSignInState stringByAddingPercentEncodingWithAllowedCharacters:NSCharacterSet.URLQueryAllowedCharacterSet];
        NSString *url = [NSString stringWithFormat:@"https://oh.feega.app/cli/callback?cli_port=0&cli_state=%@", state];
        if (feUrlAllowed(url)) { [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:url]]; }
    } else if ([verb isEqualToString:@"signout"]) {
        [[NSFileManager defaultManager] removeItemAtPath:feSessionPath() error:nil];
        feKeychainDelete(feBundleId(), @"account-session");
        fePendingSignInState = nil;
        say(@"shell\nsignin\tsigned-out\t");
    } else if ([verb isEqualToString:@"secret-store"] && parts.count > 2) {
        NSString *account = parts[1];
        NSData *data = feHexData(parts[2]);
        BOOL ok = account.length && data && feKeychainSet(feBundleId(), account, data);
        say([NSString stringWithFormat:@"shell\nsecret\t%@\t%@\t", account, ok ? @"stored" : @"failed"]);
    } else if ([verb isEqualToString:@"secret-read"] && parts.count > 1) {
        NSString *account = parts[1];
        NSData *data = account.length ? feKeychainGet(feBundleId(), account) : nil;
        if (data) { say([NSString stringWithFormat:@"shell\nsecret\t%@\tstored\t%@", account, feHexEncode(data)]); }
        else { say([NSString stringWithFormat:@"shell\nsecret\t%@\tmissing\t", account]); }
    } else if ([verb isEqualToString:@"secret-delete"] && parts.count > 1) {
        NSString *account = parts[1];
        BOOL ok = account.length && feKeychainDelete(feBundleId(), account);
        say([NSString stringWithFormat:@"shell\nsecret\t%@\t%@\t", account, ok ? @"deleted" : @"missing"]);
    } else if ([verb isEqualToString:@"status"]) {
        feShellSayStatus();
        NSMutableDictionary *report = [NSMutableDictionary dictionary];
        report[@"folder"] = currentFolder ?: @"";
        report[@"engine"] = (enginePid > 0 && pageURL.length) ? @"connected" : @"closed";
        report[@"recents"] = feRecentDirs();
        report[@"secret"] = feKeychainGet(feBundleId(), @"account-session") ? @"stored" : @"none";
        feWriteDiagnostics(@"status", [[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:report options:0 error:nil] encoding:NSUTF8StringEncoding]);
    } else if ([verb isEqualToString:@"trace"]) {
        if (shellTracingOn) { feTraceStop(); } else { feTraceStart(); }
    } else if ([verb isEqualToString:@"pending-signin"] && parts.count > 1) {
        fePendingSignInState = parts[1];
        say(@"shell\nsignin\twaiting\t");
    } else if ([verb isEqualToString:@"open-url"] && parts.count > 1) {
        if (feUrlAllowed(parts[1])) { [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:parts[1]]]; }
    }
}

static BOOL feBridgeAct(NSDictionary *body) {
    NSString *url = body[@"open"];
    NSString *copy = body[@"copy"];
    NSString *desk = body[@"desk"];
    if ([url isKindOfClass:NSString.class]) {
        if (feUrlAllowed(url)) { [[NSWorkspace sharedWorkspace] openURL:[NSURL URLWithString:url]]; }
        return YES;
    }
    if ([copy isKindOfClass:NSString.class]) {
        [NSPasteboard.generalPasteboard clearContents];
        [NSPasteboard.generalPasteboard setString:copy forType:NSPasteboardTypeString];
        return YES;
    }
    if (![desk isKindOfClass:NSString.class]) { return NO; }
    if ([@[@"reveal-folder", @"check-updates", @"install-update"] containsObject:desk]) { shellHandleCommand([@"shell\t" stringByAppendingString:desk]); }
    return YES;
}

typedef NS_ENUM(NSInteger, FeUpdateMode) {
    FeUpdateManual = 0,
    FeUpdateBackground = 1,
    FeUpdateDetect = 2,
    FeUpdateInstall = 3
};

typedef NS_ENUM(NSInteger, FeUpdateState) {
    FeUpdateIdle = 0,
    FeUpdateChecking = 1,
    FeUpdateDownloading = 2,
    FeUpdateAvailable = 3,
    FeUpdateReady = 4,
    FeUpdateUpToDate = 5,
    FeUpdateFailed = 6
};

static FeUpdateState feUpState = FeUpdateIdle;
static NSString *feUpVersion = @"";
static NSString *feUpMessage = @"";
static NSString *feUpBundle;
static BOOL feUpBusy;
static BOOL feUpWired;

static NSString *feUpdateStateName(FeUpdateState state) {
    switch (state) {
        case FeUpdateChecking: return @"checking";
        case FeUpdateDownloading: return @"downloading";
        case FeUpdateAvailable: return @"available";
        case FeUpdateReady: return @"ready";
        case FeUpdateUpToDate: return @"up-to-date";
        case FeUpdateFailed: return @"failed";
        default: return @"idle";
    }
}

static void feUpdatePublish(NSString *kind) {
    if (feShell) { [feShell installMenu]; }
    feWriteDiagnostics(@"update", [NSString stringWithFormat:@"%@ %@ %@", feUpdateStateName(feUpState), feUpVersion ?: @"", feUpMessage ?: @""]);
    say([NSString stringWithFormat:@"shell\nupdate\t%@\t%@\t%@\t%@", feUpdateStateName(feUpState), feUpVersion ?: @"", feUpMessage ?: @"", kind ?: @""]);
    say([NSString stringWithFormat:@"rail\ndesk\t%d", feUpBundle.length > 0]);
}

static void feUpdateSet(FeUpdateState state, NSString *version, NSString *message, BOOL notify) {
    feUpState = state;
    feUpVersion = version ?: @"";
    feUpMessage = message ?: @"";
    feUpdatePublish(@"state");
    if (!notify) { return; }
    if (state == FeUpdateAvailable) { feNotify([NSString stringWithFormat:@"Feega %@ is available", feUpVersion], @"feega-update", nil); }
    else if (state == FeUpdateReady) { feNotify([NSString stringWithFormat:@"Feega %@ is ready — restart to update", feUpVersion], @"feega-update", nil); }
    else if (state == FeUpdateUpToDate) { feNotify(feUpMessage.length ? feUpMessage : @"Feega is up to date", @"feega-update", nil); }
    else if (state == FeUpdateFailed) { feNotify(feUpMessage.length ? feUpMessage : @"Update failed", @"feega-update", nil); }
}

static BOOL feParseVersion(NSString *raw, long core[3], NSString **pre) {
    NSString *trim = [raw stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
    NSRegularExpression *rx = [NSRegularExpression regularExpressionWithPattern:@"^v?(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.-]+))?(?:\\+[0-9A-Za-z.-]+)?$" options:0 error:nil];
    NSTextCheckingResult *m = [rx firstMatchInString:trim options:0 range:NSMakeRange(0, trim.length)];
    if (!m) { return NO; }
    core[0] = [[trim substringWithRange:[m rangeAtIndex:1]] longLongValue];
    core[1] = [[trim substringWithRange:[m rangeAtIndex:2]] longLongValue];
    core[2] = [[trim substringWithRange:[m rangeAtIndex:3]] longLongValue];
    NSRange preRange = [m rangeAtIndex:4];
    *pre = preRange.location == NSNotFound ? nil : [trim substringWithRange:preRange];
    return YES;
}

static BOOL feIsNewer(NSString *current, NSString *candidate) {
    long have[3], next[3];
    NSString *havePre = nil, *nextPre = nil;
    if (!feParseVersion(current, have, &havePre) || !feParseVersion(candidate, next, &nextPre)) { return NO; }
    for (int i = 0; i < 3; i++) {
        if (have[i] != next[i]) { return next[i] > have[i]; }
    }
    if ([havePre isEqual:nextPre]) { return NO; }
    if (!havePre) { return NO; }
    if (!nextPre) { return YES; }
    return [havePre compare:nextPre] == NSOrderedAscending;
}

static NSString *feSystemVersion(void) {
    NSOperatingSystemVersion v = NSProcessInfo.processInfo.operatingSystemVersion;
    return [NSString stringWithFormat:@"%ld.%ld.%ld", (long)v.majorVersion, (long)v.minorVersion, (long)v.patchVersion];
}

static BOOL feSystemAtLeast(NSString *minimum) {
    NSArray<NSString *> *have = [feSystemVersion() componentsSeparatedByString:@"."];
    NSArray<NSString *> *need = [minimum componentsSeparatedByString:@"."];
    NSUInteger count = MAX(have.count, need.count);
    for (NSUInteger i = 0; i < count; i++) {
        long a = i < have.count ? [have[i] longLongValue] : 0;
        long b = i < need.count ? [need[i] longLongValue] : 0;
        if (a != b) { return a > b; }
    }
    return YES;
}

static NSDictionary *feUpdateRelease(id raw) {
    if (![raw isKindOfClass:NSDictionary.class]) { return nil; }
    NSDictionary *dict = raw;
    NSString *version = dict[@"version"];
    id files = dict[@"files"];
    if (![version isKindOfClass:NSString.class] || !version.length || ![files isKindOfClass:NSDictionary.class]) { return nil; }
    NSMutableDictionary *outFiles = [NSMutableDictionary dictionary];
    for (NSString *arch in (NSDictionary *)files) {
        id entry = files[arch];
        if (![entry isKindOfClass:NSDictionary.class]) { continue; }
        NSString *url = entry[@"url"];
        NSString *sha = entry[@"sha512"];
        if ([url isKindOfClass:NSString.class] && [sha isKindOfClass:NSString.class] && feUrlAllowed(url)) {
            outFiles[arch] = @{@"url": url, @"sha512": sha};
        }
    }
    return @{@"version": version, @"files": outFiles};
}

static NSDictionary *feUpdateChooseRelease(NSDictionary *manifest) {
    id next = manifest[@"next"];
    if ([next isKindOfClass:NSDictionary.class]) {
        id minimum = next[@"minimumSystemVersion"];
        if ([minimum isKindOfClass:NSString.class]) {
            NSMutableDictionary *raw = [next mutableCopy];
            NSDictionary *release = feUpdateRelease(raw);
            if (release && feSystemAtLeast(minimum)) { return release; }
        }
    }
    return feUpdateRelease(manifest);
}

static NSString *feUpdateArch(void) {
#if defined(__arm64__) || defined(__aarch64__)
    return @"arm64";
#else
    return @"x64";
#endif
}

static NSData *feSha512OfFile(NSString *path) {
    NSFileHandle *handle = [NSFileHandle fileHandleForReadingAtPath:path];
    if (!handle) { return nil; }
    CC_SHA512_CTX ctx;
    CC_SHA512_Init(&ctx);
    while (1) {
        NSData *chunk = [handle readDataOfLength:(1u << 20)];
        if (!chunk.length) { break; }
        CC_SHA512_Update(&ctx, chunk.bytes, (CC_LONG)chunk.length);
    }
    [handle closeFile];
    unsigned char digest[CC_SHA512_DIGEST_LENGTH];
    CC_SHA512_Final(digest, &ctx);
    return [NSData dataWithBytes:digest length:CC_SHA512_DIGEST_LENGTH];
}

static BOOL feMatchesHash(NSData *actual, NSString *expected) {
    if (!actual.length || !expected.length) { return NO; }
    NSMutableData *hex = [NSMutableData dataWithCapacity:actual.length];
    const unsigned char *bytes = actual.bytes;
    for (NSUInteger i = 0; i < actual.length; i++) {
        char pair[3];
        snprintf(pair, sizeof(pair), "%02x", bytes[i]);
        [hex appendBytes:pair length:2];
    }
    NSString *hexString = [[NSString alloc] initWithData:hex encoding:NSUTF8StringEncoding];
    if ([hexString.lowercaseString isEqualToString:expected.lowercaseString]) { return YES; }
    NSData *decoded = [[NSData alloc] initWithBase64EncodedString:expected options:NSDataBase64DecodingIgnoreUnknownCharacters];
    return decoded && [decoded isEqualToData:actual];
}

static NSError *feUpdateOwnError(NSString *message) {
    return [NSError errorWithDomain:@"feega.update" code:1 userInfo:@{NSLocalizedDescriptionKey: message}];
}

static NSString *feUpdatePlainMessage(NSError *error) {
    NSString *message = error.localizedDescription ?: @"";
    if ([message hasPrefix:@"the download"]) { return message; }
    if ([message containsString:@"could not reach"] || [message containsString:@"offline"] || error.code == NSURLErrorNotConnectedToInternet || error.code == NSURLErrorCannotConnectToHost || error.code == NSURLErrorTimedOut || error.code == NSURLErrorCannotFindHost || error.code == NSURLErrorNetworkConnectionLost) {
        return @"Could not reach the update server. Check your connection.";
    }
    if (error.code == 3840 || [message containsString:@"unexpected"]) { return @"The update server sent something unexpected. Try again later."; }
    return @"The update failed. Try again later.";
}

static void feUpdateFail(NSError *error, FeUpdateMode mode) {
    feWriteDiagnostics(@"update-error", error.localizedDescription ?: @"unknown");
    BOOL loud = mode == FeUpdateManual || mode == FeUpdateInstall;
    if (loud) {
        feUpdateSet(FeUpdateFailed, @"", feUpdatePlainMessage(error), YES);
    } else {
        feUpdateSet(FeUpdateIdle, @"", @"", NO);
    }
    feUpBusy = NO;
}

static void feUpdateSwap(BOOL relaunch) {
    if (!feUpBundle.length || feUpdateApplying) { return; }
    NSString *current = [NSBundle mainBundle].bundleURL.path;
    if (![current hasSuffix:@".app"]) {
        feUpBusy = NO;
        feUpdateSet(FeUpdateFailed, feUpVersion, @"The update failed. Try again later.", YES);
        return;
    }
    feUpdateApplying = YES;
    NSString *backup = [[feUserData() stringByAppendingPathComponent:@"updates/old"] stringByAppendingPathComponent:current.lastPathComponent];
    NSString *out = @"";
    [[NSFileManager defaultManager] createDirectoryAtPath:[backup stringByDeletingLastPathComponent] withIntermediateDirectories:YES attributes:nil error:nil];
    [[NSFileManager defaultManager] removeItemAtPath:backup error:nil];
    if (feRunTool(@"/bin/mv", @[current, backup], &out) != 0) {
        feUpdateApplying = NO;
        feUpdateSet(FeUpdateFailed, feUpVersion, @"The update failed. Try again later.", YES);
        return;
    }
    if (feRunTool(@"/usr/bin/ditto", @[feUpBundle, current], &out) != 0) {
        feRunTool(@"/bin/rm", @[@"-rf", current], &out);
        feRunTool(@"/bin/mv", @[backup, current], &out);
        feUpdateApplying = NO;
        feUpdateSet(FeUpdateFailed, feUpVersion, @"The update failed. Try again later.", YES);
        return;
    }
    feUpBundle = nil;
    feUpdateApplying = NO;
    feUpBusy = NO;
    if (!relaunch) { feUpdateSet(FeUpdateIdle, @"", @"", NO); return; }
    NSString *script = @"while kill -0 \"$0\" 2>/dev/null; do sleep 0.2; done; open -n \"$1\"";
    pid_t pid = -1;
    char **argv = calloc(5, sizeof(char *));
    argv[0] = strdup("/bin/sh");
    argv[1] = strdup("-c");
    argv[2] = strdup(script.UTF8String);
    argv[3] = strdup([NSString stringWithFormat:@"%d", getpid()].UTF8String);
    argv[4] = strdup(current.UTF8String);
    posix_spawn(&pid, "/bin/sh", NULL, NULL, argv, environ);
    for (int i = 0; i < 5; i++) { free(argv[i]); }
    free(argv);
    stopRuntime();
    _exit(0);
}

static void feUpdateDownload(FeUpdateMode mode, NSString *version, NSDictionary *file) {
    NSString *work = [feUserData() stringByAppendingPathComponent:[NSString stringWithFormat:@"updates/%@", version]];
    [[NSFileManager defaultManager] removeItemAtPath:work error:nil];
    [[NSFileManager defaultManager] createDirectoryAtPath:work withIntermediateDirectories:YES attributes:nil error:nil];
    NSString *zip = [work stringByAppendingPathComponent:@"update.zip"];
    NSURL *url = [NSURL URLWithString:file[@"url"]];
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
    request.timeoutInterval = 20;
    [request setValue:@"feega-desktop-updater" forHTTPHeaderField:@"User-Agent"];
    feUpdateSet(FeUpdateDownloading, version, [NSString stringWithFormat:@"downloading %@", version], NO);
    [[NSURLSession.sharedSession downloadTaskWithRequest:request completionHandler:^(NSURL *location, NSURLResponse *response, NSError *error) {
        if (error || !location) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(error ?: feUpdateOwnError(@"the download failed"), mode); });
            return;
        }
        NSInteger status = [response isKindOfClass:NSHTTPURLResponse.class] ? [(NSHTTPURLResponse *)response statusCode] : 0;
        if (status != 200) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"Could not reach the update server. Check your connection."), mode); });
            return;
        }
        [[NSFileManager defaultManager] removeItemAtPath:zip error:nil];
        NSError *moveError = nil;
        if (![[NSFileManager defaultManager] moveItemAtURL:location toURL:[NSURL fileURLWithPath:zip] error:&moveError]) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(moveError ?: feUpdateOwnError(@"the download failed"), mode); });
            return;
        }
        NSData *digest = feSha512OfFile(zip);
        if (!feMatchesHash(digest, file[@"sha512"])) {
            [[NSFileManager defaultManager] removeItemAtPath:work error:nil];
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"the download does not match its checksum"), mode); });
            return;
        }
        NSString *out = [work stringByAppendingPathComponent:@"out"];
        [[NSFileManager defaultManager] createDirectoryAtPath:out withIntermediateDirectories:YES attributes:nil error:nil];
        NSString *toolOut = @"";
        if (feRunTool(@"/usr/bin/ditto", @[@"-x", @"-k", zip, out], &toolOut) != 0) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"the download failed"), mode); });
            return;
        }
        NSString *bundle = nil;
        for (NSString *name in [[NSFileManager defaultManager] contentsOfDirectoryAtPath:out error:nil]) {
            if ([name hasSuffix:@".app"]) { bundle = [out stringByAppendingPathComponent:name]; break; }
        }
        if (!bundle) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"the download has no app inside"), mode); });
            return;
        }
        NSString *verifyOut = @"";
        if (feRunTool(@"/usr/bin/codesign", @[@"--verify", @"--deep", @"--strict", bundle], &verifyOut) != 0) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"the downloaded app is not Feega"), mode); });
            return;
        }
        NSString *signOut = @"";
        feRunTool(@"/usr/bin/codesign", @[@"-dv", @"--verbose=2", bundle], &signOut);
        NSRegularExpression *idRx = [NSRegularExpression regularExpressionWithPattern:@"^Identifier=(.+)$" options:NSRegularExpressionAnchorsMatchLines error:nil];
        NSTextCheckingResult *match = [idRx firstMatchInString:signOut options:0 range:NSMakeRange(0, signOut.length)];
        NSString *identifier = match && match.numberOfRanges > 1 ? [[signOut substringWithRange:[match rangeAtIndex:1]] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet] : nil;
        if (![identifier isEqualToString:FE_BUNDLE_IDENTIFIER]) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"the downloaded app is not Feega"), mode); });
            return;
        }
        dispatch_async(dispatch_get_main_queue(), ^{
            feUpBundle = bundle;
            feUpBusy = NO;
            feUpdateSet(FeUpdateReady, version, [NSString stringWithFormat:@"restart to update to %@", version], YES);
            if (mode == FeUpdateInstall) { feUpdateSwap(YES); }
        });
    }] resume];
}

static void feUpdateCheck(FeUpdateMode mode) {
    if (feUpBusy || feUpBundle.length) {
        if (mode == FeUpdateManual) {
            if (feUpBundle.length) { feNotify([NSString stringWithFormat:@"Restart to update to %@", feUpVersion], @"feega-update", nil); }
        }
        return;
    }
    BOOL official = [[NSBundle mainBundle].bundleIdentifier isEqualToString:FE_BUNDLE_IDENTIFIER];
    if (!official) {
        if (mode == FeUpdateManual) {
            feUpState = FeUpdateUpToDate;
            feUpVersion = @"";
            feUpMessage = @"development build";
            feUpdatePublish(@"state");
            feNotify(@"development build", @"feega-update", nil);
        }
        return;
    }
    NSString *manifestRaw = FE_UPDATE_MANIFEST;
    const char *override = getenv(FE_UPDATE_ENV.UTF8String);
    if (override && strlen(override)) {
        NSString *candidate = [NSString stringWithUTF8String:override];
        NSURL *candidateUrl = [NSURL URLWithString:candidate];
        if (feUrlAllowed(candidate) && candidateUrl.host && feLoopbackHost(candidateUrl.host)) { manifestRaw = candidate; }
    }
    NSURL *manifestUrl = [NSURL URLWithString:manifestRaw];
    if (!manifestUrl) {
        feUpdateFail(feUpdateOwnError(@"Could not reach the update server. Check your connection."), mode);
        return;
    }
    feUpBusy = YES;
    if (mode == FeUpdateManual) { feUpdateSet(FeUpdateChecking, @"", @"checking", NO); }
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:manifestUrl];
    request.timeoutInterval = 20;
    [request setValue:@"feega-desktop-updater" forHTTPHeaderField:@"User-Agent"];
    [[NSURLSession.sharedSession dataTaskWithRequest:request completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
        if (error || !data) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(error ?: feUpdateOwnError(@"Could not reach the update server. Check your connection."), mode); });
            return;
        }
        NSInteger status = [response isKindOfClass:NSHTTPURLResponse.class] ? [(NSHTTPURLResponse *)response statusCode] : 0;
        if (status != 200) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(feUpdateOwnError(@"Could not reach the update server. Check your connection."), mode); });
            return;
        }
        NSError *jsonError = nil;
        id parsed = [NSJSONSerialization JSONObjectWithData:data options:0 error:&jsonError];
        if (jsonError || ![parsed isKindOfClass:NSDictionary.class]) {
            dispatch_async(dispatch_get_main_queue(), ^{ feUpdateFail(jsonError ?: feUpdateOwnError(@"The update server sent something unexpected. Try again later."), mode); });
            return;
        }
        NSDictionary *manifest = parsed;
        NSDictionary *release = feUpdateChooseRelease(manifest);
        NSDictionary *file = release ? release[@"files"][feUpdateArch()] : nil;
        NSString *current = [NSBundle mainBundle].infoDictionary[@"CFBundleShortVersionString"] ?: @"0.0.1";
        if (!release || !file || !feIsNewer(current, release[@"version"])) {
            dispatch_async(dispatch_get_main_queue(), ^{
                feUpBusy = NO;
                if (mode == FeUpdateManual) { feUpdateSet(FeUpdateUpToDate, @"", @"", YES); }
                else { feUpdateSet(FeUpdateIdle, @"", @"", NO); }
            });
            return;
        }
        NSString *version = release[@"version"];
        if (mode == FeUpdateDetect) {
            dispatch_async(dispatch_get_main_queue(), ^{
                feUpBusy = NO;
                feUpdateSet(FeUpdateAvailable, version, @"", YES);
            });
            return;
        }
        dispatch_async(dispatch_get_main_queue(), ^{ feUpdateDownload(mode, version, file); });
    }] resume];
}

void feegaUpdateCheckManual(void) { feUpdateCheck(FeUpdateManual); }
void feegaUpdateCheckBackground(void) {
    feUpdateCheck(fePrefBool(@"automaticUpdates") ? FeUpdateBackground : FeUpdateDetect);
}
void feegaUpdateInstall(void) {
    if (feUpBundle.length) { feUpdateSwap(YES); return; }
    if (feUpState == FeUpdateAvailable) { feUpdateCheck(FeUpdateInstall); return; }
    feUpdateCheck(FeUpdateManual);
}

void feegaUpdateApplyOnQuit(void) {
    if (feUpBundle.length) { feUpdateSwap(NO); }
}

static BOOL feBenchOnValue(void) {
    const char *value = getenv("FEEGA_BENCH");
    return value && *value && strcmp(value, "0") != 0;
}

uint32_t feega_bench(void) {
    return feBenchOnValue() ? 1u : 0u;
}

static BOOL feBenchFlag;
static BOOL feBenchStarted;
static BOOL feBenchDone;
static int feBenchIssued;
static int feBenchPresented;
static double feBenchTimes[2 * 240 + 8];
static BOOL feBenchFrameReady;
static BOOL feBenchStepDue;
static BOOL feBenchAwaitFrame;
static CVDisplayLinkRef feBenchLink;
static double feBenchHostFreq;
static NSTimeInterval feBenchDeadline;
static NSTimeInterval feBenchReadyAt;
static NSTimeInterval feBenchPageAt;

static CVReturn feBenchVsync(CVDisplayLinkRef link, const CVTimeStamp *now, const CVTimeStamp *output, CVOptionFlags flagsIn, CVOptionFlags *flagsOut, void *ctx) {
    (void)link; (void)now; (void)flagsIn; (void)flagsOut; (void)ctx;
    if (__atomic_exchange_n(&feBenchFrameReady, NO, __ATOMIC_ACQ_REL)) {
        if (feBenchPresented < 2 * FE_BENCH_FRAMES + 4 && feBenchHostFreq > 0.0) {
            feBenchTimes[feBenchPresented] = (double)output->hostTime / feBenchHostFreq;
        }
        feBenchPresented++;
        __atomic_store_n(&feBenchStepDue, YES, __ATOMIC_RELEASE);
    }
    return kCVReturnSuccess;
}

static void feBenchAbort(NSString *reason) {
    if (feBenchLink) { CVDisplayLinkStop(feBenchLink); CVDisplayLinkRelease(feBenchLink); feBenchLink = NULL; }
    printf("bench: %s\n", reason.UTF8String);
    fflush(stdout);
    stopRuntime();
    exit(2);
}

static void feBenchStats(const char *name, int from, int count) {
    int n = count - 1;
    if (n < 1) { return; }
    double *delta = malloc(sizeof(double) * (size_t)n);
    for (int i = 0; i < n; i++) { delta[i] = feBenchTimes[from + i + 1] - feBenchTimes[from + i]; }
    double total = feBenchTimes[from + count - 1] - feBenchTimes[from];
    double sum = 0.0;
    for (int i = 0; i < n; i++) { sum += delta[i]; }
    for (int i = 1; i < n; i++) {
        double key = delta[i];
        int j = i - 1;
        while (j >= 0 && delta[j] > key) { delta[j + 1] = delta[j]; j--; }
        delta[j + 1] = key;
    }
    int p95 = (int)ceil(0.95 * (double)n) - 1;
    if (p95 < 0) { p95 = 0; }
    if (p95 >= n) { p95 = n - 1; }
    double fps = total > 0.0 ? (double)n / total : 0.0;
    printf("bench %s fps=%.1f p95=%.2fms worst=%.2fms frames=%d\n", name, fps, delta[p95] * 1000.0, delta[n - 1] * 1000.0, count);
    fflush(stdout);
    free(delta);
}

static void feBenchFinish(void) {
    if (!feBenchLink) { return; }
    CVDisplayLinkStop(feBenchLink);
    CVDisplayLinkRelease(feBenchLink);
    feBenchLink = NULL;
    feBenchStats("pan", 0, FE_BENCH_FRAMES);
    feBenchStats("zoom", FE_BENCH_FRAMES, FE_BENCH_FRAMES);
    stopRuntime();
    exit(0);
}

static NSString *feBenchLine(int index) {
    if (index < FE_BENCH_FRAMES) {
        int dx = index % 60 < 30 ? 6 : -6;
        int dy = index % 60 < 30 ? 4 : -4;
        return [NSString stringWithFormat:@"pan\t%d\t%d", dx, dy];
    }
    int j = index - FE_BENCH_FRAMES;
    double by = j % 60 < 30 ? 0.98 : 1.02;
    return [NSString stringWithFormat:@"zoom\t%.4f\t700.0\t420.0", by];
}

static int feBenchLoaded(void) {
    int count = 0;
    for (int slot = 0; slot < FEEGA_SLOTS; slot++) {
        if (webs[slot] && pageLoaded[slot]) { count++; }
    }
    return count;
}

static void feBenchStart(void) {
    feBenchStarted = YES;
    feBenchIssued = 0;
    feBenchPresented = 0;
    __atomic_store_n(&feBenchStepDue, YES, __ATOMIC_RELEASE);
    __atomic_store_n(&feBenchFrameReady, NO, __ATOMIC_RELEASE);
    feBenchAwaitFrame = NO;
    feBenchHostFreq = CVGetHostClockFrequency();
    if (CVDisplayLinkCreateWithActiveCGDisplays(&feBenchLink) != kCVReturnSuccess) {
        feBenchAbort(@"no display link");
        return;
    }
    CVDisplayLinkSetOutputCallback(feBenchLink, &feBenchVsync, NULL);
    CVDisplayLinkStart(feBenchLink);
}

static NSString *shellBenchInput(void) {
    if (!feBenchFlag) { return nil; }
    if (feBenchDone) { return nil; }
    NSTimeInterval now = CACurrentMediaTime();
    if (!feBenchStarted) {
        if (!runtimeReady && runtimeStarted) { feBenchAbort(@"runtime did not start"); return nil; }
        if (!feBenchDeadline) { feBenchDeadline = now + 20.0; }
        if (pageURL.length && !feBenchPageAt) { feBenchPageAt = now; }
        if (!pageURL.length && now >= feBenchDeadline) { feBenchAbort(@"engine not connected"); return nil; }
        if (feBenchPageAt && now - feBenchPageAt > 12.0 && feBenchLoaded() < FEEGA_SLOTS) {
            feBenchAbort([NSString stringWithFormat:@"%d of 4 pages loaded", feBenchLoaded()]);
            return nil;
        }
        if (pageURL.length && feBenchLoaded() >= FEEGA_SLOTS) {
            if (!feBenchReadyAt) { feBenchReadyAt = now + 0.5; }
            if (now >= feBenchReadyAt) { feBenchStart(); }
        }
        return nil;
    }
    if (__atomic_exchange_n(&feBenchStepDue, NO, __ATOMIC_ACQ_REL)) {
        if (feBenchIssued < 2 * FE_BENCH_FRAMES) {
            feBenchAwaitFrame = YES;
            NSString *line = feBenchLine(feBenchIssued);
            feBenchIssued++;
            return line;
        }
        if (feBenchPresented >= 2 * FE_BENCH_FRAMES && feBenchIssued >= 2 * FE_BENCH_FRAMES) {
            feBenchDone = YES;
            feBenchFinish();
        }
    }
    return nil;
}

static void shellAfterFrame(void) {
    if (feBenchFlag && feBenchStarted && feBenchAwaitFrame) {
        feBenchAwaitFrame = NO;
        __atomic_store_n(&feBenchFrameReady, YES, __ATOMIC_RELEASE);
    }
    feShellTick();
}

static void feShellShutdown(void) {
    feSaveWindowState(YES);
    if (feUpBundle.length && !feUpdateApplying) { feegaUpdateApplyOnQuit(); }
}

static void shellBoot(void) {
    if (shellBooted) { return; }
    shellBooted = YES;
    feShell = [[FeegaShell alloc] init];
    feBenchFlag = feBenchOnValue();
    feLoadSettings();
    feAdoptTelemetry();
    feAdoptStoredAccount();
    fePendingLinks = [NSMutableArray array];
    for (NSString *arg in NSProcessInfo.processInfo.arguments) {
        if ([arg hasPrefix:FE_LINK_PREFIX]) { [fePendingLinks addObject:arg]; }
    }
    feEnsureMenu();
    NSUserNotificationCenter.defaultUserNotificationCenter.delegate = feShell;
    [[NSAppleEventManager sharedAppleEventManager] setEventHandler:feShell andSelector:@selector(handleGetURL:withReplyEvent:) forEventClass:kInternetEventClass andEventID:kAEGetURL];
    [[NSAppleEventManager sharedAppleEventManager] setEventHandler:feShell andSelector:@selector(handleOpenDocs:withReplyEvent:) forEventClass:kCoreEventClass andEventID:kAEOpenDocuments];
    [NSTimer scheduledTimerWithTimeInterval:1.0 target:feShell selector:@selector(tick:) userInfo:nil repeats:YES];
    NSString *icon = nil;
    for (NSString *rootDir in searchRoots()) {
        NSString *candidate = [rootDir stringByAppendingPathComponent:@"desktop/icons/icon.png"];
        if ([[NSFileManager defaultManager] fileExistsAtPath:candidate]) { icon = candidate; break; }
    }
    if (!icon.length) {
        NSString *bundled = [[NSBundle mainBundle].resourcePath stringByAppendingPathComponent:@"icon.png"];
        if ([[NSFileManager defaultManager] fileExistsAtPath:bundled]) { icon = bundled; }
    }
    if (icon.length) {
        NSImage *image = [[NSImage alloc] initWithContentsOfFile:icon];
        if (image) { [NSApp setApplicationIconImage:image]; }
    }
    feUpWired = YES;
    feNextUpdateCheck = CACurrentMediaTime() + FE_UPDATE_FIRST;
    feNextProposalCheck = CACurrentMediaTime() + FE_PROPOSAL_EVERY;
    feWriteDiagnostics(@"boot", currentFolder ?: @"");
}

static void feEnsureMenu(void) {
    static BOOL installed;
    if (installed || !feShell || !NSApp) { return; }
    installed = YES;
    [feShell installMenu];
    feWriteDiagnostics(@"menu", [NSString stringWithFormat:@"%ld", (long)NSApp.mainMenu.numberOfItems]);
}

void feegaShellCleanup(void) {
    feShellShutdown();
}
