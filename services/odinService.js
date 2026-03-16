import {
    env,
    user,
    db, s3,
    responseCodes,
    encrypt,decrypt,
    router, fs, path,
    print, log, logError
} from './coreServices.js';

import Hashids from "hashids";


/** Custom alphabet excluding ambiguous characters (like 0, O, I, 1) */
const CUSTOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789@#$%&';

/**
 * @file odinService.js
 * @description
 * Provides encoding and decoding utilities for ODIN identifiers using Hashids.
 *
 * These functions create obfuscated unique identifiers (“ODINs”) from user IDs,
 * incorporating UUIDs and a peppered salt for extra entropy.
 */

// ────────────────────────────────────────────────── Helpers ──────────────────────────────────────────────────────────



//                                      ──────────── END ────────────



//                                      ──────────── END ────────────



// ────────────────────────────────────────────────── Generate ─────────────────────────────────────────────────────────

/**
 * Generate an ODIN key for a given user.
 *
 * Process:
 * - Fetches the user’s UUID if not provided.
 * - Creates a composite salt (UUID + static SALT_KEY or custom pepper).
 * - Uses Hashids to encode the numeric `userId` into a human-safe obfuscated string.
 *
 * @async
 * @function generateOdin
 * @param {number} userId - Numeric database ID of the user to encode.
 * @param {string} [uuid] - UUID associated with the user. Fetched from DB if omitted.
 * @param {string} [pepper] - Optional override for `env.SALT_KEY`.
 * @returns {Promise<string | { code: number, resCode: number, msg: string }>}
 *  - Returns encoded ODIN string on success, or an error object on failure.
 *
 * @example
 * const odinKey = await generateOdin(42, '7f6e-1234-88a9', 'myPepper');
 * // "Q2#B$T9L"
 */
export async function generateOdin( userId, uuid, pepper ) {

    // log({userId, uuid, pepper})

    let salt = env.SALT_KEY

    if (!userId) {
        throw new Error('Incomplete request. Cannot continue...');
    }

    try {

        // === get the uuid if it is not provided ===
        if (!uuid) {
           const [user] = await db('users')
               .select('uuid')
               .where('id', userId);


           uuid = user.uuid;
        }

        if (pepper) {
            salt = pepper
        }

        // === Create dynamic salt based on entity UUID + static SALT_KEY or table name ===
        const fullSalt = `${salt}-${uuid}`;

        // === Instantiate hashids with composite salt ===
        const hashids = new Hashids(fullSalt, 8, CUSTOM_ALPHABET);

        // === Generate Odin ===
        return hashids.encode(userId); // e.g., "GH#2F$M9"

    } catch (error) {

        const eventLog = await logError(
            error,
            { userId, uuid, pepper },
            'Primary API',
            'odinService.generate'
        )

        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Decode ODIN ──────────────────────────────────────────────────────

/**
 * Decode an ODIN key back to its numeric user ID.
 *
 * Process:
 * - Rebuilds the same composite salt used during encoding.
 * - Uses Hashids to decode the ODIN string back to its original user ID.
 *
 * @async
 * @function decodeOdin
 * @param {string} odinKey - The encoded ODIN string.
 * @param {string} uuid - The UUID originally tied to the user.
 * @param {string} [salt] - Optional override for `env.SALT_KEY`.
 * @returns {Promise<number | { code: number, resCode: number, msg: string }>}
 *  - Returns numeric user ID on success, or an error object on failure.
 *
 * @example
 * const userId = await decodeOdin('Q2#B$T9L', '7f6e-1234-88a9');
 * // 42
 */
export async function decodeOdin( odinKey, uuid, salt ) {

    log({ odinKey, uuid, salt})

    if (!odinKey || !uuid) {
        throw new Error('Missing required keys.');
    }

    try {

        let pepper = env.SALT_KEY;

        if (salt) {
            pepper = salt
        }

        // === Create dynamic salt based on entity UUID + static SALT_KEY ===
        const fullSalt = `${pepper}-${uuid}`;

        // === Instantiate hashids with composite salt ===
        const hashids = new Hashids(fullSalt, 8, CUSTOM_ALPHABET);

        // === Decode Odin ===
        const decoded = hashids.decode(odinKey);

        if (!decoded.length) {
            throw new Error('Invalid ODIN key or UUID. Nothing decoded.');
        }

        return decoded[0];

    } catch (error) {

        const eventLog = await logError(
            error,
            { odinKey, uuid, salt },
            'Primary API',
            'odinService.decode'
        )

        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} OdinService
 * @property {(userId: number, uuid?: string, pepper?: string) => Promise<string | { code: number, resCode: number, msg: string }>} generate
 * @property {(odinKey: string, uuid: string, salt?: string) => Promise<number | { code: number, resCode: number, msg: string }>} decode
 */


/** Export as a grouped object */
export const odin = {
    generate: generateOdin,
    decode: decodeOdin
};

// BUGS:

// TODO:

// NOTES:

