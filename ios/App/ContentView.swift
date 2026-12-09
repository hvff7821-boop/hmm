import SwiftUI
import UIKit
import CallKit
import AVFoundation

struct ContentView: View {
    var body: some View {
        TabView {
            HomeScreen().tabItem { Label("首页", systemImage: "house.fill") }
            ScamDetectionView().tabItem { Label("识别诈骗", systemImage: "shield.lefthalf.filled") }
            PhoneProtectionView().tabItem { Label("来电防护", systemImage: "phone.badge.exclamationmark") }
            SetupGuideView().tabItem { Label("开启设置", systemImage: "gearshape.fill") }
        }
    }
}

struct HomeScreen: View {
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("银龄智伴").font(.largeTitle.bold())
                        Text("遇到陌生消息、链接或电话，先停一下，让我帮您看看。").font(.title3)
                    }
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(22)
                    .background(LinearGradient(colors: [.orange, Color(red: 0.78, green: 0.28, blue: 0.08)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 24))

                    NavigationLink { ScamDetectionView() } label: {
                        LargeActionCard(title: "检测短信和聊天内容", detail: "粘贴文字或网址，查看风险原因", icon: "text.viewfinder")
                    }.buttonStyle(.plain)

                    NavigationLink { PhoneProtectionView() } label: {
                        LargeActionCard(title: "管理诈骗来电号码", detail: "把确认过的诈骗号码加入识别名单", icon: "phone.badge.exclamationmark")
                    }.buttonStyle(.plain)

                    NavigationLink { SetupGuideView() } label: {
                        LargeActionCard(title: "开启系统自动过滤", detail: "按步骤打开短信过滤和来电识别", icon: "checkmark.shield")
                    }.buttonStyle(.plain)

                    VStack(alignment: .leading, spacing: 8) {
                        Text("重要提醒").font(.headline)
                        Text("银龄智伴会尽可能识别风险，但不能保证识别全部诈骗。陌生人要求转账、验证码、屏幕共享或安装软件时，请先停止操作并联系家人。")
                        Text("应用不会监听微信聊天或普通电话通话声音。").font(.body.bold())
                    }
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.orange.opacity(0.10), in: RoundedRectangle(cornerRadius: 18))
                }
                .padding()
            }
            .navigationTitle("银龄智伴")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

struct LargeActionCard: View {
    let title: String
    let detail: String
    let icon: String

    var body: some View {
        HStack(spacing: 16) {
            Image(systemName: icon)
                .font(.system(size: 30, weight: .semibold))
                .foregroundStyle(.orange)
                .frame(width: 56, height: 56)
                .background(Color.orange.opacity(0.12), in: RoundedRectangle(cornerRadius: 16))
            VStack(alignment: .leading, spacing: 5) {
                Text(title).font(.title3.bold()).foregroundStyle(.primary)
                Text(detail).font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer(minLength: 4)
            Image(systemName: "chevron.right").foregroundStyle(.secondary)
        }
        .padding(16)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 18))
        .contentShape(Rectangle())
    }
}

struct ScamDetectionView: View {
    @State private var message = ""
    @State private var report: ScamReport?
    @State private var showPasteAlert = false
    private let speech = AVSpeechSynthesizer()

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("把可疑短信、聊天内容或网址放在下面。").font(.title3.bold())
                    TextEditor(text: $message)
                        .frame(minHeight: 180)
                        .padding(8)
                        .scrollContentBackground(.hidden)
                        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 14))
                        .overlay(alignment: .topLeading) {
                            if message.isEmpty {
                                Text("例如：您的账户异常，请点击链接验证……")
                                    .foregroundStyle(.secondary)
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 18)
                                    .allowsHitTesting(false)
                            }
                        }

                    Button {
                        if let text = UIPasteboard.general.string, !text.isEmpty {
                            message = text
                            runDetection()
                        } else {
                            showPasteAlert = true
                        }
                    } label: {
                        Label("读取剪贴板并立即检测", systemImage: "doc.on.clipboard").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)

                    Button(action: runDetection) {
                        Label("开始检测", systemImage: "shield.lefthalf.filled").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                    .disabled(message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)

                    if let report { ReportCard(report: report) { speak(report) } }

                    Text("检测在手机本地完成，不会自动把粘贴内容上传。识别结果仅供参考。")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            }
            .navigationTitle("诈骗内容检测")
            .navigationBarTitleDisplayMode(.inline)
            .alert("剪贴板里没有文字", isPresented: $showPasteAlert) {
                Button("知道了", role: .cancel) {}
            } message: {
                Text("请先复制短信或聊天内容，再回来点这个按钮。")
            }
        }
    }

    private func runDetection() {
        let result = ScamDetector.analyze(message)
        report = result
        speak(result)
    }

    private func speak(_ report: ScamReport) {
        if report.risk == .high {
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        } else if report.risk == .caution {
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        } else {
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
        speech.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: report.risk.title + "。" + report.advice)
        utterance.voice = AVSpeechSynthesisVoice(language: "zh-CN")
        utterance.rate = 0.48
        speech.speak(utterance)
    }
}

struct ReportCard: View {
    let report: ScamReport
    let onSpeak: () -> Void

    private var color: Color {
        switch report.risk {
        case .safe: return .green
        case .caution: return .orange
        case .high: return .red
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label(report.risk.title, systemImage: report.risk.symbol)
                .font(.title2.bold()).foregroundStyle(color)
            if report.reasons.isEmpty {
                Text("没有找到明显的风险关键词。")
            } else {
                Text("发现这些信号：").font(.headline)
                ForEach(report.reasons, id: \.self) { reason in
                    Label(reason, systemImage: "exclamationmark.circle.fill")
                }
            }
            Text(report.advice)
            Button(action: onSpeak) { Label("语音读给我听", systemImage: "speaker.wave.2.fill") }
                .buttonStyle(.bordered)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(color.opacity(0.10), in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(color.opacity(0.35), lineWidth: 1))
    }
}

struct PhoneProtectionView: View {
    @State private var number = ""
    @State private var label = "疑似诈骗号码"
    @State private var shouldBlock = false
    @State private var entries = SharedScamStore.entries()
    @State private var message = ""
    @State private var showMessage = false

    var body: some View {
        NavigationStack {
            List {
                Section("添加号码") {
                    TextField("国际格式，例如 +8613812345678", text: $number).keyboardType(.phonePad)
                    TextField("识别时显示的名称", text: $label)
                    Toggle("同时阻止这个号码来电", isOn: $shouldBlock)
                    Button("保存并更新来电识别", action: addNumber).font(.headline)
                }
                Section("已确认的可疑号码") {
                    if entries.isEmpty {
                        Text("目前没有自定义号码。可以把已经核实的诈骗号码添加到这里。")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(entries) { entry in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("+\(entry.number)").font(.headline)
                            Text(entry.isBlocked ? "已加入阻止名单" : entry.label)
                                .font(.subheadline)
                                .foregroundStyle(entry.isBlocked ? .red : .secondary)
                        }
                        .swipeActions {
                            Button("删除", role: .destructive) {
                                SharedScamStore.remove(number: entry.number)
                                entries = SharedScamStore.entries()
                                reloadExtension()
                            }
                        }
                    }
                }
                Section {
                    Text("来电识别使用本机名单。名单之外的陌生号码不代表安全，也不会被自动判定为诈骗。")
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
            .navigationTitle("来电防护")
            .alert("提示", isPresented: $showMessage) {
                Button("好", role: .cancel) {}
            } message: {
                Text(message)
            }
        }
    }

    private func addNumber() {
        guard let parsed = SharedScamStore.parseInternationalNumber(number) else {
            message = "请使用带国家或地区代码的号码，例如 +86 或 +81 开头。为避免误判，应用不会猜测国家代码。"
            showMessage = true
            return
        }
        SharedScamStore.add(number: parsed, label: label.isEmpty ? "疑似诈骗号码" : label, isBlocked: shouldBlock)
        number = ""
        label = "疑似诈骗号码"
        entries = SharedScamStore.entries()
        reloadExtension()
    }

    private func reloadExtension() {
        CXCallDirectoryManager.sharedInstance.reloadExtension(withIdentifier: "com.hvff7821.yinlingzhiban.CallDirectory") { error in
            DispatchQueue.main.async {
                if let error {
                    message = "号码已保存，但系统扩展尚未刷新。请到 iPhone 设置里打开来电识别，并稍后重试。\(error.localizedDescription)"
                } else {
                    message = "号码已保存。请确认已在 iPhone 设置中打开银龄智伴的来电识别。"
                }
                showMessage = true
            }
        }
    }
}

struct SetupGuideView: View {
    var body: some View {
        NavigationStack {
            List {
                Section("开启短信自动过滤") {
                    Text("1. 打开 iPhone 的“设置”。")
                    Text("2. 进入“信息”或“App → 信息 → 未知与垃圾信息”（菜单名称会随 iOS 版本变化）。")
                    Text("3. 找到“短信过滤”或“未知发件人过滤”，选择银龄智伴。")
                    Text("4. 收到未知号码的普通 SMS/MMS 时，系统才会调用银龄智伴的过滤扩展。")
                    Text("限制：不处理 iMessage，也不处理通讯录中联系人的短信。")
                }
                Section("开启来电识别") {
                    Text("1. 打开 iPhone 设置。")
                    Text("2. 进入“电话”或“App → 电话 → 来电阻止与身份识别”。")
                    Text("3. 打开银龄智伴。")
                    Text("4. 回到本应用，把确认过的诈骗号码加入名单。")
                    Text("当前版本使用本机号码名单；还没有接入全国实时号码信誉数据库。")
                }
                Section("检查网页和聊天") {
                    Text("在 Safari、信息或其他 App 里，选中可疑文字或网址，点“分享”，再选择银龄智伴。也可以复制后回到本应用点“读取剪贴板并立即检测”。")
                }
                Section("重要边界") {
                    Text("iPhone 不允许普通 App 在后台读取所有微信聊天、其他 App 的消息或普通蜂窝电话的通话声音。银龄智伴不会偷听或监控其他 App。")
                    Text("自动来电识别数据库若要做到实时联网查询，需要申请苹果 Live Caller ID Lookup 的服务条件与服务器配置，不能仅靠一个普通 App 完成。")
                }
            }
            .navigationTitle("开启自动防护")
        }
    }
}
