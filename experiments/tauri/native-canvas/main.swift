import AppKit
import WebKit

struct Size { let name: String; let width: CGFloat; let screen: CGFloat }

let sizes = [Size(name: "desktop", width: 1440, screen: 900), Size(name: "phone", width: 390, screen: 844)]
let gap: CGFloat = 80
let quietSeconds = 0.25
let scaleRange: ClosedRange<CGFloat> = 0.05...2
let measureSeconds = 4.0
let ink = NSColor(white: 0.055, alpha: 1)

let site = URL(string: ProcessInfo.processInfo.environment["SITE"] ?? "http://127.0.0.1:5173/")!
let measuring = ProcessInfo.processInfo.environment["MEASURE"] != nil

let fixScreenUnits = """
(() => {
  const unit = /(-?[\\d.]+)(d|s|l)?vh\\b/g;
  const fix = (rules) => { for (const rule of rules) { rule.cssRules && fix(rule.cssRules); for (const name of rule.style ? [...rule.style] : []) { const value = rule.style.getPropertyValue(name); unit.test(value) && rule.style.setProperty(name, value.replace(unit, (_, n) => `${n * SCREEN / 100}px`), rule.style.getPropertyPriority(name)); unit.lastIndex = 0; } } };
  for (const sheet of document.styleSheets) { try { fix(sheet.cssRules); } catch {} }
  return Math.ceil(document.body.getBoundingClientRect().height);
})()
"""

final class Page: NSObject, WKNavigationDelegate {
    let size: Size
    let web: WKWebView
    let onready: () -> Void
    var height: CGFloat

    init(_ size: Size, onready: @escaping () -> Void) {
        self.size = size
        self.onready = onready
        height = size.screen
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: size.width, height: size.screen), configuration: settings)
        super.init()
        web.navigationDelegate = self
        drawWhenCovered()
        web.load(URLRequest(url: site))
    }

    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.fit() }
    }

    private func fit() {
        web.evaluateJavaScript(fixScreenUnits.replacingOccurrences(of: "SCREEN", with: "\(Int(size.screen))")) { found, _ in
            self.height = max(self.size.screen, (found as? CGFloat) ?? self.size.screen)
            self.onready()
        }
    }

    private func drawWhenCovered() {
        let ask = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        guard web.responds(to: ask), let method = web.method(for: ask) else { return }
        typealias Call = @convention(c) (NSObject, Selector, Bool) -> Void
        unsafeBitCast(method, to: Call.self)(web, ask, false)
    }

    func draw(at density: CGFloat) {
        let ask = NSSelectorFromString("_setOverrideDeviceScaleFactor:")
        guard web.responds(to: ask), let method = web.method(for: ask) else { return }
        typealias Call = @convention(c) (NSObject, Selector, CGFloat) -> Void
        unsafeBitCast(method, to: Call.self)(web, ask, density)
    }
}

final class World: NSView {
    override var isFlipped: Bool { true }
}

final class Glass: NSView {
    var onpan: (CGFloat, CGFloat) -> Void = { _, _ in }
    var onzoom: (CGFloat, NSPoint) -> Void = { _, _ in }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override func scrollWheel(with event: NSEvent) {
        if event.modifierFlags.contains(.command) || event.modifierFlags.contains(.control) {
            onzoom(exp(event.scrollingDeltaY * 0.01), convert(event.locationInWindow, from: nil))
            return
        }
        onpan(event.scrollingDeltaX, event.scrollingDeltaY)
    }

    override func magnify(with event: NSEvent) {
        onzoom(1 + event.magnification, convert(event.locationInWindow, from: nil))
    }
}

final class Canvas: NSObject, NSApplicationDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
    let world = World()
    let glass = Glass()
    let rate = NSTextField(labelWithString: "")
    var pages: [Page] = []
    var labels: [NSTextField] = []
    var scale: CGFloat = 0.42
    var origin = NSPoint(x: 80, y: 90)
    var settling: Timer?
    var link: CADisplayLink?
    var last = 0.0
    var gaps: [Double] = []
    var step: ((Int) -> Void)?
    var ready = 0

    func applicationDidFinishLaunching(_ note: Notification) {
        let root = window.contentView!
        root.wantsLayer = true
        root.layer!.backgroundColor = ink.cgColor
        for view in [world, glass] {
            view.frame = root.bounds
            view.autoresizingMask = [.width, .height]
            view.wantsLayer = true
            root.addSubview(view)
        }
        rate.textColor = .white
        rate.font = .monospacedDigitSystemFont(ofSize: 13, weight: .medium)
        rate.frame = NSRect(x: 20, y: 44, width: 330, height: 20)
        rate.drawsBackground = true
        rate.backgroundColor = ink
        glass.addSubview(rate)
        glass.onpan = { x, y in self.move { self.origin.x += x; self.origin.y += y } }
        glass.onzoom = { factor, at in self.zoom(factor, at) }
        pages = sizes.map { size in Page(size) { self.pageReady() } }
        for page in pages {
            world.addSubview(page.web)
            let label = NSTextField(labelWithString: page.size.name)
            label.textColor = .lightGray
            glass.addSubview(label)
            labels.append(label)
        }
        window.title = "Feega native canvas trial"
        window.center()
        measuring ? window.orderFront(nil) : window.makeKeyAndOrderFront(nil)
        measuring ? () : NSApp.activate(ignoringOtherApps: true)
        window.makeFirstResponder(glass)
        link = glass.displayLink(target: self, selector: #selector(tick))
        link!.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
        link!.add(to: .main, forMode: .common)
        layout()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    func pageReady() {
        layout()
        settle()
        ready += 1
        if ready == pages.count && measuring {
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { self.measure() }
        }
    }

    func layout() {
        var x: CGFloat = 0
        for page in pages {
            page.web.frame = NSRect(x: x, y: 0, width: page.size.width, height: page.height)
            x += page.size.width + gap
        }
        place()
    }

    func place() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        world.layer!.sublayerTransform = CATransform3DScale(CATransform3DMakeTranslation(origin.x, origin.y, 0), scale, scale, 1)
        for (page, label) in zip(pages, labels) {
            label.setFrameOrigin(NSPoint(x: origin.x + page.web.frame.minX * scale, y: origin.y - 24))
            label.sizeToFit()
        }
        CATransaction.commit()
    }

    func move(_ change: () -> Void) {
        change()
        place()
        settling?.invalidate()
        settling = Timer.scheduledTimer(withTimeInterval: quietSeconds, repeats: false) { _ in self.settle() }
    }

    func zoom(_ factor: CGFloat, _ at: NSPoint) {
        let next = min(max(scale * factor, scaleRange.lowerBound), scaleRange.upperBound)
        let ratio = next / scale
        move {
            origin = NSPoint(x: at.x - (at.x - origin.x) * ratio, y: at.y - (at.y - origin.y) * ratio)
            scale = next
        }
    }

    func settle() {
        let density = min(window.backingScaleFactor, max(0.5, (scale * window.backingScaleFactor * 4).rounded(.up) / 4))
        pages.forEach { $0.draw(at: density) }
    }

    @objc func tick(_ link: CADisplayLink) {
        if last > 0 { gaps.append((link.timestamp - last) * 1000) }
        last = link.timestamp
        step?(gaps.count)
        guard step == nil, gaps.count >= 60 else { return }
        rate.stringValue = "\(said(gaps))   zoom \(Int(scale * 100))%"
        gaps = []
    }

    func said(_ gaps: [Double]) -> String {
        "\(Int(1000 * Double(gaps.count) / max(1, gaps.reduce(0, +)))) fps, longest \(Int(gaps.max() ?? 0)) ms"
    }

    func measure() {
        let middle = NSPoint(x: window.frame.width / 2, y: window.frame.height / 2)
        let runs: [(String, (Int) -> Void)] = [
            ("pan", { at in self.move { self.origin.y += (at / 60) % 2 == 0 ? -24 : 24 } }),
            ("zoom", { at in self.zoom(exp((at / 60) % 2 == 0 ? 0.02 : -0.02), middle) }),
            ("pan", { at in self.move { self.origin.y += (at / 60) % 2 == 0 ? -24 : 24 } }),
            ("zoom", { at in self.zoom(exp((at / 60) % 2 == 0 ? 0.02 : -0.02), middle) })
        ]
        next(runs[...])
    }

    func next(_ runs: ArraySlice<(String, (Int) -> Void)>) {
        guard let (name, act) = runs.first else {
            print("done heights", pages.map { Int($0.height) })
            fflush(stdout)
            return
        }
        print("start", name)
        fflush(stdout)
        gaps = []
        step = act
        DispatchQueue.main.asyncAfter(deadline: .now() + measureSeconds) {
            self.step = nil
            print(name, self.said(self.gaps), "over 50 ms:", self.gaps.filter { $0 > 50 }.count)
            fflush(stdout)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.next(runs.dropFirst()) }
        }
    }
}

let app = NSApplication.shared
let canvas = Canvas()
app.delegate = canvas
app.setActivationPolicy(.regular)
app.run()
