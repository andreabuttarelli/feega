import AppKit
import WebKit

private let handlerName = "feegaPages"
private let captureName = "feegaCapture"
private let playFrameName = "feega-play"
private let popupSize = NSSize(width: 500, height: 640)
private let settleDeadline: TimeInterval = 45
private let quietSeconds = 0.25
private let away: CGFloat = 100_000
private let dotGap: CGFloat = 24
private let moves: NSEvent.EventTypeMask = [.mouseMoved]
private let presses: NSEvent.EventTypeMask = [.leftMouseDown, .rightMouseDown, .otherMouseDown]
private let holds: NSEvent.EventTypeMask = [.leftMouseDragged, .rightMouseDragged, .otherMouseDragged, .leftMouseUp, .rightMouseUp, .otherMouseUp]
private let releases: Set<NSEvent.EventType> = [.leftMouseUp, .rightMouseUp, .otherMouseUp]

private typealias Facts = [String: Any]

private func number(_ facts: Facts, _ name: String) -> CGFloat { (facts[name] as? NSNumber).map { CGFloat($0.doubleValue) } ?? 0 }

private func color(_ found: Any?) -> NSColor? {
    guard let parts = found as? [NSNumber], parts.count == 4 else { return nil }
    let shares = parts.map { CGFloat($0.doubleValue) }
    return NSColor(srgbRed: shares[0], green: shares[1], blue: shares[2], alpha: shares[3])
}

private func literal(_ text: String) -> String {
    String(data: try! JSONSerialization.data(withJSONObject: text, options: .fragmentsAllowed), encoding: .utf8)!
}

private func answer(_ web: WKWebView, _ name: String) -> (Selector, IMP)? {
    let ask = NSSelectorFromString(name)
    return web.responds(to: ask) ? (ask, web.method(for: ask)) : nil
}

private func drawWhenCovered(_ web: WKWebView) {
    guard let (ask, method) = answer(web, "_setWindowOcclusionDetectionEnabled:") else { return }
    typealias Call = @convention(c) (NSObject, Selector, Bool) -> Void
    unsafeBitCast(method, to: Call.self)(web, ask, false)
}

private func draw(_ web: WKWebView, at density: CGFloat) {
    guard let (ask, method) = answer(web, "_setOverrideDeviceScaleFactor:") else { return }
    typealias Call = @convention(c) (NSObject, Selector, CGFloat) -> Void
    unsafeBitCast(method, to: Call.self)(web, ask, density)
}

private final class Plane: NSView {
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
}

private final class Watcher: NSView {
    var gone: (() -> Void)?

    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func viewWillMove(toWindow newWindow: NSWindow?) {
        super.viewWillMove(toWindow: newWindow)
        if newWindow == nil {
            gone?()
        }
    }
}

private final class Dots: NSView {
    override var isFlipped: Bool { true }
    var dot = NSColor.clear {
        didSet { dot != oldValue ? needsDisplay = true : () }
    }

    override func draw(_ dirty: NSRect) {
        dot.setFill()
        for x in stride(from: dotGap / 2, to: bounds.width, by: dotGap) {
            for y in stride(from: dotGap / 2, to: bounds.height, by: dotGap) {
                NSBezierPath(ovalIn: NSRect(x: x - 1, y: y - 1, width: 2, height: 2)).fill()
            }
        }
    }
}

private enum Place: UInt8 { case canvas, editor, play, popup }
private enum Effect: UInt8 { case dialog, print, download, media }
private enum Go: UInt8 { case allow, stay, outside, window }
private enum How: UInt8 { case other, link }

@_silgen_name("feega_guard_may") private func guardMay(_ place: UInt8, _ effect: UInt8) -> Bool
@_silgen_name("feega_guard_follow") private func guardFollow(_ url: UnsafePointer<CChar>, _ current: UnsafePointer<CChar>, _ how: UInt8) -> UInt8
@_silgen_name("feega_guard_editor_top") private func guardEditorTop(_ url: UnsafePointer<CChar>, _ current: UnsafePointer<CChar>, _ source: UInt8, _ how: UInt8) -> UInt8
@_silgen_name("feega_guard_remote") private func guardRemote(_ url: UnsafePointer<CChar>, _ editor: UnsafePointer<CChar>, _ site: UnsafePointer<CChar>, _ how: UInt8) -> UInt8
@_silgen_name("feega_guard_popup") private func guardPopup(_ place: UInt8, _ url: UnsafePointer<CChar>, _ current: UnsafePointer<CChar>, _ how: UInt8) -> UInt8
@_silgen_name("feega_guard_retry") private func guardRetry(_ home: UnsafePointer<CChar>, _ failed: UnsafePointer<CChar>) -> UnsafeMutablePointer<CChar>?
@_silgen_name("feega_guard_free") private func guardFree(_ given: UnsafeMutablePointer<CChar>)
@_silgen_name("feega_guard_page_may_open") private func guardPageMayOpen(_ url: UnsafePointer<CChar>, _ from: UnsafePointer<CChar>) -> Bool
@_silgen_name("feega_guard_shot") private func guardShot(_ url: UnsafePointer<CChar>, _ width: Double, _ height: Double, _ scale: Double) -> Bool
@_silgen_name("feega_guard_snap") private func guardSnap(_ url: UnsafePointer<CChar>, _ width: Double, _ height: Double, _ scale: Double, _ tallest: Double) -> Bool
@_silgen_name("feega_guard_picture") private func guardPicture(_ name: UnsafePointer<CChar>) -> Bool
@_silgen_name("feega_guard_file") private func guardFile(_ name: UnsafePointer<CChar>) -> Bool
@_silgen_name("feega_guard_blocklist") private func guardBlocklist() -> UnsafeMutablePointer<CChar>

private func originOf(_ origin: WKSecurityOrigin) -> String {
    origin.port == 0 ? "\(origin.protocol)://\(origin.host)" : "\(origin.protocol)://\(origin.host):\(origin.port)"
}

private func openOutside(_ url: URL) {
    NSWorkspace.shared.open(url)
}

private func ask(_ alert: NSAlert, over web: WKWebView, then: @escaping (NSApplication.ModalResponse) -> Void) {
    guard let window = web.window else { return then(.cancel) }
    alert.beginSheetModal(for: window, completionHandler: then)
}

private func alertSaying(_ message: String, _ buttons: [String]) -> NSAlert {
    let alert = NSAlert()
    alert.messageText = message
    buttons.forEach { alert.addButton(withTitle: $0) }
    return alert
}

private class Guard: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    func place(of frame: WKFrameInfo) -> Place { .canvas }
    func top(_ url: String, _ web: WKWebView, _ action: WKNavigationAction, _ how: How) -> Go {
        Go(rawValue: guardFollow(url, web.url?.absoluteString ?? "", how.rawValue)) ?? .stay
    }

    func frame(_ url: String, _ current: String, _ how: How) -> Go {
        Go(rawValue: guardFollow(url, current, how.rawValue)) ?? .stay
    }

    private func may(_ effect: Effect, _ frame: WKFrameInfo) -> Bool {
        guardMay(place(of: frame).rawValue, effect.rawValue)
    }

    private func how(_ action: WKNavigationAction) -> How {
        action.navigationType == .linkActivated ? .link : .other
    }

    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload {
            return decisionHandler(may(.download, action.sourceFrame) ? .download : .cancel)
        }
        guard let target = action.targetFrame else { return decisionHandler(.allow) }
        let how = how(action)
        let current = action.sourceFrame.request.url?.absoluteString ?? web.url?.absoluteString ?? ""
        let go = target.isMainFrame ? top(url.absoluteString, web, action, how) : frame(url.absoluteString, current, how)
        if go == .outside {
            openOutside(url)
        }
        go == .allow ? allow(web, action, decisionHandler) : decisionHandler(.cancel)
    }

    func allow(_ web: WKWebView, _ action: WKNavigationAction, _ decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(.allow)
    }

    func webView(_ web: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        guard !response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") else { return decisionHandler(.allow) }
        decisionHandler(guardMay(downloadPlace(response.isForMainFrame).rawValue, Effect.download.rawValue) ? .download : .cancel)
    }

    func downloadPlace(_ mainFrame: Bool) -> Place { .canvas }

    func webView(_ web: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ web: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.nameFieldStringValue = suggestedFilename
        let chosen = { (response: NSApplication.ModalResponse) in
            guard response == .OK, let url = panel.url else { return completionHandler(nil) }
            try? FileManager.default.removeItem(at: url)
            completionHandler(url)
        }
        guard let window = download.webView?.window else { return completionHandler(nil) }
        panel.beginSheetModal(for: window, completionHandler: chosen)
    }

    func webView(_ web: WKWebView, createWebViewWith settings: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures features: WKWindowFeatures) -> WKWebView? {
        let url = action.request.url
        let current = action.sourceFrame.request.url?.absoluteString ?? ""
        let go = Go(rawValue: guardPopup(place(of: action.sourceFrame).rawValue, url?.absoluteString ?? "", current, how(action).rawValue)) ?? .stay
        if go == .outside, let url {
            openOutside(url)
        }
        guard go == .window else { return nil }
        let size = NSSize(width: features.width.map { CGFloat($0.doubleValue) } ?? popupSize.width, height: features.height.map { CGFloat($0.doubleValue) } ?? popupSize.height)
        return Popup(settings, size: size, beside: web.window).web
    }

    func webView(_ web: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard may(.dialog, frame) else { return completionHandler() }
        ask(alertSaying(message, ["OK"]), over: web) { _ in completionHandler() }
    }

    func webView(_ web: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard may(.dialog, frame) else { return completionHandler(false) }
        ask(alertSaying(message, ["OK", "Cancel"]), over: web) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ web: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard may(.dialog, frame) else { return completionHandler(nil) }
        let alert = alertSaying(prompt, ["OK", "Cancel"])
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 260, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        ask(alert, over: web) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    func webView(_ web: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard let window = web.window else { return completionHandler(nil) }
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ web: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(may(.media, frame) ? .grant : .deny)
    }

    @objc(_webView:requestGeolocationPermissionForOrigin:initiatedByFrame:decisionHandler:)
    func geolocation(_ web: WKWebView, origin: WKSecurityOrigin, frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(may(.media, frame) ? .grant : .deny)
    }

    @objc(_webView:printFrame:pdfFirstPageSize:completionHandler:)
    func printFrame(_ web: WKWebView, handle: NSObject, size: CGSize, completionHandler: @escaping () -> Void) {
        let ask = NSSelectorFromString("_printOperationWithPrintInfo:forFrame:")
        guard guardMay(printPlace().rawValue, Effect.print.rawValue), let window = web.window, web.responds(to: ask), let operation = web.perform(ask, with: NSPrintInfo.shared, with: handle)?.takeUnretainedValue() as? NSPrintOperation else { return completionHandler() }
        operation.view?.frame = web.bounds
        operation.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
        completionHandler()
    }

    func printPlace() -> Place { .canvas }
}

private var popups: [Popup] = []

private final class Popup: Guard, NSWindowDelegate {
    let web: WKWebView
    private let window: NSWindow
    private var titled: NSKeyValueObservation?

    init(_ settings: WKWebViewConfiguration, size: NSSize, beside: NSWindow?) {
        settings.userContentController = WKUserContentController()
        web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: settings)
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.delegate = self
        web.navigationDelegate = self
        web.uiDelegate = self
        titled = web.observe(\.url) { [weak window] web, _ in window?.title = web.url?.host ?? "" }
        beside.map { window.setFrameOrigin(NSPoint(x: $0.frame.midX - size.width / 2, y: $0.frame.midY - size.height / 2)) }
        window.makeKeyAndOrderFront(nil)
        popups.append(self)
    }

    override func place(of frame: WKFrameInfo) -> Place { .popup }
    override func downloadPlace(_ mainFrame: Bool) -> Place { .popup }
    override func printPlace() -> Place { .popup }

    func webViewDidClose(_ web: WKWebView) {
        window.close()
    }

    func windowWillClose(_ notification: Notification) {
        titled = nil
        popups.removeAll { $0 === self }
    }
}

private var remoteGuards: [RemoteGuard] = []

private final class RemoteGuard: Guard {
    private let editorOrigin: String
    private let siteOrigin: String
    private weak var view: WKWebView?

    init(_ web: WKWebView, editorOrigin: String, siteOrigin: String) {
        self.editorOrigin = editorOrigin
        self.siteOrigin = siteOrigin
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        view = web
    }

    var ended: Bool { view == nil }

    override func place(of frame: WKFrameInfo) -> Place { .editor }

    override func downloadPlace(_ mainFrame: Bool) -> Place { .editor }

    override func printPlace() -> Place { .editor }

    override func top(_ url: String, _ web: WKWebView, _ action: WKNavigationAction, _ how: How) -> Go {
        Go(rawValue: guardRemote(url, editorOrigin, siteOrigin, how.rawValue)) ?? .stay
    }

    override func frame(_ url: String, _ current: String, _ how: How) -> Go {
        Go(rawValue: guardRemote(url, editorOrigin, siteOrigin, how.rawValue)) ?? .stay
    }
}

@_cdecl("feega_remote_attach")
public func remoteAttach(_ raw: UnsafeRawPointer, _ editor: UnsafePointer<CChar>, _ site: UnsafePointer<CChar>) {
    let web = Unmanaged<WKWebView>.fromOpaque(raw).takeUnretainedValue()
    let keeper = RemoteGuard(web, editorOrigin: String(cString: editor), siteOrigin: String(cString: site))
    remoteGuards.removeAll { $0.ended }
    remoteGuards.append(keeper)
}

private final class EditorGuard: Guard {
    var playing = false
    private let inner: WKNavigationDelegate?

    init(_ editor: WKWebView) {
        inner = editor.navigationDelegate
        super.init()
        editor.navigationDelegate = self
        editor.uiDelegate = self
    }

    override func place(of frame: WKFrameInfo) -> Place {
        if frame.isMainFrame {
            return .editor
        }
        return playing ? .play : .canvas
    }

    override func downloadPlace(_ mainFrame: Bool) -> Place { mainFrame ? .editor : playing ? .play : .canvas }
    override func printPlace() -> Place { playing ? .play : .canvas }

    override func top(_ url: String, _ web: WKWebView, _ action: WKNavigationAction, _ how: How) -> Go {
        Go(rawValue: guardEditorTop(url, web.url?.absoluteString ?? "", place(of: action.sourceFrame).rawValue, how.rawValue)) ?? .stay
    }

    override func allow(_ web: WKWebView, _ action: WKNavigationAction, _ decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let ask = inner?.webView(_:decidePolicyFor:decisionHandler:) as ((WKWebView, WKNavigationAction, @escaping (WKNavigationActionPolicy) -> Void) -> Void)? else { return decisionHandler(.allow) }
        ask(web, action, decisionHandler)
    }

    func webView(_ web: WKWebView, didCommit navigation: WKNavigation!) {
        inner?.webView?(web, didCommit: navigation)
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        inner?.webView?(web, didFinish: navigation)
    }

    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        inner?.webViewWebContentProcessDidTerminate?(web)
    }
}

private final class Page: Guard {
    private let home: URL
    let id: String
    let web: WKWebView
    let holder = Plane()
    let proxy: WKFrameInfo
    let onload: () -> Void
    var origin = NSPoint.zero
    var scale: CGFloat = 1
    var takes = false
    var shown = false
    private var density: CGFloat = 0

    init(id: String, name: String, url: URL, proxy: WKFrameInfo, editor: WKWebView, script: String, listener: WKScriptMessageHandler, onload: @escaping () -> Void) {
        self.id = id
        self.proxy = proxy
        self.onload = onload
        home = url
        let settings = WKWebViewConfiguration()
        settings.mediaTypesRequiringUserActionForPlayback = .all
        settings.websiteDataStore = editor.configuration.websiteDataStore
        settings.preferences = editor.configuration.preferences
        settings.userContentController.add(listener, name: handlerName)
        settings.userContentController.addUserScript(WKUserScript(source: script.replacingOccurrences(of: "NAME", with: literal(name)), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: away, y: away, width: 1, height: 1), configuration: settings)
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        drawWhenCovered(web)
        holder.wantsLayer = true
        holder.alphaValue = 0
        holder.addSubview(web)
        web.load(URLRequest(url: url))
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) { onload() }

    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let failed = ((error as NSError).userInfo[NSURLErrorFailingURLErrorKey] as? URL)?.absoluteString ?? ""
        guard let next = guardRetry(home.absoluteString, failed) else { return onload() }
        defer { guardFree(next) }
        URL(string: String(cString: next)).map { _ = web.load(URLRequest(url: $0)) }
    }

    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.reload() }

    func place(_ facts: Facts, in stage: NSRect) {
        let size = NSSize(width: max(1, number(facts, "pageWidth")), height: max(1, number(facts, "pageHeight")))
        if web.frame.size != size {
            web.setFrameSize(size)
        }
        scale = max(0.001, number(facts, "width") / size.width)
        origin = NSPoint(x: number(facts, "x"), y: number(facts, "y"))
        takes = facts["takes"] as? Bool ?? false
        shown = facts["shown"] as? Bool ?? false
        holder.alphaValue = shown ? 1 : 0
        holder.isHidden = facts["away"] as? Bool ?? false
        holder.frame = NSRect(origin: .zero, size: stage.size)
        let shift = CATransform3DMakeTranslation(origin.x - stage.minX, origin.y - stage.minY, 0)
        holder.layer!.sublayerTransform = CATransform3DTranslate(CATransform3DScale(shift, scale, scale, 1), -away, -away, 0)
    }

    func sharpen(_ backing: CGFloat) {
        let wanted = min(backing, max(0.5, (scale * backing * 4).rounded(.up) / 4))
        guard shown, wanted != density else { return }
        density = wanted
        draw(web, at: wanted)
    }

    func hear(_ data: String, from origin: String) {
        web.evaluateJavaScript("window.feegaDown?.(\(data), \(literal(origin)))")
    }

    func windowPoint(_ at: NSPoint) -> NSPoint {
        web.convert(NSPoint(x: (at.x - origin.x) / scale, y: (at.y - origin.y) / scale), to: nil)
    }

    func close() {
        web.stopLoading()
        web.configuration.userContentController.removeAllScriptMessageHandlers()
        holder.removeFromSuperview()
    }
}

private let settledScript = """
const limit = new Promise((done) => setTimeout(done, 3000));
const settled = (async () => {
  if (document.readyState !== 'complete') {
    await new Promise((done) => addEventListener('load', done, { once: true }));
  }
  await new Promise((done) => {
    let timer;
    const finish = () => (observer.disconnect(), done());
    const arm = () => (clearTimeout(timer), (timer = setTimeout(finish, 500)));
    const observer = new MutationObserver(arm);
    observer.observe(document, { subtree: true, childList: true });
    setTimeout(finish, 2000);
    arm();
  });
  await document.fonts.ready;
  await Promise.all([...document.images].map((image) => (image.complete ? null : image.decode().catch(() => null))));
})();
await Promise.race([settled, limit]);
"""

private let readingScript = """
(() => {
  const reads = (method) => ['GET', 'HEAD', 'OPTIONS'].includes(String(method ?? 'GET').toUpperCase());
  const blocked = () => Promise.reject(new TypeError('Blocked while a picture is taken'));
  const fetching = window.fetch;
  window.fetch = (input, init) => (reads(init?.method ?? input?.method) ? fetching(input, init) : blocked());
  const opening = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, ...rest) {
    return opening.call(this, reads(method) ? method : 'BLOCKED', ...rest);
  };
  const sending = XMLHttpRequest.prototype.send;
  let refused = false;
  XMLHttpRequest.prototype.send = function (body) {
    return this.readyState === 1 && !refused ? sending.call(this, body) : undefined;
  };
  navigator.sendBeacon = () => true;
  HTMLFormElement.prototype.submit = () => undefined;
  addEventListener('submit', (event) => event.preventDefault(), true);
})();
"""

private enum PictureKind { case frame, page }

private final class Shot: Guard {
    private var done: ((Any?) -> Void)?
    private var web: WKWebView?
    private let kind: PictureKind
    private let facts: Facts

    init(_ kind: PictureKind, _ facts: Facts, over editor: WKWebView, rules: WKContentRuleList?, done: @escaping (Any?) -> Void) {
        self.kind = kind
        self.facts = facts
        self.done = done
        super.init()
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = editor.configuration.websiteDataStore
        settings.mediaTypesRequiringUserActionForPlayback = .all
        rules.map { settings.userContentController.add($0) }
        if kind == .page {
            settings.userContentController.addUserScript(WKUserScript(source: readingScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        }
        let web = WKWebView(frame: NSRect(x: -away, y: 0, width: number(facts, "width").rounded(.up), height: number(facts, "height").rounded(.up)), configuration: settings)
        web.navigationDelegate = self
        web.uiDelegate = self
        if kind == .frame {
            web.setValue(false, forKey: "drawsBackground")
        }
        drawWhenCovered(web)
        draw(web, at: number(facts, "scale"))
        editor.superview?.addSubview(web, positioned: .below, relativeTo: nil)
        self.web = web
        DispatchQueue.main.asyncAfter(deadline: .now() + settleDeadline) { [weak self] in self?.end(nil) }
        URL(string: facts["url"] as? String ?? "").map { _ = web.load(URLRequest(url: $0)) }
    }

    override func top(_ url: String, _ web: WKWebView, _ action: WKNavigationAction, _ how: How) -> Go {
        ["GET", "HEAD"].contains(action.request.httpMethod ?? "GET") && how == .other ? super.top(url, web, action, how) : .stay
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        web.callAsyncJavaScript(settledScript, in: nil, in: .page) { [weak self] _ in self?.dress() }
    }

    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        end(nil)
    }

    private func dress() {
        let messages = facts["messages"] as? [Facts] ?? []
        guard let web, !messages.isEmpty else { return measure() }
        web.callAsyncJavaScript("messages.forEach((m) => window.postMessage(m, '*')); await new Promise((done) => setTimeout(done, 300));", arguments: ["messages": messages], in: nil, in: .page) { [weak self] _ in self?.measure() }
    }

    private func measure() {
        guard let web, kind == .page else { return take(0, capped: false) }
        web.evaluateJavaScript("document.documentElement.scrollHeight") { [weak self] found, _ in
            guard let self, let web = self.web else { return }
            let whole = CGFloat((found as? NSNumber)?.doubleValue ?? 0)
            let shown = min(max(whole, web.frame.height), number(self.facts, "maxHeight"))
            web.setFrameSize(NSSize(width: web.frame.width, height: shown))
            web.callAsyncJavaScript("await new Promise((done) => setTimeout(done, 300));", in: nil, in: .page) { [weak self] _ in self?.take(shown, capped: whole > shown) }
        }
    }

    private func take(_ height: CGFloat, capped: Bool) {
        guard let web else { return }
        let scale = number(facts, "scale")
        let size = web.frame.size
        let settings = WKSnapshotConfiguration()
        web.takeSnapshot(with: settings) { [weak self] image, _ in
            guard let self else { return }
            guard let png = image.flatMap({ encoded($0, width: Int((size.width * scale).rounded()), height: Int((size.height * scale).rounded())) }) else { return self.end(nil) }
            self.end(self.kind == .frame ? png : ["png": png, "height": Int(height), "capped": capped] as Facts)
        }
    }

    private func end(_ result: Any?) {
        guard let done else { return }
        self.done = nil
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
        done(result)
    }
}

private func encoded(_ image: NSImage, width: Int, height: Int) -> String? {
    guard width > 0, height > 0, let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0), let context = NSGraphicsContext(bitmapImageRep: bitmap) else { return nil }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.imageInterpolation = .high
    image.draw(in: NSRect(x: 0, y: 0, width: width, height: height))
    NSGraphicsContext.restoreGraphicsState()
    return bitmap.representation(using: .png, properties: [:])?.base64EncodedString()
}

private final class Pictures: NSObject, WKScriptMessageHandlerWithReply {
    private weak var editor: WKWebView?
    private var saved: Set<String> = []
    private var lane: [() -> Void] = []
    private var shot: Shot?
    private var rules: WKContentRuleList?

    init(editor: WKWebView) {
        self.editor = editor
        super.init()
        let list = guardBlocklist()
        defer { guardFree(list) }
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "feega-visits", encodedContentRuleList: String(cString: list)) { [weak self] found, _ in self?.rules = found }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.webView === editor, message.frameInfo.isMainFrame, let body = message.body as? Facts, let act = body["act"] as? String else { return replyHandler(nil, "refused") }
        let facts = body["ask"] as? Facts ?? [:]
        let url = facts["url"] as? String ?? ""
        let width = Double(number(facts, "width"))
        let height = Double(number(facts, "height"))
        let scale = Double(number(facts, "scale"))
        if act == "frame", guardShot(url, width, height, scale) {
            return queue(.frame, facts, replyHandler)
        }
        if act == "page", guardSnap(url, width, height, scale, Double(number(facts, "maxHeight"))), rules != nil {
            return queue(.page, facts, replyHandler)
        }
        if act == "save" {
            return save(facts, replyHandler)
        }
        if act == "reveal", let file = body["ask"] as? String, saved.contains(file) {
            NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: file)])
        }
        replyHandler(nil, nil)
    }

    private func queue(_ kind: PictureKind, _ facts: Facts, _ reply: @escaping (Any?, String?) -> Void) {
        lane.append { [weak self] in
            guard let self, let editor = self.editor else { return reply(nil, nil) }
            self.shot = Shot(kind, facts, over: editor, rules: kind == .page ? self.rules : nil) { [weak self] result in
                reply(result, nil)
                self?.next()
            }
        }
        if shot == nil {
            next()
        }
    }

    private func next() {
        shot = nil
        if !lane.isEmpty {
            lane.removeFirst()()
        }
    }

    private func save(_ facts: Facts, _ reply: @escaping (Any?, String?) -> Void) {
        let name = ((facts["name"] as? String ?? "") as NSString).lastPathComponent
        let data = (facts["data"] as? String) ?? (facts["png"] as? String)
        guard guardFile(name) || guardPicture(name), let bytes = data.flatMap({ Data(base64Encoded: $0) }), !bytes.isEmpty, let window = editor?.window else { return reply(["ok": false, "reason": "Could not save the file."], nil) }
        let panel = NSSavePanel()
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.nameFieldStringValue = name
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let url = panel.url else { return reply(["ok": false, "cancelled": true], nil) }
            guard (try? bytes.write(to: url)) != nil else { return reply(["ok": false, "reason": "Could not save the file."], nil) }
            self?.saved.insert(url.path)
            reply(["ok": true, "file": url.path], nil)
        }
    }
}

private enum Showing: UInt8 { case hidden, front, under }

private final class Pages: NSObject, WKScriptMessageHandler {
    private let editor: WKWebView
    private let pageScript: String
    private let stage = Plane()
    private let dots = Dots()
    private var pages: [String: Page] = [:]
    private var over: String?
    private var holding: String?
    private var aims = 0
    private var waiting: [NSEvent] = []
    private var settling: Timer?
    private var watching: Any?
    private var shown = true
    private var deaf = false
    private var lastRoom: Facts?
    private var hasRoom = false
    private var cut: [Facts] = []
    private var behind: NSColor?
    private var watcher: Watcher?
    private let guarding: EditorGuard
    private let pictures: Pictures

    init(editor: WKWebView, editorScript: String, pageScript: String) {
        self.editor = editor
        self.pageScript = pageScript
        guarding = EditorGuard(editor)
        pictures = Pictures(editor: editor)
        super.init()
        let content = editor.configuration.userContentController
        content.add(self, name: handlerName)
        content.addScriptMessageHandler(pictures, contentWorld: .page, name: captureName)
        content.addUserScript(WKUserScript(source: editorScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        editor.setValue(false, forKey: "drawsBackground")
        editor.superview!.wantsLayer = true
        stage.wantsLayer = true
        stage.layer!.masksToBounds = true
        stage.addSubview(dots)
        editor.superview!.addSubview(stage, positioned: .below, relativeTo: editor)
        shown = !editor.isHiddenOrHasHiddenAncestor
        stage.isHidden = !shown
        let watch = Watcher(frame: .zero)
        watch.gone = { [weak self] in DispatchQueue.main.async { self?.end() } }
        editor.addSubview(watch)
        watcher = watch
        watching = NSEvent.addLocalMonitorForEvents(matching: moves.union(presses).union(holds).union(.scrollWheel)) { [weak self] event in
            guard let self else { return event }
            return self.pass(event)
        }
    }

    func owns(_ web: WKWebView) -> Bool { editor === web }

    var layers: [NSView] { [stage, editor] }

    func show(_ showing: Showing) {
        shown = showing != .hidden
        deaf = showing == .under
        stage.isHidden = !shown || !hasRoom
        if shown {
            applyBehind()
            lastRoom.map(paint)
        }
        if !shown || deaf {
            holding = nil
            over = nil
            waiting = []
        }
    }

    private func applyBehind() {
        editor.superview?.layer?.backgroundColor = behind?.cgColor
    }

    private func end() {
        watching.map(NSEvent.removeMonitor)
        watching = nil
        watcher?.gone = nil
        watcher?.removeFromSuperview()
        watcher = nil
        pages.values.forEach { $0.close() }
        pages = [:]
        stage.removeFromSuperview()
        editor.configuration.userContentController.removeAllScriptMessageHandlers()
        attached.removeAll { $0 === self }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let facts = message.body as? Facts, let act = facts["act"] as? String else { return }
        if message.webView === editor {
            fromEditor(act, facts, message.frameInfo)
            return
        }
        guard let page = pages.values.first(where: { $0.web === message.webView }) else { return }
        if act == "up", let data = facts["data"] as? String {
            editor.evaluateJavaScript("window.feegaUp?.(\(data))", in: page.proxy, in: .page)
        }
        if act == "focus", page.takes, shown {
            editor.window?.makeFirstResponder(page.web)
        }
    }

    private func fromEditor(_ act: String, _ facts: Facts, _ frame: WKFrameInfo) {
        if act == "place" && frame.isMainFrame {
            guarding.playing = facts["playing"] as? Bool ?? false
            place(facts)
            return
        }
        guard let id = facts["id"] as? String else { return }
        let from = originOf(frame.securityOrigin)
        if act == "open", let url = (facts["url"] as? String).flatMap(URL.init(string:)), guardPageMayOpen(url.absoluteString, from) {
            open(id, name: facts["name"] as? String ?? "", url: url, proxy: frame)
        }
        if act == "down", let data = facts["data"] as? String, let origin = facts["origin"] as? String, let page = pages[id], originOf(page.proxy.securityOrigin) == from {
            page.hear(data, from: origin)
        }
    }

    private func open(_ id: String, name: String, url: URL, proxy: WKFrameInfo) {
        pages[id]?.close()
        let page = Page(id: id, name: name, url: url, proxy: proxy, editor: editor, script: pageScript, listener: self) { [weak self] in
            self?.editor.evaluateJavaScript("window.feegaNativePages?.loaded(\(literal(id)))")
        }
        pages[id] = page
        stage.addSubview(page.holder)
        editor.evaluateJavaScript("window.dispatchEvent(new Event('resize'))")
    }

    private var topInset: CGFloat {
        guard let window = editor.window else { return 0 }
        return max(0, editor.convert(editor.bounds, to: nil).maxY - window.contentLayoutRect.maxY)
    }

    private func place(_ facts: Facts) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        let found = facts["pages"] as? [Facts] ?? []
        let ids = Set(found.compactMap { $0["id"] as? String })
        for (id, page) in pages where !ids.contains(id) {
            page.close()
            pages[id] = nil
        }
        behind = color(facts["behind"])
        if shown {
            applyBehind()
        }
        cut = facts["cut"] as? [Facts] ?? []
        let room = facts["stage"] as? Facts
        hasRoom = room != nil
        lastRoom = room
        stage.isHidden = !shown || !hasRoom
        if let room {
            let box = boxOf(room)
            paint(room)
            for facts in found {
                (facts["id"] as? String).flatMap { pages[$0] }?.place(facts, in: box)
            }
        } else {
            pages.values.forEach { $0.holder.isHidden = true }
        }
        CATransaction.commit()
        guard shown else { return }
        if let focused = pages.values.first(where: { editor.window?.firstResponder === $0.web }), !focused.takes {
            editor.window?.makeFirstResponder(editor)
        }
        over = over.flatMap { pages[$0]?.takes == true ? $0 : nil }
        settling?.invalidate()
        settling = Timer.scheduledTimer(withTimeInterval: quietSeconds, repeats: false) { [weak self] _ in self?.sharpen() }
    }

    private func boxOf(_ room: Facts) -> NSRect {
        NSRect(x: number(room, "x"), y: number(room, "y"), width: number(room, "width"), height: number(room, "height"))
    }

    private func paint(_ room: Facts) {
        let box = boxOf(room)
        let top = box.minY + topInset
        let parent = editor.superview!
        let place = NSRect(x: editor.frame.minX + box.minX, y: parent.isFlipped ? editor.frame.minY + top : editor.frame.maxY - top - box.height, width: box.width, height: box.height)
        if stage.frame != place {
            stage.frame = place
            dots.frame = NSRect(origin: .zero, size: place.size)
        }
        stage.layer!.backgroundColor = color(room["ink"])?.cgColor
        stage.layer!.cornerRadius = number(room, "radius")
        dots.dot = color(room["dot"]) ?? .clear
        stage.layer!.mask = cut.isEmpty ? nil : around(cut, in: box)
    }

    private func around(_ cut: [Facts], in box: NSRect) -> CALayer {
        let path = CGMutablePath()
        path.addRect(NSRect(origin: .zero, size: box.size))
        for hole in cut {
            let place = NSRect(x: number(hole, "x") - box.minX, y: number(hole, "y") - box.minY, width: number(hole, "w"), height: number(hole, "h"))
            let corners = [NSPoint(x: place.minX, y: place.minY), NSPoint(x: place.maxX, y: place.minY), NSPoint(x: place.maxX, y: place.maxY), NSPoint(x: place.minX, y: place.maxY)]
            let radii = (hole["corners"] as? [NSNumber] ?? []).map { CGFloat(truncating: $0) }
            path.move(to: NSPoint(x: place.minX, y: place.midY))
            for (at, radius) in radii.enumerated() {
                path.addArc(tangent1End: corners[at], tangent2End: corners[(at + 1) % corners.count], radius: radius)
            }
            path.closeSubpath()
        }
        let mask = CAShapeLayer()
        mask.frame = NSRect(origin: .zero, size: box.size)
        mask.fillRule = .evenOdd
        mask.path = path
        return mask
    }

    private func sharpen() {
        let backing = editor.window?.backingScaleFactor ?? 2
        pages.values.forEach { $0.sharpen(backing) }
    }

    private func pointIn(_ event: NSEvent) -> NSPoint {
        let inside = editor.convert(event.locationInWindow, from: nil)
        return NSPoint(x: inside.x, y: (editor.isFlipped ? inside.y : editor.bounds.height - inside.y) - topInset)
    }

    private func pass(_ event: NSEvent) -> NSEvent? {
        guard shown, !deaf, !editor.isHiddenOrHasHiddenAncestor, (event.window === editor.window || event.window == nil), pages.values.contains(where: { $0.takes }) || holding != nil else { return event }
        if holding == nil, !editor.bounds.contains(editor.convert(event.locationInWindow, from: nil)) {
            over = nil
            return event
        }
        if event.type == .mouseMoved {
            aim(pointIn(event), event)
        } else if event.type != .scrollWheel, holding == nil, aims > 0 {
            waiting.append(event)
            return nil
        }
        return taken(event) ? nil : event
    }

    private func taken(_ event: NSEvent) -> Bool {
        guard shown else { return false }
        let at = pointIn(event)
        let pressed = presses.contains(NSEvent.EventTypeMask(type: event.type))
        guard let id = holding ?? over, let page = pages[id] else {
            if pressed, editor.window?.firstResponder !== editor {
                editor.window?.makeFirstResponder(editor)
            }
            return false
        }
        if event.type == .scrollWheel {
            scroll(page, event, at)
            return false
        }
        if pressed {
            holding = id
            editor.window?.makeFirstResponder(page.web)
        }
        if releases.contains(event.type) {
            holding = nil
        }
        send(event, to: page, at: at)
        return true
    }

    private func releaseWaiting() {
        let late = waiting
        waiting = []
        for event in late where !taken(event) {
            editor.window?.sendEvent(event)
        }
    }

    private func aim(_ at: NSPoint, _ event: NSEvent) {
        aims += 1
        editor.evaluateJavaScript("window.feegaNativePages?.at(\(at.x), \(at.y))") { [weak self] found, _ in
            guard let self else { return }
            let next = (found as? String).flatMap { self.pages[$0]?.takes == true ? $0 : nil }
            if let left = self.over, left != next, let page = self.pages[left] {
                self.send(event, to: page, at: NSPoint(x: page.origin.x - 10, y: page.origin.y - 10))
            }
            self.over = next
            self.aims -= 1
            self.aims == 0 ? self.releaseWaiting() : ()
        }
    }

    private func scroll(_ page: Page, _ event: NSEvent, _ at: NSPoint) {
        guard event.modifierFlags.isDisjoint(with: [.command, .control]), let raw = event.cgEvent?.copy(), let window = editor.window, let first = NSScreen.screens.first else { return }
        let spot = window.convertPoint(toScreen: page.windowPoint(at))
        raw.location = CGPoint(x: spot.x, y: first.frame.height - spot.y)
        if let moved = NSEvent(cgEvent: raw) {
            page.web.scrollWheel(with: moved)
        }
    }

    private func send(_ event: NSEvent, to page: Page, at: NSPoint) {
        let pressed = event.type == .mouseMoved ? 0 : event.clickCount
        guard let moved = NSEvent.mouseEvent(with: event.type, location: page.windowPoint(at), modifierFlags: event.modifierFlags, timestamp: event.timestamp, windowNumber: event.windowNumber, context: nil, eventNumber: event.type == .mouseMoved ? 0 : event.eventNumber, clickCount: pressed, pressure: event.type == .mouseMoved ? 0 : event.pressure) else { return }
        switch event.type {
        case .leftMouseDown: page.web.mouseDown(with: moved)
        case .leftMouseUp: page.web.mouseUp(with: moved)
        case .leftMouseDragged: page.web.mouseDragged(with: moved)
        case .rightMouseDown: page.web.rightMouseDown(with: moved)
        case .rightMouseUp: page.web.rightMouseUp(with: moved)
        case .rightMouseDragged: page.web.rightMouseDragged(with: moved)
        case .otherMouseDown: page.web.otherMouseDown(with: moved)
        case .otherMouseUp: page.web.otherMouseUp(with: moved)
        case .otherMouseDragged: page.web.otherMouseDragged(with: moved)
        default: page.web.mouseMoved(with: moved)
        }
    }
}

private var attached: [Pages] = []

@_cdecl("feega_pages_attach")
public func attach(_ editor: UnsafeRawPointer, _ editorScript: UnsafePointer<CChar>, _ pageScript: UnsafePointer<CChar>) {
    let web = Unmanaged<WKWebView>.fromOpaque(editor).takeUnretainedValue()
    tellDrops(of: web)
    attached.append(Pages(editor: web, editorScript: String(cString: editorScript), pageScript: String(cString: pageScript)))
}

@_cdecl("feega_pages_visible")
public func pagesVisible(_ editor: UnsafeRawPointer, _ visible: UInt8) {
    let web = Unmanaged<WKWebView>.fromOpaque(editor).takeUnretainedValue()
    attached.first { $0.owns(web) }?.show(visible == 0 ? .hidden : .front)
}

private final class Ranks {
    let of: [ObjectIdentifier: Int]
    init(_ views: [NSView]) { of = Dictionary(uniqueKeysWithValues: views.enumerated().map { (ObjectIdentifier($1), $0) }) }
}

private func stack(_ views: [NSView], in parent: NSView) {
    var order = parent.subviews
    let slots = order.indices.filter { views.contains(order[$0]) }
    zip(slots, views).forEach { order[$0] = $1 }
    guard order != parent.subviews else { return }
    let ranks = Ranks(order)
    parent.sortSubviews({ one, other, context in
        let ranks = Unmanaged<Ranks>.fromOpaque(context!).takeUnretainedValue()
        let (first, second) = (ranks.of[ObjectIdentifier(one)] ?? 0, ranks.of[ObjectIdentifier(other)] ?? 0)
        return first < second ? .orderedAscending : first > second ? .orderedDescending : .orderedSame
    }, context: Unmanaged.passUnretained(ranks).toOpaque())
    withExtendedLifetime(ranks) {}
}

private func fill(_ web: WKWebView, _ parent: NSView) {
    web.autoresizingMask = [.width, .height]
    web.frame = parent.bounds
}

@_cdecl("feega_seat")
public func seat(_ page: UnsafeRawPointer, _ shell: UnsafeRawPointer?, _ left: Double, _ top: Double, _ right: Double, _ bottom: Double, _ over: UInt8) {
    let web = Unmanaged<WKWebView>.fromOpaque(page).takeUnretainedValue()
    guard let parent = web.superview else { return }
    let front = attached.first { $0.owns(web) }
    guard let around = shell.map({ Unmanaged<WKWebView>.fromOpaque($0).takeUnretainedValue() }) else {
        fill(web, parent)
        front?.show(.front)
        return
    }
    fill(around, parent)
    let bar = parent.window.map { max(0, parent.bounds.height - $0.contentLayoutRect.height) } ?? 0
    let size = NSSize(width: max(0, parent.bounds.width - left - right), height: max(0, parent.bounds.height - bar - top - bottom))
    web.autoresizingMask = [.width, .height]
    web.frame = NSRect(origin: NSPoint(x: left, y: parent.isFlipped ? bar + top : bottom), size: size)
    let back = attached.first { $0.owns(around) }
    let (pageLayers, shellLayers) = (front?.layers ?? [web], back?.layers ?? [around])
    stack(over != 0 ? pageLayers + shellLayers : shellLayers + pageLayers, in: parent)
    back?.show(.hidden)
    front?.show(over != 0 ? .under : .front)
}
