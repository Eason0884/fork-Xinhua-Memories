package io.github.foamfish01.project99;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLConnection;
import java.util.LinkedHashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String LOCAL = "https://reader.project99.invalid/index.html";
    private static final int PICK = 99;
    private static final String[] FORMATS = {"image/jpeg", "image/png", "image/webp"};
    private WebView web;
    private ProgressBar progress;
    private ValueCallback<Uri[]> selection;
    private String controls;
    private boolean local;
    private boolean loading;
    private int generation;
    private String lastSection = "";

    // Only navigation identifiers cross the boundary. Never forward a query, token or draft.
    static String section(String fragment) {
        if (fragment == null || fragment.length() > 96) return "";
        if (fragment.matches("home|topics|classes|photos|y202[678]|(?:wall|food|t[0-9]{1,2}|c[0-9]{1,6})(?:/post/[1-9][0-9]{0,14}(?:/photo/[1-9][0-9]{0,14})?)?"))
            return "#" + fragment;
        return "";
    }

    private static boolean sameSite(Uri uri, String origin) {
        return "https".equals(uri.getScheme()) && uri.getPort() == -1
            && uri.getUserInfo() == null && Uri.parse(origin).getHost().equals(uri.getHost());
    }

    private static boolean page(Uri uri) {
        return (sameSite(uri, AppSite.LIVE) || sameSite(uri, LOCAL))
            && "/index.html".equals(uri.getEncodedPath());
    }

    private String sectionNow() {
        String url = web.getUrl();
        return url == null ? "" : section(Uri.parse(url).getFragment());
    }

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        controls = readControls();
        FrameLayout frame = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        frame.addView(web);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setProgressTintList(ColorStateList.valueOf(0xff88ede0));
        frame.addView(progress, new FrameLayout.LayoutParams(-1,
            Math.round(4 * getResources().getDisplayMetrics().density), Gravity.TOP));
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new Browser());
        web.setWebChromeClient(new Chrome());
        if (state == null) launch(getIntent());
        else open(state.getBoolean("offline"), section(state.getString("fragment")));
    }

    private String readControls() {
        try (InputStream input = getAssets().open("controls.js")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[2048];
            int n;
            while ((n = input.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new IllegalStateException("Missing app controls", e);
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String action = intent.getAction();
        if (action != null && action.startsWith(getPackageName() + ".")) launch(intent);
    }

    private void launch(Intent intent) {
        String prefix = getPackageName() + ".";
        String action = intent.getAction();
        boolean reader = (prefix + "reader").equals(action);
        String hash = reader ? "#topics" : (prefix + "classes").equals(action) ? "#classes"
            : (prefix + "wall").equals(action) ? "#wall" : "";
        open(reader, hash);
    }

    private void open(boolean offline, String hash) {
        int request = ++generation;
        local = offline;
        loading = true;
        lastSection = hash;
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(5);
        web.loadUrl((offline ? LOCAL : AppSite.LIVE) + hash);
        if (!offline) web.postDelayed(() -> {
            if (request == generation && loading) fallback();
        }, 18000);
    }

    private void fallback() {
        if (local || !loading || isFinishing() || isDestroyed()) return;
        web.stopLoading();
        Toast.makeText(this, "暂时无法连接，已打开离线回忆录", Toast.LENGTH_LONG).show();
        open(true, lastSection);
    }

    private void browser(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (android.content.ActivityNotFoundException e) {
            Toast.makeText(this, "请先安装浏览器", Toast.LENGTH_SHORT).show();
        }
    }

    private void command(String action) {
        if (action == null) return;
        String hash = sectionNow();
        switch (action) {
            case "online": open(false, hash); break;
            case "reader": open(true, hash); break;
            case "share":
                Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, "Project99 · 留在马场道99号的回忆\n" + AppSite.LIVE + hash);
                startActivity(Intent.createChooser(share, "分享 Project99"));
                break;
            case "signin":
                new AlertDialog.Builder(this).setTitle("使用 GitHub 身份")
                    .setMessage("请在系统浏览器打开当前分区，登录后在浏览器内发布。应用里的草稿和登录状态不会同步过去。")
                    .setPositiveButton("打开浏览器", (d, w) -> browser(Uri.parse(AppSite.LIVE + hash)))
                    .setNegativeButton("取消", null).show();
                break;
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
    }

    private WebResourceResponse asset(Uri url) {
        String path = url.getEncodedPath();
        if (path == null || !path.matches("/[a-zA-Z0-9_-]+\\.[a-zA-Z0-9]+")) return missing();
        String name = path.substring(1);
        String type = URLConnection.guessContentTypeFromName(name);
        switch (name.substring(name.lastIndexOf('.') + 1)) {
            case "js": type = "application/javascript"; break;
            case "json": type = "application/json"; break;
            case "html": type = "text/html"; break;
            case "css": type = "text/css"; break;
            case "svg": type = "image/svg+xml"; break;
            case "webp": type = "image/webp"; break;
            case "avif": type = "image/avif"; break;
            case "mp3": type = "audio/mpeg"; break;
            case "woff2": type = "font/woff2"; break;
        }
        try {
            return new WebResourceResponse(type, null, getAssets().open("reader/" + name));
        } catch (IOException e) { return missing(); }
    }

    private final class Browser extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (sameSite(uri, LOCAL)) return asset(uri);
            if (request.isForMainFrame() && !page(uri)) return missing();
            return null;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) return true;
            Uri uri = request.getUrl();
            String current = view.getUrl();
            if (current == null || !page(Uri.parse(current))) return true;
            if (page(uri) && sameSite(uri, current)) return false;
            if (!request.hasGesture()) return true;
            if ("project99-app".equals(uri.getScheme())) command(uri.getHost());
            else if ("https".equals(uri.getScheme()) && uri.getUserInfo() == null) browser(uri);
            return true;
        }

        @Override public void onPageFinished(WebView view, String url) {
            Uri uri = Uri.parse(url);
            if (!page(uri) || sameSite(uri, LOCAL) != local || !loading) return;
            final int request = generation;
            view.evaluateJavascript("typeof openBook==='function' && !!document.getElementById('book')", ready -> {
                if (generation != request || !loading) return;
                if (!"true".equals(ready) && !local) { fallback(); return; }
                loading = false;
                progress.setVisibility(View.GONE);
                view.clearHistory();
                view.evaluateJavascript(controls, null);
            });
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && sameSite(request.getUrl(), AppSite.LIVE)) fallback();
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame() && sameSite(request.getUrl(), AppSite.LIVE)) fallback();
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override public void onProgressChanged(WebView view, int value) {
            if (loading) progress.setProgress(value);
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (local || selection != null || view.getUrl() == null || !page(Uri.parse(view.getUrl()))) return false;
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES, FORMATS)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            selection = callback;
            try { startActivityForResult(pick, PICK); }
            catch (android.content.ActivityNotFoundException e) {
                finishSelection(null);
                Toast.makeText(MainActivity.this, "没有可用的图片选择器", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
    }

    private void finishSelection(Uri[] images) {
        ValueCallback<Uri[]> callback = selection;
        selection = null;
        if (callback != null) callback.onReceiveValue(images);
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK || selection == null) return;
        Set<Uri> images = new LinkedHashSet<>();
        if (result == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            int count = clip == null ? 1 : clip.getItemCount();
            if (count > 6) Toast.makeText(this, "一次最多选择 6 张照片", Toast.LENGTH_SHORT).show();
            else for (int i = 0; i < count; i++) {
                Uri uri = clip == null ? data.getData() : clip.getItemAt(i).getUri();
                if (uri == null || !"content".equals(uri.getScheme())) continue;
                try {
                    String type = getContentResolver().getType(uri);
                    for (String format : FORMATS) if (format.equals(type)) images.add(uri);
                } catch (RuntimeException ignored) { /* Missing or expired URI grant. */ }
            }
        }
        finishSelection(images.isEmpty() ? null : images.toArray(new Uri[0]));
    }

    @Override public void onBackPressed() {
        if (loading) { finish(); return; }
        web.evaluateJavascript("window.project99Android && window.project99Android.back()", handled -> {
            if (!"true".equals(handled)) {
                finish();
            }
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putBoolean("offline", local);
        state.putString("fragment", Uri.parse(web.getUrl() == null ? "" : web.getUrl()).getFragment());
        super.onSaveInstanceState(state);
    }

    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() {
        generation++;
        finishSelection(null);
        web.destroy();
        super.onDestroy();
    }
}
