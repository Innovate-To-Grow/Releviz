/**
 * @jest-environment jsdom
 */

import { loginWithPassword } from "@/lib/api/auth";
import { resetAuth } from "@/__tests__/lib/api/support/auth";
import {
  passwordKeyResponse,
  jsonResponse,
} from "@/__tests__/lib/api/support/responses";

describe("auth API helpers", () => {
  beforeEach(resetAuth);

  test("encrypts password fields when the backend requires it", async () => {
    const originalCrypto = globalThis.crypto;
    const originalTextEncoder = globalThis.TextEncoder;
    const importKey = jest.fn().mockResolvedValue("imported-key");
    const encrypt = jest
      .fn()
      .mockResolvedValue(Uint8Array.from([1, 2, 3]).buffer);
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: { subtle: { importKey, encrypt } },
    });
    if (!globalThis.TextEncoder) {
      Object.defineProperty(globalThis, "TextEncoder", {
        configurable: true,
        value: require("node:util").TextEncoder,
      });
    }
    global.fetch
      .mockResolvedValueOnce(passwordKeyResponse(true))
      .mockResolvedValueOnce(jsonResponse({ message: "ok" }));

    await loginWithPassword({
      email: "ada@example.com",
      password: "secret-password",
    });

    const payload = JSON.parse(global.fetch.mock.calls[1][1].body);
    expect(payload).toEqual({
      email: "ada@example.com",
      password: "AQID",
      key_id: "password-key",
    });
    expect(importKey).toHaveBeenCalledWith(
      "spki",
      Uint8Array.from([1, 2, 3]),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    );
    expect(encrypt).toHaveBeenCalledWith(
      { name: "RSA-OAEP" },
      "imported-key",
      expect.anything(),
    );
    expect(Array.from(encrypt.mock.calls[0][2])).toEqual(
      Array.from(new TextEncoder().encode("secret-password")),
    );

    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: originalCrypto,
    });
    Object.defineProperty(globalThis, "TextEncoder", {
      configurable: true,
      value: originalTextEncoder,
    });
  });

  test("rejects unavailable key negotiation and browser encryption", async () => {
    global.fetch.mockResolvedValueOnce(
      jsonResponse({ detail: "key unavailable" }, { status: 503 }),
    );
    await expect(
      loginWithPassword({ email: "x", password: "password123" }),
    ).rejects.toThrow("key unavailable");

    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: {},
    });
    global.fetch.mockResolvedValueOnce(passwordKeyResponse(true));
    await expect(
      loginWithPassword({ email: "x", password: "password123" }),
    ).rejects.toThrow("Unable to secure password for transmission.");
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: originalCrypto,
    });
  });
});
