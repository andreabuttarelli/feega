import AppKit
import WebKit

private let handlerName = "feegaPages"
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

private final class Page: NSObject, WKNavigationDelegate {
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
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = editor.configuration.websiteDataStore
        settings.preferences = editor.configuration.preferences
        settings.userContentController.add(listener, name: handlerName)
        settings.userContentController.addUserScript(WKUserScript(source: script.replacingOccurrences(of: "NAME", with: literal(name)), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: away, y: away, width: 1, height: 1), configuration: settings)
        super.init()
        web.navigationDelegate = self
        drawWhenCovered(web)
        holder.wantsLayer = true
        holder.alphaValue = 0
        holder.addSubview(web)
        web.load(URLRequest(url: url))
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) { onload() }
    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { onload() }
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

    init(editor: WKWebView, editorScript: String, pageScript: String) {
        self.editor = editor
        self.pageScript = pageScript
        super.init()
        let content = editor.configuration.userContentController
        content.add(self, name: handlerName)
        content.addUserScript(WKUserScript(source: editorScript, injectionTime: .atDocumentStart, forMainFrameOnly: false))
        editor.setValue(false, forKey: "drawsBackground")
        editor.superview!.wantsLayer = true
        stage.wantsLayer = true
        stage.layer!.masksToBounds = true
        stage.addSubview(dots)
        editor.superview!.addSubview(stage, positioned: .below, relativeTo: editor)
        watching = NSEvent.addLocalMonitorForEvents(matching: moves.union(presses).union(holds).union(.scrollWheel)) { [weak self] event in
            guard let self else { return event }
            return self.pass(event)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(end), name: NSWindow.willCloseNotification, object: editor.window)
    }

    @objc private func end() {
        watching.map(NSEvent.removeMonitor)
        watching = nil
        pages.values.forEach { $0.close() }
        pages = [:]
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
        if act == "focus", page.takes {
            editor.window?.makeFirstResponder(page.web)
        }
    }

    private func fromEditor(_ act: String, _ facts: Facts, _ frame: WKFrameInfo) {
        if act == "place" && frame.isMainFrame {
            place(facts)
            return
        }
        guard let id = facts["id"] as? String else { return }
        if act == "open", let url = (facts["url"] as? String).flatMap(URL.init(string:)) {
            open(id, name: facts["name"] as? String ?? "", url: url, proxy: frame)
        }
        if act == "down", let data = facts["data"] as? String, let origin = facts["origin"] as? String {
            pages[id]?.hear(data, from: origin)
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
        return max(0, editor.bounds.height - window.contentLayoutRect.height)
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
        editor.superview!.layer!.backgroundColor = color(facts["behind"])?.cgColor
        let room = facts["stage"] as? Facts
        stage.isHidden = room == nil
        if let room {
            let box = NSRect(x: number(room, "x"), y: number(room, "y"), width: number(room, "width"), height: number(room, "height"))
            paint(room, box)
            for facts in found {
                (facts["id"] as? String).flatMap { pages[$0] }?.place(facts, in: box)
            }
        } else {
            pages.values.forEach { $0.holder.isHidden = true }
        }
        CATransaction.commit()
        if let focused = pages.values.first(where: { editor.window?.firstResponder === $0.web }), !focused.takes {
            editor.window?.makeFirstResponder(editor)
        }
        over = over.flatMap { pages[$0]?.takes == true ? $0 : nil }
        settling?.invalidate()
        settling = Timer.scheduledTimer(withTimeInterval: quietSeconds, repeats: false) { [weak self] _ in self?.sharpen() }
    }

    private func paint(_ room: Facts, _ box: NSRect) {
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
        guard event.window === editor.window || event.window == nil, pages.values.contains(where: { $0.takes }) || holding != nil else { return event }
        if event.type == .mouseMoved {
            aim(pointIn(event), event)
        } else if event.type != .scrollWheel, holding == nil, aims > 0 {
            waiting.append(event)
            return nil
        }
        return taken(event) ? nil : event
    }

    private func taken(_ event: NSEvent) -> Bool {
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
    attached.append(Pages(editor: web, editorScript: String(cString: editorScript), pageScript: String(cString: pageScript)))
}
