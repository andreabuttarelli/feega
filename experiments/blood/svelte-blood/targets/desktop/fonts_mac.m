#import <AppKit/AppKit.h>
#import <CoreText/CoreText.h>

uint32_t feega_register_font(void) {
    NSString *beside = NSBundle.mainBundle.executablePath.stringByDeletingLastPathComponent;
    NSArray<NSString *> *places = @[
        [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"web/font.woff2"],
        [beside stringByAppendingPathComponent:@"../web/dist/font.woff2"],
    ];
    for (NSString *place in places) {
        if (![NSFileManager.defaultManager fileExistsAtPath:place]) { continue; }
        NSURL *url = [NSURL fileURLWithPath:place];
        return CTFontManagerRegisterFontsForURL((__bridge CFURLRef)url, kCTFontManagerScopeProcess, NULL) ? 1 : 0;
    }
    return 0;
}
