# 银龄智伴 iOS 原生版（TestFlight 开发线）

这是独立于现有 GitHub Pages 网页的 SwiftUI iOS 原生工程。当前阶段包含原生 App 基础、诈骗规则引擎、短信过滤扩展、来电识别扩展和分享扩展；它不是已经签名或已经上架的 IPA。

## 已搭建的能力

- 本机诈骗文本判断：短信、聊天文字、网址的本地规则检测；显示命中原因和建议；高风险时语音播报与触觉提醒。
- 短信系统过滤扩展：iPhone 用户开启后，对未知发件人的普通 SMS/MMS 调用本地检测规则。仅高风险内容自动标记为垃圾信息，谨慎级先放行，降低误拦截。
- 分享扩展：在 Safari、信息或其他支持分享的 App 中，用户主动点“分享 → 用银龄智伴检测”，分析被分享的文字或网址。
- 来电识别扩展：用户把已经核实的诈骗号码按国际格式（例如 +86 或 +81 开头）添加到本机名单，系统来电识别扩展可标记或阻止这些号码。
- 隐私优先：规则判断在设备本地完成；当前代码不上传短信或聊天内容。

## iPhone 平台边界

1. IdentityLookup 短信过滤只适用于未知发件人的 SMS/MMS；不适用于 iMessage，也不会读取通讯录中联系人发来的消息。用户必须在 iPhone 设置中手动启用过滤扩展。
2. 普通 iOS App 不能在后台读取所有微信聊天、其他 App 的消息或普通蜂窝电话的通话声音。分享扩展需要用户主动选择内容。
3. Call Directory 使用设备上的号码表，不会自动识别名单之外的诈骗号码。苹果 Live Caller ID Lookup 可支持服务器查询，但需要苹果的服务端验证/中继要求和独立后端，当前没有冒称已接入。
4. 风险规则是辅助筛查，不是反诈权威数据库；“未发现明显风险”不代表安全。转账、验证码、屏幕共享等事项必须再次通过官方渠道核实。

## 项目结构

- App：SwiftUI 界面、共享检测引擎、App Group 号码存储
- MessageFilter：IdentityLookup 短信过滤扩展
- CallDirectory：CallKit 来电号码识别扩展
- ShareExtension：系统分享扩展
- Tests：诈骗规则单元测试
- project.yml：XcodeGen 工程定义

## 本地构建

需要安装 macOS、Xcode 26 或当前 App Store Connect 支持的 Xcode、XcodeGen。

    brew install xcodegen
    xcodegen generate --spec ios/project.yml --project ios/YinLingZhiBan.xcodeproj
    xcodebuild -project ios/YinLingZhiBan.xcodeproj -scheme YinLingZhiBan -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
    xcodebuild -project ios/YinLingZhiBan.xcodeproj -scheme YinLingZhiBan -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO test

## TestFlight 上线前必须由账号持有人完成

1. 加入 Apple Developer Program，并在 App Store Connect 创建“银龄智伴” iOS App 记录。
2. 在 Apple Developer 网站注册下列 Bundle ID：com.hvff7821.yinlingzhiban、.MessageFilter、.CallDirectory、.ShareExtension。
3. 注册并启用 App Group：group.com.hvff7821.yinlingzhiban，给主 App 和来电识别扩展勾选同一个 App Group。
4. 确认团队允许 IdentityLookup Message Filter 和 Call Directory 扩展能力；若账号/地区的 entitlement 配置要求额外申请，以 Apple 的审核结果为准。
5. 在 GitHub 仓库设置 CI/CD Secrets：APPLE_TEAM_ID、APP_STORE_CONNECT_KEY_ID、APP_STORE_CONNECT_ISSUER_ID、APP_STORE_CONNECT_PRIVATE_KEY。私钥只放 GitHub Secrets，不得提交到仓库。
6. 从 Actions 手动运行 “iOS TestFlight Upload”。上传后仍需在 App Store Connect 等待构建处理，并按苹果要求填写测试信息、完成必要的 Beta App Review，再邀请 TestFlight 测试员。

没有开发者团队、App Store Connect API Key 和已配置的 App ID/App Group，就不能生成可安装到手机的正式 TestFlight 邀请。任何人都不应向聊天发送 Apple 密码或私钥。

## 默认标识

- App：com.hvff7821.yinlingzhiban
- 短信过滤：com.hvff7821.yinlingzhiban.MessageFilter
- 来电识别：com.hvff7821.yinlingzhiban.CallDirectory
- 分享扩展：com.hvff7821.yinlingzhiban.ShareExtension
- App Group：group.com.hvff7821.yinlingzhiban

如果这些标识在你的 Apple 开发者账号里不可用，需要先修改 ios/project.yml 和 entitlements，再创建对应 App IDs。
