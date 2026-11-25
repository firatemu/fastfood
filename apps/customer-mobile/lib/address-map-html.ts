import {
  generateAddressPickerHtml,
  type AddressMapPoint,
  type AddressPickerHtmlOptions,
} from '@fastfood/maps';

export type { AddressMapPoint };

const DEFAULT_VENDOR_ORIGIN =
  process.env.EXPO_PUBLIC_ADDRESS_MAP_VENDOR_BASE?.trim() ||
  process.env.EXPO_PUBLIC_STOREFRONT_MAP_FRAME_ORIGIN?.trim() ||
  (process.env.NODE_ENV !== 'production' ? 'http://map.localhost:3110' : '');

/**
 * Inline WebView HTML for delivery point selection (ADR-026).
 * MapLibre loads from the storefront map origin vendor bundle — no CDN.
 */
export function addressMapHtml(
  initialPoint: AddressMapPoint | null = null,
  requestedCenter?: AddressMapPoint | null,
  interactive = true,
): string {
  const options: AddressPickerHtmlOptions = {
    initialPoint,
    center: requestedCenter,
    interactive,
    channel: 'react-native-webview',
    vendorPublicOrigin: DEFAULT_VENDOR_ORIGIN || undefined,
  };
  return generateAddressPickerHtml(options);
}