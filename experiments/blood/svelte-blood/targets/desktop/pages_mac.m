#import <AppKit/AppKit.h>
#import <QuartzCore/QuartzCore.h>
#import <WebKit/WebKit.h>

enum { FEEGA_SLOTS = 4 };
static const double kWidths[FEEGA_SLOTS] = {1440, 390, 768, 1920};

@interface FeegaPass : NSView
@end
@implementation FeegaPass
- (BOOL)isFlipped { return YES; }
- (NSView *)hitTest:(NSPoint)point { return nil; }
@end

static FeegaPass *clips[FEEGA_SLOTS];
static FeegaPass *frames[FEEGA_SLOTS];
static WKWebView *webs[FEEGA_SLOTS];
static NSMutableArray<NSString *> *inbox;
static NSString *pageURL;
static WKWebView *bridge;
static NSString *asked;
static NSSize sizes[FEEGA_SLOTS];
static NSString *const kInspect = @"window.__feegaAt = (slot, x, y) => { const id = (window.__feegaId = (window.__feegaId || 0) + 1); const hear = (e) => { if (e.data?.type !== 'feega:inspect:result' || e.data.id !== id) return; removeEventListener('message', hear); webkit.messageHandlers.feega.postMessage({ slot, result: JSON.stringify(e.data.result ?? null) }) }; addEventListener('message', hear); postMessage({ type: 'feega:inspect', id, x, y }, '*') }";

static void say(NSString *text) {
    [inbox addObject:text];
    NSArray<NSString *> *parts = [text componentsSeparatedByString:@"\t"];
    if ([text hasPrefix:@"engine\napp\t"] && parts.count > 1 && parts[1].length) { pageURL = parts[1]; }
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

@interface FeegaLoad : NSObject <WKNavigationDelegate, WKScriptMessageHandler>
@end
@implementation FeegaLoad
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
    if ([message.body isKindOfClass:NSString.class]) { say(message.body); return; }
    [bridge evaluateJavaScript:[NSString stringWithFormat:@"feegaPick(%d, %@)", [message.body[@"slot"] intValue], message.body[@"result"]] completionHandler:nil];
}
- (void)webView:(WKWebView *)view didFinishNavigation:(WKNavigation *)navigation {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        [view evaluateJavaScript:@"document.documentElement.scrollHeight" completionHandler:^(id height, NSError *error) {
            for (int slot = 0; height && slot < FEEGA_SLOTS; slot++) {
                if (webs[slot] == view) { say([NSString stringWithFormat:@"engine\nheight\t%d\t%d", slot, [height intValue]]); }
            }
        }];
    });
}
@end

static FeegaLoad *loader;

static void feegaListen(void) {
    static BOOL listening;
    if (listening) { return; }
    listening = YES;
    inbox = [NSMutableArray new];
    loader = [FeegaLoad new];
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel | NSEventMaskMagnify handler:^NSEvent *(NSEvent *event) {
        NSView *root = event.window.contentView;
        NSPoint at = [root convertPoint:event.locationInWindow fromView:nil];
        double y = root.isFlipped ? at.y : root.bounds.size.height - at.y;
        BOOL pinch = event.type == NSEventTypeMagnify;
        if (pinch || (event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl))) {
            double by = pinch ? 1 + event.magnification : exp(event.scrollingDeltaY * 0.01);
            say([NSString stringWithFormat:@"zoom\t%f\t%f\t%f", by, at.x, y]);
            return nil;
        }
        return event;
    }];
}

static NSView *root(void) {
    for (NSWindow *window in NSApp.windows) {
        if (window.isVisible && window.contentView) { return window.contentView; }
    }
    return nil;
}


static void openBridge(void) {
    const char *url = getenv("FEEGA_BRIDGE");
    NSView *host = root();
    if (bridge || !url || !host) { return; }
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config.userContentController addScriptMessageHandler:loader name:@"feega"];
    bridge = [[WKWebView alloc] initWithFrame:NSMakeRect(-2, -2, 1, 1) configuration:config];
    [bridge loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@(url)]]];
    [host addSubview:bridge];
}

void feega_ask(const uint8_t *text, size_t n) {
    feegaListen();
    openBridge();
    NSString *ask = [[NSString alloc] initWithBytes:text length:n encoding:NSUTF8StringEncoding];
    if (!bridge || !ask || [ask isEqualToString:asked]) { return; }
    if (bridge.loading) { return; }
    asked = ask;
    NSRange at = [ask rangeOfString:@"|at\t"];
    if (at.location != NSNotFound) {
        NSArray<NSString *> *parts = [[ask substringFromIndex:NSMaxRange(at)] componentsSeparatedByString:@"\t"];
        int slot = parts.count == 3 ? parts[0].intValue : -1;
        if (slot >= 0 && slot < FEEGA_SLOTS) {
            [webs[slot] evaluateJavaScript:[NSString stringWithFormat:@"__feegaAt(%d, %f, %f)", slot, parts[1].doubleValue, parts[2].doubleValue] completionHandler:nil];
        }
    }
    NSData *json = [NSJSONSerialization dataWithJSONObject:@[ask] options:0 error:nil];
    NSString *args = [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding];
    [bridge evaluateJavaScript:[NSString stringWithFormat:@"turn(...%@)", args] completionHandler:nil];
}

uint32_t feega_input(uint8_t *out, size_t cap) {
    feegaListen();
    if (inbox.count == 0) { return 0; }
    NSData *data = [inbox[0] dataUsingEncoding:NSUTF8StringEncoding];
    [inbox removeObjectAtIndex:0];
    size_t n = MIN(data.length, cap);
    memcpy(out, data.bytes, n);
    return (uint32_t)n;
}

static NSMutableArray<NSValue *> *holes;
static uint32_t seen;

void feega_begin(void) {
    feegaListen();
    if (!holes) { holes = [NSMutableArray new]; }
    [holes removeAllObjects];
    seen = 0;
}

void feega_hole(float x, float y, float w, float h) {
    [holes addObject:[NSValue valueWithRect:NSMakeRect(x, y, w, h)]];
}

void feega_end(void) {
    NSView *host = root();
    for (int slot = 0; host && slot < FEEGA_SLOTS; slot++) {
        NSView *clip = clips[slot];
        if (!clip) { continue; }
        if (!(seen & (1u << slot))) { clip.hidden = YES; continue; }
        CGMutablePathRef path = CGPathCreateMutable();
        CGPathAddRect(path, NULL, clip.bounds);
        double top = host.isFlipped ? clip.frame.origin.y : host.bounds.size.height - NSMaxY(clip.frame);
        for (NSValue *hole in holes) {
            NSRect r = NSIntersectionRect(NSOffsetRect(hole.rectValue, -clip.frame.origin.x, -top), clip.bounds);
            if (!NSIsEmptyRect(r)) { CGPathAddRect(path, NULL, r); }
        }
        CAShapeLayer *mask = [CAShapeLayer layer];
        mask.fillRule = kCAFillRuleEvenOdd;
        mask.path = path;
        clip.layer.mask = mask;
        CGPathRelease(path);
    }
}

void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible) {
    feegaListen();
    NSView *host = root();
    if (slot >= FEEGA_SLOTS || !pageURL || !host || w <= 0 || h <= 0) { return; }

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
        [web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:pageURL]]];
        [frames[slot] addSubview:web];
        [clips[slot] addSubview:frames[slot]];
        [host addSubview:clips[slot]];
    }

    seen |= 1u << slot;
    clips[slot].hidden = !visible;
    if (!visible) { return; }

    double top = host.isFlipped ? cy : host.bounds.size.height - cy - ch;
    clips[slot].frame = NSMakeRect(cx, top, cw, ch);
    double tall = round(h * kWidths[slot] / w);
    if (fabs(tall - sizes[slot].height) > 2 * kWidths[slot] / w) {
        sizes[slot] = NSMakeSize(kWidths[slot], tall);
        webs[slot].frame = NSMakeRect(0, 0, sizes[slot].width, sizes[slot].height);
    }
    frames[slot].frame = NSMakeRect(x - cx, y - cy, w, h);
    frames[slot].boundsSize = sizes[slot];
}
