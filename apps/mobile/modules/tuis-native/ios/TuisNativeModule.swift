import ExpoModulesCore
import Vision

let quickActionNotification = Notification.Name("tuis.quickAction")

/// The link of the quick action, until the app reads it.
enum PendingQuickAction {
  static var url: String?
}

public class TuisNativeModule: Module {
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("TuisNative")

    Events("onQuickAction")

    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(forName: quickActionNotification, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent("onQuickAction", [:])
      }
    }

    OnStopObserving {
      if let observer = self.observer {
        NotificationCenter.default.removeObserver(observer)
        self.observer = nil
      }
    }

    Function("takeQuickAction") { () -> String? in
      let url = PendingQuickAction.url
      PendingQuickAction.url = nil
      return url
    }

    // Apple's Vision reads the text on the phone. The photo goes nowhere.
    AsyncFunction("recognizeText") { (uri: URL) -> [String] in
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false
      // The URL handler reads the orientation of the photo from the file.
      try VNImageRequestHandler(url: uri, options: [:]).perform([request])
      return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
    }
  }
}
