export function jsonResponse(body, init = {}) {
  const status = init.status || 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => init.headers?.[name] ?? null },
    json: jest.fn().mockResolvedValue(body),
  };
}

export function textResponse(text, init = {}) {
  const status = init.status || 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockRejectedValue(new Error(text)),
  };
}

export function passwordKeyResponse(required = false) {
  return jsonResponse({
    key_id: "password-key",
    public_key: "-----BEGIN PUBLIC KEY-----\nAQID\n-----END PUBLIC KEY-----",
    password_encryption_required: required,
  });
}
