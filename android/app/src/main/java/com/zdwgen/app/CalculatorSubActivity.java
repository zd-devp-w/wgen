package com.zdwgen.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class CalculatorSubActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        loadCalcMode();

        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);

        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        boolean isDark = !"false".equalsIgnoreCase(prefs.getString("wgen_widget_dark_mode", "true"));

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            // false = ikon PUTIH (saat dark mode), true = ikon HITAM (saat light mode)
            controller.setAppearanceLightStatusBars(!isDark);
        }
    }
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        loadCalcMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        loadCalcMode();
    }

    private void loadCalcMode() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
            String darkMode = prefs.getString("wgen_widget_dark_mode", "true");
            String theme = prefs.getString("wgen_widget_theme", "emerald");
            String lang = prefs.getString("wgen_widget_lang", "id");

            String url = Uri.parse("https://localhost/")
                    .buildUpon()
                    .appendQueryParameter("mode", "widget_calc")
                    .appendQueryParameter("dark", darkMode)
                    .appendQueryParameter("theme", theme)
                    .appendQueryParameter("lang", lang)
                    .build()
                    .toString();

            this.bridge.getWebView().loadUrl(url);
        }
    }
}