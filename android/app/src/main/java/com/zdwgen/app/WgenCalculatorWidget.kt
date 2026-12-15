package com.zdwgen.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

class WgenCalculatorWidget : AppWidgetProvider() {

    companion object {
        const val ACTION_KEY_PRESS = "com.zdwgen.app.WIDGET_KEY_PRESS"
        const val EXTRA_KEY = "key_value"

        private val PAIRS = listOf(
            Pair("JPY", "IDR"),
            Pair("IDR", "JPY"),
            Pair("USD", "IDR"),
            Pair("USD", "JPY")
        )

        fun updateWidgetUI(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, WgenCalculatorWidget::class.java))
            for (id in ids) {
                updateSingleWidget(context, manager, id)
            }
        }

        private fun updateSingleWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
            val prefs = context.getSharedPreferences("WgenCalcWidgetPrefs", Context.MODE_PRIVATE)
            val expr = prefs.getString("expr", "") ?: ""
            val pairIdx = prefs.getInt("pair_idx", 0) % PAIRS.size
            val (fromCurr, toCurr) = PAIRS[pairIdx]

            val views = RemoteViews(context.packageName, R.layout.wgen_calc_widget)
            views.setTextViewText(R.id.tv_pair_label, "WGEN CALC • $fromCurr → $toCurr")
            views.setTextViewText(R.id.tv_display, if (expr.isEmpty()) "0" else formatExpression(expr))

            // Hitung nilai & konversi kurs dari cache React
            val numericVal = evaluateSimpleMath(expr)
            val converted = convertCurrency(context, numericVal, fromCurr, toCurr)
            val symbol = when (toCurr) {
                "IDR" -> "Rp"
                "JPY" -> "¥"
                "USD" -> "$"
                else -> toCurr
            }
            views.setTextViewText(R.id.tv_converted, "≈ $symbol ${formatNumber(converted)}")

            // Pasang listener klik untuk semua tombol
            val buttonMap = mapOf(
                R.id.btn_0 to "0", R.id.btn_1 to "1", R.id.btn_2 to "2",
                R.id.btn_3 to "3", R.id.btn_4 to "4", R.id.btn_5 to "5",
                R.id.btn_6 to "6", R.id.btn_7 to "7", R.id.btn_8 to "8",
                R.id.btn_9 to "9", R.id.btn_000 to "000", R.id.btn_dot to ".",
                R.id.btn_add to "+", R.id.btn_sub to "-",
                R.id.btn_mul to "*", R.id.btn_div to "/",
                R.id.btn_c to "C", R.id.btn_back to "BACK",
                R.id.btn_eq to "=", R.id.btn_switch_pair to "SWITCH"
            )

            buttonMap.forEach { (viewId, keyVal) ->
                val intent = Intent(context, WgenCalculatorWidget::class.java).apply {
                    action = ACTION_KEY_PRESS
                    putExtra(EXTRA_KEY, keyVal)
                }
                val pending = PendingIntent.getBroadcast(
                    context,
                    viewId,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(viewId, pending)
            }

            manager.updateAppWidget(widgetId, views)
        }

        private fun convertCurrency(context: Context, amount: Double, from: String, to: String): Double {
            if (amount == 0.0) return 0.0
            // Ambil kurs live yang disimpan oleh React (@capacitor/preferences)
            val capPrefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            val ratesJsonStr = capPrefs.getString("wgen_cached_rates", null)

            var jpyRate = 153.0   // fallback 1 USD = 153 JPY
            var idrRate = 16200.0 // fallback 1 USD = 16200 IDR

            if (!ratesJsonStr.isNullOrEmpty()) {
                try {
                    val json = JSONObject(ratesJsonStr)
                    if (json.has("JPY")) jpyRate = json.getDouble("JPY")
                    if (json.has("IDR")) idrRate = json.getDouble("IDR")
                } catch (_: Exception) {}
            }

            val fromUsd = when (from) {
                "USD" -> 1.0
                "JPY" -> jpyRate
                "IDR" -> idrRate
                else -> 1.0
            }
            val toUsd = when (to) {
                "USD" -> 1.0
                "JPY" -> jpyRate
                "IDR" -> idrRate
                else -> 1.0
            }
            return (amount / fromUsd) * toUsd
        }

        private fun evaluateSimpleMath(expr: String): Double {
            val clean = expr.trimEnd('+', '-', '*', '/', '.')
            if (clean.isEmpty()) return 0.0
            return try {
                val tokens = Regex("(?=[+\\-*/])|(?<=[+\\-*/])").split(clean).filter { it.isNotEmpty() }
                var result = tokens[0].toDoubleOrNull() ?: return 0.0
                var i = 1
                while (i < tokens.size - 1) {
                    val op = tokens[i]
                    val next = tokens[i + 1].toDoubleOrNull() ?: 0.0
                    result = when (op) {
                        "+" -> result + next
                        "-" -> result - next
                        "*" -> result * next
                        "/" -> if (next != 0.0) result / next else 0.0
                        else -> result
                    }
                    i += 2
                }
                result
            } catch (_: Exception) {
                0.0
            }
        }

        private fun formatNumber(num: Double): String {
            val symbols = DecimalFormatSymbols(Locale.US)
            val df = DecimalFormat("#,##0.##", symbols)
            return df.format(num)
        }

        private fun formatExpression(expr: String): String {
            return expr.replace("*", "×").replace("/", "÷")
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        updateWidgetUI(context)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_KEY_PRESS) {
            val key = intent.getStringExtra(EXTRA_KEY) ?: return
            val prefs = context.getSharedPreferences("WgenCalcWidgetPrefs", Context.MODE_PRIVATE)
            var expr = prefs.getString("expr", "") ?: ""
            var pairIdx = prefs.getInt("pair_idx", 0)
            val ops = setOf("+", "-", "*", "/")

            when (key) {
                "SWITCH" -> pairIdx = (pairIdx + 1) % PAIRS.size
                "C" -> expr = ""
                "BACK" -> if (expr.isNotEmpty()) expr = expr.dropLast(1)
                "=" -> {
                    val res = evaluateSimpleMath(expr)
                    expr = if (res == 0.0) "" else {
                        if (res % 1.0 == 0.0) res.toLong().toString() else res.toString()
                    }
                }
                in ops -> {
                    if (expr.isNotEmpty()) {
                        expr = if (expr.last().toString() in ops) expr.dropLast(1) + key else expr + key
                    }
                }
                "000" -> {
                    if (expr.isNotEmpty() && expr.last().toString() !in ops && expr != "0") {
                        expr += "000"
                    }
                }
                "." -> {
                    val lastNum = expr.split('+', '-', '*', '/').last()
                    if (!lastNum.contains(".")) {
                        expr += if (lastNum.isEmpty()) "0." else "."
                    }
                }
                else -> {
                    expr = if (expr == "0") key else expr + key
                }
            }

            prefs.edit()
                .putString("expr", expr)
                .putInt("pair_idx", pairIdx)
                .apply()

            updateWidgetUI(context)
        }
    }
}