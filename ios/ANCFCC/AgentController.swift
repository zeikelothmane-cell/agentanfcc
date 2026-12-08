import UIKit
import WebKit
import VisionKit

final class AgentController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, VNDocumentCameraViewControllerDelegate {
    private let host = "ancfcc-agent-pro.onrender.com"
    private let bridge = "iglCnie"
    private var web: WKWebView!
    private var ticket: UUID?
    private var documentGeneration = UUID()
    private var scanGeneration: UUID?
    private var scannedPath: String?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(WeakMessageHandler(self), name: bridge)
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        web.load(URLRequest(url: URL(string: "https://" + host + "/")!))
    }

    private func allowed(_ url: URL?) -> Bool {
        url?.scheme == "https" && url?.host == host && (url?.port == nil || url?.port == 443)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false || allowed(action.request.url) {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated, let url = action.request.url, url.scheme == "https" {
                UIApplication.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = action.request.url, url.scheme == "https", action.navigationType == .linkActivated else { return nil }
        if allowed(url) { webView.load(action.request) } else { UIApplication.shared.open(url) }
        return nil
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        documentGeneration = UUID()
        ticket = nil
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.name == bridge, message.webView === web, message.frameInfo.isMainFrame,
              origin.host == host, origin.protocol == "https", [0, 443].contains(origin.port),
              allowed(web.url), ticket == nil, presentedViewController == nil,
              let raw = message.body as? String, let id = UUID(uuidString: raw) else { return }
        ticket = id
        scanGeneration = documentGeneration
        scannedPath = web.url?.path
        guard VNDocumentCameraViewController.isSupported else {
            reply(id, ["error": "La caméra de documents nécessite un iPhone compatible. Le scanner web reste disponible."])
            return
        }

        let instruction = UIAlertController(title: "Scanner la CIN", message: "Scannez le recto en premier, puis le verso. Appuyez ensuite sur Enregistrer.", preferredStyle: .alert)
        instruction.addAction(UIAlertAction(title: "Annuler", style: .cancel) { [weak self] _ in self?.reply(id, ["cancelled": true]) })
        instruction.addAction(UIAlertAction(title: "Ouvrir la caméra", style: .default) { [weak self] _ in
            guard let self, self.ticket == id else { return }
            let camera = VNDocumentCameraViewController()
            camera.delegate = self
            self.present(camera, animated: true)
        })
        present(instruction, animated: true)
    }

    func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        let id = ticket
        controller.dismiss(animated: true) { [weak self] in
            if let id { self?.reply(id, ["cancelled": true]) }
        }
    }

    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        let id = ticket
        controller.dismiss(animated: true) { [weak self] in
            if let id { self?.reply(id, ["error": "Caméra indisponible. Vérifiez son autorisation dans Réglages."]) }
        }
    }

    func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        guard let id = ticket else { controller.dismiss(animated: true); return }
        guard scan.pageCount == 2 else {
            controller.dismiss(animated: true) { [weak self] in
                self?.reply(id, ["error": "Il faut exactement deux images : le recto, puis le verso."])
            }
            return
        }
        let front = scan.imageOfPage(at: 0), back = scan.imageOfPage(at: 1)
        controller.dismiss(animated: true)
        DispatchQueue.global(qos: .userInitiated).async {
            let result = NativeOCR.payload(front: front, back: back)
            DispatchQueue.main.async { [weak self] in self?.reply(id, result) }
        }
    }

    private func reply(_ id: UUID, _ result: [String: Any]) {
        guard ticket == id else { return }
        ticket = nil
        guard allowed(web.url), scanGeneration == documentGeneration, scannedPath == web.url?.path else { return }
        // This is a local transfer to the current document. Never interpolate OCR into JS.
        web.callAsyncJavaScript("""
            if (location.origin !== "https://ancfcc-agent-pro.onrender.com") return;
            window.dispatchEvent(new CustomEvent("igl:cnie:result", {detail: {ticket, ...payload}}));
            """, arguments: ["ticket": id.uuidString.lowercased(), "payload": result], in: nil, in: .page,
            completionHandler: nil)
    }
}

private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    weak var target: AgentController?
    init(_ target: AgentController) { self.target = target }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
