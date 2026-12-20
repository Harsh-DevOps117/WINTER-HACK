import { createHmac, timingSafeEqual } from "node:crypto";
const secret = () => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.DATA_MODE === "aws")
    throw new Error("SESSION_SECRET is required in AWS mode.");
  return "local-demo-only-not-for-cloud";
};
export const sign = (value: string) =>
  `${value}.${createHmac("sha256", secret()).update(value).digest("hex")}`;
export function verify(value: string | undefined): string | null {
  if (!value) return null;
  const cut = value.lastIndexOf(".");
  if (cut < 1) return null;
  const body = value.slice(0, cut);
  const expected = sign(body);
  return Buffer.byteLength(expected) === Buffer.byteLength(value) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(value))
    ? body
    : null;
}
