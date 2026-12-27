#import <UIKit/UIKit.h>
#import "AppDelegate.h"
#import "BloodViewController.h"

@implementation AppDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
    (void)application;
    (void)options;
    self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
    self.window.backgroundColor = [UIColor colorWithRed:0.055 green:0.055 blue:0.055 alpha:1.0];
    NSURL *documents = [[[NSFileManager defaultManager] URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask] firstObject];
    NSURL *snapshot = [documents URLByAppendingPathComponent:@"feega-state.json"];
    self.window.rootViewController = [[BloodViewController alloc] initWithSnapshotURL:snapshot];
    [self.window makeKeyAndVisible];
    return YES;
}
@end
