package com.zdwgen.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

public class WgenCalculatorWidget extends AppWidgetProvider {

    public static final String ACTION_CYCLE_CURRENCY = "com.zdwgen.app.ACTION_CYCLE_CURRENCY";
    private static final double GRAM_PER_TROY_OUNCE = 31.1034768;
    private static final List<String> DEFAULT_CURRENCIES = Arrays.asList(
        "JPY", "USD", "XAU", "SGD", "SAR", "EUR", "MYR", "KRW"
    );

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            renderWidget(context, appWidgetManager, appWidgetId);
        }
        fetchLiveRateInBackground(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_CYCLE_CURRENCY.equals(intent.getAction())) {
            SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            List<String> currList = getActiveCurrencies(prefs);

            int idx = prefs.getInt("wgen_widget_curr_idx", 0);
            idx = (idx + 1) % currList.size();
            prefs.edit().putInt("wgen_widget_curr_idx", idx).apply();

            updateAllWidgets(context);
            fetchLiveRateInBackground(context);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, WgenCalculatorWidget.class));
        for (int id : ids) {
            renderWidget(context, manager, id);
        }
    }

    private static List<String> getActiveCurrencies(SharedPreferences prefs) {
        String rawList = prefs.getString("wgen_widget_currencies", null);
        if (rawList != null && !rawList.isEmpty()) {
            try {
                JSONArray arr = new JSONArray(rawList);
                List<String> dynamicList = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    String code = arr.optString(i, "").trim().toUpperCase(Locale.ROOT);
                    if (!code.isEmpty()) dynamicList.add(code);
                }
                if (!dynamicList.isEmpty()) return dynamicList;
            } catch (Exception ignored) {}
        }
        return DEFAULT_CURRENCIES;
    }

    public static void renderWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.wgen_calc_widget);
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);

        boolean isDark = !"false".equalsIgnoreCase(prefs.getString("wgen_widget_dark_mode", "true"));
        String theme = prefs.getString("wgen_widget_theme", "emerald");

        int primaryColor, secondaryColor, pillBgColor;
        switch (theme) {
            case "blue":
                primaryColor = Color.parseColor(isDark ? "#38BDF8" : "#0284C7");
                secondaryColor = Color.parseColor(isDark ? "#818CF8" : "#4F46E5");
                pillBgColor = Color.parseColor(isDark ? "#172554" : "#E0F2FE");
                break;
            case "violet":
                primaryColor = Color.parseColor(isDark ? "#A78BFA" : "#7C3AED");
                secondaryColor = Color.parseColor(isDark ? "#E879F9" : "#C026D3");
                pillBgColor = Color.parseColor(isDark ? "#2E1065" : "#F3E8FF");
                break;
            case "amber":
                primaryColor = Color.parseColor(isDark ? "#FBBF24" : "#D97706");
                secondaryColor = Color.parseColor(isDark ? "#FB923C" : "#EA580C");
                pillBgColor = Color.parseColor(isDark ? "#451A03" : "#FEF3C7");
                break;
            case "pinkpeach":
            case "rose":
                primaryColor = Color.parseColor(isDark ? "#F472B6" : "#DB2777");
                secondaryColor = Color.parseColor(isDark ? "#FB7185" : "#E11D48");
                pillBgColor = Color.parseColor(isDark ? "#500724" : "#FCE7F3");
                break;
            case "tosca":
                primaryColor = Color.parseColor(isDark ? "#2DD4BF" : "#0D9488");
                secondaryColor = Color.parseColor(isDark ? "#22D3EE" : "#0891B2");
                pillBgColor = Color.parseColor(isDark ? "#134E4A" : "#CCFBF1");
                break;
            case "emerald":
            default:
                primaryColor = Color.parseColor(isDark ? "#34D399" : "#059669");
                secondaryColor = Color.parseColor(isDark ? "#2DD4BF" : "#0D9488");
                pillBgColor = Color.parseColor(isDark ? "#064E3B" : "#D1FAE5");
                break;
        }

        int cardBgColor = Color.parseColor(isDark ? "#030712" : "#FFFFFF");
        int rateTextColor = Color.parseColor(isDark ? "#F9FAFB" : "#111827");
        int subTextColor = Color.parseColor(isDark ? "#9CA3AF" : "#6B7280");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(R.id.widget_root, "setBackgroundTintList", ColorStateList.valueOf(cardBgColor));
            views.setColorStateList(R.id.btn_widget_cycle_pair, "setBackgroundTintList", ColorStateList.valueOf(pillBgColor));
        } else {
            views.setInt(R.id.widget_root, "setBackgroundColor", cardBgColor);
            views.setInt(R.id.btn_widget_cycle_pair, "setBackgroundColor", pillBgColor);
        }

        views.setTextColor(R.id.tv_widget_pair, primaryColor);
        views.setTextColor(R.id.tv_widget_swap_icon, secondaryColor);
        views.setTextColor(R.id.tv_widget_rate, rateTextColor);
        views.setTextColor(R.id.tv_widget_sub, subTextColor);
        views.setTextColor(R.id.tv_widget_calc_btn, primaryColor);

        List<String> currList = getActiveCurrencies(prefs);
        int idx = prefs.getInt("wgen_widget_curr_idx", 0);
        if (idx < 0 || idx >= currList.size()) idx = 0;
        String activeCurr = currList.get(idx);

        double rate = getLiveCachedRate(prefs, activeCurr);
        NumberFormat nf = NumberFormat.getNumberInstance(new Locale("id", "ID"));

        if ("XAU".equals(activeCurr)) {
            views.setTextViewText(R.id.tv_widget_pair, "EMAS → IDR");
            views.setTextViewText(R.id.tv_widget_sub, "1 Gram");
            nf.setMaximumFractionDigits(0);
        } else {
            views.setTextViewText(R.id.tv_widget_pair, activeCurr + " → IDR");
            views.setTextViewText(R.id.tv_widget_sub, "1 " + activeCurr);
            nf.setMaximumFractionDigits(rate > 0 && rate < 1000 ? 2 : 0);
        }

        views.setTextViewText(R.id.tv_widget_rate, rate > 0 ? "Rp " + nf.format(rate) : "Memuat...");

        Intent openCalcIntent = new Intent(context, CalculatorSubActivity.class);
        openCalcIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context, 0, openCalcIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPending);

        Intent cycleIntent = new Intent(context, WgenCalculatorWidget.class);
        cycleIntent.setAction(ACTION_CYCLE_CURRENCY);
        PendingIntent cyclePending = PendingIntent.getBroadcast(
            context, 1, cycleIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.btn_widget_cycle_pair, cyclePending);

        manager.updateAppWidget(widgetId, views);
    }

    private static double getLiveCachedRate(SharedPreferences prefs, String curr) {
        String jsonStr = prefs.getString("wgen_live_rates_json", null);
        if (jsonStr != null) {
            try {
                JSONObject obj = new JSONObject(jsonStr);
                if (obj.has(curr)) {
                    double val = obj.getDouble(curr);
                    if (val > 0) return val;
                }
            } catch (Exception ignored) {}
        }

        if ("JPY".equals(curr)) {
            String jpyStr = prefs.getString("wgen_jpy_to_idr", null);
            if (jpyStr != null) {
                try { return Double.parseDouble(jpyStr); } catch (Exception ignored) {}
            }
        }

        return 0.0;
    }

    private static String httpGet(String urlString) throws Exception {
        URL url = new URL(urlString);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);

        BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) sb.append(line);
        reader.close();
        return sb.toString();
    }

    public static void fetchLiveRateInBackground(Context context) {
        new Thread(() -> {
            try {
                SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                List<String> currList = getActiveCurrencies(prefs);

                JSONObject cachedRates = new JSONObject();
                String existingJson = prefs.getString("wgen_live_rates_json", null);
                if (existingJson != null) {
                    try {
                        cachedRates = new JSONObject(existingJson);
                    } catch (Exception ignored) {}
                }

                // 1. Fetch Kurs Valas (USD Base) - identik dengan currencyService.js
                double idrRate = cachedRates.optDouble("USD", 0);
                try {
                    JSONObject json = new JSONObject(httpGet("https://open.er-api.com/v6/latest/USD"));
                    if ("success".equals(json.optString("result"))) {
                        JSONObject rates = json.getJSONObject("rates");
                        idrRate = rates.getDouble("IDR");
                        cachedRates.put("USD", idrRate);

                        for (String code : currList) {
                            if ("USD".equals(code) || "XAU".equals(code)) continue;
                            if (rates.has(code)) {
                                double r = rates.getDouble(code);
                                if (r > 0) {
                                    // Format 4 desimal sama seperti syncRateToAndroidWidget di JS
                                    double val = Math.round((idrRate / r) * 10000.0) / 10000.0;
                                    cachedRates.put(code, val);
                                }
                            }
                        }
                    }
                } catch (Exception ignored) {}

                // 2. Fetch Harga Emas per Gram -> IDR (urutan fallback persis sama dengan currencyService.js)
                if (currList.contains("XAU")) {
                    double goldIdr = fetchSyncedGoldIdr(idrRate);
                    if (goldIdr > 0) {
                        cachedRates.put("XAU", Math.round(goldIdr));
                    }
                }

                SharedPreferences.Editor editor = prefs.edit();
                editor.putString("wgen_live_rates_json", cachedRates.toString());
                if (cachedRates.has("JPY")) {
                    editor.putString("wgen_jpy_to_idr", String.format(Locale.US, "%.2f", cachedRates.getDouble("JPY")));
                }
                editor.apply();

                updateAllWidgets(context);
            } catch (Exception ignored) {}
        }).start();
    }

    /**
     * Urutan sumber harga emas identik dengan currencyService.js:
     * 1. Antam Logam Mulia (logam-mulia-api)
     * 2. Backup Antam (indonesia-currency-api)
     * 3. Spot Real-Time Gold-API (api.gold-api.com/price/XAU) -> Gram -> IDR * 1.12
     * 4. Backup Spot GoldPrice.dev -> Gram -> IDR * 1.12
     */
    private static double fetchSyncedGoldIdr(double idrRate) {
        // 1. Primary Antam IDR
        try {
            JSONObject goldJson = new JSONObject(httpGet("https://logam-mulia-api.vercel.app/prices/hargaemas-org"));
            if (goldJson.has("data")) {
                String rawHarga = goldJson.getJSONArray("data").getJSONObject(0).optString("harga", "");
                String cleanDigits = rawHarga.replaceAll("[^0-9]", "");
                if (!cleanDigits.isEmpty()) {
                    double price = Double.parseDouble(cleanDigits);
                    if (price > 0) return Math.round(price);
                }
            }
        } catch (Exception ignored) {}

        // 2. Backup Antam IDR
        try {
            JSONObject backupJson = new JSONObject(httpGet("https://indonesia-currency-api.vercel.app/api/gold"));
            double price = backupJson.optDouble("price", 0);
            if (price > 0) return Math.round(price);
        } catch (Exception ignored) {}

        // 3. Fallback Spot XAU Real-Time dari Gold-API + Premi Antam 12%
        if (idrRate > 0) {
            try {
                JSONObject spotJson = new JSONObject(httpGet("https://api.gold-api.com/price/XAU"));
                double xauUsdPerOz = spotJson.optDouble("price", 0);
                if (xauUsdPerOz > 0) {
                    double spotUsdPerGram = xauUsdPerOz / GRAM_PER_TROY_OUNCE;
                    return Math.round(spotUsdPerGram * idrRate * 1.12);
                }
            } catch (Exception ignored) {}

            // 4. Backup Spot XAU dari GoldPrice.dev
            try {
                JSONObject devJson = new JSONObject(httpGet("https://api.goldprice.dev/v1/prices?symbol=XAU-USD-SPOT"));
                if (devJson.has("symbols")) {
                    String priceStr = devJson.getJSONArray("symbols").getJSONObject(0).optString("price", "0");
                    double xauUsdPerOz = Double.parseDouble(priceStr);
                    if (xauUsdPerOz > 0) {
                        double spotUsdPerGram = xauUsdPerOz / GRAM_PER_TROY_OUNCE;
                        return Math.round(spotUsdPerGram * idrRate * 1.12);
                    }
                }
            } catch (Exception ignored) {}
        }

        return 0;
    }
}