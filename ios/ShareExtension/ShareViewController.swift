import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let titleLabel = UILabel()
    private let resultLabel = UILabel()
    private let detailLabel = UILabel()
    private let closeButton = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        buildLayout()
        loadSharedContent()
    }

    private func buildLayout() {
        titleLabel.text = "银龄智伴 · 防诈骗检测"
        titleLabel.font = .systemFont(ofSize: 23, weight: .bold)
        titleLabel.numberOfLines = 0
        resultLabel.font = .systemFont(ofSize: 21, weight: .bold)
        resultLabel.numberOfLines = 0
        detailLabel.font = .systemFont(ofSize: 17)
        detailLabel.numberOfLines = 0
        closeButton.setTitle("完成", for: .normal)
        closeButton.titleLabel?.font = .systemFont(ofSize: 19, weight: .semibold)
        closeButton.addTarget(self, action: #selector(close), for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [titleLabel, resultLabel, detailLabel, closeButton])
        stack.axis = .vertical
        stack.spacing = 18
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 22),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -22),
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 28),
            closeButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 52)
        ])
    }

    private func loadSharedContent() {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }
        for provider in providers {
            if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { [weak self] item, _ in
                    let text = (item as? URL)?.absoluteString ?? String(describing: item ?? "")
                    self?.showReport(for: text)
                }
                return
            }
            if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { [weak self] item, _ in
                    let text = item as? String ?? String(describing: item ?? "")
                    self?.showReport(for: text)
                }
                return
            }
        }
        showReport(for: "")
    }

    private func showReport(for text: String) {
        let report = ScamDetector.analyze(text)
        DispatchQueue.main.async {
            self.resultLabel.text = report.risk.title
            self.resultLabel.textColor = report.risk == .high ? .systemRed : (report.risk == .caution ? .systemOrange : .systemGreen)
            let reasons = report.reasons.isEmpty ? "没有匹配到明显的风险特征。" : report.reasons.joined(separator: "\n")
            self.detailLabel.text = reasons + "\n\n" + report.advice + "\n\n检测仅供参考，不能保证识别全部诈骗。"
        }
    }

    @objc private func close() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}
