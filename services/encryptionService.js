import {
    env,
    user,
    axios,
    color,
    s3,crypto,
    db,jsonify,
    responseCodes,
    router,fs,path,
    encrypt, decrypt,
    print, log, logError
} from './coreServices.js';

/**
 * @file encryptionService.js
 * @description
 * Handles encryption, decryption, and enterprise key generation.
 *
 * This service supports AES-GCM encryption (default v1.0) with
 * IV + AuthTag integrity checks and database-backed config retrieval.
 *
 * It’s paranoid by design — as all good encryption should be.
 */
// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────

const ENCRYPTION_KEY = Buffer.from(process.env.DATABASE_ENCRYPTION_KEY, 'hex');

/**
 * Default supported encryption algorithm configs.
 * Used if database configuration is missing.
 * @type {Record<number, {
 *  algorithm: string,
 *  ivLength: number,
 *  encoding: BufferEncoding,
 *  version: number
 * }>}
 */
const ENCRYPTION_CONFIGS = {
    1: {
        algorithm: 'aes-256-gcm',
        ivLength: 12,
        encoding: 'base64',
        version: 1.0
    }
};

const DEFAULT_VERSION = 1.0;

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────

/**
 * Fetches encryption configuration for a given version from the `encryptConfigs` table.
 *
 * @async
 * @function fetchConfig
 * @param {number} version - Encryption version number.
 * @returns {Promise<{ algorithm: string, ivLength: number, encoding: BufferEncoding, version: number }>}
 *  - Returns encryption configuration for the specified version.
 *
 * @example
 * const cfg = await fetchConfig(1.0);
 * // → { algorithm: "aes-256-gcm", ivLength: 12, encoding: "base64", version: 1.0 }
 */
async function fetchConfig(version) {

    const config = await db('sys_encryptConfigs')
        .select('*')
        .where({version})
        .first();

    // log(config)

    config.version = parseFloat(config?.version);

    return config;
}

//                                            ──────────── END ────────────


/**
 * Create a Caesar shift helper.
 *
 * @param {string} input - The string to shift.
 * @param {number} shift - How much to shift (positive = forward, negative = backward).
 * @returns {string} Shifted string.
 */
export function caesarCustom(input, shift) {
    // Default = printable ASCII (from 32 = space to 126 = ~)
    const chars = [...Array(95)].map((_, i) => String.fromCharCode(32 + i)).join("");
    const len = chars.length;

    return input.split("").map(ch => {
        const idx = chars.indexOf(ch);
        if (idx === -1) return ch;
        const newIdx = (idx + shift + len) % len;
        return chars[newIdx];
    }).join("");
}

//                                      ──────────── END ────────────

/**
 * Reverse Caesar shift using today's day number as the shift amount.
 *
 * @param {string} input - The string to decode.
 * @param {number} shift - The browsers timestamp
 * @returns {string} Decoded string.
 */
export function reverseCaesarDayShift(input, shift) {
    // const shift = new Date().getDate(); // 1–31
    // if (!shift) { shift = new Date().getDate(); }
    log({shift})
    return caesarCustom(input, -shift);
}

//                                      ──────────── END ────────────

/**
 * Forward Caesar shift (encoding) using today's day number.
 *
 * @param {string} input - The string to decode.
 * @param {number} shift - The browsers timestamp
*/
export function forwardCaesarDayShift(input, shift = new Date().getDate()) {
    // const shift = new Date().getDate();
    // if (!shift) { shift = new Date().getDate(); }
    log({shift})
    return caesarCustom(input, shift);
}

//                                            ──────────── END ────────────

// BUGS:

// TODO:

// NOTES:

// ───────────────────────────────────────────────────── Encrypt ───────────────────────────────────────────────────────
/**
 * Encrypts a value using AES-GCM with the configured key and IV.
 *
 * @async
 * @function encrypt
 * @param {string} value - The plaintext value to encrypt.
 * @param {number} [version=1.0] - Encryption config version (defaults to v1.0).
 * @returns {Promise<{ version: number, iv: string, tag: string, value: string, msg: string } | { resCode: number, msg: string }>}
 *  - Returns an object with encryption metadata or standardized error object.
 *
 * @example
 * const result = await encrypt({ value: "secret data" });
 * // → { version: 1, iv: "...", tag: "...", value: "..." }
 */
export async function encrypt(value, version = DEFAULT_VERSION) {

    if (!value) return {
        resCode: responseCodes.BAD_REQUEST,
        msg: 'Nothing to encrypt'
    }

    const config = await fetchConfig(version)

    // if (!config) throw new Error(`Unsupported encryption version: ${version}`);

    if (!config) return {
        resCode: responseCodes.BAD_REQUEST,
        msg: `Unsupported encryption version: ${version}`
    }

    try {

        const iv = crypto.randomBytes(config.ivLength);
        const cipher = crypto.createCipheriv(config.algorithm, ENCRYPTION_KEY, iv);

        // ALWAYS encrypt bytes
        const plainBuf =
            Buffer.isBuffer(value)
                ? value
                : Buffer.from(String(value), 'utf8');

        // Binary mode encryption
        const ciphertext = Buffer.concat([
            cipher.update(plainBuf),
            cipher.final()
        ]);

        const tag = cipher.getAuthTag();

        return {
            version,
            iv: iv.toString('base64'),
            tag: tag.toString('base64'),
            value: ciphertext      // <-- IMPORTANT: this is now raw binary
        };

    } catch (error) {
        const eventLog = await logError(
            error,
            { value, version },
            'Primary API',
            'encryptionServices.encrypt',
        )
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// ───────────────────────────────────────────────────── Decrypt ───────────────────────────────────────────────────────

/**
 * Decrypts a value previously encrypted using AES-GCM.
 *
 * Automatically uses the correct config version to decode IV, AuthTag, and payload.
 *
 * @async
 * @function decrypt
 * @param {string} value - The encrypted value (base64).
 * @param {string} iv - Initialization vector.
 * @param {string} tag - Authentication tag.
 * @param {number} [version=1.0] - Version of encryption config used.
 * @returns {Promise<Buffer|null>}
 *  - Resolves with the original decrypted binary data as a Buffer.
 *  - Returns null if decryption fails or authentication cannot be verified.
 *
 * @example
 * const plaintext = await decrypt({
 *   value: "h8#ja81@...",
 *   iv: "YWFhYmJiY2NjZGRk",
 *   tag: "eeeaa111bbb",
 *   version: 1
 * });
 * // → "secret data"
 */
export async function decrypt( value, iv, tag, version = DEFAULT_VERSION ) {

    // log({value, iv, tag, version})

    if (value === '') {
        return value
    }

    if (!value || !iv || !tag) return value;

    const config = await fetchConfig(version)

    try {

        const decipher = crypto.createDecipheriv(
            config.algorithm,
            ENCRYPTION_KEY,
            Buffer.from(iv, 'base64')
        );

        decipher.setAuthTag(Buffer.from(tag, 'base64'));

        // value from MySQL BLOB is already ciphertext bytes
        const ciphertext =
            Buffer.isBuffer(value)
                ? value
                : Buffer.from(value, 'base64');

        return Buffer.concat([
            decipher.update(ciphertext),
            decipher.final()
        ]);

    } catch (error) {
        const eventLog = await logError(
            error,
            { value, iv, tag, version },
            'Primary API',
            'encryptionServices.decrypt',
        )
        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// ───────────────────────────────────────────────── Enterprise Keygen ─────────────────────────────────────────────────
/**
 * Generates a 256-bit enterprise encryption key using PBKDF2.
 *
 * Takes three user-provided "answers" (seed, salt, iterations)
 * and derives a deterministic key using HMAC-SHA256.
 *
 * @async
 * @function generateEnterpriseKey
 * @param {Object} params
 * @param {string} params.answer1 - Seed input (used as password/entropy).
 * @param {string} params.answer2 - Salt input (used as salt).
 * @param {string} params.answer3 - Iteration count (must be a positive integer).
 * @returns {Promise<string | { code: number, resCode: number, msg: string }>}
 *  - Returns hex-encoded derived key or standardized error object.
 *
 * @example
 * const key = await generateEnterpriseKey({
 *   answer1: "hunter2",
 *   answer2: "randomSalt",
 *   answer3: "100000"
 * });
 * // → "bba9d5e0a5f6..."
 */
export async function generateEnterpriseKey({ answer1, answer2, answer3 }) {

    try {

        if (!answer1 || !answer2 || !answer3) {
            throw new Error('All three answers are required');
        }

        const seed = answer1;
        const salt = answer2;
        const iterations = parseInt(answer3, 10);

        if (isNaN(iterations) || iterations <= 0) {
            throw new Error('Answer 3 must be a positive number (iteration count)');
        }

        const key = crypto.pbkdf2Sync(
            seed,
            salt,
            iterations,
            32,        // 256-bit key
            'sha256'   // HMAC-SHA256
        );

        return key.toString('hex');

    } catch(error) {

        const eventLog = await logError(
            error,
            { },
            'Primary API',
            'encryptionServices.keygen',
        )
        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }

}

// ───────────────────────────────────────────────────── Decrypt ───────────────────────────────────────────────────────

/**
 * Decrypts AES-GCM encrypted data and returns the raw binary payload as a Buffer.
 *
 * This function is intended for non-text data (files, images, signatures, PDFs, etc).
 * Unlike `decrypt()`, it does NOT attempt UTF-8 decoding and therefore preserves the
 * exact original byte sequence that was encrypted.
 *
 * Use this when the original plaintext was a Buffer instead of a string.
 *
 * @async
 * @function decryptToBuffer
 * @param {string|Buffer} value - The encrypted value. Typically a base64 encoded string
 *                                retrieved from the database (BLOB/TEXT).
 * @param {string} iv - Initialization Vector used during encryption.
 * @param {string} tag - AES-GCM authentication tag generated during encryption.
 * @param {number} [version=DEFAULT_VERSION] - Encryption configuration version.
 *
 * @returns {Promise<Buffer|null>}
 *  - Resolves with the original decrypted binary data as a Buffer.
 *  - Returns null if decryption fails or authentication cannot be verified.
 *
 * @example
 * const fileBuffer = await decryptToBuffer(
 *   record.studentSignature,
 *   recordMeta.iv,
 *   recordMeta.tag,
 *   recordMeta.version
 * );
 *
 * // Convert back into a browser displayable image
 * const dataUrl = `data:image/png;base64,${fileBuffer.toString('base64')}`;
 */

export async function decryptToBuffer(value, iv, tag, version = DEFAULT_VERSION) {

    if (!value || !iv || !tag) return null;

    const config = await fetchConfig(version);

    try {

        const decipher = crypto.createDecipheriv(
            config.algorithm,
            ENCRYPTION_KEY,
            Buffer.from(iv, config.encoding)
        );

        decipher.setAuthTag(Buffer.from(tag, config.encoding));

        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(value, config.encoding)),
            decipher.final()
        ]);

        return decrypted;

    } catch (error) {
        const eventLog = await logError(
            error,
            { value, iv, tag, version },
            'Primary API',
            'encryptionServices.decryptToBuffer'
        );
        return null;
    }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} EncryptionService
 * @property {(params: { value: string, version?: number }) => Promise<{ version: number, iv: string, tag: string, value: string } | { code: number, resCode: number, msg: string }>} encrypt
 * @property {(params: { value: string, iv: string, tag: string, version?: number }) => Promise<string | { code: number, resCode: number, msg: string }>} decrypt
 * @property {(params: { answer1: string, answer2: string, answer3: string }) => Promise<string | { code: number, resCode: number, msg: string }>} generate
 */

/** Export as a grouped object */
export const es = {
    encrypt,
    decrypt,
    decryptImage: decryptToBuffer,
    generate: generateEnterpriseKey
};

// BUGS:

// TODO:

// ====== Notes... OF DOOOOOM! ====== //
