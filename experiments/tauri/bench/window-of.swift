import CoreGraphics

let wanted = Int(CommandLine.arguments[1])!
let windows = CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as! [[String: Any]]
let area = { (window: [String: Any]) -> CGFloat in
    let bounds = CGRect(dictionaryRepresentation: window[kCGWindowBounds as String] as! CFDictionary)!
    return bounds.width * bounds.height
}
let mine = windows.filter { $0[kCGWindowOwnerPID as String] as? Int == wanted && $0[kCGWindowLayer as String] as? Int == 0 }
if let largest = mine.max(by: { area($0) < area($1) }) {
    print(largest[kCGWindowNumber as String]!)
}
