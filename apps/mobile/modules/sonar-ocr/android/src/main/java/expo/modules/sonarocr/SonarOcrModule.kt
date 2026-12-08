package expo.modules.sonarocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

class OcrFailedException(message: String?) :
  CodedException("Could not read text from the photo: ${message ?: "unknown error"}")

/** Sonar Price mode: reads prices from a photo with Google ML Kit, on the phone. */
@ExpoModule("SonarOcr")
class SonarOcrModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  @JS
  suspend fun recognizeAsync(uri: String): String {
    val image = try {
      InputImage.fromFilePath(androidContext, Uri.parse(uri))
    } catch (e: Exception) {
      throw OcrFailedException(e.message)
    }
    return suspendCancellableCoroutine { cont ->
      recognizer.process(image)
        .addOnSuccessListener { result -> cont.resume(result.text) }
        .addOnFailureListener { e -> cont.resumeWithException(OcrFailedException(e.message)) }
    }
  }
}
