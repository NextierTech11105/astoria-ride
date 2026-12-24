package com.astoriaride.game;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * The game shell: one full screen, sideways window around the web game.
 *
 * - No status bar and no navigation bar. A swipe from the edge shows them for a moment, then they go away again.
 * - The screen stays on while the game is open.
 * - Sound may start without a tap.
 * - Back is the game's Esc key (pause). Back twice within two seconds puts the app away without ending the ride.
 */
public class MainActivity extends BridgeActivity {

    /** A second Back press inside this window leaves the app. */
    private static final long LEAVE_WINDOW_MS = 2000;

    /** What the page gets for one Back press: the same key events as Esc on a keyboard. */
    private static final String ESC_KEY_JS =
        "(function(){try{" +
        "var o={key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true};" +
        "document.dispatchEvent(new KeyboardEvent('keydown',o));" +
        "document.dispatchEvent(new KeyboardEvent('keyup',o));" +
        "}catch(e){}})();";

    private long lastBackAt = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();

        WebView web = webView();
        if (web != null) {
            web.getSettings().setMediaPlaybackRequiresUserGesture(false);
            web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        }

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    onBack();
                }
            }
        );
    }

    @Override
    public void onResume() {
        super.onResume();
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    private WebView webView() {
        return getBridge() != null ? getBridge().getWebView() : null;
    }

    private void hideSystemBars() {
        Window window = getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    private void onBack() {
        WebView web = webView();
        long now = SystemClock.elapsedRealtime();
        if (web == null || now - lastBackAt < LEAVE_WINDOW_MS) {
            lastBackAt = 0;
            moveTaskToBack(true);
            return;
        }
        lastBackAt = now;
        if (web.canGoBack()) {
            web.goBack();
            return;
        }
        web.evaluateJavascript(ESC_KEY_JS, null);
    }
}
