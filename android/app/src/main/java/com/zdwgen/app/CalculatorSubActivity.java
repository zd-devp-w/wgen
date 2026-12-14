package com.zdwgen.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class CalculatorSubActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Paksa WebView internal Capacitor memuat query ?mode=widget_calc
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().loadUrl("https://localhost/?mode=widget_calc");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().loadUrl("https://localhost/?mode=widget_calc");
        }
    }
}