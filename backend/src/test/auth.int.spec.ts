import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { app } from "../app";
import { sendVerificationEmail } from "../services/email.service";
import { PASSWORD, signedInAgent } from "./helpers";

const sentLink = () => {
  const calls = vi.mocked(sendVerificationEmail).mock.calls;
  return calls[calls.length - 1][1];
};

const tokenFrom = (link: string) => new URL(link).searchParams.get("token");

describe("auth", () => {
  it("registers, verifies, signs in, and signs out", async () => {
    const agent = request.agent(app);
    const email = "new@test.com";

    const registered = await agent.post("/api/auth/register").send({ email, password: PASSWORD });
    expect(registered.status).toBe(201);

    const verified = await agent.post("/api/auth/verify-email").send({ token: tokenFrom(sentLink()) });
    expect(verified.status).toBe(200);

    const login = await agent.post("/api/auth/login").send({ email, password: PASSWORD });
    expect(login.status).toBe(200);
    const cookie = String(login.headers["set-cookie"]);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);

    await agent.post("/api/auth/logout");
    const afterLogout = await agent.get("/api/auth/me");
    expect(afterLogout.status).toBe(401);
  });

  it("signs out the old account when a new account's email is confirmed", async () => {
    const agent = await signedInAgent("old@test.com");
    expect((await agent.get("/api/auth/me")).status).toBe(200);

    await request(app).post("/api/auth/register").send({ email: "daniel.wong@test.com", password: PASSWORD });
    const verified = await agent.post("/api/auth/verify-email").send({ token: tokenFrom(sentLink()) });

    expect(verified.status).toBe(200);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("refuses to sign in before the email is confirmed", async () => {
    const email = "unverified@test.com";
    await request(app).post("/api/auth/register").send({ email, password: PASSWORD });

    const login = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });

    expect(login.status).toBe(403);
    expect(login.body.code).toBe("EMAIL_NOT_VERIFIED");
    expect(login.headers["set-cookie"]).toBeUndefined();
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await signedInAgent("real@test.com");

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "real@test.com", password: "wrong-password" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@test.com", password: "wrong-password" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it("rejects a used or made-up verification token", async () => {
    const res = await request(app).post("/api/auth/verify-email").send({ token: "made-up" });

    expect(res.status).toBe(400);
  });

  it("rejects a password over 128 characters", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "long@test.com", password: "a".repeat(130) });

    expect(res.status).toBe(400);
  });

  it("rejects a body over 200 kb", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "big@test.com", password: "x".repeat(300_000) });

    expect(res.status).toBe(413);
  });

  it("rejects a forged session cookie", async () => {
    const res = await request(app).get("/api/auth/me").set("Cookie", "token=not-a-real-jwt");

    expect(res.status).toBe(401);
  });
});
