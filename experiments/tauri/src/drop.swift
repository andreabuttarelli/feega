import AppKit
import WebKit

private let editors = NSHashTable<WKWebView>.weakObjects()
private var listening = false
private var heard: FoldersHeard?

typealias FoldersHeard = @convention(c) (UnsafePointer<CChar>) -> Void

@_cdecl("feega_drop_listen")
func listenForFolders(_ told: @escaping FoldersHeard) {
    heard = told
}

private func isFolder(_ url: URL) -> Bool {
    var folder: ObjCBool = false
    return FileManager.default.fileExists(atPath: url.path, isDirectory: &folder) && folder.boolValue
}

private func json(_ value: Any) -> String? {
    (try? JSONSerialization.data(withJSONObject: value)).flatMap { String(data: $0, encoding: .utf8) }
}

private func dropped(_ url: URL) -> [String: Any] {
    let facts = try? url.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
    let modified = (facts?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000
    return ["name": url.lastPathComponent, "size": facts?.fileSize ?? -1, "modified": modified, "path": url.path, "folder": isFolder(url)]
}

private func tell(_ view: AnyObject, _ drag: NSDraggingInfo) {
    guard let web = view as? WKWebView, editors.contains(web), !web.isHiddenOrHasHiddenAncestor, drag.draggingSource == nil else { return }
    let urls = drag.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
    guard let files = json(urls.map(dropped)) else { return }
    web.evaluateJavaScript("window.feegaDropped?.(\(files))")
    let folders = urls.filter(isFolder).map(\.path)
    guard !folders.isEmpty, let said = json(folders) else { return }
    said.withCString { heard?($0) }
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
