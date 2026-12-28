const SENSITIVE_KEY_PARTS = [
  "token",
  "secret",
  "password",
  "authorization",
  "cookie",
  "session",
  "credential",
  "apikey",
  "jwt",
  "csrf",
  "verifier",
  "code",
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return SENSITIVE_KEY_PARTS.some((part) => {
    if (part === "code") {
      // Avoid redacting non-secret fields like `postal_code`, `country_code`, `error.code`.
      return normalized === "code" || normalized === "authorizationcode" || normalized === "authcode";
    }
    return normalized.includes(part);
  });
}

export function redactSensitivePayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitivePayload);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (isSensitiveKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitivePayload(v);
      }
    }
    return out;
  }
  return value;
}
