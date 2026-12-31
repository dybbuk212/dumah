import { describe, expect, it, afterEach, vi } from "vitest";
import { parseSnsSigningCertUrl, parseSnsSubscribeUrl, verifySnsEnvelope, type SnsEnvelope } from "@/lib/auth/sns-verify";

const topicArn = "arn:aws:sns:us-east-1:123456789012:ses-events";
const base: SnsEnvelope = {
  Type: "Notification", MessageId: "message-1", TopicArn: topicArn, Message: "{}",
  Timestamp: "2026-12-31T00:00:00.000Z", SignatureVersion: "2", Signature: "invalid",
  SigningCertURL: "https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc123.pem",
};
afterEach(() => vi.unstubAllGlobals());

describe("SNS URL validation", () => {
  it("accepts only the regional AWS SNS certificate endpoint", () => {
    expect(parseSnsSigningCertUrl(base.SigningCertURL, topicArn)?.toString()).toBe("https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc123.pem");
    expect(parseSnsSigningCertUrl("https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem", "arn:aws:sns:us-east-1:123456789012:topic")).not.toBeNull();
    expect(parseSnsSigningCertUrl("https://sns.ap-unknown-9.amazonaws.com/SimpleNotificationService-abc.pem", "arn:aws:sns:ap-unknown-9:123456789012:topic")).toBeNull();
    for (const url of [
      "http://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem",
      "https://sns.us-west-2.amazonaws.com/SimpleNotificationService-abc.pem",
      "https://sns.us-east-1.amazonaws.com.evil.test/SimpleNotificationService-abc.pem",
      "https://user@sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem",
      "https://sns.us-east-1.amazonaws.com:8443/SimpleNotificationService-abc.pem",
      "https://127.0.0.1/SimpleNotificationService-abc.pem",
      "https://sns.us-east-1.amazonaws.com/other.pem",
      "https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc.pem?x=1",
    ]) expect(parseSnsSigningCertUrl(url, topicArn)).toBeNull();
  });

  it("supports the AWS China partition only with its matching endpoint", () => {
    const arn = "arn:aws-cn:sns:cn-north-1:123456789012:topic";
    expect(parseSnsSigningCertUrl("https://sns.cn-north-1.amazonaws.com.cn/SimpleNotificationService-abc.pem", arn)).not.toBeNull();
    expect(parseSnsSigningCertUrl("https://sns.cn-north-1.amazonaws.com/SimpleNotificationService-abc.pem", arn)).toBeNull();
  });

  it("requires a signed confirmation URL matching the topic and token", () => {
    const envelope = { ...base, Type: "SubscriptionConfirmation" as const, Token: "secret-token" };
    const valid = "https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription&TopicArn=arn%3Aaws%3Asns%3Aus-east-1%3A123456789012%3Ases-events&Token=secret-token";
    const rebuilt = parseSnsSubscribeUrl(valid, envelope);
    expect(rebuilt?.origin).toBe("https://sns.us-east-1.amazonaws.com");
    expect(rebuilt?.searchParams.get("Token")).toBe("secret-token");
    expect(parseSnsSubscribeUrl(valid.replace("secret-token", "wrong"), envelope)).toBeNull();
    expect(parseSnsSubscribeUrl(valid.replace("sns.us-east-1.amazonaws.com", "169.254.169.254"), envelope)).toBeNull();
    expect(parseSnsSubscribeUrl(valid.replace("https://", "http://"), envelope)).toBeNull();
  });

  it("does not fetch a certificate URL rejected by the validator", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifySnsEnvelope({ ...base, SigningCertURL: "https://attacker.test/cert.pem" })).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("disables redirects and bounds the certificate request", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("not a certificate", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifySnsEnvelope(base)).toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeDefined();
  });
});
