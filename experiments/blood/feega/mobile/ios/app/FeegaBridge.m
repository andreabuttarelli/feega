#import <UIKit/UIKit.h>
#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <WebKit/WebKit.h>
#import <PhotosUI/PhotosUI.h>
#import <Photos/Photos.h>
#import <AVFoundation/AVFoundation.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

static NSMutableArray<NSString *> *gEvents;
static NSRecursiveLock *gEventLock;
static NSMutableDictionary<NSString *, id> *gSockets;
static WKWebView *gWeb;
static NSString *gWebURL;
static NSMutableArray<NSLayoutConstraint *> *gWebConstraints;
static id gPicker;
static int gPhotoSeq = 0;

static void feInit(void) {
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        gEvents = [NSMutableArray array];
        gEventLock = [[NSRecursiveLock alloc] init];
        gSockets = [NSMutableDictionary dictionary];
    });
}

static NSString *feStr(const uint8_t *p, size_t n) {
    if (!p) { return @""; }
    return [[NSString alloc] initWithBytes:p length:n encoding:NSUTF8StringEncoding] ?: @"";
}

static void fePush(NSDictionary *obj) {
    feInit();
    NSData *data = [NSJSONSerialization dataWithJSONObject:obj options:NSJSONWritingWithoutEscapingSlashes error:nil];
    if (!data) { return; }
    NSString *line = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    if (!line) { return; }
    [gEventLock lock];
    [gEvents addObject:line];
    [gEventLock unlock];
}

static NSString *feHeadersString(NSDictionary *headers) {
    NSMutableString *out = [NSMutableString string];
    for (id key in headers) {
        id value = headers[key];
        [out appendFormat:@"%@: %@\n", key, value];
    }
    return out;
}

static NSDictionary *feHeaderDict(const char *p, size_t n) {
    NSString *raw = feStr((const uint8_t *)p, n);
    if (!raw.length) { return @{}; }
    NSData *data = [raw dataUsingEncoding:NSUTF8StringEncoding];
    id parsed = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
    return [parsed isKindOfClass:NSDictionary.class] ? parsed : @{};
}

static NSString *feBundleId(void) {
    return [NSBundle mainBundle].bundleIdentifier ?: @"app.feega.mobile";
}

static NSData *feKeyGet(NSString *key) {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecUseDataProtectionKeychain: @NO,
        (__bridge id)kSecAttrService: feBundleId(),
        (__bridge id)kSecAttrAccount: key,
        (__bridge id)kSecReturnData: @YES,
        (__bridge id)kSecMatchLimit: (__bridge id)kSecMatchLimitOne
    };
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
    if (status != errSecSuccess || !result) { return nil; }
    return (__bridge_transfer NSData *)result;
}

static BOOL feKeySet(NSString *key, NSData *data) {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecUseDataProtectionKeychain: @NO,
        (__bridge id)kSecAttrService: feBundleId(),
        (__bridge id)kSecAttrAccount: key
    };
    SecItemDelete((__bridge CFDictionaryRef)query);
    NSMutableDictionary *add = [query mutableCopy];
    add[(__bridge id)kSecValueData] = data;
    add[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
    return SecItemAdd((__bridge CFDictionaryRef)add, NULL) == errSecSuccess;
}

static BOOL feKeyDel(NSString *key) {
    NSDictionary *query = @{
        (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecUseDataProtectionKeychain: @NO,
        (__bridge id)kSecAttrService: feBundleId(),
        (__bridge id)kSecAttrAccount: key
    };
    return SecItemDelete((__bridge CFDictionaryRef)query) == errSecSuccess;
}

int64_t feega_ios_env(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) {
    NSString *name = feStr(key, kn);
    NSString *value = NSProcessInfo.processInfo.environment[name];
    NSDictionary *info = [NSBundle mainBundle].infoDictionary;
    if (!value.length) {
        NSDictionary *map = @{
            @"FEEGA_API_URL": @"FeegaApiUrl",
            @"EXPO_PUBLIC_API_URL": @"FeegaApiUrl",
            @"FEEGA_SUPABASE_URL": @"FeegaSupabaseUrl",
            @"EXPO_PUBLIC_SUPABASE_URL": @"FeegaSupabaseUrl",
            @"FEEGA_SUPABASE_ANON_KEY": @"FeegaSupabaseAnonKey",
            @"EXPO_PUBLIC_SUPABASE_ANON_KEY": @"FeegaSupabaseAnonKey"
        };
        NSString *plistKey = map[name];
        if (plistKey) {
            id found = info[plistKey];
            if ([found isKindOfClass:NSString.class]) { value = found; }
        }
    }
    if (!value.length) { return -1; }
    NSData *data = [value dataUsingEncoding:NSUTF8StringEncoding];
    if (data.length > cap) { return -(int64_t)data.length; }
    memcpy(out, data.bytes, data.length);
    return (int64_t)data.length;
}

int64_t feega_ios_key_get(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) {
    NSData *data = feKeyGet(feStr(key, kn));
    if (!data) { return -1; }
    if (data.length > cap) { return -(int64_t)data.length; }
    memcpy(out, data.bytes, data.length);
    return (int64_t)data.length;
}

int32_t feega_ios_key_set(const uint8_t *key, size_t kn, const uint8_t *val, size_t vn) {
    NSData *data = [NSData dataWithBytes:val length:vn];
    return feKeySet(feStr(key, kn), data) ? 0 : -1;
}

int32_t feega_ios_key_del(const uint8_t *key, size_t kn) {
    return feKeyDel(feStr(key, kn)) ? 0 : -1;
}

@interface FeegaHTTPJob : NSObject <NSURLSessionDataDelegate>
@property(nonatomic, strong) NSURLSession *session;
@property(nonatomic, strong) NSString *reqId;
@property(nonatomic, strong) NSMutableData *data;
@property(nonatomic, strong) NSURLResponse *response;
@property(nonatomic, strong) NSHTTPURLResponse *redirectResponse;
@end

@implementation FeegaHTTPJob
- (instancetype)init {
    if (!(self = [super init])) { return nil; }
    _data = [NSMutableData data];
    return self;
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler {
    self.response = response;
    completionHandler(NSURLSessionResponseAllow);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data {
    [self.data appendData:data];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completionHandler {
    self.redirectResponse = response;
    completionHandler(nil);
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
    NSHTTPURLResponse *resp = self.redirectResponse ?: ([self.response isKindOfClass:NSHTTPURLResponse.class] ? (NSHTTPURLResponse *)self.response : nil);
    NSInteger status = resp ? resp.statusCode : 0;
    NSString *headers = resp ? feHeadersString(resp.allHeaderFields) : @"";
    NSString *body = [[NSString alloc] initWithData:self.data encoding:NSUTF8StringEncoding] ?: @"";
    NSString *message = error.localizedDescription ?: @"";
    fePush(@{@"kind": @"http", @"id": self.reqId ?: @"", @"status": @(status), @"headers": headers, @"body": body, @"error": message});
    [session finishTasksAndInvalidate];
}
@end

void feega_ios_http(const uint8_t *id, size_t idn, const uint8_t *method, size_t mn, const uint8_t *url, size_t un, const uint8_t *headers, size_t hn, const uint8_t *body, size_t bn) {
    feInit();
    NSString *reqId = feStr(id, idn);
    NSString *urlStr = feStr(url, un);
    NSURL *nsurl = [NSURL URLWithString:urlStr];
    if (!nsurl) {
        fePush(@{@"kind": @"http", @"id": reqId, @"status": @0, @"headers": @"", @"body": @"", @"error": @"Bad address."});
        return;
    }
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:nsurl];
    req.timeoutInterval = 20.0;
    req.HTTPMethod = feStr(method, mn);
    NSString *bodyStr = feStr(body, bn);
    if (bodyStr.length) { req.HTTPBody = [bodyStr dataUsingEncoding:NSUTF8StringEncoding]; }
    NSDictionary *hdr = feHeaderDict((const char *)headers, hn);
    for (NSString *k in hdr) {
        if ([k.lowercaseString isEqualToString:@"x-feega-manual-redirect"]) { continue; }
        NSString *hv = [hdr[k] isKindOfClass:NSString.class] ? (NSString *)hdr[k] : nil;
        if (hv) { [req setValue:hv forHTTPHeaderField:k]; }
    }
    NSURLSessionConfiguration *cfg = [NSURLSessionConfiguration ephemeralSessionConfiguration];
    cfg.timeoutIntervalForRequest = 20.0;
    cfg.timeoutIntervalForResource = 30.0;
    FeegaHTTPJob *job = [FeegaHTTPJob new];
    job.reqId = reqId;
    NSURLSession *session = [NSURLSession sessionWithConfiguration:cfg delegate:job delegateQueue:nil];
    job.session = session;
    [[session dataTaskWithRequest:req] resume];
}

static void fePushWSClose(NSString *reqId, NSString *reason) {
    fePush(@{@"kind": @"ws-close", @"id": reqId ?: @"engine", @"body": reason ?: @"", @"error": reason ?: @""});
}

@interface FeegaWSJob : NSObject <NSURLSessionWebSocketDelegate>
@property(nonatomic, strong) NSString *reqId;
@property(nonatomic, strong) NSURLSession *session;
@property(nonatomic, strong) NSURLSessionWebSocketTask *task;
@property(nonatomic) BOOL opened;
@property(nonatomic) BOOL closed;
@end

@implementation FeegaWSJob
- (void)start:(NSURLRequest *)request {
    NSURLSessionConfiguration *cfg = [NSURLSessionConfiguration ephemeralSessionConfiguration];
    self.session = [NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:nil];
    self.task = [self.session webSocketTaskWithRequest:request];
    [self.task resume];
    [self receive];
}
- (void)receive {
    if (self.closed) { return; }
    __weak FeegaWSJob *weak = self;
    [self.task receiveMessageWithCompletionHandler:^(NSURLSessionWebSocketMessage *message, NSError *error) {
        FeegaWSJob *strong = weak;
        if (!strong || strong.closed) { return; }
        if (error) {
            [strong finish:error.localizedDescription ?: @"closed"];
            return;
        }
        if (message.type == NSURLSessionWebSocketMessageTypeString) {
            fePush(@{@"kind": @"ws-message", @"id": strong.reqId ?: @"engine", @"body": message.string ?: @"", @"error": @""});
        } else if (message.data) {
            NSString *text = [[NSString alloc] initWithData:message.data encoding:NSUTF8StringEncoding];
            fePush(@{@"kind": @"ws-message", @"id": strong.reqId ?: @"engine", @"body": text ?: @"", @"error": @""});
        }
        [strong receive];
    }];
}
- (void)finish:(NSString *)reason {
    if (self.closed) { return; }
    self.closed = YES;
    fePushWSClose(self.reqId, reason);
    [self.session invalidateAndCancel];
    @synchronized(gSockets) { [gSockets removeObjectForKey:self.reqId ?: @"engine"]; }
}
- (void)URLSession:(NSURLSession *)session webSocketTask:(NSURLSessionWebSocketTask *)task didOpenWithProtocol:(NSString *)protocol {
    self.opened = YES;
    fePush(@{@"kind": @"ws-open", @"id": self.reqId ?: @"engine", @"body": @"", @"error": @""});
    [self receive];
}
- (void)URLSession:(NSURLSession *)session webSocketTask:(NSURLSessionWebSocketTask *)task didCloseWithCode:(NSURLSessionWebSocketCloseCode)closeCode reason:(NSData *)reason {
    NSString *text = reason ? [[NSString alloc] initWithData:reason encoding:NSUTF8StringEncoding] : @"";
    [self finish:text ?: @"closed"];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
    if (!self.closed) { [self finish:error ? (error.localizedDescription ?: @"closed") : @"closed"]; }
}
@end

void feega_ios_ws_open(const uint8_t *id, size_t idn, const uint8_t *url, size_t un, const uint8_t *headers, size_t hn) {
    feInit();
    NSString *reqId = feStr(id, idn);
    NSString *urlStr = feStr(url, un);
    NSURL *nsurl = [NSURL URLWithString:urlStr];
    if (!nsurl) {
        fePushWSClose(reqId, @"Bad address.");
        return;
    }
    @synchronized(gSockets) {
        FeegaWSJob *old = gSockets[reqId];
        if (old) { [old finish:@"replaced"]; }
    }
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:nsurl];
    NSDictionary *hdr = feHeaderDict((const char *)headers, hn);
    for (NSString *k in hdr) {
        NSString *hv = [hdr[k] isKindOfClass:NSString.class] ? (NSString *)hdr[k] : nil;
        if (hv) { [req setValue:hv forHTTPHeaderField:k]; }
    }
    FeegaWSJob *job = [FeegaWSJob new];
    job.reqId = reqId;
    @synchronized(gSockets) { gSockets[reqId] = job; }
    [job start:req];
}

void feega_ios_ws_send(const uint8_t *id, size_t idn, const uint8_t *text, size_t tn) {
    feInit();
    NSString *reqId = feStr(id, idn);
    FeegaWSJob *job = nil;
    @synchronized(gSockets) { job = gSockets[reqId]; }
    if (!job || job.closed) { return; }
    NSString *body = feStr(text, tn);
    [job.task sendMessage:[[NSURLSessionWebSocketMessage alloc] initWithString:body] completionHandler:^(NSError *error) {
        if (error) { fePushWSClose(reqId, error.localizedDescription ?: @"send failed"); }
    }];
}

void feega_ios_ws_close(const uint8_t *id, size_t idn) {
    feInit();
    NSString *reqId = feStr(id, idn);
    FeegaWSJob *job = nil;
    @synchronized(gSockets) { job = gSockets[reqId]; }
    [job finish:@"closed"];
}

int64_t feega_ios_poll(uint8_t *out, size_t cap) {
    feInit();
    [gEventLock lock];
    if (gEvents.count == 0) { [gEventLock unlock]; return 0; }
    NSString *line = gEvents[0];
    NSData *data = [line dataUsingEncoding:NSUTF8StringEncoding];
    if (data.length > cap) {
        [gEvents removeObjectAtIndex:0];
        [gEventLock unlock];
        return -(int64_t)data.length;
    }
    [gEvents removeObjectAtIndex:0];
    memcpy(out, data.bytes, data.length);
    [gEventLock unlock];
    return (int64_t)data.length;
}

static UIViewController *feTop(void) {
    UIWindow *window = nil;
    for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
        if (scene.activationState != UISceneActivationStateForegroundActive) { continue; }
        if ([scene isKindOfClass:UIWindowScene.class]) {
            for (UIWindow *w in ((UIWindowScene *)scene).windows) {
                if (w.isKeyWindow) { window = w; break; }
            }
        }
    }
    if (!window) { window = UIApplication.sharedApplication.windows.firstObject; }
    UIViewController *vc = window.rootViewController;
    while (vc.presentedViewController) { vc = vc.presentedViewController; }
    return vc;
}

static void fePageHide(void) {
    if (gWeb) {
        [gWeb removeFromSuperview];
        gWeb = nil;
        gWebURL = nil;
    }
    if (gWebConstraints) {
        [NSLayoutConstraint deactivateConstraints:gWebConstraints];
        gWebConstraints = nil;
    }
}

void feega_ios_page_show(const uint8_t *url, size_t un) {
    NSString *urlStr = feStr(url, un);
    if (!urlStr.length) { return; }
    dispatch_async(dispatch_get_main_queue(), ^{
        UIViewController *top = feTop();
        UIView *root = top.view;
        if (!root) { return; }
        if (!gWeb) {
            WKWebViewConfiguration *cfg = [WKWebViewConfiguration new];
            cfg.allowsInlineMediaPlayback = YES;
            gWeb = [[WKWebView alloc] initWithFrame:CGRectZero configuration:cfg];
            gWeb.backgroundColor = UIColor.blackColor;
            gWeb.scrollView.backgroundColor = UIColor.blackColor;
            gWeb.translatesAutoresizingMaskIntoConstraints = NO;
            [root addSubview:gWeb];
            UILayoutGuide *safe = root.safeAreaLayoutGuide;
            gWebConstraints = [@[
                [gWeb.topAnchor constraintEqualToAnchor:safe.topAnchor constant:56.0],
                [gWeb.leadingAnchor constraintEqualToAnchor:root.leadingAnchor],
                [gWeb.trailingAnchor constraintEqualToAnchor:root.trailingAnchor],
                [gWeb.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor]
            ] mutableCopy];
            [NSLayoutConstraint activateConstraints:gWebConstraints];
        }
        if ([urlStr isEqualToString:gWebURL ?: @""]) { return; }
        gWebURL = urlStr;
        NSString *prefix = @"data:text/html;charset=utf-8,";
        if ([urlStr hasPrefix:prefix]) {
            NSString *html = [[urlStr substringFromIndex:prefix.length] stringByRemovingPercentEncoding] ?: @"";
            [gWeb loadHTMLString:html baseURL:nil];
        } else {
            [gWeb loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:urlStr]]];
        }
    });
}

void feega_ios_page_hide(void) {
    dispatch_async(dispatch_get_main_queue(), ^{ fePageHide(); });
}

void feega_ios_page_back(void) {
    dispatch_async(dispatch_get_main_queue(), ^{ if (gWeb.canGoBack) { [gWeb goBack]; } });
}

static void fePushPhotoError(NSString *msg) {
    fePush(@{@"kind": @"photo", @"id": @"photos", @"body": @"", @"error": msg ?: @"failed"});
}

static void fePushPhotos(NSArray<UIImage *> *images) {
    NSMutableArray *rows = [NSMutableArray array];
    for (UIImage *source in images) {
        if (!source) { continue; }
        UIImage *image = source;
        CGFloat maxEdge = 1280.0;
        CGFloat w = image.size.width;
        CGFloat h = image.size.height;
        if (w > 0 && h > 0 && MAX(w, h) > maxEdge) {
            CGFloat scale = maxEdge / MAX(w, h);
            CGSize next = CGSizeMake(floor(w * scale), floor(h * scale));
            UIGraphicsImageRendererFormat *fmt = [UIGraphicsImageRendererFormat defaultFormat];
            fmt.scale = 1.0;
            UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:next format:fmt];
            UIImage *before = image;
            image = [renderer imageWithActions:^(UIGraphicsImageRendererContext *ctx) {
                [before drawInRect:CGRectMake(0, 0, next.width, next.height)];
            }];
        }
        NSData *jpg = UIImageJPEGRepresentation(image, 0.75);
        if (!jpg) { continue; }
        gPhotoSeq += 1;
        NSString *pid = [NSString stringWithFormat:@"photo-%lld-%d", (long long)(CFAbsoluteTimeGetCurrent() * 1000), gPhotoSeq];
        [rows addObject:@{
            @"id": pid,
            @"data": [jpg base64EncodedStringWithOptions:0],
            @"width": @((unsigned long long)llround(image.size.width)),
            @"height": @((unsigned long long)llround(image.size.height))
        }];
    }
    if (!rows.count) { fePushPhotoError(@"That picture could not be read."); return; }
    NSData *bodyData = [NSJSONSerialization dataWithJSONObject:rows options:NSJSONWritingWithoutEscapingSlashes error:nil];
    NSString *body = bodyData ? [[NSString alloc] initWithData:bodyData encoding:NSUTF8StringEncoding] : @"[]";
    fePush(@{@"kind": @"photo", @"id": @"photos", @"body": body ?: @"[]", @"error": @""});
}

@interface FeegaPicker : NSObject <PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate>
@end

@implementation FeegaPicker
- (void)imagePickerControllerDidCancel:(UIImagePickerController *)picker {
    [picker dismissViewControllerAnimated:YES completion:^{
        fePushPhotoError(@"cancelled");
        gPicker = nil;
    }];
}
- (void)imagePickerController:(UIImagePickerController *)picker didFinishPickingMediaWithInfo:(NSDictionary<UIImagePickerControllerInfoKey, id> *)info {
    UIImage *image = info[UIImagePickerControllerOriginalImage];
    [picker dismissViewControllerAnimated:YES completion:^{
        if ([image isKindOfClass:UIImage.class]) { fePushPhotos(@[image]); } else { fePushPhotoError(@"That picture could not be read."); }
        gPicker = nil;
    }];
}
- (void)picker:(PHPickerViewController *)picker didFinishPicking:(NSArray<PHPickerResult *> *)results {
    [picker dismissViewControllerAnimated:YES completion:^{
        if (results.count == 0) {
            fePushPhotoError(@"cancelled");
            gPicker = nil;
            return;
        }
        NSMutableArray *images = [NSMutableArray array];
        for (NSUInteger i = 0; i < results.count; i++) { [images addObject:NSNull.null]; }
        dispatch_group_t group = dispatch_group_create();
        dispatch_queue_t queue = dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0);
        for (NSUInteger i = 0; i < results.count; i++) {
            NSItemProvider *provider = results[i].itemProvider;
            dispatch_group_enter(group);
            [provider loadObjectOfClass:UIImage.class completionHandler:^(__kindof id<NSItemProviderReading> object, NSError *error) {
                dispatch_async(queue, ^{
                    if ([object isKindOfClass:UIImage.class]) { images[i] = object; }
                    dispatch_group_leave(group);
                });
            }];
        }
        dispatch_group_notify(group, dispatch_get_main_queue(), ^{
            NSMutableArray<UIImage *> *good = [NSMutableArray array];
            for (id one in images) { if ([one isKindOfClass:UIImage.class]) { [good addObject:one]; } }
            if (good.count) { fePushPhotos(good); } else { fePushPhotoError(@"That picture could not be read."); }
            gPicker = nil;
        });
    }];
}
@end

void feega_ios_pick_photo(int32_t source) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (!gPicker) { gPicker = [FeegaPicker new]; }
        FeegaPicker *delegate = (FeegaPicker *)gPicker;
        if (source == 2) {
            UIImage *image = UIPasteboard.generalPasteboard.image;
            if (!image) { fePushPhotoError(@"There is no picture to paste."); }
            else { fePushPhotos(@[image]); }
            return;
        }
        if (source == 1) {
            if (![UIImagePickerController isSourceTypeAvailable:UIImagePickerControllerSourceTypeCamera]) {
                fePushPhotoError(@"This device has no camera.");
                return;
            }
            UIImagePickerController *picker = [UIImagePickerController new];
            picker.sourceType = UIImagePickerControllerSourceTypeCamera;
            picker.cameraCaptureMode = UIImagePickerControllerCameraCaptureModePhoto;
            picker.delegate = delegate;
            UIViewController *top = feTop();
            if (top) { [top presentViewController:picker animated:YES completion:nil]; }
            else { fePushPhotoError(@"The camera could not open."); }
            return;
        }
        PHPickerConfiguration *cfg = [[PHPickerConfiguration alloc] init];
        cfg.selectionLimit = 5;
        cfg.filter = [PHPickerFilter imagesFilter];
        PHPickerViewController *picker = [[PHPickerViewController alloc] initWithConfiguration:cfg];
        picker.delegate = delegate;
        UIViewController *top = feTop();
        if (top) { [top presentViewController:picker animated:YES completion:nil]; }
    });
}

void feega_ios_open_url(const uint8_t *url, size_t un) {
    NSString *urlStr = feStr(url, un);
    NSURL *nsurl = [NSURL URLWithString:urlStr];
    if (!nsurl) { return; }
    dispatch_async(dispatch_get_main_queue(), ^{ [UIApplication.sharedApplication openURL:nsurl options:@{} completionHandler:nil]; });
}

void feega_ios_url(const uint8_t *url, size_t un) {
    NSString *urlStr = feStr(url, un);
    if (!urlStr.length) { return; }
    fePush(@{@"kind": @"url", @"id": @"url", @"body": urlStr, @"error": @""});
}

void feega_ios_share(const uint8_t *text, size_t tn) {
    NSString *value = feStr(text, tn);
    if (!value.length) { return; }
    dispatch_async(dispatch_get_main_queue(), ^{
        UIActivityViewController *vc = [[UIActivityViewController alloc] initWithActivityItems:@[value] applicationActivities:nil];
        UIViewController *top = feTop();
        if (top) { [top presentViewController:vc animated:YES completion:nil]; }
    });
}
