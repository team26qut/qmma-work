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



// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────



// ──────────────────────────────────────────────────── Endpoints ──────────────────────────────────────────────────────
router.post('/template', async function (req, res, next) {

    /* #swagger.tags = ['Template'] */
    /* #swagger.description = 'The thing..' */
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Stuff and Thangs',
        required: true,
        schema: {
            ...
        }
    } */

    const underConstruction = true;
    const testing = true;
    const reqBody = req.body;

    const { id } = reqBody;

    if (!id) { return respond.badRequest(req, res, 'Must provide an identifier')}

    // ───── Testing ─────

    if (testing) {
        print('=============== Template Endpoint START ===============');
        log({reqBody})
    }

    if (underConstruction) { return respond.UC(res) }

    // ──── End Testing ────

    try {

        // ───── Your Code Here ─────

        if (testing) {
            log({})
        }

        respond.ok(res, {} )

    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.post("/upload", async (req, res) => {

    const underConstruction = true;
    const testing = true;
    const {
        userId,
        ...reqBody } = req.body;
    const file = req.files?.file;

    // ───── Testing ─────

    if (testing) {
        print("Endpoint hit");
        log({reqBody})
    }

    if (underConstruction) { respond.UC(res) }

    // ──── End Testing ────

    try {

        if (!file) return respond.badRequest( req, res, "No file to upload" );

        await s3(req.bucket).upload('users',
            file,
            userId
        );

        respond.ok(res);

    } catch (error) {
        await respond.error(req, res, error);
    }


});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post("/s3", async (req, res) => {



    const underConstruction = true;
    const testing = true;
    const reqBody = req.body;

    const { id } = reqBody;

    // ───── Testing ─────

    if (testing) {
        print("S3 endpoint hit");
        log({reqBody})
    }

    if (underConstruction) { respond.UC(res) }

    // ──── End Testing ────

    try {

        const result = await s3("development").list();

        const folders = (result.CommonPrefixes || []).map((p) => p.Prefix);
        const objects = (result.Contents || []).map((o) => o.Key);

        res.json({ ok: true, folders, objects });

        if (testing) {
            log({result, folders, objects})
        }

        respond.ok(res, {folders, objects})

    } catch (error) {

        await respond.error(req, res, error);

    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/security', async (req, res) => {

    const underConstruction = true;
    const testing = true;
    const token = req.cookies?.securityToken;
    const reqBody = req.body;

    // ───── Testing ─────

    if (testing) {
        print("Secure Endpoint hit");
        log({token, reqBody})
        print('\nAvailable Roles:\n')
        log(await dbMaster('sys_roles'))
    }

    if (underConstruction) { return respond.UC(res) }

    // ──── End Testing ────

    try {

        // ───── Authorisation ─────
        if (await user.authorise({ token,
            requiredAccessLevel: 2,
            requiredRoles: ['Admin','Developer']
        }).authorised === true){ return await respond.unauthorised( req, res )}

        // ───── Your Code Here ─────

        const profile = await user.identify({ token });

        if (testing) {
            log({ profile})
        }

        respond.ok(res, { profile} )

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


