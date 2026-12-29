import CoreMIDI
import XCTest
@testable import Piano

/// Opens the published page in the app and plays a key on a virtual keyboard.
final class MidiTests: XCTestCase {
    @MainActor
    func testKeysReachThePage() async throws {
        var client = MIDIClientRef()
        var keyboard = MIDIEndpointRef()
        XCTAssertEqual(MIDIClientCreate("Test" as CFString, nil, nil, &client), noErr)
        XCTAssertEqual(MIDISourceCreateWithProtocol(client, "CASIO USB-MIDI" as CFString, ._1_0, &keyboard), noErr)

        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let page = try XCTUnwrap(scene.windows.first?.rootViewController as? PageController)
        try await wait(for: "!!document.querySelector('#keyboard .key')", in: page)
        // The page opens on the map of the games. The score shows which keys are wrong.
        _ = try await page.webView.evaluateJavaScript("document.querySelector('[data-view=score]').click(); true")
        try await wait(for: "!!document.querySelector('#keyboard .key span')", in: page)
        _ = try await page.webView.evaluateJavaScript("document.getElementById('start').click(); true")
        try await wait(for: "document.getElementById('source').textContent.includes('CASIO')", in: page)

        for word: UInt32 in [0x2090_4250, 0x2080_4200] { // F sharp 4 down and up
            var events = MIDIEventList()
            let packet = MIDIEventListInit(&events, ._1_0)
            _ = MIDIEventListAdd(&events, MemoryLayout<MIDIEventList>.size, packet, 0, 1, [word])
            XCTAssertEqual(MIDIReceivedEventList(keyboard, &events), noErr)
        }
        try await wait(for: "document.getElementById('last-key').textContent.includes('Fa♯4')", in: page)
        try await wait(for: "document.getElementById('status').textContent.includes('Sobra Fa♯4')", in: page)

        MIDIEndpointDispose(keyboard)
        try await wait(for: "document.getElementById('status').textContent.includes('desconectado')", in: page)
    }

    @MainActor
    private func wait(for condition: String, in page: PageController) async throws {
        for _ in 0..<600 { // two minutes: the simulator is slow
            if try await page.webView.evaluateJavaScript(condition) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 200_000_000)
        }
        XCTFail("Timed out: \(condition)")
        throw CancellationError()
    }
}
