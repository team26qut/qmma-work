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

// import { generateOdin, decodeOdin } from '../services/odinService.js';
// import { generateEnterpriseKey } from '../services/encryptionService.js';

// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────

const secretKey = env.SECRET_KEY;

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────


// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Endpoints ───────────────────────────────────────────────────────
router.post('/test', async function (req, res) {

    const underConstruction = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;
    const file = req.files?.file;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { testValue } = req.body;

    try {

        // TODO: something...

        return res.status(200).json({

        });

    } catch (error) {

        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/enterpriseKeyGen', async function (req, res) {

    const underConstruction = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { answer1, answer2, answer3 } = req.body;

    // ───── Authorisation ─────

    const authorised = await user.authorise({
        token,
        requiredAccessLevel: 2,
        requiredRoles: ['admin']
    });

    if (!authorised) {
        return res.status(RC.UNAUTHORISED).json({ error: 'User is not authorised to use that service' });
    }

    // ───── End Authorisation ─────
    try {

        const EnterpriseKey = await sys.generateEnterpriseKey({
            answer1,
            answer2,
            answer3
        });


        return res.status(200).json({
            EnterpriseKey
        });

    } catch (error) {
        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/encrypt', async function (req, res) {

    const underConstruction = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;
    const file = req.files?.file;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { value, version } = req.body;

    // ───── Authorisation ─────

    const authorised = await user.authorise({
        token,
        requiredAccessLevel: 2,
        requiredRoles: ['admin']
    });

    if (!authorised) {
        return res.status(RC.UNAUTHORISED).json({ error: 'User is not authorised to use that service' });
    }

    // ───── End Authorisation ─────

    try {

        const encrypted = await encrypt({
            value,
            version
        });

        return res.status(200).json({
            encrypted
        });

    } catch (error) {
        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/decrypt', async function (req, res) {

    const underConstruction = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;
    const file = req.files?.file;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { value, iv, tag, version } = req.body;

    // ───── Authorisation ─────

    const authorised = await user.authorise({
        token,
        requiredAccessLevel: 2,
        requiredRoles: ['admin']
    });

    if (!authorised) {
        return res.status(RC.UNAUTHORISED).json({ error: 'User is not authorised to use that service' });
    }

    // ───── End Authorisation ─────

    try {

        const decrypted = await decrypt({
            value,
            iv,
            tag,
            version
        });

        return res.status(200).json({
            decrypted
        });

    } catch (error) {
        await respond.error(req, res, error);
    }
});


// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.post('/heartbeat', async function (req, res) {

    /* #swagger.tags = ['System']
       #swagger.description = 'POST endpoint to check if the API is running and generate an encryption key'*/
    /* #swagger.responses[200] = {
        description: 'API is running',
        schema: {
            error: false,
            key: 'string'
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {

        // Generate a unique encryption key (32 bytes for AES-256 encryption)
        const encryptionKey = crypto.randomBytes(32).toString('hex');

        respond.ok(res, {encryptionKey} )

    } catch (error) {
        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.get('/health', async function (req, res) {

    /* #swagger.tags = ['System']
       #swagger.description = 'POST endpoint to check if the API is running and generate an encryption key'*/
    /* #swagger.responses[200] = {
        description: 'API is running',
        schema: {
            error: false,
            key: 'string'
        }
    } */

    const underConstruction = false;

    // ───── Testing ─────

    print("System Health Endpoint hit");

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {

        respond.ok(res, {
            status: "ok",
            uptime: process.uptime(),
            timestamp: new Date().toISOString()
        } )

    } catch (error) {

        await respond.error(req, res, error);

    }
});

// BUGS:

// TODO:

// NOTES:


// ──────────────────────────────────────────────────────── Export ─────────────────────────────────────────────────────

// noinspection JSUnusedGlobalSymbols
export default router;

// BUGS:

// TODO:
//  [ ] Add more endpoints as needed ✅
//  [ ] Steal the Moon
//  [ ] Take over the world

// NOTES:
