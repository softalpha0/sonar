import { useLocalSearchParams } from 'expo-router'

import { FeelFeatureEntry } from '@/features/feel/feel-feature-entry'

export default function Feel() {
  const { mint } = useLocalSearchParams<{ mint?: string }>()
  // A new ?mint= (e.g. from See → "Feel it first") starts a fresh Feel screen for that token.
  return <FeelFeatureEntry key={mint ?? 'none'} />
}
