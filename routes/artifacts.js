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
router.post('/import', async function (req, res, next) {

    /* #swagger.tags = ['Import'] */
    /* #swagger.description = 'The thing..' */
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Stuff and Thangs',
        required: true,
        schema: {
            ...
        }
    } */

    const underConstruction = false;
    const testing = false;
    const reqBody = req.body;

    const { rows } = reqBody;

    if (!Array.isArray(rows) || rows.length === 0) {
        return respond.badRequest(req, res, 'No rows provided', RC.BAD_REQUEST);
    }

    // ───── Testing ─────

    if (testing) {
        print('=============== Import Endpoint START ===============');
        log({reqBody})
    }

    if (underConstruction) { return respond.UC(res) }

    // ──── End Testing ────

    let inserted = 0;
    let failed   = 0;
    const errors = [];

    try {

        for (const row of rows) {
            try {
                await db('artifacts').insert({
                    other_number:               row.other_number               || null,
                    official_reg_no:            row.official_reg_no            || null,
                    registration_collection_no: row.registration_collection_no || null,
                    collection_type:            row.collection_type            || null,
                    title:                      row.title                      || null,
                    artist_manufacturer:        row.artist_manufacturer        || null,
                    materials:                  row.materials                  || null,
                    dimensions:                 row.dimensions                 || null,
                    files_documents:            row.files_documents            || null,
                    images:                     row.images                     || null,
                    location:                   row.location                   || null,
                    donor_names:                row.donor_names                || null,
                    registrar_date_notes:       row.registrar_date_notes       || null,
                    urgent:                     row.urgent                     || null,
                });
                inserted++;
            } catch (err) {
                failed++;
                errors.push({ row: row.official_reg_no || '?', error: err.message });
                await logError(err, { row }, 'Artifacts API', 'artifacts.import');
            }
        }

        if (testing) {
            log({inserted, failed, errors})
        }

        respond.ok(res, {inserted, failed, errors} )

    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.post("/upload", async (req, res) => {

    const testing = true;

    const file = req.files?.file;
    const { uuid } = req.body;


    if (testing) {
        console.log("Artifact Upload Endpoint hit");
        console.log(req.body);
    }

    if (!file) {
        return respond.badRequest(req, res, "No files provided");
    }

    if (!uuid) {
        return respond.badRequest(req, res, "Missing uuid");
    }

    try {
        await s3(req.bucket).upload(
            `Artifacts/${uuid}/`,
            file,
        );

        return respond.ok(res, {
            path: `Artifacts/${uuid}/${file.name}`
        });
    } catch (error) {
        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────


router.post("/download", async (req, res) => {

    const { uuid } = req.body;

    const prefix = `Artifacts/${uuid}`;

    try {

        const result = await s3(req.bucket).list(prefix);

        const files = await Promise.all(
            result.files.map(async (file) => {

                const key = `${result.path}${file.name}`;

                return {
                    key,
                    url: await s3(req.bucket).getSignedUrl(key)
                };
            })
        );

        console.log(result);
        return respond.ok(res, { files });

    } catch (error) {
        console.error("DOWNLOAD ERROR:", error);
        await respond.error(req, res, error);
    }
});

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────


router.post("/removeS3Media", async (req, res) => {
    try {
        const { key } = req.body;

        if (!key) {
            return res.status(400).json({ error: "Missing key" });
        }

        await s3(req.bucket).delete(key);

        return res.json({ ok: true });
    } catch (error) {
        console.error("S3 DELETE ERROR:", error);
        return res.status(500).json({ error: "server error" });
    }
});


// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post("/update", async (req, res) => {

    const underConstruction = false;
    const testing = true;
    const reqBody = req.body;

    const { uuid, ...d } = reqBody;

    // ───── Testing ─────

    if (testing) {
        print("S3 endpoint hit");
        log({reqBody})
    }

    if (underConstruction) { respond.UC(res) }

    // ──── End Testing ────

    if (!uuid) return respond.badRequest(req, res, 'uuid is required');


    try {
        await db('artifacts').where('uuid', uuid).update({
            other_number:               d.other_number               ?? null,
            official_reg_no:            d.official_reg_no            ?? null,
            registration_collection_no: d.registration_collection_no ?? null,
            collection_type:            d.collection_type            ?? null,
            title:                      d.title                      ?? null,
            artist_manufacturer:        d.artist_manufacturer        ?? null,
            materials:                  d.materials                  ?? null,
            dimensions:                 d.dimensions                 ?? null,
            files_documents:            d.files_documents            ?? null,
            images:                     d.images                     ?? null,
            location:                   d.location                   ?? null,
            donor_names:                d.donor_names                ?? null,
            registrar_date_notes:       d.registrar_date_notes       ?? null,
            urgent:                     d.urgent                     ?? null,
        });
        respond.ok(res, {});
    } catch (error) {
        await respond.error(req, res, error);
    }


});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post("/create", async (req, res) => {

    const underConstruction = false;
    const testing = true;
    const reqBody = req.body;

    const d = reqBody;

    // ───── Testing ─────

    if (testing) {
        print("S3 endpoint hit");
        log({reqBody})
    }

    if (underConstruction) { respond.UC(res) }

    // ──── End Testing ────

    try {
        const result = await db('artifacts').insert({
            other_number:               d.other_number               || null,
            official_reg_no:            d.official_reg_no            || null,
            registration_collection_no: d.registration_collection_no || null,
            collection_type:            d.collection_type            || null,
            title:                      d.title                      || null,
            artist_manufacturer:        d.artist_manufacturer        || null,
            materials:                  d.materials                  || null,
            dimensions:                 d.dimensions                 || null,
            files_documents:            d.files_documents            || null,
            images:                     d.images                     || null,
            location:                   d.location                   || null,
            donor_names:                d.donor_names                || null,
            registrar_date_notes:       d.registrar_date_notes       || null,
            urgent:                     d.urgent                     || null,
        });
        respond.ok(res, { id: result.id });

    } catch (error) {
        await respond.error(req, res, error);
    }


});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

router.post("/search", async (req, res) => {

    const underConstruction = false;
    const testing = true;

    console.log("hello!");

    // ───── Testing ─────

    if (testing) {
        print("Artifact Upload Endpoint hit");
        //log({reqBody})
        console.log('Request Body:', JSON.stringify(req.body, null, 2));
    }

    if (underConstruction) { respond.UC(res) }

    // ──── End Testing ────

    const { search = '', filters = {}, page = 1, limit = 200 } = req.body;

    const offset = (Number(page) - 1) * Number(limit);

    try {
         const searchableColumns = [
            'id',
            'other_number',
            'official_reg_no',
            'registration_collection_no',
            'collection_type',
            'title',
            'artist_manufacturer',
            'materials',
            'dimensions',
            'location',
            'donor_names',
            'registrar_date_notes'
        ];

        const buildQuery = () => {
            const q = db('artifacts');
            if (search?.trim()) {
                const like = `%${search}%`;
                q.whereRaw(`
                    (
                        official_reg_no LIKE ?
                        OR other_number LIKE ?
                        OR registration_collection_no LIKE ?
                        OR collection_type LIKE ?
                        OR title LIKE ?
                        OR artist_manufacturer LIKE ?
                        OR materials LIKE ?
                        OR dimensions LIKE ?
                        OR location LIKE ?
                        OR donor_names LIKE ?
                        OR registrar_date_notes LIKE ?
                    )
                `, [
                    like,
                    like,
                    like,
                    like,
                    like,
                    like,
                    like,
                    like,
                    like,
                    like,
                    like
                ]);

            }
            Object.entries(filters).forEach(([key, value]) => {
                if (!value?.toString().trim()) return;
                // exact id match
                if (key === 'id') {

                    const idValue = Number(value);

                    if (!Number.isNaN(idValue)) {
                        q.where('id', idValue);
                    }

                    return;
                }

                q.where(
                    key,
                    'like',
                    `%${value}%`
                );

            });
            return q;
        };

        const [rows, count] = await Promise.all([
            buildQuery().orderBy('id', 'desc').limit(Number(limit)).offset(offset),
            buildQuery().count(),
        ]);

        respond.ok(res, { rows, page: Number(page), limit: Number(limit), count });
    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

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

    const { uuid } = req.body;
    console.log(uuid);

    if (!uuid) {
        return res.status(400).json({
            error: true,
            msg: "Missing artifact id"
        });
    }

    try {
        const deleted = await db("artifacts")
            .where({ uuid })
            .delete();

        if (!deleted) {
            return res.status(404).json({
                error: true,
                msg: "Artifact not found"
            });
        }

        return respond.ok(res, {
            deleted: true,
            uuid 
        });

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


