package com.zdwgen.app;

import android.app.PictureInPictureParams;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import com.getcapacitor.BridgeActivity;

public class CalculatorSubActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Arahkan Bridge WebView Capacitor langsung ke mode Sub-App Kalkulator
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().loadUrl(this.bridge.getLocalUrl() + "/?mode=widget_calc");
        }
    }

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