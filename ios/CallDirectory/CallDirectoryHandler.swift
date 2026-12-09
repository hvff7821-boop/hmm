import CallKit
import Foundation

final class CallDirectoryHandler: CXCallDirectoryProvider {
    override func beginRequest(with context: CXCallDirectoryExtensionContext) {
        let entries = SharedScamStore.entries().sorted { $0.number < $1.number }
        for entry in entries {
            let phone = CXCallDirectoryPhoneNumber(entry.number)
            if entry.isBlocked {
                context.addBlockingEntry(withNextSequentialPhoneNumber: phone)
            } else {
                context.addIdentificationEntry(withNextSequentialPhoneNumber: phone, label: entry.label)
            }
        }
        context.completeRequest()
    }
}
