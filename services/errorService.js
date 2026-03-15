// ───── Dependencies ─────
import {
    context,
    db,
    print,
    log
} from './coreServices.js';

import { dbMaster } from "./databaseService.js";

// ANSI colors
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

// MySQL TEXT max is 65,535 bytes. Keep a safety buffer.
const MAX_TEXT_BYTES = 60_000;
let isHandlingError = false;
const testing = false

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────

/**
 * Safely stringify and truncate data to fit within MySQL TEXT limits.
 *
 * - Measures byte length, not string length
 * - Never throws
 * - Appends truncation marker when cut
 *
 * @param {any} value
 * @param {number} maxBytes
 * @returns {string}
 */
function safeJsonForText(value, maxBytes = MAX_TEXT_BYTES) {
    let json;

    try {
        json = JSON.stringify(value ?? {});
    } catch (err) {
        json = JSON.stringify({
            __serializationError: true,
            message: err?.message ?? String(err)
        });
    }

    return safeText(json, maxBytes);
}


//                                            ──────────── END ────────────

/**
 * Safely truncate any value to fit within MySQL TEXT byte limits.
 *
 * - Accepts string or any value
 * - Measures UTF-8 byte length
 * - Never throws
 *
 * @param {any} value
 * @param {number} maxBytes
 * @returns {string|null}
 */
function safeText(value, maxBytes = MAX_TEXT_BYTES) {
    if (value === null || value === undefined) return null;

    let str;

    try {
        str = typeof value === 'string'
            ? value
            : String(value);
    } catch {
        return '[UNSTRINGIFIABLE VALUE]';
    }

    const byteLength = Buffer.byteLength(str, 'utf8');

    if (byteLength <= maxBytes) {
        return str;
    }

    const truncated = Buffer
        .from(str, 'utf8')
        .subarray(0, maxBytes)
        .toString('utf8');

    return `${truncated}\n[TRUNCATED ${byteLength - maxBytes} BYTES]`;
}

//                                            ──────────── END ────────────



// ───────────────────────────────────────────────────── Errors ────────────────────────────────────────────────────────

/**
 * Logs an error into the database and returns a structured result
 *
 * @param {Error|any} error - The error object
 * @param {object} payload - Data that triggered the error (request body, params, etc.)
 * @param {string} source - The origin of the error (e.g., 'Primary API', 'Client App')
 * @param {string} location - Specific function, service, endpoint or page where the error occurred (e.g. addUser)
 *
 * @returns {Promise<{ msg: string, eventId?: number }>}
 */

export async function logError(
    error,
    payload,
    source = 'Primary API',
    location = 'unknown'
) {

    if (isHandlingError) {
        console.error(
            `${RED} Recursive error detected. Skipping error logging.${RESET}`
        );
        console.error(error?.stack || error);
        return {
            msg: 'An unexpected error has occurred. Please contact support.'
        };
    }

    isHandlingError = true;

    try {
        print('An error occurred! Attempting to log...');

        console.error(`${RED} ERROR in ${source} at ${location}${RESET}`);
        console.error(RED, error?.stack || error, RESET);

        if (testing) {
            log({
                origin: source,
                tenantId: context.getStore()?.tenantId || null,
                userId: context.getStore()?.userId || null,
                location,
                dataSubmitted: safeJsonForText(payload),
                errorCode: error?.code ?? null,
                errorStack: error?.stack ?? null,
                errorMsg: error?.message ?? String(error),
                errorDesc: error?.description ?? null
            });

            return {
                msg: 'An unexpected error has occurred. Please contact support.'
            };
        }

        const newError = await dbMaster('errors').insert({
            origin: safeText(source, 255),
            tenantId: context.getStore()?.tenantId || null,
            userId: context.getStore()?.userId || null,
            location: safeText(location, 255),
            dataSubmitted: safeJsonForText(payload),
            errorCode: safeText(error?.code ?? null, 255),
            errorStack: safeText(error?.stack),
            errorMsg: safeText(error?.message ?? String(error)),
            errorDesc: safeText(error?.description),
            ipAddress: safeText(context.getStore()?.ipAddress ?? null, 64)
        });

        return {
            msg: `An unexpected error has occurred. Please see event log ${newError.id}.`,
            eventId: newError.id
        };

    } catch (err) {

        console.error(
            `${RED} Error logger failed. Original error preserved.${RESET}`
        );
        console.error(err?.stack || err);

        return {
            msg: 'An unexpected error has occurred. Please contact support.'
        };

    } finally {
        isHandlingError = false;
    }
}


// ───── TODO / Notes ─────
// TODO: Add more services as needed
// FIXME: Add JSDoc comments and typedefs for all new services ✅

// BUGS:

// NOTES:
