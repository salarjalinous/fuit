import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { type AppAttestField, type AttestDeps, assertCapture, captureClientData, ensureAttestKey, loadIntegrity } from './attest';
import { currentUserId, registerAttestKey, startCaptureSession } from './client';
import { toHex } from './jpeg';

/** Device wiring for attest.ts: Secure Enclave via @expo/app-integrity, Keychain, and the Edge Functions. */
function deps(): AttestDeps | null {
  const integrity = loadIntegrity();
  if (!integrity) return null;
  return {
    integrity,
    store: {
      get: (k) => SecureStore.getItemAsync(k),
      // This-device-only, so a restored backup on a new phone does not bring a key id whose key stayed behind.
      set: (k, v) => SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
    },
    startSession: startCaptureSession,
    register: registerAttestKey,
    now: Date.now,
  };
}

const sha256Hex = async (bytes: Uint8Array) =>
  toHex(await digest(CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));

/** Registers this device's key in the background when the camera opens. Safe to call often. */
export async function prepareAttestKey(): Promise<void> {
  const d = deps();
  const userId = d && (await currentUserId());
  if (d && userId) await ensureAttestKey(userId, d);
}

/** Returns the signer for one capture, or undefined when this device cannot attest or the capture has no session. */
export function captureAttester(
  photoUri: string,
  nonce: string | null,
): ((rawSignals: string) => Promise<AppAttestField | null>) | undefined {
  const d = deps();
  if (!d || !nonce) return undefined;
  return async (rawSignals) => {
    const userId = await currentUserId();
    if (!userId) return null;
    return assertCapture(
      userId,
      async () => captureClientData(nonce, new Uint8Array(await new File(photoUri).arrayBuffer()), rawSignals, sha256Hex),
      d,
    );
  };
}
