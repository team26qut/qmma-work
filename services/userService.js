import bcrypt from 'bcryptjs';
import bcryptOld from 'bcryptjs';
import jwt from 'jsonwebtoken';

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

import { caesarCustom, forwardCaesarDayShift, reverseCaesarDayShift } from './encryptionService.js'

/**
 * @file userService.js
 * Provides core user operations: add, remove, authorise, identify
 */

// ────────────────────────────────────────────── Global Variables ─────────────────────────────────────────────────────

const LOCKOUT_ENABLED = false;

// ───── Lockout Policy ─────
const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 10;

// ────────────────────────────────────────────────── Helpers ──────────────────────────────────────────────────────────

const blacklistedTokens = new Set();
// ───── Email & Password Validators ─────

// Simple but effective RFC 5322-ish email regex (not too strict, not too loose)
// const emailRegex =
//     /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//
// // At least 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special
// const passwordRegex =
//     /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
//
// /**
//  * Validate an email address.
//  * @param {string} email
//  * @returns {boolean}
//  */
// export function isValidEmail(email) {
//     return emailRegex.test(email);
// }
//
// /**
//  * Validate a password against security requirements.
//  * @param {string} password
//  * @returns {boolean}
//  */
// export function isValidPW(password) {
//     return passwordRegex.test(password);
// }

//                                      ──────────── END ────────────

/**
 * Generate a UUID v4-like string. (NOT USED and NOT RFC compliant)
 *
 * ⚠️ Not cryptographically secure — uses Math.random().
 * For real-world security tokens, use crypto.randomUUID() or a proper library.
 *
 * @returns {string} UUID string in the format xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
 */
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0; // random 0–15
        const v = c === 'x' ? r : (r & 0x3 | 0x8); // ensure 4/8/9/A/B in correct positions
        return v.toString(16);
    });
}

//                                      ──────────── END ────────────

/**
 * Check if a JWT token is currently blacklisted.
 *
 * Cleans up expired tokens before checking.
 *
 * @param {string} token - JWT token string
 * @returns {boolean} True if the token is in the blacklist and not expired
 */
function isTokenBlacklisted(token) {
    removeExpiredTokens()
    return blacklistedTokens.has(token);
}

//                                      ──────────── END ────────────

/**
 * Add a JWT token to the blacklist, preventing further use.
 *
 * @param {string} token - JWT token string
 * @returns {void}
 */
function blacklistToken(token) {
    if (blacklistedTokens.has(token)) return;
    blacklistedTokens.add(token);
}

//                                      ──────────── END ────────────

/**
 * Remove expired JWT tokens from the blacklist.
 *
 * Uses the `exp` claim in the token payload.
 *
 * @returns {void}
 */
function removeExpiredTokens() {
    const currentTime = Math.floor(Date.now() / 1000);

    for (const token of blacklistedTokens) {
        const decoded = jwt.decode(token, { complete: true });
        if (decoded?.payload?.exp) {
            if (decoded.payload.exp <= currentTime) {
                blacklistedTokens.delete(token);
            }
        }
    }
}

//                                      ──────────── END ────────────

/**
 * @typedef {Object} User
 * @property {string} uuid
 * @property {string} email
 * @property {string} [username]
 * @property {string} [firstName]
 * @property {string} [lastName]
 * @property {string|number} id
 * @property {string[]} roles
 * @property {number} accessLevel
 */

/**
 * Create a signed JWT access token for a given user.
 *
 * User payload should include:
 * - uuid
 * - email
 * - username (falls back to firstName if missing)
 * - userId
 * - full name
 * - roles
 * - access level
 *
 * @param {{ fingerprint: User }} param0
 * @returns {string} Signed JWT
 */
const createToken = ({ fingerprint }) => {
    // log({fingerprint})
    return jwt.sign({
        fingerprint: { ...fingerprint }
    }, env.TOKEN_SECRET, { expiresIn: '24h' });
};

//                                      ──────────── END ────────────

/**
 * Format a date of birth into DD-MM-YYYY string.
 *
 * @param {string|Date|number} dob - Input date (ISO string, Date object, or timestamp).
 * @returns {string} Formatted date string in `DD-MM-YYYY` format.
 *
 * @example
 * formatDob("1984-05-07"); // "07-05-1984"
 */
function formatDob(dob) {
    const d = new Date(dob);

    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0'); // months are zero-based
    const year = d.getFullYear();

    return `${day}-${month}-${year}`;
}

//                                      ──────────── END ────────────

/**
 * Normalize a user object so values are consistent across DB, tokens, and APIs.
 *
 * Ensures:
 * - `userId` is always a number (not bigint).
 * - `dob` is always a DD-MM-YYYY string.
 * - `roles` are always sorted arrays (for stable comparison).
 *
 * @param {object} u - Raw user object (from DB, JWT, or API).
 * @param {number|bigint} [u.userId] - User’s database ID (may be bigint).
 * @param {Date|string} [u.dob] - Date of birth as Date or string.
 * @param {string[]} [u.roles] - User roles (may be unsorted).
 * @returns {object} Normalized user object with consistent types.
 *
 * @example
 * const raw = { userId: 123n, dob: new Date("1984-05-07"), roles: ["User","Admin"] };
 * const normalized = normalizeUser(raw);
 * console.log(normalized);
 * // { userId: 123, dob: "07-05-1984", roles: ["Admin","User"], ... }
 */
export const normalizeUser = (u) => {

    if (!u) return u;

    // format DOB → DD-MM-YYYY
    let dob = u?.dob;

    if (dob) {
        let d;

        if (dob instanceof Date) {
            d = dob;
        } else if (typeof dob === "string") {
            const parsed = new Date(dob);
            if (!isNaN(parsed)) d = parsed;
        }

        if (d) {
            const y = d.getUTCFullYear();
            const m = String(d.getUTCMonth() + 1).padStart(2, "0");
            const day = String(d.getUTCDate()).padStart(2, "0");

            // canonical comparison form
            dob = `${y}-${m}-${day}`;
        }
    }

    return {
        ...u,
        userId: typeof u?.userId === "bigint" ? Number(u.userId) : u?.userId,
        dob
    };
};

//                                      ──────────── END ────────────



//                                      ──────────── END ────────────

/**
 * Compare a fingerprint object against authoritative DB values.
 *
 * Checks field-by-field for discrepancies between the token fingerprint
 * and the current database record (users + userProfiles).
 *
 * @param {object} fingerprint - The fingerprint object (usually from a JWT).
 * @param {string} fingerprint.uuid - User’s UUID (used to look up the record).
 * @returns {Promise<{ match: boolean, discrepancies: Array<{field: string, expected: any, actual: any}>, userDetails?: object }>}
 *
 * @example
 * const { match, discrepancies, userDetails } = await compareFingerprint(fingerprint);
 * if (!match) {
 *   console.log("Mismatch!", discrepancies);
 * }
 */
export async function compareFingerprint(fingerprint) {

    const { uuid } = fingerprint;

    if (!uuid) {
        throw new Error("Fingerprint must include a uuid");
    }

    function deepEqual(a, b) {
        if (Array.isArray(a) && Array.isArray(b)) {
            if (a.length !== b.length) return false;
            return a.every((val, idx) => val === b[idx]);
        }
        return a === b;
    }

    // Pull the authoritative user record
    const userDetails = normalizeUser(
        await db("users")
            .select(
                "uuid",
                "email",
                "username",
                "roles",
                "dob",
                "accessLevel",
                "uuid as userId",
                "firstName",
                "lastName",
                "phone"
            )
            .where("uuid", uuid)
            .first()
    );

    // log({userDetails})

    if (!userDetails) {
        return {
            match: false,
            discrepancies: [{ field: "uuid", expected: uuid, actual: null }],
        };
    }

    // Normalize fingerprint too
    const normalizedFingerprint = normalizeUser(fingerprint);

    // Compare fields
    const discrepancies = Object.entries(normalizedFingerprint).reduce(
        (acc, [key, value]) => {
            if (key === "profilePic") return acc;

            if (!deepEqual(userDetails[key], value)) {
                acc.push({
                    field: key,
                    expected: value,
                    actual: userDetails[key]
                });
            }
            return acc;
        },
        []
    );

    // log({discrepancies})

    return {
        match: discrepancies.length === 0,
        discrepancies,
        userDetails,
    };
}

//                                      ──────────── END ────────────

function parseDMY(d) {
    if (!d) return null;
    const [day, month, year] = d.split('-');
    return new Date(`${year}-${month}-${day}`);
}

//                                      ──────────── END ────────────

/**
 * Build and return a standardized login response for an authenticated user.
 *
 * This function performs post-authentication cleanup and response preparation:
 *  - Resets `failed_attempts` and `lock_until` fields on successful login.
 *  - Fetches the user’s profile record to merge personal data.
 *  - Generates a JWT via {@link createToken} embedding basic user information.
 *  - Returns a response payload consistent with the API standard response structure.
 *
 * @async
 * @function buildLoginResponse
 * @param {Object} user - The authenticated user record from the database.
 * @param {string} user.uuid - Unique user identifier.
 * @param {number} user.userId - Numeric database ID for the user.
 * @param {string} user.username - The username used for login.
 * @param {string} user.email - The user's registered email address.
 * @param {string[]} user.roles - List of assigned user roles.
 * @param {number} user.accessLevel - Numeric access level value (1–10).
 * @param {number} [user.failed_attempts] - Count of consecutive failed login attempts.
 * @param {Date|null} [user.lock_until] - Time until which the account is locked, if any.
 * @param {boolean|number} [user.twoFactor] - Indicates whether 2FA is required (1 or true).
 *
 * @returns {Promise<Object>} Resolves to an API-formatted login response:
 * ```js
 * {
 *   resCode: number,
 *   msg: string,
 *   require2Fa: number,
 *   data: {
 *     firstName: string,
 *     lastName: string,
 *     userId: number,
 *     username: string,
 *     profilePic: string,
 *     email: string,
 *     phone: string|null,
 *     accessLevel: number,
 *     roles: string[]
 *   },
 *   token: string
 * }
 * ```
 *
 * @throws {Error} If database operations (reset or profile query) fail.
 *
 * @example
 * const response = await buildLoginResponse(userRecord);
 * // → returns object with token, user info, and success codes
 */
async function buildLoginResponse(user) {

    // Reset attempts on success
    if ((user.failed_attempts && user.failed_attempts > 0) || user.lock_until) {
        await db('users')
            .where('uuid', user.uuid)
            .update({
                failed_attempts: 0,
                lock_until: null
            });
    }

    // const profile = await db('users').where('uuid', user.uuid).first();

    // log({user, profile})

    const data = {
        firstName: user.firstName,
        lastName: user.lastName,
        userId: user.uuid,
        username: user.username,
        dob: user.dob,
        profilePic: `https://ui-avatars.com/api/?name=${user.firstName}+${user.lastName}`,
        email: user.email,
        phone: user.phone,
        accessLevel: user.accessLevel,
        roles: user.roles
    }

    // log({data})

    const token = createToken({ fingerprint: { uuid: user.uuid, ...data } } );

    return {
        resCode: responseCodes.OK,
        msg: 'Login Successful!',
        require2Fa: user.twoFactor || 0,
        data,
        token
    };
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Register ─────────────────────────────────────────────────────────
/**
 * Insert a user into the database, retrying with a new UUID if a collision occurs.
 *

/**
 * Add a user to the database.
 * @param {object} params
 * @param {number} cypherShift - The browsers timestamp for use in encryption services
 * @param {string} params.email
 * @param {string} params.password
 * @param {string} params.firstName
 * @param {string} params.lastName
 * @param {string} params.username
 * @param {string|null} params.dob
 * @param {char|null} params.[phone=null]
 * @param {string[]} params.[roles=[]]
 * @param {number} params.[accessLevel=1]
 * @returns {Promise<any>}
 *
 * @throws {Error} If the insert fails for reasons other than UUID collision,
 * or if the maximum number of retries is exceeded.
 *
 * @example
 * const newUser = { uuid: crypto.randomUUID(), email: "test@mail.com", password: "hashed" };
 * const result = await insertWithUuidRetry(newUser);
 * console.log(result.userId);
 */

export async function addUser( {

   email,
   password,
   firstName,
   lastName,
   username,
   dob = null,
   mobile = null,
   roles = ["User"],
   accessLevel = 1}, cypherShift = new Date().getDate() ) {

    let newUser;

    if (!email || !password) {
        return {
            msg: 'Request body incomplete',
            resCode: responseCodes.BAD_REQUEST
        };
    }

    // Check for existing email
    const existing = await db('users')
        .where('email', email)
        .first();

    if (existing && Object.keys(existing).length > 0) {
        print(`Email ${email} already exists`);
        return {
            resCode: responseCodes.CONFLICT,
            msg: "Email or username already used"};
    }

    try {

        const actualPassword = reverseCaesarDayShift(password, cypherShift);
        const uuid = crypto.randomUUID();
        const hashedPassword = await bcrypt.hash(actualPassword, 10);

        const newUserDeets = {
            firstName,
            lastName,
            dob: new Date(dob),
            email,
            username,
            password: hashedPassword,
            uuid,
            roles: JSON.stringify(roles),
            accessLevel
        };

        for (let i = 0; i < 3; i++) { // 3 Retries
            try {
                newUser = await db("users").insert(newUserDeets)
                break
            } catch (err) {
                if (err.code === "P2002" || (err.message && err.message.includes("uuid"))) {
                    // Prisma duplicate key (P2002) or plain DB unique violation
                    newUserDeets.uuid = crypto.randomUUID();
                    continue;
                }
                print('User insertion failed...')
                throw err;
            }
        }


        const userData = {
            firstName,
            lastName,
            userId: newUser?.id,
            username: username || mobile,
            profilePic: `https://ui-avatars.com/api/?name=${firstName}+${lastName}`,
            email,
            mobile,
            accessLevel,
            roles
        };

        const token = createToken({ fingerprint: { ...userData }} );

        return {
            resCode: responseCodes.CREATED,
            msg: "User created and logged in successfully",
            data: {
                userData
            },
            token
        };

    } catch (error) {

        const eventLog = await logError(
            error,
            { email, firstName, lastName },
            'Primary API',
            'userService.addUser'
        )

        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Reset Password ───────────────────────────────────────────────────

/**
 * Reset or update a user’s password.
 *
 * Modes:
 * - "update": user is changing their own password (must supply old password).
 * - "override": privileged user is forcibly overriding another user’s password.
 *
 * Rules:
 * - Self-update requires `oldPassword` check.
 * - Override allowed if:
 *    - Requester is overriding their own password, OR
 *    - Requester has higher accessLevel than target (and target.accessLevel <= 4), OR
 *    - Requester has role "Developer" or "God".
 *
 * @param {object} params
 * @param {"update"|"override"} params.mode
 * @param {string} params.token - JWT of the requesting user
 * @param {string} params.newPassword - New password to set
 * @param {string} [params.oldPassword] - Current password (required for update mode)
 * @param {number} [params.targetUserId] - Target userId (required for override mode)
 * @returns {Promise<{ resCode: number, msg: string }>}
 */
export async function resetPassword({ mode, token, newPassword, oldPassword, targetUserId }) {

    if (!token) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Token required"
        };
    }

    try {
        const decoded = jwt.verify(token, env.TOKEN_SECRET);
        const requester = await db("users")
            .where("uuid", decoded.fingerprint.uuid)
            .first();

        if (!requester) {
            return {
                resCode: responseCodes.NOT_FOUND,
                msg: "Requesting user not found"
            };
        }

        let target = requester; // default to self
        if (mode === "override" && targetUserId && targetUserId !== requester.userId) {
            target = await db("users")
                .where("uuid", targetUserId)
                .first();
            if (!target) {
                return {
                    resCode: responseCodes.NOT_FOUND,
                    msg: "Target user not found"
                };
            }
        }

        // ───── Update mode ─────
        if (mode === "update") {
            if (!oldPassword) {
                return {
                    resCode: responseCodes.BAD_REQUEST,
                    msg: "Old password is required to update your password"
                };
            }

            const valid = await bcrypt.compare(oldPassword, requester.password);
            if (!valid) {
                return {
                    resCode: responseCodes.UNAUTHORISED,
                    msg: "Current password incorrect"
                };
            }
        }

        // ───── Override mode ─────
        if (mode === "override") {
            const requesterRoles = requester.roles || [];
            const isDevOrGod = requesterRoles.includes("Developer") || requesterRoles.includes("God");
            const isSelf = requester.userId === target.userId;

            const canOverride =
                isSelf ||
                isDevOrGod ||
                (requester.accessLevel > target.accessLevel && target.accessLevel <= 4);

            if (!canOverride) {
                return {
                    resCode: responseCodes.FORBIDDEN,
                    msg: "Insufficient permissions to override this password"
                };
            }
        }

        // ───── Do the reset ─────
        const hashed = await bcrypt.hash(newPassword, 10);
        await db("users")
            .where("uuid", target.uuid)
            .update({ password: hashed });

        // Optional: nuke all active tokens for target → force re-login
        blacklistToken(token);

        print(`Password for user ${target.id} reset by ${requester.id} [mode=${mode}]`);

        return {
            resCode: responseCodes.OK,
            msg: `Password ${mode === "update" ? "updated" : "overridden"} successfully`
        };

    } catch (error) {
        const eventLog = await logError(error, { mode, targetUserId }, "Primary API", "userService.resetPassword");
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── login ──────────────────────────────────────────────────────────

/**
 * Authenticate a user by email or username.
 *
 * Supports:
 * - Current bcrypt
 * - Old bcrypt variant (auto-upgrade to latest bcrypt)
 * - Legacy MD5+SHA1 (force reset)
 * - Developer override password (env.DEV_OVERRIDE_PW)
 * With lockout toggle.
 *
 * @param {object} param0
 * @param {number} cypherShift - The browsers timestamp for use in encryption services
 * @param {string} param0.username - Email or username.
 * @param {string} param0.password - Provided password.
 * @returns {Promise<object>} Login result (code, resCode, msg, user, token, etc.)
 */
export async function loginUser({ username, password}, cypherShift = new Date().getDate()) {

    if (!username || !password) {
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: 'Username/email and password are required'
        };
    }

    try {

        const actualPassword = reverseCaesarDayShift(password, cypherShift);
        // log({username, password, actualPassword})

        // Lookup by email first, then username
        let user;
        if (username.includes('@')) {
            user = await db('users').where('email', username).first();
        }
        if (!user) {
            user = await db('users').where('username', username).first();
        }

        if (!user) {
            return {
                resCode: responseCodes.UNAUTHORISED,
                msg: 'User does not exist'
            };
        }

        // ───── Developer Override Password ─────
        if (env.DEV_OVERRIDE_PW && password === forwardCaesarDayShift(env.DEV_OVERRIDE_PW)) {
            print(`Developer override login used for user ${user.id} (${user.email})`);
            return buildLoginResponse(user);
        }

        // ───── Lockout check ─────
        const now = new Date();

        const lockoutActive = LOCKOUT_ENABLED && !(user.roles || []).includes('Developer');

        if (lockoutActive && user.lock_until && new Date(user.lock_until) > now) {
            return {
                resCode: responseCodes.TOO_MANY_REQUESTS,
                msg: 'Account locked due to too many failed login attempts. Try again later.'
            };
        }

        const storedHash = user.password;

        // Current bcrypt
        if (await bcrypt.compare(actualPassword, storedHash)) {
            return buildLoginResponse(user);
        }

        // Old bcrypt variant
        if (bcryptOld.compareSync(password, storedHash)) {
            const upgradedHash = await bcrypt.hash(password, 10);
            await db('users').where('uuid', user.uuid).update({ password: upgradedHash });
            print(`Password for user ${user.uuid} upgraded to latest bcrypt`);
            return buildLoginResponse(user);
        }

        // Legacy MD5+SHA1
        const md5 = crypto.createHash('md5').update(password).digest('hex');
        const salt = crypto.createHash('sha1').update(md5).digest('hex');
        const legacyHash = crypto.createHash('md5').update(`${md5}${salt}`).digest('hex');

        if (legacyHash === storedHash) {
            return {
                resCode: responseCodes.UNAUTHORISED,
                msg: 'Password hash expired. Reset required'
            };
        }

        // ───── Failed login handling ─────
        if (lockoutActive) {
            const failedAttempts = (user.failed_attempts || 0) + 1;
            let lockUntil = null;

            if (failedAttempts >= MAX_ATTEMPTS) {
                lockUntil = new Date(now.getTime() + LOCK_DURATION_MINUTES * 60 * 1000);
            }

            await db('users')
                .where('uuid', user.uuid)
                .update({
                    failedAttempts,
                    ...(lockUntil && { lock_until: lockUntil })
                });

            return {
                resCode: responseCodes.UNAUTHORISED,
                msg: lockUntil
                    ? `Account locked for ${LOCK_DURATION_MINUTES} minutes due to too many failed attempts`
                    : 'Invalid credentials'
            };
        }

        // If lockout disabled → just invalid
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: 'Invalid credentials'
        };

    } catch (error) {
        const eventLog = await logError(error, { username }, 'Primary API', 'userService.loginUser');
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Fetch ────────────────────────────────────────────────────────
/**
 * @typedef {object} fetchResult
 * @property {boolean} identified
 * @property {number} code
 * @property {string} msg
 * @property {object} [user]
 */

/**
 * Identify a user (decode JWT + pull details from DB).
 *
 * @param {object} param0
 * @param {number} param0.userId
 * @returns {object}
 */
export async function fetchUser({ userId }) {

    // log({userId})

    try {


        // const userData = normalizeUser(
        //     await db("users")
        //         .select(
        //             "firstName",
        //             "lastName",
        //             "dob",
        //             "phone",
        //             "mobile",
        //             "uuid",
        //             "email",
        //             "username",
        //             "roles",
        //             "accessLevel",
        //             "locked",
        //             "active",
        //             "verified",
        //             "passwordExpired",
        //             "emailVerified",
        //             "emailVerified",
        //         )
        //         .where("uuid", userId)
        //         .first()
        //
        // );


        const userData = normalizeUser(
            await db("users")
                .select(
                    "*"
                )
                .where("uuid", userId)
                .first()

        );

        userData.userId = userId

        return {
            resCode: responseCodes.OK,
            userData
        };

    } catch (error) {

        const eventLog = await logError(
            error,
            { userId },
            'Primary API',
            'userService.identifyUser');
        return {
            identified: false,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Search ───────────────────────────────────────────────────────
/**
 * @typedef {object} fetchResult
 * @property {boolean} identified
 * @property {number} code
 * @property {string} msg
 * @property {object} [user]
 */

/**
 * Identify a user (decode JWT + pull details from DB).
 *
 * @param {object} param0
 * @returns {object}
 */
export async function searchUser({ criteria }) {

    const cleaned = String(criteria.search || '')
        .replace(/\n/g, ' ')
        .replace(/\s\s+/g, ' ')
        .trim();

    const words = cleaned.split(' ').filter(Boolean);
    const like = `%${cleaned}%`;

    const page = criteria.page
    const limit = criteria.limit
    const offset = (page - 1) * limit;

    let sql = `
    SELECT 
        name,
        firstName,
        middleName,
        lastName,
        mobile,
        phone,
        mobile,
        email,
        username,
        roles,
        accessLevel,
        BIN_TO_UUID(uuid) AS id
    FROM users
    WHERE 
    `.trim() + " ";

    const params = [];

    if (words.length === 1) {
        // first last
        sql += `name LIKE ?`;
        params.push(like);
    }

    else if (words.length === 2) {
        // first last
        sql += `firstName LIKE ? AND lastName LIKE ?`;
        params.push(`%${words[0]}%`, `%${words[1]}%`);
    }

    else if (words.length === 3) {
        // first middle last
        sql += `firstName LIKE ? AND middleName LIKE ? AND lastName LIKE ?`;
        params.push(`%${words[0]}%`, `%${words[1]}%`, `%${words[2]}%`);
    }

    else if (cleaned.includes('@')) {
        sql += `email LIKE ?`;
        params.push(like);
    }

    else if (!isNaN(Number(cleaned)) && cleaned.length >= 8) {
        // mobile or phone number
        sql += `(mobile LIKE ? OR phone LIKE ?)`;
        params.push(like, like);
    }

    else {
        sql += `(
        name LIKE ? OR
        firstName LIKE ? OR
        middleName LIKE ? OR
        lastName LIKE ? OR
        email LIKE ? OR
        username LIKE ? OR
        mobile LIKE ? OR
        phone LIKE ?
        `;

        params.push(like, like, like, like, like, like, like, like);

        const n = Number(cleaned);
        if (!isNaN(n)) {
            sql += ` OR id = ?`;
            params.push(n);
        }

        sql += `)`;
    }

    // sql += ` ORDER BY firstName ASC LIMIT ? OFFSET ?`;
    // params.push(limit, offset);

    sql += ` ORDER BY firstName ASC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;

    try {
        const users = await db.raw(sql, params);

        if (!users || users.length === 0) {
            return null
        }

        return {
            users,
            page,
            limit
        }

    } catch (error) {
        const eventLog = await logError(
            error,
            { criteria },
            'Primary API',
            'userService.searchUser');
        return {
            identified: false,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── authorise ────────────────────────────────────────────────────────

/**
 * authorise a user based on JWT + required roles/access level.
 *
 * @param {object} param0
 * @param {string} param0.token
 * @param {number|null} [param0.requiredAccessLevel=null]
 * @param {string[]} [param0.requiredRoles=[]]
 * @returns {Promise<{authorised: boolean>}
 */
export async function authoriseUser({
    token,
    requiredAccessLevel = null,
    requiredRoles = ["User"] }) {

    const testing = false;

    if (!token || isTokenBlacklisted(token)) {
        return {
            msg: 'Token missing or invalid',
            authorised: false,
            resCode: responseCodes.UNAUTHORISED
        };
    }

    try {

        const decoded = jwt.verify(token, env.TOKEN_SECRET);
        if (!decoded) return { authorised: false };

        const { uuid, ...userDetails } = decoded.fingerprint;
        const userRoles = decoded.fingerprint.roles || [];
        const userAccessLevel = decoded.fingerprint.accessLevel;
        let hasRole;

        // Role check
        if (requiredRoles.length > 0) {
            hasRole = requiredRoles.some(r => userRoles.includes(r));
            if (!hasRole) {
                console.warn(`User lacks required role. Required: ${requiredRoles}, Found: ${userRoles}`);
                return { authorised: false };
            }
        }

        // Access level check
        if (requiredAccessLevel !== null) {
            if (typeof userAccessLevel !== 'number' || userAccessLevel < requiredAccessLevel) {
                console.warn(`User access too low. Required: ${requiredAccessLevel}, Found: ${userAccessLevel}`);
                return { authorised: false };
            }
        }

        const { match} = await compareFingerprint(decoded.fingerprint);

        if (testing) {
            log({
                decoded, match, hasRole
            })
        }

        if (!match) {
            return {
                authorised: false,
                resCode: responseCodes.CONFLICT,
                msg: "Fingerprint mismatch"
            };
        }

        return {
            authorised: true,
            user: userDetails,
            access: userAccessLevel,
            roles: userRoles
        };

    } catch (error) {

        const eventLog = await logError(
            error,
            { token, requiredAccessLevel, requiredRoles },
            'Primary API',
            'userService.loginUser');
        return {
            authorised: false,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Identify ─────────────────────────────────────────────────────────
/**
 * @typedef {object} IdentifyResult
 * @property {boolean} identified
 * @property {number} code
 * @property {string} msg
 * @property {object} [user]
 */

/**
 * Identify a user (decode JWT + pull details from DB).
 *
 * @param {object} param0
 * @param {string} param0.token
 * @returns {Promise<IdentifyResult>}
 */
export async function identifyUser({ token }) {

    try {

        if (!token || isTokenBlacklisted(token)) {
            return {
                msg: 'Token missing or invalid',
                identified: false,
                resCode: responseCodes.UNAUTHORISED
            };
        }

        const decoded = jwt.verify(token, env.TOKEN_SECRET);

        if (!decoded) return {
            msg: 'Invalid token',
            identified: false
        };

        const { uuid, ...fingerprint } = decoded.fingerprint;

        const { match } = await compareFingerprint(decoded.fingerprint);
        if (!match) {
            return {
                identified: false,
                resCode: responseCodes.CONFLICT,
                msg: "Fingerprint mismatch"
            };
        }

        return {
            identified: true,
            resCode: responseCodes.OK,
            msg: 'User identification confirmed',
            data: fingerprint
        };

    } catch (error) {

        const eventLog = await logError(
            error,
            { token },
            'Primary API',
            'userService.identifyUser');
        return {
            identified: false,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }
}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Update ──────────────────────────────────────────────────────────

/**
 * Update a user (decode JWT + pull details from DB).
 *
 * @param {object} param0
 * @param {string} param0.token
 * @returns {Promise<object>}
 */
export async function updateUser({ userId, uuid, changes }) {

    log({changes})

    try {

        // const {
        //     email,
        //     username,
        //     roles,
        //     accesslevel,
        //     locked,
        //     active,
        //     verified,
        //     emailVerified,
        //     passwordExpired,
        //     dob,
        //     ...userDetails} = changes;

        // userDetails.dob = parseDMY(dob);

        await db("users")
            .where("uuid", userId)
            .update({...changes})

    } catch (err) {
        console.error('Identification failed:', err.message);
        return {};
    }
}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Delete ─────────────────────────────────────────────────────────

/**
 * Permanently delete a user.
 * Allowed if:
 *  - The user is deleting themselves, OR
 *  - The requesting user has accessLevel >= 8, OR
 *  - The requesting user has the "Developer" role.
 *
 * @param {object} param0
 * @param {string} param0.token - JWT of the requesting user.
 * @param {number} param0.userId - ID of the user to delete.
 * @returns {Promise<object>} Result of the operation
 */
export async function deleteUser({ token, userId }) {
    if (!token) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Token required to delete a user"
        };
    }

    let requestingUser, targetUser;
    try {
        const decoded = jwt.verify(token, env.TOKEN_SECRET);

        requestingUser = await db("users")
            .select("accessLevel", "roles")
            .where("uuid", decoded.fingerprint.uuid)
            .first();

        targetUser = await db("users")
            .select("uuid")
            .where("uuid", userId)
            .first();

    } catch (err) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Invalid or expired token"
        };
    }

    if (!requestingUser) {
        return {
            resCode: responseCodes.NOT_FOUND,
            msg: "Requesting user not found"
        };
    }

    const isSelf = requestingUser.uuid === targetUser.uuid;
    const isAdmin = requestingUser.accessLevel >= 8;
    const isDeveloper = (requestingUser.roles || []).includes("Developer");

    if (!(isSelf || isAdmin || isDeveloper)) {
        return {
            resCode: responseCodes.FORBIDDEN,
            msg: "Insufficient permissions to delete this user"
        };
    }

    const result = await db("users").where("uuid", targetUser.uuid).deleteOne();

    if (result.count === 0) {
        return {
            resCode: responseCodes.NOT_FOUND,
            msg: "Target user not found"
        };
    }

    print(`User ${userId} deleted by ${requestingUser.userId} (${isSelf ? "self" : "admin/dev"})`);

    return {
        resCode: responseCodes.OK,
        msg: `User ${userId} deleted successfully`
    };
}


// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Ban ────────────────────────────────────────────────────────────

/**
 * Ban a user by setting their access level to -1.
 * Requires the banning user (from token) to have accessLevel >= 7.
 *
 * @param {object} param0
 * @param {string} param0.token - JWT of the banning user (must have accessLevel >= 7).
 * @param {number} param0.userId - ID of the user being banned.
 * @returns {Promise<object>} Result of the operation
 */
export async function banUser({ token, userId }) {
    if (!token) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Token required to perform ban"
        };
    }

    const decoded = jwt.verify(token, env.TOKEN_SECRET);

    let banningUser, targetUser;
    try {
        banningUser = await db("users")
            .select("accessLevel")
            .where("uuid", decoded.fingerprint.uuid)
            .first();
        targetUser = await db("users")
            .select("uuid")
            .where("uuid", userId)
            .first();

    } catch (err) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Invalid token"
        };
    }

    // Sanity check: don’t allow banning yourself
    if (targetUser.uuid === decoded.fingerprint.uuid) {
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: "You cannot ban yourself"
        };
    }

    if (!banningUser || banningUser.accessLevel < 7) {
        return {
            resCode: responseCodes.FORBIDDEN,
            msg: "Insufficient permissions to ban users"
        };
    }

    // Update the user to "banned"
    const result = await db("users")
        .where("uuid", targetUser.uuid)
        .update({ accessLevel: -1 });

    if (result.count === 0) {
        return {
            resCode: responseCodes.NOT_FOUND,
            msg: "Target user not found"
        };
    }

    print(`User ${userId} banned by ${decoded.fingerprint.userId}`);

    return {
        resCode: responseCodes.OK,
        msg: `User ${userId} has been banned successfully`
    };
}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Un-Ban ─────────────────────────────────────────────────────────

/**
 * Unban a user by restoring their access level.
 * Requires the unbanning user (from token) to have accessLevel >= 7.
 *
 * @param {object} param0
 * @param {string} param0.token - JWT of the unbanning user (must have accessLevel >= 7).
 * @param {number|string} param0.userId - ID of the user being unbanned.
 * @param {number} [param0.restoreLevel=1] - Access level to restore (default: 1).
 * @returns {Promise<object>} Result of the operation
 */
export async function unbanUser({ token, userId, restoreLevel = 1 }) {
    if (!token) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Token required to perform unban"
        };
    }

    const decoded = jwt.verify(token, env.TOKEN_SECRET);
    let unbanningUser, targetUser;
    try {

        unbanningUser = await db("users")
            .select("accessLevel")
            .where("uuid", decoded.fingerprint.uuid)
            .first();
        targetUser = await db("users")
            .select("uuid")
            .where("uuid", userId)
            .first();
    } catch (err) {
        return {
            resCode: responseCodes.UNAUTHORISED,
            msg: "Invalid token"
        };
    }

    if (!unbanningUser || unbanningUser.accessLevel < 7) {
        return {
            // code: statusCodes.FORBIDDEN,
            resCode: responseCodes.FORBIDDEN,
            msg: "Insufficient permissions to unban users"
        };
    }

    if (targetUser.uuid === decoded.fingerprint.uuid) {
        return {
            resCode: responseCodes.BAD_REQUEST,
            msg: "You cannot unban yourself"
        };
    }

    const result = await db("users")
        .where("uuid", targetUser.uuid)
        .update({ accessLevel: restoreLevel });

    if (result.count === 0) {
        return {
            resCode: responseCodes.NOT_FOUND,
            msg: "Target user not found"
        };
    }

    print(`User ${userId} unbanned by ${decoded.fingerprint.userId}, restored to level ${restoreLevel}`);

    return {
        resCode: responseCodes.OK,
        msg: `User ${userId} has been unbanned and restored to access level ${restoreLevel}`
    };
}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Logout ──────────────────────────────────────────────────────────

/**
 * Logout a user by blacklisting their token.
 * Always returns success (stateless logout).
 *
 * @param {object} param0
 * @param {string} param0.token - The JWT token to blacklist.
 * @returns {Promise<{resCode:number,msg:string}>}
 */
export async function logoutUser({ token }) {

    try {

        if (token) {
            removeExpiredTokens(); // cleanup before adding
            blacklistToken(token);
        }

        return {
            resCode: responseCodes.OK,
            msg: "Logged out successfully"
        };

    } catch (err) {
        // Ignore errors – logout must always succeed
        log(`Logout error (ignored): ${err.message}`);
        return {
            resCode: responseCodes.OK,
            msg: "Logged out successfully"
        };
    }
}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── EXPORT ──────────────────────────────────────────────────────────

/** Export as a grouped object so coreServices can just pull in `user` */
export const user = {
    add: addUser,
    search: searchUser,
    fetch: fetchUser,
    login: loginUser,
    logout: logoutUser,
    authorise: authoriseUser,
    identify: identifyUser,
    resetPassword: resetPassword,
    delete: deleteUser,
    update: updateUser,
    ban: banUser,
    unban: unbanUser
};

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

// BUGS:

// TODO:

// NOTES: