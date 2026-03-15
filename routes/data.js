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
import { searchEngine as searchDB } from "../services/databaseService.js";
import mysql from "mysql2/promise";

// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────

const SECRET_KEY = env.SECRET_KEY;
const tableCache = new Map();

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────

export async function getTableMeta(table) {

    if (tableCache.has(table)) {
        return tableCache.get(table);
    }

    const rows = await db.raw(`
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
    `, [table]);

    const list = Array.isArray(rows) ? rows : Object.values(rows);

    const columns = new Set(list.map(r => r.COLUMN_NAME));

    const meta = {
        hasActive: columns.has('active'),
        hasDeleted: columns.has('deleted'),
        hasArchived: columns.has('archived'),
        hasTenant: columns.has('tenantId'),
        hasStart: columns.has('startDate'),
        hasEnd: columns.has('endDate'),
        hasName: columns.has('name')
    };

    tableCache.set(table, meta);
    return meta;
}

//                                            ──────────── END ────────────

export function buildTableConstraints(meta, req, alias = null) {

    const clauses = [];
    const params = [];
    const p = alias ? `${alias}.` : '';

    if (meta.hasActive) {
        clauses.push(`${p}active = 1`);
    }

    if (meta.hasDeleted) {
        clauses.push(`(${p}deleted = 0 OR ${p}deleted IS NULL)`);
    }

    if (meta.hasArchived) {
        clauses.push(`(${p}archived = 0 OR ${p}archived IS NULL)`);
    }

    if (meta.hasTenant && req.tenantId) {
        clauses.push(`${p}tenantId = UUID_TO_BIN(?)`);
        params.push(req.tenantId);
    }

    if (meta.hasStart) {
        clauses.push(`(${p}startDate IS NULL OR ${p}startDate <= NOW())`);
    }

    if (meta.hasEnd) {
        clauses.push(`(${p}endDate IS NULL OR ${p}endDate >= NOW())`);
    }

    return {
        where: clauses.length ? " AND " + clauses.join(" AND ") : "",
        params
    };
}

//                                            ──────────── END ────────────


//                                            ──────────── END ────────────


// ──────────────────────────────────────────────────── Endpoints ──────────────────────────────────────────────────────
router.post('/search', async (req, res) => {

    const underConstruction = true;
    const testing = true;
    const token = req.cookies?.securityToken;
    const reqBody = req.body;

    // ───── Testing ─────

    if (testing) {
        print("Search Endpoint hit");
        log({token, reqBody})
    }

    if (underConstruction) { return respond.UC(res) }

    // ──── End Testing ────

    try {

        // ───── Authorisation ─────
        if (await user.authorise({ token,
            requiredAccessLevel: 2,
            requiredRoles: ['User']
        }).authorised === true){ return await respond.unauthorised( req, res )}

        const result = await searchDB({
            table: "users",
            columns: ["firstName", "middleName", "lastName", "email", "username", "mobile"],
            search: "craig schneider",
            page: 1,
            limit: 25
        });

        if (testing) {
            log({result})
        }

        respond.ok(res, result, result.resCode, result.msg)

    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/populate', async function (req, res, next) {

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

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { table, column, search, fullRes } = reqBody;

    // ───── Testing ─────

    // print("Data Population Endpoint hit");
    // log({reqBody, search})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

        const allowedColumns = new Set(['name', 'type', 'target', 'code']);

        const tableBlacklist = new Set([
            'apiKeys'
        ]);

    const t = String(table ?? '').trim();

    if (!t) {
        return res.status(RC.BAD_REQUEST).json({ msg: 'Table name is required' });
    }

    const isSys = t.startsWith('sys_');
    const isBlocked = tableBlacklist.has(t) || t.startsWith('user_');

    if (!isSys && isBlocked) {
        return res.status(RC.FORBIDDEN).json({
            msg: `${t} is not an authorised table`
        });
    }

    if (!column) {
        return res.status(RC.BAD_REQUEST).json({ msg: 'Column name is required' });
    }

    // Column whitelist check
    if (!allowedColumns.has(column)) {
        // await respond.error(req, res, `Column '${column}' is not allowed.`, responseCodes.FORBIDDEN);
        return res.status(RC.FORBIDDEN).json({
            msg: `${column} is not an authorised column`
        });
    }

    try {

        // Sanitize identifiers (only allow A-Z 0-9 _)
        const safeTable = table.replace(/[^a-z0-9_]/gi, '');
        const safeColumn = column.replace(/[^a-z0-9_]/gi, '');

        const meta = await getTableMeta(safeTable);
        const constraints = buildTableConstraints(meta, req, 't');
        const subConstraints = buildTableConstraints(meta, req);

        // Pagination
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        // Basic fuzzy
        const term = String(search || '').trim();

        const like = `%${term}%`;
        const params = [];
        let sql;

        // log({term, like})

        // Empty search: return first 100 rows
        if (term.length === 0) {

            if (fullRes) {
                sql = `
            SELECT t.*
            FROM ${safeTable} t
            INNER JOIN (
                SELECT MIN(id) AS id
                FROM ${safeTable}
                WHERE ${safeColumn} IS NOT NULL ${subConstraints.where}
                GROUP BY ${safeColumn}
            ) u ON t.id = u.id
            ORDER BY t.${safeColumn} ASC
            LIMIT 100
        `;
            } else {
                sql = `
            SELECT 
                BIN_TO_UUID(t.uuid) AS id,
                t.${safeColumn} AS value
            FROM ${safeTable} t
            INNER JOIN (
                SELECT MIN(id) AS id
                FROM ${safeTable}
                WHERE ${safeColumn} IS NOT NULL ${subConstraints.where}
                GROUP BY ${safeColumn}
            ) u ON t.id = u.id
            ORDER BY t.${safeColumn} ASC
            LIMIT 100
        `;
            }

            const values = await db.raw(sql, subConstraints.params);

            return respond.ok(res, {
                table,
                column,
                page,
                limit: 100,
                count: values.length,
                values
            });

        } else {

            if (fullRes) {
                sql = `
                    SELECT t.*
                    FROM ${safeTable} t
                    WHERE (${safeColumn} LIKE ? OR name LIKE ?) ${constraints.where}
                    ORDER BY t.${safeColumn} ASC
                    LIMIT ${limit}
                    OFFSET ${offset}
                `;
                params.push(like, like, ...constraints.params);
            } else {
                sql = `
                    SELECT 
                        t.${safeColumn} AS value,
                        BIN_TO_UUID(t.uuid) AS id
                    FROM ${safeTable} t
                    WHERE (${safeColumn} LIKE ? OR t.name LIKE ?) ${constraints.where}
                    ORDER BY t.${safeColumn} ASC
                    LIMIT ${limit}
                    OFFSET ${offset}
                `;
                params.push(like, like, ...constraints.params);
            }
        }

        const values = await db.raw(sql, params);

        if (fullRes) {
            for (const v of values) {
                v.id = v.uuid;
            }
        }

        if (values) {

            respond.ok(res, {
                table,
                column,
                page,
                limit,
                count: values.length,
                values
            });

        } else {
            return res.status(RC.CONTINUE);
        }

    } catch (error) {
        await respond.error(req, res, error);
    }

});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────
router.post('/createDataSource', async function (req, res) {

    const underConstruction = false;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Create data source endpoint hit");
    log({reqBody})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    try {

        // ───── Authorisation ─────
        if (await user.authorise({ token,
            requiredAccessLevel: 2,
            requiredRoles: ['User','Admin']
        }).authorised === true) { return await respond.unauthorised( req, res )}

        // const result = await sys.dataSource.create(reqBody)
        const result = await dataSource.create(reqBody)

        respond.ok(res, {result})

    } catch (error) {
        await respond.error(req, res, error);
    }
});

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────────── END ────────────────────────────────────────────────────────

/**
 * Get dictionary entries (supports filtering & pagination)
 */
router.post('/listSources', async function (req, res) {

    // #swagger.tags = ['System']
    // #swagger.description = 'Endpoint to retrieve pretty names for database columns'
    /* #swagger.parameters['req.body'] = {
        in: 'body',
        description: 'Source table and column information',
        schema: {
            category: 'string',
            sourceTable: 'string',
            sourceColumn: 'string',
            sourceColumns: ['string']
        }
    } */

    const underConstruction = true;
    const reqBody = req.body;
    const token = req.cookies?.securityToken;

    const { id } = reqBody;

    // ───── Testing ─────

    print("Endpoint hit");
    log({reqBody})

    if (underConstruction) {
        return res.status(RC.OK).json({
            msg: 'ENDPOINT UNDER CONSTRUCTION'
        });
    }

    // ──── End Testing ────

    const { category, sourceTable, sourceColumn, sourceColumns } = req.body;

    try {

        let query = db('dictionary')
            .select('sourceTable', 'sourceColumn', 'prettyName')  // Fetching sourceColumn as well
            .orderBy('sourceTable', 'asc')
            .orderBy('id', 'asc');

        // Apply filters dynamically
        if (sourceTable) {
            query.where('sourceTable', sourceTable);
        }

        if (sourceColumn) {
            query.where('sourceColumn', sourceColumn);
        }

        if (Array.isArray(sourceColumns) && sourceColumns.length > 0) {
            query.whereIn('sourceColumn', sourceColumns);
        }

        // Execute the query
        const results = await query;

        // Group results by sourceTable
        const groupedResults = results.reduce((acc, row) => {
            if (!acc[row.sourceTable]) {
                acc[row.sourceTable] = { sourceColumns: [] };
            }
            acc[row.sourceTable].sourceColumns.push({
                datalinkId: row.id,               // Include the dictionary entry ID
                sourceColumn: row.sourceColumn,   // Keep original column name
                prettyName: row.prettyName        // Keep the pretty name
            });
            return acc;
        }, {});

        respond.ok(res, {prettyNames: groupedResults})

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
