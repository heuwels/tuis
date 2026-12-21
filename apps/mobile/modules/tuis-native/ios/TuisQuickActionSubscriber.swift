import ExpoModulesCore
import UIKit

/// Keeps the quick action of the app icon until the app reads it. The type of
/// each action in app.json is the link that it opens.
public class TuisQuickActionSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    PendingQuickAction.url = shortcutItem.type
    NotificationCenter.default.post(name: quickActionNotification, object: nil)
    completionHandler(true)
  }
}
