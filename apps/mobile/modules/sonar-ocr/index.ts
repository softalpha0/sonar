import { requireOptionalNativeModule } from 'expo'

interface SonarOcrModule {
  /** Reads the text in a local image (file:// URI from the camera). Runs on the phone; no network. */
  recognizeAsync(uri: string): Promise<string>
}

const native = requireOptionalNativeModule<SonarOcrModule>('SonarOcr')

/** False in Expo Go or a build made before this module was added. */
export const ocrAvailable = native !== null

export async function recognizeText(uri: string): Promise<string> {
  if (!native) throw new Error('Text recognition is not in this build. Rebuild the app.')
  return native.recognizeAsync(uri)
}
