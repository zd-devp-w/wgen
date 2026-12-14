package com.zdwgen.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.NumberFormat;
import java.util.Locale;

public class WgenCalculatorWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            renderWidget(context, appWidgetManager, appWidgetId);
        }
        fetchLiveRateInBackground(context);
    }

    public static double getSavedRate(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String rateStr = prefs.getString("wgen_jpy_to_idr", "105.0");
        try {
            return Double.parseDouble(rateStr);
        } catch (Exception e) {
            return 105.0;
        }
    }

    public static void renderWidget(Context context, AppWidgetManager manager, int widgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.wgen_calc_widget);

        double rate = getSavedRate(context);
        NumberFormat nf = NumberFormat.getNumberInstance(new Locale("id", "ID"));
        nf.setMaximumFractionDigits(2);
        views.setTextViewText(R.id.tv_widget_rate, "1 JPY ≈ Rp " + nf.format(rate));

        // Arahkan langsung ke Sub-App Kalkulator React (?mode=widget_calc)
        Intent intent = new Intent(context, CalculatorSubActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
        manager.updateAppWidget(widgetId, views);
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
                    double usdToIdr = rates.getDouble("IDR");
                    double usdToJpy = rates.getDouble("JPY");
                    double jpyToIdr = usdToIdr / usdToJpy;

                    SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                    prefs.edit().putString("wgen_jpy_to_idr", String.valueOf(jpyToIdr)).apply();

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