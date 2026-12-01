package foundation.macha.app

import com.facebook.react.ReactApplication
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import java.security.cert.CertificateException
import javax.net.ssl.SSLException

/**
 * Application lifecycle, and the one network question JavaScript cannot
 * answer: why a request failed. React Native's `fetch` reports every failure
 * as "Network request failed", so a server whose certificate this device does
 * not trust is indistinguishable from one that is switched off.
 */
class MachaAppModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("MachaApp")

    /**
     * Restarts the JavaScript application in place. A release build has no
     * developer menu, and the endpoint registry is built once at startup, so
     * a changed server list needs this to take effect.
     */
    Function("restart") {
      val activity = appContext.currentActivity
        ?: throw CodedException("ERR_NO_ACTIVITY", "No activity to restart", null)
      val host = (activity.application as? ReactApplication)?.reactHost
        ?: throw CodedException("ERR_NO_REACT_HOST", "The application has no React host", null)
      activity.runOnUiThread { host.reload("Restart requested from Settings") }
    }

    /**
     * One GET to `url`, reporting what happened to it. Any HTTP status is an
     * answer; only a failure to get one is classified.
     */
    AsyncFunction("probe") { url: String, timeoutMs: Int ->
      probe(url, timeoutMs)
    }
  }

  private fun probe(url: String, timeoutMs: Int): Map<String, Any?> {
    var connection: HttpURLConnection? = null
    return try {
      connection = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
        instanceFollowRedirects = false
        setRequestProperty("Accept", "application/json")
      }
      mapOf("outcome" to "answered", "status" to connection.responseCode)
    } catch (error: Exception) {
      mapOf("outcome" to classify(error), "detail" to (error.message ?: error.javaClass.simpleName))
    } finally {
      connection?.disconnect()
    }
  }

  private fun classify(error: Throwable): String {
    var cause: Throwable? = error
    while (cause != null) {
      when (cause) {
        is UnknownHostException -> return "no-such-host"
        is SocketTimeoutException -> return "timed-out"
        is ConnectException -> return "connection-refused"
        is CertificateException -> return "untrusted-certificate"
        is SSLException -> return if (error.isCertificateFailure()) "untrusted-certificate" else "tls-failed"
      }
      cause = cause.cause
    }
    return "failed"
  }

  /** A handshake that failed on the chain rather than on the protocol. */
  private fun Throwable.isCertificateFailure(): Boolean {
    var cause: Throwable? = this
    while (cause != null) {
      if (cause is CertificateException || cause is java.security.cert.CertPathValidatorException) return true
      if (cause.message?.contains("Trust anchor", ignoreCase = true) == true) return true
      cause = cause.cause
    }
    return false
  }
}
