export function isDeliveryAddressPart(value: string | null | undefined): boolean {
  const text = value?.trim()
  return Boolean(text && !/^(?:n\s*\/?\s*a|not applicable|[-–—]+)$/i.test(text))
}

export function hasFullDeliveryAddress(address: { addressLine1?: string | null; city?: string | null }): boolean {
  return isDeliveryAddressPart(address.addressLine1) && isDeliveryAddressPart(address.city)
}
