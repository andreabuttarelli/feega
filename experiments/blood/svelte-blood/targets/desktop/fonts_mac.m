#import <AppKit/AppKit.h>
#import <CoreText/CoreText.h>

static BOOL registerUiFont(void) {
    NSString *beside = NSBundle.mainBundle.executablePath.stringByDeletingLastPathComponent;
    NSArray<NSString *> *places = @[
        [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"web/font.woff2"],
        [beside stringByAppendingPathComponent:@"../web/dist/font.woff2"],
    ];
    for (NSString *place in places) {
        if (![NSFileManager.defaultManager fileExistsAtPath:place]) { continue; }
        NSURL *url = [NSURL fileURLWithPath:place];
        return CTFontManagerRegisterFontsForURL((__bridge CFURLRef)url, kCTFontManagerScopeProcess, NULL);
    }
    return NO;
}

uint32_t feega_ui_family(uint8_t *out, size_t cap) {
    const char *family = registerUiFont() ? "BDO Grotesk" : "Helvetica Neue";
    size_t length = strlen(family);
    if (length > cap) { return 0; }
    memcpy(out, family, length);
    return (uint32_t)length;
}
