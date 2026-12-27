import CoreMIDI

/// Listens to every MIDI source of the device. The callbacks run on the main thread.
final class MidiKeyboards {
    struct Source {
        let id: MIDIUniqueID
        let name: String
    }

    var onMessage: ((MIDIUniqueID, [UInt8]) -> Void)?
    var onChange: (() -> Void)?
    private(set) var sources: [Source] = []

    private var client = MIDIClientRef()
    private var port = MIDIPortRef()
    private var connected: [MIDIUniqueID: MIDIEndpointRef] = [:]

    init() {
        MIDIClientCreateWithBlock("Piano" as CFString, &client) { [weak self] notification in
            guard notification.pointee.messageID == .msgSetupChanged else { return }
            DispatchQueue.main.async { self?.refresh() }
        }
        MIDIInputPortCreateWithProtocol(client, "Input" as CFString, ._1_0, &port) { [weak self] events, source in
            // The source is identified by the number given when connecting to it.
            let id = MIDIUniqueID(truncatingIfNeeded: Int(bitPattern: source))
            let bytes = Self.midi1Bytes(events)
            guard !bytes.isEmpty else { return }
            DispatchQueue.main.async { self?.onMessage?(id, bytes) }
        }
        refresh()
    }

    /// Connects to the new sources and forgets the ones that are gone.
    private func refresh() {
        var found: [Source] = []
        var endpoints: [MIDIUniqueID: MIDIEndpointRef] = [:]
        for index in 0..<MIDIGetNumberOfSources() {
            let endpoint = MIDIGetSource(index)
            var id = MIDIUniqueID()
            var offline: Int32 = 0
            MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyOffline, &offline)
            guard offline == 0, MIDIObjectGetIntegerProperty(endpoint, kMIDIPropertyUniqueID, &id) == noErr else { continue }
            if connected[id] != endpoint {
                guard MIDIPortConnectSource(port, endpoint, UnsafeMutableRawPointer(bitPattern: Int(id))) == noErr else { continue }
            }
            endpoints[id] = endpoint
            found.append(Source(id: id, name: Self.name(of: endpoint)))
        }
        connected = endpoints
        sources = found
        onChange?()
    }

    private static func name(of endpoint: MIDIEndpointRef) -> String {
        var name: Unmanaged<CFString>?
        MIDIObjectGetStringProperty(endpoint, kMIDIPropertyDisplayName, &name)
        return name?.takeRetainedValue() as String? ?? ""
    }

    /// The channel messages (notes, controls...) of a list of universal MIDI packets.
    private static func midi1Bytes(_ events: UnsafePointer<MIDIEventList>) -> [UInt8] {
        var bytes: [UInt8] = []
        for packet in events.unsafeSequence() {
            var skip = 0
            for word in packet.words() {
                if skip > 0 {
                    skip -= 1
                    continue
                }
                switch word >> 28 {
                case 2:
                    let status = UInt8(truncatingIfNeeded: word >> 16)
                    bytes += [status, UInt8(truncatingIfNeeded: word >> 8)]
                    // Program change and channel pressure have a single data byte.
                    if status & 0xF0 != 0xC0, status & 0xF0 != 0xD0 { bytes.append(UInt8(truncatingIfNeeded: word)) }
                case 3, 4: skip = 1
                case 5...: skip = 3
                default: break
                }
            }
        }
        return bytes
    }
}
