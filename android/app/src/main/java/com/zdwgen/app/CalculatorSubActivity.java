package com.zdwgen.app;

import android.app.PictureInPictureParams;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;

public class CalculatorSubActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebView webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);

        // AssetLoader resmi untuk menyajikan folder assets/public (hasil npm run build)
        // di domain https://localhost/ sehingga localStorage & React jalan 100% identik!
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
            .setDomain("localhost")
            .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                // Cegat file lokal (/assets/..., /index.html) dari folder android/app/src/main/assets/public/
                String path = request.getUrl().getPath();
                if (path == null || path.equals("/") || path.isEmpty()) {
                    return assetLoader.shouldInterceptRequest(
                        request.getUrl().buildUpon().path("/public/index.html").build()
                    );
                }
                WebResourceResponse res = assetLoader.shouldInterceptRequest(
                    request.getUrl().buildUpon().path("/public" + path).build()
                );
                if (res != null) {
                    return res;
                }
                // Biarkan API kurs (open.er-api.com, logam-mulia-api) lewat ke internet asli
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.loadUrl("https://localhost/?mode=widget_calc");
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