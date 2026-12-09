import Foundation

struct ScamPhoneEntry: Codable, Identifiable, Equatable {
    let number: Int64
    let label: String
    let isBlocked: Bool
    var id: Int64 { number }
}

enum SharedScamStore {
    static let appGroup = "group.com.hvff7821.yinlingzhiban"
    private static let storageKey = "confirmedScamPhoneEntries"

    static func entries() -> [ScamPhoneEntry] {
        guard
            let defaults = UserDefaults(suiteName: appGroup),
            let data = defaults.data(forKey: storageKey),
            let decoded = try? JSONDecoder().decode([ScamPhoneEntry].self, from: data)
        else { return [] }
        return decoded.sorted { $0.number < $1.number }
    }

    static func add(number: Int64, label: String, isBlocked: Bool) {
        var current = entries().filter { $0.number != number }
        current.append(ScamPhoneEntry(number: number, label: label, isBlocked: isBlocked))
        save(current)
    }

    static func remove(number: Int64) {
        save(entries().filter { $0.number != number })
    }

    private static func save(_ entries: [ScamPhoneEntry]) {
        guard let defaults = UserDefaults(suiteName: appGroup),
              let data = try? JSONEncoder().encode(entries.sorted { $0.number < $1.number }) else { return }
        defaults.set(data, forKey: storageKey)
    }

    /// Require an explicit country prefix. The app never guesses the user's country code.
    static func parseInternationalNumber(_ raw: String) -> Int64? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("+") || trimmed.hasPrefix("00") else { return nil }
        var digits = trimmed.filter(\.isNumber)
        if trimmed.hasPrefix("00"), digits.hasPrefix("00") { digits.removeFirst(2) }
        guard (8...15).contains(digits.count), digits.first != "0",
              let value = Int64(digits), value > 0 else { return nil }
        return value
    }
}
