import { parseScannedText } from '@sonar/shared'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Input } from 'heroui-native/input'
import { useRef, useState } from 'react'
import { Linking, Text, View } from 'react-native'

/** Wait this long before acting on the same QR again, so one code doesn't open five reports. */
const RESCAN_MS = 3_000

/**
 * See → Token mode: scan a QR (token address, Solana Pay token link, or a Solscan / GeckoTerminal /
 * Birdeye / Dexscreener / Jupiter token link), or paste an address, then open its safety report.
 */
export function SeeTokenMode({ active }: { active: boolean }) {
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [text, setText] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const last = useRef<{ data: string; at: number } | null>(null)

  function open(raw: string): boolean {
    const result = parseScannedText(raw)
    if (result.kind === 'token') {
      setNote(null)
      router.push({ pathname: '/see/report', params: { mint: result.mint } })
      return true
    }
    if (result.kind === 'solanaPay') {
      setNote("That's a payment request, not a token. Paying by QR isn't in Sonar yet.")
      return false
    }
    setNote("That code doesn't hold a Solana token address.")
    return false
  }

  function onScanned(data: string) {
    const now = Date.now()
    if (last.current && last.current.data === data && now - last.current.at < RESCAN_MS) return
    last.current = { data, at: now }
    open(data)
  }

  return (
    <View className="gap-4">
      <View className="aspect-square w-full overflow-hidden rounded-3xl bg-neutral-900">
        {!permission ? null : permission.granted ? (
          <>
            <CameraView
              active={active}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              facing="back"
              onBarcodeScanned={({ data }) => onScanned(data)}
              style={{ flex: 1 }}
            />
            <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
              <View className="h-2/3 w-2/3 rounded-3xl border-4 border-white/70" />
            </View>
          </>
        ) : (
          <View className="flex-1 items-center justify-center gap-4 p-6">
            <Text className="text-center text-base text-neutral-300">
              Point your camera at a token QR code to check it before you buy.
            </Text>
            {permission.canAskAgain ? (
              <Button onPress={() => void requestPermission()}>
                <Button.Label>Allow camera</Button.Label>
              </Button>
            ) : (
              <Button variant="outline" onPress={() => void Linking.openSettings()}>
                <Button.Label>Open settings to allow the camera</Button.Label>
              </Button>
            )}
          </View>
        )}
      </View>

      {note ? <Text className="text-center text-sm text-amber-400">{note}</Text> : null}

      <View className="gap-2">
        <Text className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Or paste an address</Text>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(t) => {
            setText(t)
            setNote(null)
          }}
          placeholder="Token address or a Solscan / GeckoTerminal link"
          value={text}
        />
        <Button isDisabled={!text.trim()} onPress={() => open(text)}>
          <Button.Label>Check this token</Button.Label>
        </Button>
      </View>
    </View>
  )
}
