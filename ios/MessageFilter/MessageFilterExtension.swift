import IdentityLookup
import Foundation

final class MessageFilterExtension: ILMessageFilterExtension, ILMessageFilterQueryHandling {
    func handle(_ queryRequest: ILMessageFilterQueryRequest,
                context: ILMessageFilterExtensionContext,
                completion: @escaping (ILMessageFilterQueryResponse) -> Void) {
        let response = ILMessageFilterQueryResponse()
        let report = ScamDetector.analyze(queryRequest.messageBody ?? "")
        // Only strong matches are automatically classified as junk; caution-level messages pass through.
        response.action = report.risk == .high ? .junk : .allow
        completion(response)
    }
}
