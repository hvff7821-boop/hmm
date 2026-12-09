import XCTest
@testable import YinLingZhiBan

final class ScamDetectorTests: XCTestCase {
    func testGovernmentImpersonationAndTransferIsHighRisk() {
        let report = ScamDetector.analyze("这里是公安局，案件保密，请把资金转到安全账户。")
        XCTAssertEqual(report.risk, .high)
        XCTAssertFalse(report.reasons.isEmpty)
    }

    func testRemoteControlRequestIsHighRisk() {
        let report = ScamDetector.analyze("客服要求我打开屏幕共享并下载远程控制软件。")
        XCTAssertEqual(report.risk, .high)
    }

    func testOrdinaryMessageDoesNotTriggerHighRisk() {
        let report = ScamDetector.analyze("天气不错，下午和家人一起吃饭。")
        XCTAssertEqual(report.risk, .safe)
    }

    func testShortLinkIsFlaggedForCaution() {
        let report = ScamDetector.analyze("请查看通知 https://bit.ly/example")
        XCTAssertEqual(report.risk, .caution)
        XCTAssertTrue(report.reasons.contains(where: { $0.contains("短网址") }))
    }
}
