import AppKit
import WebKit

private let editors = NSHashTable<WKWebView>.weakObjects()
private var listening = false

private func dropped(_ url: URL) -> [String: Any] {
    let facts = try? url.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
    let modified = (facts?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000
    return ["name": url.lastPathComponent, "size": facts?.fileSize ?? -1, "modified": modified, "path": url.path]
}

private func tell(_ view: AnyObject, _ drag: NSDraggingInfo) {
    guard let web = view as? WKWebView, editors.contains(web), drag.draggingSource == nil else { return }
    let urls = drag.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
    guard let said = try? JSONSerialization.data(withJSONObject: urls.map(dropped)), let files = String(data: said, encoding: .utf8) else { return }
    web.evaluateJavaScript("window.feegaDropped?.(\(files))")
}

func tellDrops(of editor: WKWebView) {
    editors.add(editor)
    let perform = #selector(NSDraggingDestination.performDragOperation(_:))
    guard !listening, let method = class_getInstanceMethod(type(of: editor), perform) else { return }
    listening = true
    typealias Perform = @convention(c) (AnyObject, Selector, NSDraggingInfo) -> Bool
    let inner = unsafeBitCast(method_getImplementation(method), to: Perform.self)
    let told: @convention(block) (AnyObject, NSDraggingInfo) -> Bool = { view, drag in
        tell(view, drag)
        return inner(view, perform, drag)
    }
    method_setImplementation(method, imp_implementationWithBlock(told))
}
