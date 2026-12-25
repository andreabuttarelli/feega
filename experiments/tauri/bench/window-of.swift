import CoreGraphics

let wanted = Int(CommandLine.arguments[1])!
let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]]
for window in windows where window[kCGWindowOwnerPID as String] as? Int == wanted && window[kCGWindowLayer as String] as? Int == 0 {
    print(window[kCGWindowNumber as String]!)
}
