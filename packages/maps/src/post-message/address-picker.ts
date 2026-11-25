export type AddressMapPoint = { latitude: number; longitude: number };

/** Messages emitted by the address-picker map surface (Web iframe or mobile WebView). */
export type AddressPickerOutboundMessage =
  | { type: 'map-ready' }
  | { type: 'map-error' }
  | ({ type: 'location-selected' } & AddressMapPoint);

/** Messages accepted by the address-picker map surface from the host UI. */
export type AddressPickerInboundMessage = { type: 'focus-location' } & AddressMapPoint;

export function parseAddressPickerMessage(raw: unknown): AddressPickerOutboundMessage | null {
  let data: unknown = raw;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const msg = data as { type?: string; latitude?: number; longitude?: number };
  if (msg.type === 'map-ready' || msg.type === 'map-error') {
    return { type: msg.type };
  }
  if (
    msg.type === 'location-selected' &&
    typeof msg.latitude === 'number' &&
    Number.isFinite(msg.latitude) &&
    msg.latitude >= -90 &&
    msg.latitude <= 90 &&
    typeof msg.longitude === 'number' &&
    Number.isFinite(msg.longitude) &&
    msg.longitude >= -180 &&
    msg.longitude <= 180
  ) {
    return { type: 'location-selected', latitude: msg.latitude, longitude: msg.longitude };
  }
  return null;
}