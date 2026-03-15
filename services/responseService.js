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
 * @file templateService.js
 * Provides an example template for creating new services.
 * Each service function is documented with JSDoc comments.
 */
// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────



// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Bad Request ────────────────────────────────────────────────────

/* #swagger.responses[500] = {
    description: 'Server error',
    schema: { error: true, message: 'string' }
} */

/**
 * Centralized Express error handler for API routes.
 *
 * Logs detailed error information to the system log using `logError`,
 * then returns a standardized JSON error response.
 *
 * @async
 * @function handleError
 * @param {import('express').Request} req - Express request object (used for route, body, and headers).
 * @param {import('express').Response} res - Express response object.
 * @param {string} msg - Custom error message. Defaults to 'Bad Request Received'
 * @param {number} [resCode=RC.OK] - HTTP response code (default: 400 BAD_REQUEST).
 * @returns {Promise<import('express').Response>} JSON response with error details.
 *
 * @example
 * try {
 *   await doSomethingRisky();
 * } catch (err) {
 *   return handleError(req, res, err);
 * }
 *
 * // → {
 * //     "error": true,
 * //     "internalCode": "ERR_1034",
 * //     "msg": "Database connection timeout"
 * //   }
 */
export async function handleBadRequest (req, res, msg = "Bad Request Recieved", resCode = responseCodes.BAD_REQUEST) {

    const eventLog = await logError(
        'Bad request received',
        req.body,
        req.get('origin'),
        req.route.path
    )

    return res.status(resCode).json({
        error: true,
        msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Bad Error ────────────────────────────────────────────────────

/* #swagger.responses[500] = {
    description: 'Server error',
    schema: { error: true, message: 'string' }
} */

/**
 * Centralized Express error handler for API routes.
 *
 * Logs detailed error information to the system log using `logError`,
 * then returns a standardized JSON error response.
 *
 * @async
 * @function handleError
 * @param {import('express').Request} req - Express request object (used for route, body, and headers).
 * @param {import('express').Response} res - Express response object.
 * @param {Error|Object|string} error - The caught error or message to be logged.
 * @param {number} [resCode=RC.OK] - HTTP response code (default: 400 BAD_REQUEST).
 * @returns {Promise<import('express').Response>} JSON response with error details.
 *
 * @example
 * try {
 *   await doSomethingRisky();
 * } catch (err) {
 *   return handleError(req, res, err);
 * }
 *
 * // → {
 * //     "error": true,
 * //     "internalCode": "ERR_1034",
 * //     "msg": "Database connection timeout"
 * //   }
 */
export async function handleError (req, res, error, resCode = responseCodes.INTERNAL_SERVER_ERROR) {

    const eventLog = await logError(
        error,
        req.body,
        req.get('origin'),
        req.route.path
    )

    return res.status(resCode).json({
        error: true,
        internalCode: eventLog.code,
        msg: eventLog.msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Error ────────────────────────────────────────────────────────

/* #swagger.responses[500] = {
    description: 'Server error',
    schema: { error: true, message: 'string' }
} */

/**
 * Centralized Express error handler for API routes.
 *
 * Logs detailed error information to the system log using `logError`,
 * then returns a standardized JSON error response.
 *
 * @async
 * @function handleUnauthorised
 * @param {import('express').Request} req - Express request object (used for route, body, and headers).
 * @param {import('express').Response} res - Express response object.
 * @param {Error|Object|string} error - The caught error or message to be logged.
 * @param {string} msg - Message to user
 * @returns {Promise<import('express').Response>} JSON response with error details.
 *
 * @example
 * try {
 *   await doSomethingRisky();
 * } catch (err) {
 *   return handleError(req, res, err);
 * }
 *
 * // → {
 * //     "error": true,
 * //     "internalCode": "ERR_1034",
 * //     "msg": "Database connection timeout"
 * //   }
 */
export async function handleUnauthorised (req, res, error = 'Unauthorised access attempt', msg = 'Unauthorised') {

    const eventLog = await logError(
        error,
        req.body,
        req.get('origin'),
        req.route.path
    )

    return res.status(responseCodes.UNAUTHORISED).json({
        error: true,
        msg: 'User is not authorised to access that service.'
    });

}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────────── End ─────────────────────────────────────────────────────────

export async function handleNotFound (
    req,
    res,
    msg = 'The requested resource could not be found') {

    const eventLog = await logError(
        msg,
        req.body,
        req.get('origin'),
        req.route.path
    )

    return res.status(responseCodes.NOT_FOUND).json({
        msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Success ────────────────────────────────────────────────────────

/* #swagger.responses[200] = {
    description: 'Status of students retrieved successfully',
    schema: [
        {
            studentId: 1001,
            apprenticeModsId: 501,
            completedQuestions: 10,
            totalQuestions: 25,
            totalSupplementaryQuestions: 2,
            nextUnanswered: 11,
            satisfactory: 8,
            notYetSatisfactory: 2,
            notYetMarked: 0,
            unmarked: 15
        }
    ]
} */

/**
 * Standardized success response wrapper for Express routes.
 *
 * Returns a uniform JSON response with optional payload and custom message.
 *
 * @function handle Under Construction
 * @param {import('express').Response} res - Express response object.
 * @param {Object} [data={}] - Payload to send in the response.
 * @param {number} [resCode=RC.OK] - HTTP response code (default: 200 OK).
 * @param {string} [msg='Success'] - Optional message for the response.
 * @returns {import('express').Response} JSON success response.
 *
 * @example
 * return handleSuccess(res, { userId: 42 }, RC.CREATED, 'User registered successfully');
 *
 * // → {
 * //     "error": false,
 * //     "data": { "userId": 42 },
 * //     "msg": "User registered successfully"
 * //   }
 */
export function handleUnderConstruction (res, data = {}, resCode = responseCodes.OK, msg = 'ENDPOINT UNDER CONSTRUCTION') {

    return res.status(resCode).json({
        error: false,
        data,
        msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Success ────────────────────────────────────────────────────────

/* #swagger.responses[200] = {
    description: 'Status of students retrieved successfully',
    schema: [
        {
            studentId: 1001,
            apprenticeModsId: 501,
            completedQuestions: 10,
            totalQuestions: 25,
            totalSupplementaryQuestions: 2,
            nextUnanswered: 11,
            satisfactory: 8,
            notYetSatisfactory: 2,
            notYetMarked: 0,
            unmarked: 15
        }
    ]
} */

/**
 * Standardized success response wrapper for Express routes.
 *
 * Returns a uniform JSON response with optional payload and custom message.
 *
 * @function handleSuccess
 * @param {import('express').Response} res - Express response object.
 * @param {Object} [data={}] - Payload to send in the response.
 * @param {number} [resCode=RC.OK] - HTTP response code (default: 200 OK).
 * @param {string} [msg='Success'] - Optional message for the response.
 * @returns {import('express').Response} JSON success response.
 *
 * @example
 * return handleSuccess(res, { userId: 42 }, RC.CREATED, 'User registered successfully');
 *
 * // → {
 * //     "error": false,
 * //     "data": { "userId": 42 },
 * //     "msg": "User registered successfully"
 * //   }
 */
export function handleSuccess (res, data = {}, resCode = responseCodes.OK, msg = 'Success') {

    return res.status(resCode).json({
        error: false,
        data,
        msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Create ─────────────────────────────────────────────────────────


/* #swagger.responses[201] = {
    description: 'Status of students retrieved successfully',
    schema: [
        {
            studentId: 1001,
            apprenticeModsId: 501,
            completedQuestions: 10,
            totalQuestions: 25,
            totalSupplementaryQuestions: 2,
            nextUnanswered: 11,
            satisfactory: 8,
            notYetSatisfactory: 2,
            notYetMarked: 0,
            unmarked: 15
        }
    ]
} */

/**
 * Standardized success response wrapper for Express routes.
 *
 * Returns a uniform JSON response with optional payload and custom message.
 *
 * @function handle created
 * @param {import('express').Response} res - Express response object.
 * @param {Object} [data={}] - Payload to send in the response.
 * @param {number} [resCode=RC.OK] - HTTP response code (default: 200 OK).
 * @param {string} [msg='Success'] - Optional message for the response.
 * @returns {import('express').Response} JSON success response.
 *
 * @example
 * return handleSuccess(res, { userId: 42 }, RC.CREATED, 'User registered successfully');
 *
 * // → {
 * //     "error": false,
 * //     "data": { "userId": 42 },
 * //     "msg": "User registered successfully"
 * //   }
 */
export function handleCreated (res, data = {}, resCode = responseCodes.CREATED, msg = 'Entry created successfully') {

    return res.status(resCode).json({
        error: false,
        data,
        msg
    });

}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Export ─────────────────────────────────────────────────────────

/** Export as a grouped object */
export const responses = {
    ok: handleSuccess,
    UC: handleUnderConstruction,
    created: handleCreated,
    unauthorised: handleUnauthorised,
    error: handleError,
    badRequest: handleBadRequest,
    notFound: handleNotFound
};

// BUGS:

// TODO:
//  [ ] Add support for more template options
//  [ ] Steal the Moon
//  [ ] Take over the world

// NOTES: