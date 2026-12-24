package app.presenter.gereja

import android.app.Presentation
import android.content.Context
import android.graphics.Color
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Display
import android.view.WindowManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * Layar tablet = layar operator (webview Tauri). Saat proyektor dipasang lewat
 * USB-C ke HDMI/VGA, layar kedua menampilkan layar proyektor (Presentation API)
 * yang dimuat dari jembatan lokal aplikasi (src-tauri/src/bridge.rs).
 */
class MainActivity : TauriActivity() {
  private var projector: ProjectorPresentation? = null
  private lateinit var displays: DisplayManager
  private val handler = Handler(Looper.getMainLooper())

  private val listener = object : DisplayManager.DisplayListener {
    override fun onDisplayAdded(displayId: Int) = refresh()
    override fun onDisplayRemoved(displayId: Int) = refresh()
    override fun onDisplayChanged(displayId: Int) = refresh()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Layar tablet tidak mati selama ibadah.
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    displays = getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
    displays.registerDisplayListener(listener, handler)
    // Beri waktu jembatan lokal menyala sebelum layar proyektor dimuat.
    handler.postDelayed({ refresh() }, 1200)
  }

  override fun onResume() {
    super.onResume()
    refresh()
  }

  override fun onDestroy() {
    displays.unregisterDisplayListener(listener)
    projector?.dismiss()
    projector = null
    super.onDestroy()
  }

  private fun refresh() {
    val target = displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).firstOrNull()
    val current = projector
    if (current != null && (target == null || current.display.displayId != target.displayId || !current.isShowing)) {
      current.dismiss()
      projector = null
    }
    if (target != null && projector == null) {
      projector = try {
        ProjectorPresentation(this, target).also { it.show() }
      } catch (e: WindowManager.InvalidDisplayException) {
        null
      }
    }
  }
}

/** Layar proyektor di layar HDMI: webview biasa yang memuat ?window=output. */
class ProjectorPresentation(context: Context, display: Display) : Presentation(context, display) {
  private var web: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    val view = WebView(context).apply {
      setBackgroundColor(Color.BLACK)
      settings.javaScriptEnabled = true
      settings.domStorageEnabled = true
      settings.mediaPlaybackRequiresUserGesture = false
      webViewClient = object : WebViewClient() {
        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
          // Jembatan belum siap: coba lagi.
          if (request.isForMainFrame) view.postDelayed({ view.loadUrl(URL) }, 1500)
        }
      }
    }
    web = view
    setContentView(view)
    view.loadUrl(URL)
  }

  override fun onStop() {
    web?.destroy()
    web = null
    super.onStop()
  }

  companion object {
    const val URL = "http://127.0.0.1:47811/index.html?window=output"
  }
}
