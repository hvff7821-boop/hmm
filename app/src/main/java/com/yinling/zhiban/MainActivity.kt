package com.yinling.zhiban

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.Locale

class MainActivity : Activity(), TextToSpeech.OnInitListener {
    private var tts: TextToSpeech? = null
    private lateinit var input: EditText
    private lateinit var result: TextView
    private lateinit var riskTitle: TextView
    private var ttsReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        tts = TextToSpeech(this, this)
        buildScreen()
        acceptSharedText(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        acceptSharedText(intent)
    }

    private fun buildScreen() {
        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(22), dp(20), dp(28))
            setBackgroundColor(0xFFF6F1EB.toInt())
        }
        val scroll = ScrollView(this).apply { addView(page) }

        page.addView(TextView(this).apply {
            text = "银龄智伴"
            textSize = 30f
            setTextColor(0xFFC95612.toInt())
            setTypeface(null, Typeface.BOLD)
        })
        page.addView(TextView(this).apply {
            text = "多一分警惕，少一分受骗。"
            textSize = 18f
            setTextColor(0xFF665B53.toInt())
            setPadding(0, dp(4), 0, dp(18))
        })

        val intro = TextView(this).apply {
            text = "反诈检查"
            textSize = 24f
            setTypeface(null, Typeface.BOLD)
            setTextColor(0xFF211B17.toInt())
        }
        page.addView(intro)

        input = EditText(this).apply {
            hint = "把可疑短信、聊天内容或网址粘贴到这里"
            textSize = 19f
            minLines = 5
            gravity = Gravity.TOP
            setPadding(dp(14), dp(14), dp(14), dp(14))
            setTextColor(0xFF211B17.toInt())
            setHintTextColor(0xFF887D74.toInt())
            setBackgroundColor(0xFFFFFFFF.toInt())
        }
        page.addView(input, matchWrap(top = 10))

        page.addView(actionButton("粘贴内容") { pasteFromClipboard() }, matchWrap(top = 10))
        page.addView(actionButton("开始检查", primary = true) { analyze() }, matchWrap(top = 10))

        riskTitle = TextView(this).apply {
            text = "等待检查"
            textSize = 23f
            setTypeface(null, Typeface.BOLD)
            setTextColor(0xFF665B53.toInt())
            setPadding(0, dp(20), 0, dp(8))
        }
        page.addView(riskTitle)

        result = TextView(this).apply {
            text = "收到可疑信息时，先不要转账、不要提供验证码，也不要急着点击链接。"
            textSize = 18f
            setTextColor(0xFF211B17.toInt())
            setPadding(dp(14), dp(14), dp(14), dp(14))
            setBackgroundColor(0xFFFFFFFF.toInt())
        }
        page.addView(result, matchWrap())

        page.addView(actionButton("语音读给我听") { speakResult() }, matchWrap(top = 12))
        page.addView(actionButton("手机震动提醒") { vibrate() }, matchWrap(top = 10))

        page.addView(TextView(this).apply {
            text = "使用提醒：本工具根据文字规则辅助筛查，不能保证识别所有骗局。“未发现明显风险”不代表信息一定安全。遇到转账要求，请先通过官方电话或线下渠道核实。"
            textSize = 15f
            setTextColor(0xFF766B62.toInt())
            setPadding(0, dp(22), 0, 0)
        })
        setContentView(scroll)
    }

    private fun analyze() {
        val text = input.text?.toString()?.trim().orEmpty()
        if (text.isBlank()) {
            riskTitle.text = "请先粘贴内容"
            result.text = "把短信、聊天内容或网址粘贴到上面的输入框，再点击“开始检查”。"
            return
        }
        val rules = listOf(
            "要求转账" to listOf("转账", "汇款", "打款", "刷流水", "保证金", "解冻费", "安全账户"),
            "索要验证码或密码" to listOf("验证码", "短信码", "支付密码", "银行卡密码", "登录密码"),
            "冒充公检法或官方机构" to listOf("公安局", "检察院", "法院", "涉嫌洗钱", "通缉", "案件保密"),
            "诱导点击链接或下载软件" to listOf("点击链接", "点此办理", "下载app", "下载软件", "屏幕共享", "远程控制"),
            "高收益或中奖诱导" to listOf("稳赚不赔", "高额回报", "内幕消息", "中奖", "刷单返利", "投资导师"),
            "制造紧急恐慌" to listOf("马上处理", "立即冻结", "逾期作废", "不要告诉别人", "限时处理")
        )
        val hits = rules.mapNotNull { (label, words) ->
            val found = words.filter { text.contains(it, ignoreCase = true) }
            if (found.isNotEmpty()) label to found else null
        }
        when {
            hits.size >= 2 -> {
                riskTitle.text = "高风险：请立即提高警惕"
                riskTitle.setTextColor(0xFFC62828.toInt())
                result.text = "发现多项可疑特征：\n" + hits.joinToString("\n") { "• ${it.first}（${it.second.joinToString("、")}）" } +
                    "\n\n请暂停操作，不要转账、不要透露验证码或密码。通过官方渠道独立核实。"
                vibrate()
            }
            hits.size == 1 -> {
                riskTitle.text = "存在风险：请先核实"
                riskTitle.setTextColor(0xFFB36B00.toInt())
                result.text = "发现可疑特征：${hits.first().first}（${hits.first().second.joinToString("、")}）。\n\n先不要点击链接或付款，建议联系官方客服核实。"
            }
            else -> {
                riskTitle.text = "暂未发现明显风险"
                riskTitle.setTextColor(0xFF23834B.toInt())
                result.text = "当前规则没有发现明显的常见诈骗关键词，但这不代表信息安全。陌生人要求转账、提供验证码或安装远程控制软件时，务必先核实。"
            }
        }
    }

    private fun pasteFromClipboard() {
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip: ClipData? = clipboard.primaryClip
        val value = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)
        if (!value.isNullOrBlank()) input.setText(value)
        else {
            riskTitle.text = "剪贴板没有文字"
            result.text = "请先复制短信或聊天内容，再回来点击“粘贴内容”。"
        }
    }

    private fun acceptSharedText(intent: Intent?) {
        if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            val shared = intent.getStringExtra(Intent.EXTRA_TEXT)
            if (!shared.isNullOrBlank() && ::input.isInitialized) {
                input.setText(shared)
                analyze()
            }
        }
    }

    private fun speakResult() {
        if (!ttsReady) {
            result.text = result.text.toString() + "\n\n语音功能正在准备，请稍后再试。"
            return
        }
        tts?.speak("${riskTitle.text}。${result.text}", TextToSpeech.QUEUE_FLUSH, null, "yinling-result")
    }

    private fun vibrate() {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(450, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(450)
            }
        } catch (_: Exception) {
            // Some devices disable vibration at system level.
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val language = tts?.setLanguage(Locale.SIMPLIFIED_CHINESE)
            ttsReady = language != TextToSpeech.LANG_MISSING_DATA && language != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }

    private fun actionButton(label: String, primary: Boolean = false, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            textSize = 19f
            isAllCaps = false
            minHeight = dp(58)
            setTextColor(if (primary) 0xFFFFFFFF.toInt() else 0xFFC95612.toInt())
            setBackgroundColor(if (primary) 0xFFE86B1F.toInt() else 0xFFFFFFFF.toInt())
            setOnClickListener { action() }
        }

    private fun matchWrap(top: Int = 0) = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
    ).apply { topMargin = dp(top) }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
