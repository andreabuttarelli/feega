#import <UIKit/UIKit.h>
#import "AppDelegate.h"
#import "BloodViewController.h"
#import "FeegaBridge.h"

@implementation AppDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
    (void)application;
    self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
    self.window.backgroundColor = [UIColor colorWithRed:0.055 green:0.055 blue:0.055 alpha:1.0];
    NSURL *documents = [[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask] firstObject];
    NSURL *snapshot = [documents URLByAppendingPathComponent:@"feega-state.json"];
    self.window.rootViewController = [[BloodViewController alloc] initWithSnapshotURL:snapshot];
    [self.window makeKeyAndVisible];
    NSURL *launch = options[UIApplicationLaunchOptionsURLKey];
    if (launch) { feega_ios_url((const uint8_t *)launch.absoluteString.UTF8String, launch.absoluteString.length); }
    NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
    for (NSUInteger i = 0; i + 1 < args.count; i++) {
        if ([args[i] isEqualToString:@"--url"]) {
            NSString *value = args[i + 1];
            feega_ios_url((const uint8_t *)value.UTF8String, value.length);
        }
    }
    return YES;
}
- (BOOL)application:(UIApplication *)app openURL:(NSURL *)url options:(NSDictionary<UIApplicationOpenURLOptionsKey, id> *)options {
    (void)app;
    (void)options;
    feega_ios_url((const uint8_t *)url.absoluteString.UTF8String, url.absoluteString.length);
    return YES;
}
- (BOOL)application:(UIApplication *)application continueUserActivity:(NSUserActivity *)userActivity restorationHandler:(void (^)(NSArray<id<UIUserActivityRestoring>> *))restorationHandler {
    (void)application;
    (void)restorationHandler;
    NSURL *url = userActivity.webpageURL;
    if (url) { feega_ios_url((const uint8_t *)url.absoluteString.UTF8String, url.absoluteString.length); }
    return url != nil;
}
@end
