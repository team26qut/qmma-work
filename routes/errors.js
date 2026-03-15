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

router.post('/logError', async function (req, res, next) {

    // #swagger.tags = ['Errors']
    // #swagger.description = 'Endpoint to log errors to the database'
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Error details to log',
        required: true,
        schema: {
            origin: 'string',
            companyCode: 'integer',
            endpoint: 'string',
            dataSubmitted: 'string',
            errorCode: 'string',
            errorStack: 'string',
            errorMsg: 'string',
            errorDesc: 'string',
            erroneousData: 'object',
            ipAddress: 'string'
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { id } = reqBody;

    // ───── Testing ─────

    // print("Endpoint hit");
    // log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const postedData = req.body;
    const userIp = req.ip

    // Add the IP address to the postedData object
    if ( postedData.ipAddress === '' ) { postedData.ipAddress = req.ip }
    postedData.token = token;

    postedData.token = token || 'Token not provided'

    // Create a new entry
    try {
        // Insert the new entry into the database
        const insertedId = await db('errors').insert(postedData);

        /* #swagger.responses[201] = {
            description: 'Error logged successfully',
            schema: {
                message: 'Error Logged successfully. Error Log ID: integer',
                errorLogId: 'integer'
            }
        } */

        return res.status(RC.CREATED).json({
            message: 'Error Logged successfully. Error Log ID: ' + insertedId,
            errorLogId: insertedId
        });

    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/getEvent', async function (req, res, next) {

    // #swagger.tags = ['Errors']
    // #swagger.description = 'Endpoint to retrieve error event details by ID'
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Error event ID',
        required: true,
        schema: {
            eventId: 'integer'
        }
    } */

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Event endpoint hit");
    // log({reqBody, token})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { eventId } = req.body;

    try {
        // Retrieve event details from the database
        const eventDetails = await dbMaster('errors')
            .where('id', '=', eventId)
            .first();

        log({eventDetails})

        if (!eventDetails) {
            /* #swagger.responses[404] = {
                description: 'Event not found',
                schema: {
                    error: true,
                    message: 'No event found with the given ID.'
                }
            } */
            return res.status(RC.NOT_FOUND).json({ error: true, message: 'No event found with the given ID.' });
        }

        /* #swagger.responses[200] = {
            description: 'Event details retrieved successfully',
            schema: 'object'
        } */

        // return res.status(RC.OK).json({data: eventDetails});
        respond.ok(res, eventDetails)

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

