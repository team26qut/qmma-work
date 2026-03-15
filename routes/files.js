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

import mime from "mime";
import { s3Client, getPrefixSize } from "../services/s3Service.js";
import { GetObjectCommand } from "@aws-sdk/client-s3";

/** @type {import('../types/services').Services} */
import sys from '../services/index.js';

// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────



// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────



// ──────────────────────────────────────────────────── Endpoints ──────────────────────────────────────────────────────

router.post('/list', async (req, res) => {

    const underConstruction = false;
    const testing = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    // ───── Testing ─────

    if (testing) {
        print("S3 list endpoint hit");
        log({reqBody})
    }

    if (underConstruction) return respond.UC(res)

    // ──── End Testing ────

    const { dir, showFolderSize } = reqBody

    try {

        const result = await s3(req.bucket).list(dir, {
            recursive: false,
            includeFolderSize: !!showFolderSize
        });

        return respond.ok(res, result);

    } catch (error) {

        await respond.error(req, res, error);

    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/upload', async (req, res) => {

    /* #swagger.tags = ['FileExplorer']
       #swagger.description = 'Upload files directly into the file explorer at a given path.'
       #swagger.consumes = ['multipart/form-data']
       #swagger.parameters['file'] = {
           in: 'formData',
           type: 'file',
           required: true,
           description: 'The file(s) to upload'
       }
       #swagger.parameters['uploadPath'] = {
           in: 'formData',
           type: 'string',
           required: true,
           description: 'The full server path where the file should be uploaded'
       }
    */

        const underConstruction = false;
        const testing = false;
        const {
            userId,
            ...reqBody } = req.body;
        const token = req.cookies?.securityToken;
        const file = req.files?.file

        // ───── Testing ─────

        if (testing) {
            print("Training Upload Endpoint hit");
            log({reqBody})
        }

        if (underConstruction) { return respond.UC(res) }

        // ──── End Testing ────

        try {

            if (!file) return respond.badRequest( req, res, "No file uploaded" );

            const path = `Uploads/`;

            // 3. Upload
            await s3(req.bucket).upload(
                path,
                file,
                userId
            );

            respond.ok(res)

        } catch (error) {

            await respond.error(req, res, error);

        }

    });

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.get('/download', async (req, res) => {

    const { path } = req.query;

    if (!path) {
        return respond.badRequest(req, res, "Missing file path");
    }

    try {

        // Basic safety: prevent absolute traversal attempts
        const safePath = path.replace(/^\/+/, "");

        const { stream, contentType, contentLength } =
            await s3(req.bucket).read(safePath);

        const filename = safePath.split('/').pop();

        // Use actual stored content type if available
        res.setHeader(
            "Content-Type",
            contentType || "application/octet-stream"
        );

        // Choose behaviour:
        // "attachment" forces download
        // "inline" allows browser display (PDF, image, txt)
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${filename}"`
        );

        if (contentLength) {
            res.setHeader("Content-Length", contentLength);
        }

        stream.pipe(res);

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