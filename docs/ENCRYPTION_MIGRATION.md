# Encryption Key Migration Guide — FacultyOS AI v2.0

## 1. Why Migration Is Needed
Previously, `backend/src/utils/encryption.ts` derived the AES-256-GCM key from `sha256(JWT_ACCESS_SECRET)`. Rotating `JWT_ACCESS_SECRET` would render all stored OAuth tokens unreadable.

Phase 1 introduces a dedicated `ENCRYPTION_KEY` (32 bytes, hex or base64) and a versioned ciphertext format (`v2:<iv>:<tag>:<cipher>`).

## 2. Safety Rules
- `decryptSecret()` **only** decrypts `v2:` payloads using `ENCRYPTION_KEY`.
- Legacy `v1` payloads (`<iv>:<tag>:<cipher>`) throw an explicit migration error instead of silently decrypting with the wrong key.

## 3. Migration Procedure
1. Generate a new `ENCRYPTION_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Set `ENCRYPTION_KEY` in `backend/.env` (keep the old `JWT_ACCESS_SECRET` available as `LEGACY_JWT_SECRET` during migration).
3. For each existing `EmailAccount` document with `encryptedAccessToken` or `encryptedRefreshToken` not starting with `v2:`:
   - Call `reencryptLegacySecret(oldCipherText, legacyJwtAccessSecret)` from `backend/src/utils/encryption.ts`.
   - Save the returned `v2:...` ciphertext back to MongoDB.
4. Verify decryption with `decryptSecret(newCipherText)` before rotating `JWT_ACCESS_SECRET`.
