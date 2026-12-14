package com.zdwgen.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.NumberFormat;
import java.util.Locale;

public class WgenCalculatorWidget extends AppWidgetProvider {

    public static final String ACTION_CYCLE_CURRENCY = "com.zdwgen.app.ACTION_CYCLE_CURRENCY";
    private static final String[] CURRENCY_LIST = {"JPY", "USD", "XAU", "SGD", "SAR", "EUR", "MYR", "KRW"};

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
            int idx = prefs.getInt("wgen_widget_curr_idx", 0);
            idx = (idx + 1) % CURRENCY_LIST.length;
            prefs.edit().putInt("wgen_widget_curr_idx", idx).apply();

            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, WgenCalculatorWidget.class));
            for (int id : ids) {
                renderWidget(context, manager, id);
            }
            fetchLiveRateInBackground(context);
        }
    }

    public static void renderWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.wgen_calc_widget);
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);

        // 1. Baca Display Mode (Dark / Light) & Two-Tone Theme dari Settings
        boolean isDark = !"false".equals(prefs.getString("wgen_widget_dark_mode", "true"));
        String theme = prefs.getString("wgen_widget_theme", "emerald");

        // Tentukan warna aksen berdasarkan 5 pilihan Two-Tone di Settings
        int primaryColor;
        int secondaryColor;
        int pillBgColor;
       switch (theme) {
            case "blue": // Ocean Blue
                primaryColor = Color.parseColor(isDark ? "#38BDF8" : "#0284C7");
                secondaryColor = Color.parseColor(isDark ? "#818CF8" : "#4F46E5");
                pillBgColor = Color.parseColor(isDark ? "#172554" : "#E0F2FE");
                break;
            case "violet": // Royal Violet
                primaryColor = Color.parseColor(isDark ? "#A78BFA" : "#7C3AED");
                secondaryColor = Color.parseColor(isDark ? "#E879F9" : "#C026D3");
                pillBgColor = Color.parseColor(isDark ? "#2E1065" : "#F3E8FF");
                break;
            case "amber": // Sunset Amber
                primaryColor = Color.parseColor(isDark ? "#FBBF24" : "#D97706");
                secondaryColor = Color.parseColor(isDark ? "#FB923C" : "#EA580C");
                pillBgColor = Color.parseColor(isDark ? "#451A03" : "#FEF3C7");
                break;
            case "pinkpeach": // Pink Peach (cocok dengan ID di Settings.jsx)
            case "rose":
                primaryColor = Color.parseColor(isDark ? "#F472B6" : "#DB2777");
                secondaryColor = Color.parseColor(isDark ? "#FB7185" : "#E11D48");
                pillBgColor = Color.parseColor(isDark ? "#500724" : "#FCE7F3");
                break;
            case "tosca": // Modern Tosca
                primaryColor = Color.parseColor(isDark ? "#2DD4BF" : "#0D9488");
                secondaryColor = Color.parseColor(isDark ? "#22D3EE" : "#0891B2");
                pillBgColor = Color.parseColor(isDark ? "#134E4A" : "#CCFBF1");
                break;
            case "emerald":
            default: // Emerald (Default)
                primaryColor = Color.parseColor(isDark ? "#34D399" : "#059669");
                secondaryColor = Color.parseColor(isDark ? "#2DD4BF" : "#0D9488");
                pillBgColor = Color.parseColor(isDark ? "#064E3B" : "#D1FAE5");
                break;
        }

        // Terapkan warna background card (Dark: gray-950 #030712 | Light: white #FFFFFF)
        int cardBgColor = Color.parseColor(isDark ? "#030712" : "#FFFFFF");
        int rateTextColor = Color.parseColor(isDark ? "#F9FAFB" : "#111827");
        int subTextColor = Color.parseColor(isDark ? "#9CA3AF" : "#6B7280");

        views.setInt(R.id.widget_root, "setBackgroundColor", cardBgColor);
        views.setInt(R.id.btn_widget_cycle_pair, "setBackgroundColor", pillBgColor);
        views.setTextColor(R.id.tv_widget_pair, primaryColor);
        views.setTextColor(R.id.tv_widget_swap_icon, secondaryColor);
        views.setTextColor(R.id.tv_widget_rate, rateTextColor);
        views.setTextColor(R.id.tv_widget_sub, subTextColor);
        views.setTextColor(R.id.tv_widget_calc_btn, primaryColor);

        // 2. Tentukan mata uang aktif
        int idx = prefs.getInt("wgen_widget_curr_idx", 0);
        if (idx < 0 || idx >= CURRENCY_LIST.length) idx = 0;
        String activeCurr = CURRENCY_LIST[idx];

        double rate = getSavedRateFor(prefs, activeCurr);
        NumberFormat nf = NumberFormat.getNumberInstance(new Locale("id", "ID"));

        if ("XAU".equals(activeCurr)) {
            views.setTextViewText(R.id.tv_widget_pair, "EMAS → IDR");
            views.setTextViewText(R.id.tv_widget_sub, "1 Gram");
            nf.setMaximumFractionDigits(0);
        } else {
            views.setTextViewText(R.id.tv_widget_pair, activeCurr + " → IDR");
            views.setTextViewText(R.id.tv_widget_sub, "1 " + activeCurr);
            nf.setMaximumFractionDigits(rate < 1000 ? 2 : 0);
        }

        views.setTextViewText(R.id.tv_widget_rate, "Rp " + nf.format(rate));

        // 3. Klik area utama -> Buka Sub-App Kalkulator
        Intent openCalcIntent = new Intent(context, CalculatorSubActivity.class);
        openCalcIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context, 0, openCalcIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPending);

        // 4. Klik pill atas -> Ganti mata uang
        Intent cycleIntent = new Intent(context, WgenCalculatorWidget.class);
        cycleIntent.setAction(ACTION_CYCLE_CURRENCY);
        PendingIntent cyclePending = PendingIntent.getBroadcast(
            context, 1, cycleIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.btn_widget_cycle_pair, cyclePending);

        manager.updateAppWidget(widgetId, views);
    }

    private static double getSavedRateFor(SharedPreferences prefs, String curr) {
        String valStr = prefs.getString("wgen_rate_" + curr, null);
        if (valStr != null) {
            try { return Double.parseDouble(valStr); } catch (Exception ignored) {}
        }
        switch (curr) {
            case "JPY": return 114.08;
            case "USD": return 16250.0;
            case "XAU": return 2406917.0;
            case "SGD": return 12100.0;
            case "SAR": return 4330.0;
            case "EUR": return 17600.0;
            case "MYR": return 3650.0;
            case "KRW": return 11.8;
            default: return 100.0;
        }
    }

    public static void fetchLiveRateInBackground(Context context) {
        new Thread(() -> {
            try {
                URL url = new URL("https://open.er-api.com/v6/latest/USD");
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);

                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) sb.append(line);
                reader.close();

                JSONObject json = new JSONObject(sb.toString());
                if ("success".equals(json.optString("result"))) {
                    JSONObject rates = json.getJSONObject("rates");
                    double idr = rates.getDouble("IDR");

                    SharedPreferences.Editor editor = context
                        .getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
                        .edit();

                    editor.putString("wgen_rate_USD", String.valueOf(idr));
                    for (String code : CURRENCY_LIST) {
                        if ("USD".equals(code)) continue;
                        if ("XAU".equals(code) && rates.has("XAU")) {
                            double xau = rates.getDouble("XAU");
                            if (xau > 0) {
                                double goldGramIdr = ((1.0 / xau) / 31.1034768) * idr * 1.12;
                                editor.putString("wgen_rate_XAU", String.valueOf(goldGramIdr));
                            }
                        } else if (rates.has(code)) {
                            double r = rates.getDouble(code);
                            if (r > 0) {
                                editor.putString("wgen_rate_" + code, String.valueOf(idr / r));
                            }
                        }
                    }
                    editor.apply();

                    AppWidgetManager manager = AppWidgetManager.getInstance(context);
                    int[] ids = manager.getAppWidgetIds(new ComponentName(context, WgenCalculatorWidget.class));
                    for (int id : ids) {
                        renderWidget(context, manager, id);
                    }
                }
            } catch (Exception ignored) {}
        }).start();
    }
}