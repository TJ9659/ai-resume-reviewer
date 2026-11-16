import { describe, expect, it } from "vitest";
import { transportOptions } from "./email.service";

describe("transportOptions", () => {
  it("uses an encrypted connection and a login for Gmail on port 465", () => {
    expect(transportOptions({ host: "smtp.gmail.com", port: 465, user: "resumetric.app@gmail.com", pass: "app-password" })).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: "resumetric.app@gmail.com", pass: "app-password" },
    });
  });

  it("sends no login to Mailpit, which doesn't expect one", () => {
    expect(transportOptions({ host: "localhost", port: 1026 })).toEqual({
      host: "localhost",
      port: 1026,
      secure: false,
      auth: undefined,
    });
  });
});
