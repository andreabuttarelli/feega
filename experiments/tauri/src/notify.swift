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

@_cdecl("feega_notify_show")
public func show(_ id: UnsafePointer<CChar>, _ title: UnsafePointer<CChar>, _ body: UnsafePointer<CChar>) {
    guard let center = bundledCenter() else { return }
    let content = UNMutableNotificationContent()
    content.title = String(cString: title)
    content.body = String(cString: body)
    content.sound = .default
    let request = UNNotificationRequest(identifier: String(cString: id), content: content, trigger: nil)
    center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, problem in
        guard granted else {
            print("notify: not allowed \(problem?.localizedDescription ?? "")")
            return
        }
        center.add(request)
    }
}

@_cdecl("feega_notify_close")
public func close(_ id: UnsafePointer<CChar>) {
    let ids = [String(cString: id)]
    bundledCenter()?.removeDeliveredNotifications(withIdentifiers: ids)
    bundledCenter()?.removePendingNotificationRequests(withIdentifiers: ids)
}
