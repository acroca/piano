import UIKit
import WebKit

/// Shows the practice page and gives it the Web MIDI support that WebKit lacks.
final class PageController: UIViewController {
    static let page = URL(string: "https://acroca.com/piano/")!
    private static let awakeAfterKey: TimeInterval = 5 * 60

    private(set) var webView: WKWebView!
    private let keyboards = MidiKeyboards()
    private let failure = UIStackView()
    private var sleepTimer: Timer?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .white

        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        let scripts = configuration.userContentController
        scripts.addUserScript(WKUserScript(source: Self.webMidi, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        scripts.addScriptMessageHandler(self, contentWorld: .page, name: "midi")
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.scrollView.bounces = false
        fill(with: webView)
        addFailure()

        keyboards.onChange = { [weak self] in
            guard let self else { return }
            run("window.nativeMidi?.setPorts(\(portsJSON))")
        }
        keyboards.onMessage = { [weak self] id, bytes in
            self?.run("window.nativeMidi?.receive('\(id)', \(bytes))")
            self?.stayAwake()
        }
        load()
    }

    @objc private func load() {
        failure.isHidden = true
        webView.isHidden = false
        // Asks the server for changes, so that updates of the page show up.
        webView.load(URLRequest(url: Self.page, cachePolicy: .reloadRevalidatingCacheData))
    }

    private func run(_ script: String) {
        webView.evaluateJavaScript(script + "; null")
    }

    /// Nobody touches the screen while playing, so the keys keep it on.
    private func stayAwake() {
        UIApplication.shared.isIdleTimerDisabled = true
        sleepTimer?.invalidate()
        sleepTimer = .scheduledTimer(withTimeInterval: Self.awakeAfterKey, repeats: false) { _ in
            UIApplication.shared.isIdleTimerDisabled = false
        }
    }

    // MARK: Web MIDI

    private var portsJSON: String {
        let ports = keyboards.sources.map { ["id": String($0.id), "name": $0.name] }
        guard let data = try? JSONSerialization.data(withJSONObject: ports) else { return "[]" }
        return String(decoding: data, as: UTF8.self)
    }

    /// The part of the Web MIDI API that midi.js uses.
    private static let webMidi = """
    (() => {
      const inputs = new Map();
      const access = { inputs, outputs: new Map(), sysexEnabled: false, onstatechange: null };
      const update = (ports) => {
        for (const [id, input] of inputs) {
          if (ports.some((port) => port.id === id)) continue;
          input.state = "disconnected";
          inputs.delete(id);
        }
        for (const { id, name } of ports) {
          if (inputs.has(id)) inputs.get(id).name = name;
          else inputs.set(id, { id, name, type: "input", state: "connected", onmidimessage: null });
        }
      };
      window.nativeMidi = {
        setPorts(ports) {
          update(ports);
          access.onstatechange?.({});
        },
        receive(id, bytes) {
          inputs.get(id)?.onmidimessage?.({ data: new Uint8Array(bytes) });
        },
      };
      navigator.requestMIDIAccess = async () => {
        update(JSON.parse(await window.webkit.messageHandlers.midi.postMessage(null)));
        return access;
      };
    })();
    """

    // MARK: Layout

    private func fill(with subview: UIView) {
        subview.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(subview)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            subview.topAnchor.constraint(equalTo: area.topAnchor),
            subview.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            subview.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            subview.trailingAnchor.constraint(equalTo: area.trailingAnchor),
        ])
    }

    private func addFailure() {
        let label = UILabel()
        label.text = "No se ha podido abrir la página. Comprueba la conexión a internet."
        label.font = .preferredFont(forTextStyle: .title2)
        label.textAlignment = .center
        label.numberOfLines = 0
        let button = UIButton(configuration: .filled())
        button.setTitle("Reintentar", for: .normal)
        button.addTarget(self, action: #selector(load), for: .touchUpInside)
        failure.axis = .vertical
        failure.alignment = .center
        failure.spacing = 20
        failure.addArrangedSubview(label)
        failure.addArrangedSubview(button)
        failure.translatesAutoresizingMaskIntoConstraints = false
        failure.isHidden = true
        view.addSubview(failure)
        NSLayoutConstraint.activate([
            failure.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            failure.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            failure.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
        ])
    }
}

extension PageController: WKScriptMessageHandlerWithReply {
    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        replyHandler(portsJSON, nil)
    }
}

extension PageController: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        webView.isHidden = true
        failure.isHidden = false
    }

    // iPadOS closes the page to free memory while the app is in the background.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        load()
    }

    // The system already asks for permission to use the microphone.
    func webView(
        _ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        decisionHandler(origin.host == Self.page.host && type == .microphone ? .grant : .deny)
    }
}
