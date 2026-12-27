package com.zdwgen.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class CalculatorSubActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyStatusBarTheme();
        loadCalcMode();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        applyStatusBarTheme();
        loadCalcMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyStatusBarTheme();
        loadCalcMode();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyStatusBarTheme();
        }
    }

    private void applyStatusBarTheme() {
        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        boolean isDark = !"false".equalsIgnoreCase(prefs.getString("wgen_widget_dark_mode", "true"));

        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            // false = ikon PUTIH (saat dark mode), true = ikon HITAM (saat light mode)
            controller.setAppearanceLightStatusBars(!isDark);
        }

        // Fallback untuk beberapa versi Android / Emulator
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            if (isDark) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR; // Hapus flag light -> ikon jadi PUTIH
            } else {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;  // Tambah flag light -> ikon jadi HITAM
            }
            decor.setSystemUiVisibility(flags);
        }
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