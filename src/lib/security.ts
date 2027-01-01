import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time webhook secret comparison using SHA-256 digest normalization
 * so neither secret content nor secret length leaks via timing side-channels.
 */
export function verifySecretTimingSafe(
  providedSecret: string | null | undefined,
  expectedSecret: string | null | undefined
): boolean {
  if (!providedSecret || !expectedSecret) {
    return false;
  }

  const trimmedProvided = providedSecret.trim();
  const trimmedExpected = expectedSecret.trim();
  if (!trimmedProvided || !trimmedExpected) {
    return false;
  }

  const hashA = createHash("sha256").update(trimmedProvided, "utf8").digest();
  const hashB = createHash("sha256").update(trimmedExpected, "utf8").digest();

  return timingSafeEqual(hashA, hashB);
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}
