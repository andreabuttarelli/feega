#import <AppKit/AppKit.h>

enum { FeegaGrab = 5, FeegaResizeNESW = 6, FeegaResizeNWSE = 7, FeegaGrabbing = 8 };

static NSCursor *systemCursor(uint32_t code) {
    if (code == FeegaGrab) { return NSCursor.openHandCursor; }
    if (code == FeegaGrabbing) { return NSCursor.closedHandCursor; }
    if (code != FeegaResizeNESW && code != FeegaResizeNWSE) { return nil; }
    if (@available(macOS 15.0, *)) {
        NSCursorFrameResizePosition corner = code == FeegaResizeNESW ? NSCursorFrameResizePositionTopRight : NSCursorFrameResizePositionTopLeft;
        return [NSCursor frameResizeCursorFromPosition:corner inDirections:NSCursorFrameResizeDirectionsAll];
    }
    return nil;
}

void feega_cursor(uint32_t code) {
    static BOOL held = NO;
    NSCursor *cursor = systemCursor(code);
    if (cursor) {
        [cursor set];
        held = YES;
        return;
    }
    if (!held) { return; }
    [NSCursor.arrowCursor set];
    held = NO;
}
