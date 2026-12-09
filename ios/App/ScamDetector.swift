import Foundation

enum ScamRisk: String, Codable {
    case safe
    case caution
    case high

    var title: String {
        switch self {
        case .safe: return "暂未发现明显风险"
        case .caution: return "发现可疑信号，请先核实"
        case .high: return "高风险诈骗特征"
        }
    }

    var symbol: String {
        switch self {
        case .safe: return "checkmark.shield.fill"
        case .caution: return "exclamationmark.triangle.fill"
        case .high: return "hand.raised.fill"
        }
    }
}

struct ScamReport: Codable {
    let risk: ScamRisk
    let score: Int
    let reasons: [String]
    let advice: String
}

enum ScamDetector {
    private struct Rule {
        let label: String
        let words: [String]
        let points: Int
    }

    private static let rules: [Rule] = [
        Rule(label: "冒充公安、法院或检察院", words: ["公安局", "检察院", "法院传票", "通缉令", "涉嫌洗钱", "涉嫌犯罪", "案件保密", "协助调查"], points: 3),
        Rule(label: "要求转账或汇款", words: ["转账", "汇款", "打款", "转到安全账户", "资金清查", "刷流水"], points: 3),
        Rule(label: "索要验证码或账户密码", words: ["验证码", "动态码", "短信校验码", "支付密码", "银行卡密码", "登录密码"], points: 3),
        Rule(label: "诱导屏幕共享或远程控制", words: ["屏幕共享", "共享屏幕", "远程控制", "远程协助", "开启无障碍", "下载远控"], points: 3),
        Rule(label: "刷单、任务返利或点赞赚钱", words: ["刷单", "任务返利", "点赞赚钱", "做任务赚钱", "垫付本金", "兼职日结"], points: 3),
        Rule(label: "高收益投资或保证赚钱", words: ["稳赚不赔", "保本高息", "高额回报", "内幕消息", "内部投资群", "保证收益"], points: 3),
        Rule(label: "假客服、退款或取消服务", words: ["取消百万保障", "关闭百万保障", "退款专员", "异常订单", "客服退款", "双倍赔偿"], points: 2),
        Rule(label: "银行卡、账户或征信异常", words: ["银行卡冻结", "账户冻结", "征信异常", "安全账户", "信用分不足"], points: 2),
        Rule(label: "中奖、领奖或保证金", words: ["恭喜中奖", "领取奖金", "兑奖", "先交保证金", "中奖手续费"], points: 2),
        Rule(label: "贷款放款前收费", words: ["放款前收费", "贷款保证金", "解冻费", "刷流水贷款"], points: 2),
        Rule(label: "冒充亲友紧急借钱", words: ["孩子出事", "家人被抓", "急用手术费", "马上汇钱", "不要告诉别人"], points: 3),
        Rule(label: "社保、医保或养老金异常", words: ["社保卡异常", "医保卡停用", "养老金认证", "补发养老金", "领取补贴"], points: 2),
        Rule(label: "快递或包裹异常", words: ["包裹异常", "快递理赔", "海关滞留", "快件丢失"], points: 1)
    ]

    static func analyze(_ rawText: String) -> ScamReport {
        let text = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else {
            return ScamReport(risk: .caution, score: 0, reasons: ["没有可供检测的文字"], advice: "请粘贴短信、聊天文字或网址后再检测。")
        }

        let lower = text.lowercased()
        var score = 0
        var reasons: [String] = []

        for rule in rules where rule.words.contains(where: { lower.contains($0.lowercased()) }) {
            score += rule.points
            reasons.append(rule.label)
        }

        let hasUrgency = ["立即", "马上", "立刻", "最后期限", "否则", "即将冻结", "马上处理"].contains { lower.contains($0) }
        let hasSensitiveAction = ["转账", "汇款", "验证码", "点击", "登录", "银行卡", "付款", "下载"].contains { lower.contains($0) }
        if hasUrgency && hasSensitiveAction {
            score += 2
            reasons.append("使用紧迫话术，催促您立刻操作")
        }

        let links = extractLinks(from: text)
        if !links.isEmpty {
            for link in links {
                let candidate = link.hasPrefix("www.") ? "https://" + link : link
                if let url = URLComponents(string: candidate), let host = url.host?.lowercased() {
                    if ["bit.ly", "t.co", "tinyurl.com", "dwz.cn", "is.gd", "cutt.ly"].contains(host) {
                        score += 2
                        reasons.append("出现短网址，真实目的地不容易看清")
                    } else if host.hasPrefix("xn--") || host.contains(".xn--") || isIPAddress(host) {
                        score += 2
                        reasons.append("网址使用不常见的域名形式或 IP 地址")
                    }
                }
            }
            reasons.append("包含外部网址，请不要通过短信链接登录或付款")
            score += 1
        }

        var seen = Set<String>()
        let uniqueReasons = reasons.filter { seen.insert($0).inserted }
        let risk: ScamRisk = score >= 5 ? .high : (score >= 2 ? .caution : .safe)

        let advice: String
        switch risk {
        case .high:
            advice = "先不要转账、付款、点链接，也不要提供验证码或开启屏幕共享。请停止回复，通过自己保存的官方电话联系机构，并告诉家人；在中国大陆可拨打 96110 咨询反诈。"
        case .caution:
            advice = "先暂停操作，不要按消息里的电话或链接联系对方。请打开官方 App 或使用自己保存的客服电话核实，也可以让家人帮忙看一看。"
        case .safe:
            advice = "目前没有匹配到足够明显的诈骗特征，但这不等于内容一定安全。涉及钱、验证码、账户或陌生链接时，仍要通过官方渠道核实。"
        }

        return ScamReport(risk: risk, score: score, reasons: uniqueReasons, advice: advice)
    }

    private static func extractLinks(from text: String) -> [String] {
        let pattern = #"(?i)(?:https?://|www\.)[^\s<>()]+"#
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [] }
        let range = NSRange(text.startIndex..<text.endIndex, in: text)
        return regex.matches(in: text, range: range).compactMap {
            guard let swiftRange = Range($0.range, in: text) else { return nil }
            return String(text[swiftRange]).trimmingCharacters(in: CharacterSet(charactersIn: ".,，。；;!?！？"))
        }
    }

    private static func isIPAddress(_ host: String) -> Bool {
        let pattern = #"^\d{1,3}(?:\.\d{1,3}){3}$"#
        return host.range(of: pattern, options: .regularExpression) != nil
    }
}
