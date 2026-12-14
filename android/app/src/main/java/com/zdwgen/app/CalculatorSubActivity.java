package com.zdwgen.app;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class CalculatorSubActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        loadCalcMode();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        loadCalcMode();
    }

    @Override
    public void onResume() {
        super.onResume();
        loadCalcMode();
    }

    private void loadCalcMode() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().loadUrl("https://localhost/?mode=widget_calc");
        }
    }
}