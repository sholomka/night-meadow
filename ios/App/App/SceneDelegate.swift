import UIKit
import Capacitor
import StoreKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = GameBridgeController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

final class GameBridgeController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(RunResultPlugin())
    }
}

@objc(RunResultPlugin)
final class RunResultPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "RunResultPlugin"
    let jsName = "RunResult"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "review", returnType: CAPPluginReturnPromise)
    ]

    @objc func share(_ call: CAPPluginCall) {
        let prefix = "data:image/png;base64,"
        guard let png = call.getString("png"), png.hasPrefix(prefix),
              let data = Data(base64Encoded: String(png.dropFirst(prefix.count))),
              let text = call.getString("text"),
              let url = URL(string: call.getString("url") ?? ""), url.host == "apps.apple.com",
              url.scheme == "https" else {
            call.reject("Invalid result")
            return
        }
        DispatchQueue.main.async {
            guard let host = self.bridge?.viewController, host.presentedViewController == nil,
                  host.view.window?.windowScene?.activationState == .foregroundActive else {
                call.reject("Share sheet unavailable")
                return
            }
            let file = FileManager.default.temporaryDirectory
                .appendingPathComponent("night-meadow-\(UUID().uuidString).png")
            do {
                try data.write(to: file, options: .atomic)
            } catch {
                call.reject("Unable to save card")
                return
            }
            let sheet = UIActivityViewController(activityItems: [file, text, url], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = host.view
            sheet.popoverPresentationController?.sourceRect = CGRect(
                x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
            sheet.completionWithItemsHandler = { _, _, _, error in
                try? FileManager.default.removeItem(at: file)
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve()
                }
            }
            host.present(sheet, animated: true)
        }
    }

    @objc func review(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            defer { call.resolve() }
            let defaults = UserDefaults.standard
            let key = "nightMeadow.reviewRequestedVersion"
            guard let host = self.bridge?.viewController, host.presentedViewController == nil,
                  let scene = host.view.window?.windowScene, scene.activationState == .foregroundActive,
                  let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
                  defaults.string(forKey: key) != version else { return }
            defaults.set(version, forKey: key)
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
        }
    }
}
