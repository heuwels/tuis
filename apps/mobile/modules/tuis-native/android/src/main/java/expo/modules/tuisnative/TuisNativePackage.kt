package expo.modules.tuisnative

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import java.util.concurrent.TimeUnit

/**
 * Finds dead connections. All requests to a server with HTTP/2 use one
 * connection. When the VPN or the network changes, that connection can die with
 * no signal. React Native sets no timeouts, so each new request then waits on
 * the dead connection. A ping with no answer closes it, and the next request
 * opens a new one.
 */
class TuisNativePackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) {
        OkHttpClientProvider.setOkHttpClientFactory(
          OkHttpClientFactory {
            OkHttpClientProvider.createClientBuilder(application)
              .connectTimeout(10, TimeUnit.SECONDS)
              .pingInterval(5, TimeUnit.SECONDS)
              .build()
          }
        )
      }
    })
}
