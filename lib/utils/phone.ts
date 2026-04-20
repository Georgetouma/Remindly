// Normalize a phone number to E.164 format, defaulting to +961 (Lebanon)
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')

  if (raw.startsWith('+')) {
    return '+' + digits
  }

  // Lebanese local numbers: 8 digits (mobile 03/70/71/76/78/79/81) or 7 digits
  if (digits.length <= 8) {
    return '+961' + digits
  }

  // Already has country code without +
  return '+' + digits
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone)
}
