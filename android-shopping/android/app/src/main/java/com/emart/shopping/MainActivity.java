package com.emart.shopping;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.codetrixstudio.capacitor.GoogleAuth.GoogleAuth;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private long lastBackPressAt = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(EmartGoogleAuthPlugin.class);
        registerPlugin(GoogleAuth.class);
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(true);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);

            // Persist auth cookies and sessions across app restarts
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);

            // Handle external payment/communication schemes natively and block broken embedded OAuth handler pages
            webView.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                    String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
                    String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";

                    if (
                        "upi".equals(scheme) ||
                        "tel".equals(scheme) ||
                        "mailto".equals(scheme) ||
                        "geo".equals(scheme) ||
                        "whatsapp".equals(scheme)
                    ) {
                        try {
                            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                            startActivity(intent);
                        } catch (Exception ignored) {
                            Toast.makeText(
                                MainActivity.this,
                                "No compatible app found on this device.",
                                Toast.LENGTH_SHORT
                            ).show();
                        }
                        return true;
                    }

                    // Never strand the user on Firebase's "The requested action is invalid." WebView handler page
                    if (
                        host.endsWith("firebaseapp.com") && path.contains("/__/auth/") ||
                        "accounts.google.com".equals(host)
                    ) {
                        Toast.makeText(
                            MainActivity.this,
                            "Please use the Google Sign-In button or Email & Password in the e MART app.",
                            Toast.LENGTH_LONG
                        ).show();
                        return true;
                    }

                    return super.shouldOverrideUrlLoading(view, request);
                }
            });
        }

        // Native Android back button navigation with double-tap exit protection
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = MainActivity.this.bridge != null
                    ? MainActivity.this.bridge.getWebView()
                    : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                long now = SystemClock.elapsedRealtime();
                if (now - lastBackPressAt < 2000L) {
                    finish();
                } else {
                    lastBackPressAt = now;
                    Toast.makeText(
                        MainActivity.this,
                        "Press back again to exit e MART",
                        Toast.LENGTH_SHORT
                    ).show();
                }
            }
        });
    }
}
