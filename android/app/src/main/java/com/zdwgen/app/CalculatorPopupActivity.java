package com.zdwgen.app;

import android.app.PictureInPictureParams;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.appcompat.app.AppCompatActivity;

public class CalculatorPopupActivity extends AppCompatActivity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // Supaya localStorage kurs & data tetap kebaca!
        settings.setDatabaseEnabled(true);

        webView.setWebViewClient(new WebViewClient());

        // Muat langsung halaman Rate & Gold Calculator dari bundle lokal Capacitor
        webView.loadUrl("https://localhost/?mode=widget_calc");
    }

    // Otomatis jadi jendela kecil melayang (Minimize/PiP) saat tombol Home ditekan
    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            PictureInPictureParams params = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(9, 16))
                .build();
            enterPictureInPictureMode(params);
        }
    }
}