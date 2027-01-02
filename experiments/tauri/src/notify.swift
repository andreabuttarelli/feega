import Foundation
import UserNotifications

private typealias Heard = @convention(c) (UnsafePointer<CChar>) -> Void

private final class Clicks: NSObject, UNUserNotificationCenterDelegate {
    var heard: Heard?

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            response.notification.request.identifier.withCString { heard?($0) }
        }
        done()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .sound])
    }
}

private let clicks = Clicks()

private func bundledCenter() -> UNUserNotificationCenter? {
    Bundle.main.bundleIdentifier == nil ? nil : UNUserNotificationCenter.current()
}

@_cdecl("feega_notify_start")
public func start(_ heard: @convention(c) (UnsafePointer<CChar>) -> Void) {
    clicks.heard = heard
    bundledCenter()?.delegate = clicks
}

private let facePrefix = "data:image/png;base64,"

private func attachment(_ face: String) -> UNNotificationAttachment? {
    guard face.hasPrefix(facePrefix), let png = Data(base64Encoded: String(face.dropFirst(facePrefix.count))) else { return nil }
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("feega-face-\(UUID().uuidString).png")
    do {
        try png.write(to: file)
        return try UNNotificationAttachment(identifier: "face", url: file)
    } catch {
        try? FileManager.default.removeItem(at: file)
        return nil
    }
}

private func discard(_ content: UNNotificationContent) {
    content.attachments.forEach { try? FileManager.default.removeItem(at: $0.url) }
}

@_cdecl("feega_notify_show")
public func show(_ id: UnsafePointer<CChar>, _ title: UnsafePointer<CChar>, _ body: UnsafePointer<CChar>, _ face: UnsafePointer<CChar>) {
    guard let center = bundledCenter() else { return }
    let content = UNMutableNotificationContent()
    content.title = String(cString: title)
    content.body = String(cString: body)
    content.sound = .default
    content.attachments = attachment(String(cString: face)).map { [$0] } ?? []
    let request = UNNotificationRequest(identifier: String(cString: id), content: content, trigger: nil)
    center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, problem in
        guard granted else {
            print("notify: not allowed \(problem?.localizedDescription ?? "")")
            discard(content)
            return
        }
        center.add(request) { problem in
            if problem != nil {
                discard(content)
            }
        }
    }
}

@_cdecl("feega_notify_close")
public func close(_ id: UnsafePointer<CChar>) {
    let ids = [String(cString: id)]
    bundledCenter()?.removeDeliveredNotifications(withIdentifiers: ids)
    bundledCenter()?.removePendingNotificationRequests(withIdentifiers: ids)
}
