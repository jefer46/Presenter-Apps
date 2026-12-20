package app.risen.remote;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Remote RISEN Worship Presenter.
 *
 * Aplikasi ini hanya pembungkus: ia mencari komputer yang menjalankan
 * RISEN di jaringan Wi-Fi yang sama (siaran UDP "RISEN-DISCOVER" ke port
 * 8766), lalu membuka halaman remote yang disajikan komputer itu di WebView.
 * Semua tombol kendali ada di halaman tersebut; tombol volume ponsel ikut
 * dipakai untuk slide berikutnya / sebelumnya.
 */
public class MainActivity extends Activity {
    private static final int DISCOVERY_PORT = 8766;
    private static final int DEFAULT_PORT = 8765;
    private static final String PREFS = "risen";
    private static final String KEY_ADDRESS = "address";

    private static final int BG = Color.rgb(15, 17, 23);
    private static final int CARD = Color.rgb(28, 31, 41);
    private static final int TEXT = Color.rgb(236, 238, 244);
    private static final int MUTED = Color.rgb(150, 156, 172);
    private static final int ACCENT = Color.rgb(226, 160, 60);

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final boolean indonesian = isIndonesian();

    private WebView web;
    private LinearLayout foundList;
    private TextView status;
    private ProgressBar spinner;
    private EditText manual;
    private Thread discovery;
    private String failedAddress;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        String saved = prefs().getString(KEY_ADDRESS, null);
        if (saved != null) openRemote(saved);
        else showPicker();
    }

    @Override
    protected void onDestroy() {
        stopDiscovery();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private static boolean isIndonesian() {
        String lang = Locale.getDefault().getLanguage();
        return "in".equals(lang) || "id".equals(lang);
    }

    private String tr(String id, String en) {
        return indonesian ? id : en;
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    // ---------------------------------------------------------------- pemilih komputer

    private void showPicker() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(22), dp(36), dp(22), dp(28));
        scroll.addView(root);

        TextView title = label(tr("RISEN Remote", "RISEN Remote"), 26, TEXT, true);
        root.addView(title);
        TextView sub = label(tr(
                "Kendalikan RISEN Worship Presenter dari ponsel. Ponsel dan komputer harus memakai Wi-Fi yang sama, dan Remote HP harus diaktifkan di aplikasi komputer (Alat → Pengaturan → Remote HP).",
                "Control RISEN Worship Presenter from your phone. The phone and the computer must be on the same Wi-Fi, and Phone remote must be turned on in the computer app (Tools → Settings → Phone remote)."),
                14, MUTED, false);
        sub.setPadding(0, dp(6), 0, dp(20));
        root.addView(sub);

        if (failedAddress != null) {
            TextView err = label(tr("Tidak bisa terhubung ke ", "Could not connect to ") + failedAddress
                    + tr(". Pastikan aplikasi di komputer terbuka dan Remote HP aktif.",
                    ". Make sure the computer app is open and Phone remote is on."), 14, Color.rgb(255, 140, 120), false);
            err.setPadding(0, 0, 0, dp(16));
            root.addView(err);
        }

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        status = label("", 15, TEXT, true);
        head.addView(status, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        spinner = new ProgressBar(this);
        head.addView(spinner, new LinearLayout.LayoutParams(dp(24), dp(24)));
        root.addView(head);

        foundList = new LinearLayout(this);
        foundList.setOrientation(LinearLayout.VERTICAL);
        foundList.setPadding(0, dp(10), 0, dp(6));
        root.addView(foundList);

        Button again = button(tr("Cari lagi", "Search again"), false);
        again.setOnClickListener(v -> startDiscovery());
        root.addView(again, fullWidth());

        TextView manualTitle = label(tr("Atau masukkan alamat dari Pengaturan komputer",
                "Or enter the address shown in the computer's Settings"), 14, MUTED, false);
        manualTitle.setPadding(0, dp(28), 0, dp(8));
        root.addView(manualTitle);

        manual = new EditText(this);
        manual.setHint("192.168.1.10:8765");
        manual.setHintTextColor(MUTED);
        manual.setTextColor(TEXT);
        manual.setSingleLine(true);
        manual.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        manual.setImeOptions(EditorInfo.IME_ACTION_GO);
        manual.setBackground(rounded(CARD, 0));
        manual.setPadding(dp(14), dp(12), dp(14), dp(12));
        String saved = prefs().getString(KEY_ADDRESS, failedAddress);
        if (saved != null) manual.setText(saved);
        manual.setOnEditorActionListener((v, actionId, event) -> {
            connectManual();
            return true;
        });
        root.addView(manual, fullWidth());

        Button connect = button(tr("Sambungkan", "Connect"), true);
        connect.setOnClickListener(v -> connectManual());
        LinearLayout.LayoutParams lp = fullWidth();
        lp.topMargin = dp(10);
        root.addView(connect, lp);

        setContentView(scroll);
        startDiscovery();
    }

    private void connectManual() {
        String address = normalize(manual.getText().toString());
        if (address == null) {
            manual.setError(tr("Alamat tidak valid", "Invalid address"));
            return;
        }
        openRemote(address);
    }

    /** "192.168.1.10", "192.168.1.10:8765" atau "http://…/" menjadi "host:port". */
    static String normalize(String input) {
        String s = input.trim();
        if (s.isEmpty()) return null;
        if (!s.contains("://")) s = "http://" + s;
        Uri uri = Uri.parse(s);
        String host = uri.getHost();
        if (host == null || host.isEmpty() || host.contains(" ")) return null;
        int port = uri.getPort() > 0 ? uri.getPort() : DEFAULT_PORT;
        return host + ":" + port;
    }

    private TextView label(String text, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(String text, boolean primary) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setTextColor(primary ? Color.rgb(25, 18, 6) : TEXT);
        b.setBackground(rounded(primary ? ACCENT : CARD, primary ? 0 : Color.rgb(60, 64, 78)));
        b.setMinHeight(dp(50));
        return b;
    }

    private GradientDrawable rounded(int fill, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(12));
        if (stroke != 0) d.setStroke(dp(1), stroke);
        return d;
    }

    private LinearLayout.LayoutParams fullWidth() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    // ---------------------------------------------------------------- penemuan otomatis

    private static final class Found {
        final String name;
        final String address;

        Found(String name, String address) {
            this.name = name;
            this.address = address;
        }
    }

    private void startDiscovery() {
        stopDiscovery();
        foundList.removeAllViews();
        status.setText(tr("Mencari komputer…", "Looking for computers…"));
        spinner.setVisibility(View.VISIBLE);
        Thread t = new Thread(() -> discover(Thread.currentThread()), "risen-discovery");
        discovery = t;
        t.start();
    }

    private void stopDiscovery() {
        if (discovery != null) discovery.interrupt();
        discovery = null;
    }

    private void discover(Thread self) {
        Map<String, Found> found = new LinkedHashMap<>();
        byte[] probe = "RISEN-DISCOVER".getBytes(StandardCharsets.US_ASCII);
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            socket.setSoTimeout(400);
            List<InetAddress> targets = broadcastAddresses();
            long end = System.currentTimeMillis() + 3000;
            long nextProbe = 0;
            byte[] buf = new byte[512];
            while (System.currentTimeMillis() < end && !self.isInterrupted()) {
                if (System.currentTimeMillis() >= nextProbe) {
                    for (InetAddress target : targets) {
                        try {
                            socket.send(new DatagramPacket(probe, probe.length, target, DISCOVERY_PORT));
                        } catch (Exception ignored) {
                            // Antarmuka yang tidak bisa menyiarkan dilewati.
                        }
                    }
                    nextProbe = System.currentTimeMillis() + 1000;
                }
                DatagramPacket packet = new DatagramPacket(buf, buf.length);
                try {
                    socket.receive(packet);
                } catch (SocketTimeoutException e) {
                    continue;
                }
                Found f = parseReply(packet);
                if (f != null && !found.containsKey(f.address)) {
                    found.put(f.address, f);
                    List<Found> snapshot = new ArrayList<>(found.values());
                    ui.post(() -> { if (discovery == self) showFound(snapshot, false); });
                }
            }
        } catch (Exception ignored) {
            // Tanpa jaringan: tampilkan "tidak ditemukan".
        }
        List<Found> result = new ArrayList<>(found.values());
        ui.post(() -> { if (discovery == self) showFound(result, true); });
    }

    private static Found parseReply(DatagramPacket packet) {
        try {
            String text = new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8);
            JSONObject json = new JSONObject(text);
            if (!"risen".equals(json.optString("app"))) return null;
            int port = json.optInt("port", DEFAULT_PORT);
            if (port < 1 || port > 65535) return null;
            String host = packet.getAddress().getHostAddress();
            String name = json.optString("name", host);
            if (name.length() > 60) name = name.substring(0, 60);
            return new Found(name, host + ":" + port);
        } catch (Exception e) {
            return null;
        }
    }

    private static List<InetAddress> broadcastAddresses() {
        List<InetAddress> out = new ArrayList<>();
        try {
            for (NetworkInterface nif : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!nif.isUp() || nif.isLoopback()) continue;
                for (InterfaceAddress a : nif.getInterfaceAddresses()) {
                    InetAddress b = a.getBroadcast();
                    if (b != null && !out.contains(b)) out.add(b);
                }
            }
        } catch (Exception ignored) {
            // Tetap coba alamat siaran umum di bawah.
        }
        try {
            out.add(InetAddress.getByName("255.255.255.255"));
        } catch (Exception ignored) {
            // Tidak terjadi untuk alamat literal.
        }
        return out;
    }

    private void showFound(List<Found> found, boolean done) {
        if (foundList == null) return;
        foundList.removeAllViews();
        for (Found f : found) {
            Button b = button(f.name + "\n" + f.address, true);
            b.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
            b.setPadding(dp(16), dp(10), dp(16), dp(10));
            b.setOnClickListener(v -> openRemote(f.address));
            LinearLayout.LayoutParams lp = fullWidth();
            lp.bottomMargin = dp(10);
            foundList.addView(b, lp);
        }
        if (done) {
            spinner.setVisibility(View.GONE);
            status.setText(found.isEmpty()
                    ? tr("Komputer tidak ditemukan", "No computer found")
                    : tr("Pilih komputer", "Choose a computer"));
            if (found.isEmpty()) {
                TextView hint = label(tr(
                        "Periksa bahwa Remote HP aktif dan Windows Firewall mengizinkan aplikasi RISEN di jaringan privat. Anda juga bisa memasukkan alamatnya di bawah.",
                        "Check that Phone remote is on and Windows Firewall allows the RISEN app on private networks. You can also enter its address below."),
                        14, MUTED, false);
                hint.setPadding(0, 0, 0, dp(12));
                foundList.addView(hint);
            }
        } else {
            status.setText(tr("Pilih komputer", "Choose a computer"));
        }
    }

    // ---------------------------------------------------------------- halaman remote

    private void openRemote(String address) {
        stopDiscovery();
        foundList = null;
        final String base = "http://" + address + "/";
        final String host = Uri.parse(base).getHost();

        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "RisenApp");
        web.setWebViewClient(new WebViewClient() {
            private boolean failed;

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Hanya halaman dari komputer yang dipilih yang boleh dibuka.
                return !host.equals(request.getUrl().getHost());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) failOnce();
            }

            @SuppressWarnings("deprecation")
            @Override
            public void onReceivedError(WebView view, int code, String description, String url) {
                // Android 5.x memanggil versi lama ini.
                if (url != null && url.equals(base)) failOnce();
            }

            private void failOnce() {
                if (failed) return;
                failed = true;
                ui.post(() -> fail(address));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (failed) return;
                prefs().edit().putString(KEY_ADDRESS, address).apply();
                failedAddress = null;
            }
        });
        setContentView(web);
        web.loadUrl(base);
    }

    private void fail(String address) {
        failedAddress = address;
        showPicker();
    }

    /** Dipanggil halaman remote lewat window.RisenApp. */
    private final class Bridge {
        @JavascriptInterface
        public void forget() {
            ui.post(() -> {
                prefs().edit().remove(KEY_ADDRESS).apply();
                failedAddress = null;
                showPicker();
            });
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (web != null && (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP)) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                String action = code == KeyEvent.KEYCODE_VOLUME_DOWN ? "next" : "prev";
                web.evaluateJavascript("window.risenKey && window.risenKey('" + action + "')", null);
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
