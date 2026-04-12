import {
    s3,
    fs,db,
    jsonify,
    env, user,
    path, axios,
    color, crypto,
    encrypt, decrypt,
    responseCodes as RC,
    print, log, logError, respond
} from '../services/coreServices.js';

import { Router } from 'express';
const router = Router();

/** @type {import('../types/services').Services} */
import sys from '../services/index.js';

// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────



// ────────────────────────────────────────────────── Helpers ──────────────────────────────────────────────────────────

// Function to generate a random UUID
function generateUUID() {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const randomHex = () =>
        Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');

    return `${randomHex()}-${randomHex().slice(0, 4)}-${randomHex().slice(0, 4)}-${randomHex().slice(0, 4)}-${randomHex()}`;
}

//                                         ──────────── END ────────────



//                                         ──────────── END ────────────



// ─────────────────────────────────────────────────── Roles ───────────────────────────────────────────────────────────
router.post('/roles', async function (req, res, next) {

    const { reqBody } = req.body;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // log({token})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const roles = await dbMaster('sys_roles')
            .select('*')


        respond.ok(res, {roles} )


    } catch (error) {

        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Register ───────────────────────────────────────────────────────
router.post('/register', async (req, res, next) => {

    /* #swagger.tags = ['User']
       #swagger.description = 'Register a new user'
       #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'User registration information',
        required: true,
        schema: {
            email: 'user@example.com',
            firstName: 'John',
            lastName: 'Doe',
            dob: '1990-01-01',
            password: 'SecureP@ssw0rd1!'
        }
    } */

    const reqBody = req.body;

    // ───── Testing ─────

    // log({reqBody})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const timeStamp = new Date(req.timestamp).getDate()

        const result = await user.add(reqBody, timeStamp);

        if (result.resCode !== RC.OK) {
            return res.status(result.resCode).json({
                message: result.msg,
            });
        }

        // TODO: Send a welcome email here with an email verification link
        //  sendEmail("welcome", email)

        res.cookie('securityToken', result.token, {
            httpOnly: true,
            secure: true,
            sameSite: 'None',
            maxAge: env.TOKEN_EXPIRY * 1000, // 24 hours in seconds converting to milliseconds
        });

        return res.status(result.resCode).json({
            msg: 'Account Creation Successful',
            requireVerification: 0,
            data: result.data
        });

    } catch (error) {

        /* #swagger.responses[400] = {
            description: 'Server error',
            schema: {
                error: true,
                message: 'Error creating user and profile: {error message}'
            }
        } */

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }
});

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Create ───────────────────────────────────────────────────────
router.post('/create', async (req, res, next) => {

    /* #swagger.tags = ['User']
       #swagger.description = 'Create a new user as an administrator'
       #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'User creation information',
        required: true,
        schema: {
            email: 'user@example.com',
            firstName: 'John',
            lastName: 'Doe',
            dob: '1990-01-01',
            password: 'SecureP@ssw0rd1!'
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    // ───── Testing ─────



    if (underConstruction) {

        print("Endpoint hit");
        log({reqBody, token})

        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {

        const result = await user.add(reqBody);

        if (result.resCode !== RC.OK) {
            return res.status(result.resCode).json({
                message: result.msg,
            });
        }

        // TODO: Send a welcome email here with an email verification link
        //  sendEmail("welcome", email)

        respond.ok(res, {result} )

    } catch (error) {

        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Login ───────────────────────────────────────────────────────────

router.post('/login', async function (req, res) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Authenticate a user using email/username and password'
       #swagger.parameters['req.body'] = {
            in: 'body',
            description: 'Login credentials',
            required: true,
            schema: {
                username: 'user@example.com',
                password: 'SecureP@ssw0rd1!'
            }
       }
       #swagger.responses[200] = {
            description: 'Login successful',
            schema: {
                msg: 'Login Successful!',
                require2Fa: false,
                user: {
                    firstName: 'John',
                    lastName: 'Doe',
                    dob: '07-05-1984',
                    userId: 123,
                    username: 'johndoe',
                    profilePic: 'https://ui-avatars.com/api/?name=John+Doe',
                    email: 'user@example.com',
                    phone: '0400000000',
                    accessLevel: 5,
                    roles: ['User','Trainer']
                }
            }
       }
       #swagger.responses[401] = {
            description: 'Invalid credentials or account locked',
            schema: { msg: 'Invalid credentials' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5001, msg: 'Something went wrong' }
       }
    */


    const underConstruction = false;
    const testing = false;
    const reqBody = req.body;


    // ───── Testing ─────

    if (testing) {
        print("login endpoint hit");
        log({reqBody})
    }

    if (underConstruction) { return respond.UC(res) }

    const subdomain = (() => {
        try { return new URL(req.get('origin') || '').hostname.split('.')[0] || req.body?.subdomain || 'www'; }
        catch { return req.body?.subdomain || 'www'; }
    })();

    try {

        const timestamp = req.timestamp

        const timeStamp = new Date(req.timestamp).getDate()

        // log({timestamp, timeStamp})

        reqBody.tenantId = req.tenantId

        const result = await user.login(reqBody, timeStamp);

        if (result.resCode !== RC.OK) {
            return res.status(result.resCode).json({
                msg: result.msg,
            });
        }

        res.cookie('securityToken', result.token, {
            httpOnly: true,
            secure: true,
            sameSite: env.SAME_SITE,
            maxAge: env.TOKEN_EXPIRY * 1000, // 24 hours in seconds converting to milliseconds
        });

        return res.status(RC.OK).json({
            msg: result.msg,
            require2Fa: result.require2Fa,
            data: result.data,
        });

    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Logout ─────────────────────────────────────────────────────────
router.post('/logout', async function (req, res) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Logout endpoint. Invalidates the current session token.'
       #swagger.parameters['req.cookies'] = {
            in: 'cookies',
            description: 'JWT session cookie',
            required: true,
            schema: { securityToken: 'string' }
       }
       #swagger.responses[200] = {
            description: 'Logout successful',
            schema: { msg: 'Logged out successfully' }
       }
    */

    const token = req.cookies.securityToken;

    try {

        if (token) {

            await user.logout({ token });

            res.clearCookie('securityToken', {
                httpOnly: true,
                secure: true,
                sameSite: 'Strict'
            });

        }
    } catch (err) {
        // Don’t care — logout must always succeed
        log(`Logout error (ignored): ${err.message}`);
    }

    res.clearCookie("token", {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/"
    });

    return res.status(RC.OK).json({
        msg: 'Logged out successfully'
    });

});

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── authorise ────────────────────────────────────────────────────────
router.post('/authorise', async function (req, res, next) {

    /* #swagger.tags = ['User'] */
    /* #swagger.description = 'authorise user' */
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Authorization requirements',
        required: true,
        schema: {
            requiredAccessLevel: 5,
            requiredRoles: ['Trainer', 'Admin']
        }
    } */

    const { requiredAccessLevel, requiredRoles } = req.body;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {
        const result = await user.authorise({ token, requiredAccessLevel, requiredRoles });

        return res.status(result.resCode || RC.OK).json({
            authorised: result.authorised,
            msg: result.msg || (result.authorised ? 'User authorised' : 'User not authorised'),
            user: result.user || {}
        });
    } catch (error) {
        const eventLog = await logError(error, req.body, req.get('origin'), req.route.path);
        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }


});


// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Identify ─────────────────────────────────────────────────────────
router.post('/identify', async function (req, res, next) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Identify the currently logged-in user based on their cookie token. Returns basic non-sensitive user details.'
       #swagger.responses[200] = {
            description: 'User identified successfully',
            schema: {
                msg: 'User identification confirmed',
                user: {
                    firstName: 'John',
                    lastName: 'Doe',
                    dob: '07-05-1984',
                    userId: 123,
                    username: 'johndoe',
                    profilePic: 'https://ui-avatars.com/api/?name=John+Doe',
                    email: 'user@example.com',
                    phone: '0400000000',
                    accessLevel: 5,
                    roles: ['User','Trainer']
                }
            }
       }
       #swagger.responses[401] = {
            description: 'Unauthorised - token missing or invalid',
            schema: { msg: 'Token missing or invalid' }
       }
       #swagger.responses[404] = {
            description: 'User not found',
            schema: { msg: 'User does not exist' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5001, msg: 'Something went wrong' }
       }
    */


    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // log({token})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const identity = await user.identify({token})

        return res.status(identity.resCode).json({
            msg: identity.msg,
            user: identity.data || {}
        });

    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES: This endpoint identifies the user based on the provided token and returns basic (Non Sensitive) user details.

// ──────────────────────────────────────────────────────── Ban ────────────────────────────────────────────────────────
router.post('/ban', async function (req, res, next) {

    /* #swagger.tags = ['User']
           #swagger.description = 'Ban a user by setting their accessLevel to -1. Requires the banning user (from token) to have accessLevel >= 7.'
           #swagger.parameters['req.body'] = {
                in: 'body',
                description: 'User to ban',
                required: true,
                schema: {
                    userId: 123
                }
           }
           #swagger.responses[200] = {
                description: 'User banned successfully',
                schema: { msg: 'User 123 has been banned successfully' }
           }
           #swagger.responses[403] = {
                description: 'Insufficient permissions to ban users',
                schema: { msg: 'Insufficient permissions to ban users' }
           }
           #swagger.responses[404] = {
                description: 'Target user not found',
                schema: { msg: 'Target user not found' }
           }
           #swagger.responses[400] = {
                description: 'Bad request or server error',
                schema: { internalCode: 5001, msg: 'Something went wrong' }
           }
        */

    const { userId } = req.body;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // log({token})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const identity = await user.ban({token, userId})

        return res.status(identity.resCode).json({
            msg: identity.msg
        });

    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Un-Ban ───────────────────────────────────────────────────────
router.post('/unban', async function (req, res, next) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Unban a user by restoring their access level. Requires the unbanning user (from token) to have accessLevel >= 7.'
       #swagger.parameters['req.body'] = {
            in: 'body',
            description: 'User to unban',
            required: true,
            schema: {
                userId: 123,
                restoreLevel: 1
            }
       }
       #swagger.responses[200] = {
            description: 'User unbanned successfully',
            schema: { msg: 'User 123 has been unbanned and restored to access level 1' }
       }
       #swagger.responses[403] = {
            description: 'Insufficient permissions to unban users',
            schema: { msg: 'Insufficient permissions to unban users' }
       }
       #swagger.responses[404] = {
            description: 'Target user not found',
            schema: { msg: 'Target user not found' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5001, msg: 'Something went wrong' }
       }
    */

    const { userId, restoreLevel } = req.body;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // log({token})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const identity = await user.unban({token, userId, restoreLevel})

        return res.status(identity.resCode).json({
            msg: identity.msg
        });

    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES:


// ─────────────────────────────────────────────────── Search ──────────────────────────────────────────────────────────

router.post('/search', async function (req, res, next) {

    /* #swagger.tags = ['User'] */
    /* #swagger.description = 'Search for users' */
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Search for users',
        required: true,
        schema: {
            search: 'string',
            role?: 'string'
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    // ───── Testing ─────

    // print("User Search Endpoint hit");
    log({reqBody})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    let { criteria } = reqBody;

    // If criteria is a string, convert it to an object
    if (typeof criteria === "string") {
        criteria = { search: criteria };
    }

    criteria.page = parseInt(req.query.page) || 1;
    criteria.limit = parseInt(req.query.limit) || 20;

    // ───── Authorisation ─────

    const authorised = await user.authorise({
        token,
        requiredAccessLevel: 4,
        requiredRoles: ['Admin', 'Trainer', 'Developer', 'God']
    });

    if (!authorised) {
        return res.status(RC.UNAUTHORISED).json({ error: 'User is not authorised to use that service' });
    }

    // ───── End Authorisation ─────

    try {

        const users = await user.search({criteria})

        log({users})

        respond.ok(res, {
            ...users
        });

    } catch (error) {
        await respond.error(req, res, error);
    }

});



// BUGS:

// TODO:

// NOTES:

// ───────────────────────────────────────────────────── Fetch ─────────────────────────────────────────────────────────

router.post('/fetch', async function (req, res, next) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Fetch all of a users details'
       #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Fetch a users details',
        required: false,
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { userId } = reqBody;

    // ───── Testing ─────

    // print("Endpoint hit");
    // log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {



        const userDetails = await user.fetch({userId})

        respond.ok(res, {userDetails} )

    } catch (error) {

        await respond.error(req, res, error);

    }

});

// BUGS:

// TODO:

// NOTES:



// ───────────────────────────────────────────────────── Update ────────────────────────────────────────────────────────

// Update User
router.post('/update', async function (req, res, next) {

    /* #swagger.tags = ['User'] */
    /* #swagger.description = 'Update user information' */
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'User information to update',
        required: true,
        schema: {
            updates: {
                username: 'string',
                email: 'string',
                first_name: 'string',
                last_name: 'string',
                dob: 'string',
                password: 'string',
                fb_user_id: 'string',
                google_user_id: 'string',
                ms_user_id: 'string'
            }
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { userId, uuid, ...changes } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    // log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    // ───── Authorisation ─────

    const authorised = await user.authorise({
        token,
        requiredAccessLevel: 6,
        requiredRoles: ['Admin', 'God', 'Dev']
    });

    if (!authorised) {
        return res.status(RC.UNauthoriseD).json({ error: 'User is not authorised to use that service' });
    }

    // ───── End Authorisation ─────

    try {

        await user.update({userId, uuid, changes})

        respond.ok(res, {} )

    } catch (error) {

        await respond.error(req, res, error);

    }

});

// BUGS:

// TODO: Talk to Front End Dev team about what fields they want to be able to update

// NOTES: Needs to be quite restrictive on what fields can be updated. Probably just name, email, phone number etc.

// ────────────────────────────────────────────── Update Password ──────────────────────────────────────────────────────
router.post('/updatePassword', async function (req, res, next) {

    /* #swagger.tags = ['Password']
       #swagger.description = 'Update your own password. Requires the current password for verification.'
       #swagger.parameters['req.body'] = {
            in: 'body',
            description: 'Current and new password',
            required: true,
            schema: {
                currentPassword: 'OldP@ssw0rd!',
                newPassword: 'NewSecur3P@ss!'
            }
       }
       #swagger.responses[200] = {
            description: 'Password updated successfully',
            schema: { msg: 'Password updated successfully' }
       }
       #swagger.responses[401] = {
            description: 'Invalid old password',
            schema: { msg: 'Current password incorrect' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5001, msg: 'Something went wrong' }
       }
    */
    const underConstruction = true;
    const reqBody = req.body;
    const { currentPassword, newPassword } = reqBody;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {

        const result = await user.resetPassword({
            mode: "update",
            token,
            oldPassword: currentPassword,
            newPassword: newPassword
        });

        return res.status(result.resCode).json({
            msg: result.msg
        });


    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────── Reset Password (Admin/Override) ────────────────────────────────────────
router.post('/resetPassword', async function (req, res, next) {

    /* #swagger.tags = ['Password']
       #swagger.description = 'Reset another user’s password. Requires elevated privileges.'
       #swagger.parameters['req.body'] = {
            in: 'body',
            description: 'Target user and new password. Only allowed if requester has higher access level (<=4) or role Developer/God.',
            required: true,
            schema: {
                userId: 42,
                newPassword: 'TempPassw0rd!'
            }
       }
       #swagger.responses[200] = {
            description: 'Password reset successfully',
            schema: { msg: 'Password reset successfully' }
       }
       #swagger.responses[403] = {
            description: 'Requester lacks permission to reset this password',
            schema: { msg: 'Insufficient permissions to override this password' }
       }
       #swagger.responses[404] = {
            description: 'Target user not found',
            schema: { msg: 'Target user not found' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5002, msg: 'Something went wrong' }
       }
    */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { userId, newPassword } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {
        const result = await user.resetPassword({
            mode: "override",
            token,
            targetUserId: userId,
            newPassword
        });

        return res.status(result.resCode).json({
            msg: result.msg
        });

    } catch (error) {
        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        );

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES: Restricted to Admin/God/Developer or higher-level users. Resets another user’s password directly.

// ────────────────────────────────────────────────── Delete ───────────────────────────────────────────────────────────
router.post('/delete', async function (req, res, next) {

    /* #swagger.tags = ['User']
       #swagger.description = 'Permanently delete a user. Allowed if: (1) the user is deleting themselves, (2) the requesting user has accessLevel >= 8, or (3) the requesting user has the "Developer" role.'
       #swagger.parameters['req.body'] = {
            in: 'body',
            description: 'User to delete',
            required: true,
            schema: {
                userId: 123
            }
       }
       #swagger.responses[200] = {
            description: 'User deleted successfully',
            schema: { msg: 'User 123 deleted successfully' }
       }
       #swagger.responses[403] = {
            description: 'Insufficient permissions to delete this user',
            schema: { msg: 'Insufficient permissions to delete this user' }
       }
       #swagger.responses[404] = {
            description: 'Target user not found',
            schema: { msg: 'Target user not found' }
       }
       #swagger.responses[400] = {
            description: 'Bad request or server error',
            schema: { internalCode: 5001, msg: 'Something went wrong' }
       }
    */

    const { userId } = req.body;
    const token = req.cookies.securityToken;

    // ───── Testing ─────

    // log({token})

    // return res.status(202).json({
    //     error: false,
    //     message: 'ENDPOINT UNDER CONSTRUCTION'
    // });

    // ──── End Testing ────

    try {

        const identity = await user.delete({token, userId})

        return res.status(identity.resCode).json({
            msg: identity.msg
        });


    } catch (error) {

        const eventLog = await logError(
            error,
            req.body,
            req.get('origin'),
            req.route.path
        )

        return res.status(RC.BAD_REQUEST).json({
            msg: eventLog.msg
        });
    }

});

// BUGS:

// TODO:

// NOTES:




// ────────────────────────────────────────────────────── EXPORT ───────────────────────────────────────────────────────

// noinspection JSUnusedGlobalSymbols
export default router;

// BUGS:

// TODO:

// NOTES:
