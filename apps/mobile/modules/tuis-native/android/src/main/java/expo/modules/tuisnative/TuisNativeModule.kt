package expo.modules.tuisnative

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TuisNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TuisNative")

    // Only iOS sends this. On Android, the shortcut opens the link itself.
    Events("onQuickAction")

    Function("takeQuickAction") {
      null as String?
    }

    AsyncFunction("recognizeText") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(InputImage.fromFilePath(context, Uri.parse(uri)))
        .addOnSuccessListener { text ->
          promise.resolve(text.textBlocks.flatMap { block -> block.lines.map { it.text } })
        }
        .addOnFailureListener { e ->
          promise.reject("ERR_TEXT_RECOGNITION", e.message, e)
        }
        .addOnCompleteListener { recognizer.close() }
    }
  }
}
