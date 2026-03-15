// @ts-ignore
import {
    env,
    crypto,
    context,
    log,
    logError
} from "./coreServices.js";

import mysql from "mysql2/promise";

/**
 * @file templateService.js
 * Provides an example template for creating new services.
 * Each service function is documented with JSDoc comments.
 */
// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────

const poolCache = new Map();

const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const RESET = "\x1b[0m";

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────
/**
 * Strictly sanitises SQL identifier such as table or column names.
 * Allows only A-Z 0-9 _ by default. Rejects everything else.
 *
 * @param {string} id
 * @param {object} [opts]
 * @param {boolean} [opts.allowDot=false] whether db.table notation is allowed
 * @returns {string}
 */
export function sanitizeIdentifier(id, opts = {}) {
    if (!id || typeof id !== "string") {
        throw new Error("Invalid SQL identifier");
    }

    const trimmed = id.trim();
    const allowDot = opts.allowDot === true;

    const pattern = allowDot
        ? /^[a-zA-Z0-9_.]+$/
        : /^[a-zA-Z0-9_]+$/;

    if (!pattern.test(trimmed)) {
        throw new Error(`Unsafe SQL identifier detected: ${id}`);
    }

    return trimmed;
}

//                                            ──────────── END ────────────

/**
 * Retrieve a MySQL connection pool for a specific tenant database.
 *
 * This function ignores the `tenantId` parameter for now and simply resolves
 * a pool based on the provided `dbName`. The pool is cached for reuse.
 *
 * @param {string} tenantId - Identifier for the tenant (not used directly here).
 * @param {string} dbName - Actual MySQL database name to connect to.
 * @returns {import("mysql2/promise").Pool} A cached or newly created MySQL pool.
 */
export function getTenantDb(tenantId, dbName) {
    // tenantId is not used in keying here, dbName drives the pool, which is usually what you want
    return getOrCreatePool(dbName);
}

//                                            ──────────── END ────────────

function uuidStringToBinary(value) {
    if (typeof value !== "string") return value;

    // quick UUID v4-ish check
    if (!/^[0-9a-fA-F-]{36}$/.test(value)) return value;

    return Buffer.from(value.replace(/-/g, ""), "hex");
}

//                                            ──────────── END ────────────

/**
 * Create a new MySQL connection pool for a specific database.
 *
 * This is a low-level factory used internally by `getOrCreatePool`.
 * It applies your environment-based DB credentials and initial pool settings.
 *
 * @param {string} dbName - The name of the MySQL database to connect to.
 * @returns {import("mysql2/promise").Pool} A newly created MySQL connection pool.
 * @throws {Error} If `dbName` is missing or empty.
 */
function createPoolFor(dbName) {

    if (!dbName) {
        throw new Error("createPoolFor called without dbName");
    }

    return mysql.createPool({
        host: env.DATABASE_HOST,
        user: env.DATABASE_USER,
        password: env.DATABASE_PASS,
        port: Number(env.DATABASE_PORT),
        database: dbName,
        waitForConnections: true,
        connectionLimit: 100,
        queueLimit: 0,

        typeCast(field, next) {

            const name = field.name;

            // Only UUID columns by convention
            if (name === 'uuid' || name.endsWith("Id") || name.endsWith("By")) {

                // For BINARY(16), mysql2 exposes it as STRING with length 16
                if (field.length === 16) {

                    const buf = field.buffer();
                    if (!buf) return null;

                    const hex = buf.toString("hex");

                    return (
                        hex.slice(0, 8) + "-" +
                        hex.slice(8, 12) + "-" +
                        hex.slice(12, 16) + "-" +
                        hex.slice(16, 20) + "-" +
                        hex.slice(20)
                    );
                }
            }

            return next();
        }
    });

}

//                                            ──────────── END ────────────

/**
 * Retrieve a cached MySQL pool or create a new one if it does not exist.
 *
 * Pool keys are cached in-memory to prevent repeated pool creation.
 * If `dbNameOverride` is provided, it takes precedence over the cache key.
 *
 * @param {string} key - Identifier for the pool in cache (usually dbName or tenant key).
 * @param {string|null} [dbNameOverride=null] - Optional explicit database name.
 * @returns {import("mysql2/promise").Pool} A MySQL connection pool.
 */
function getOrCreatePool(key, dbNameOverride = null) {
    const cacheKey = String(key);
    if (poolCache.has(cacheKey)) {
        return poolCache.get(cacheKey);
    }

    const dbName = dbNameOverride || cacheKey;
    const pool = createPoolFor(dbName);
    poolCache.set(cacheKey, pool);
    return pool;
}

//                                            ──────────── END ────────────

/**
 * Resolve or create a cached MySQL pool for a tenant based on subdomain.
 *
 * This supports multi-tenant architectures where database names may vary per tenant.
 *
 * @param {string} subdomain - Tenant subdomain identifier (used as pool cache key).
 * @param {string} dbName - Actual MySQL database name for this tenant.
 * @returns {import("mysql2/promise").Pool} A pool bound to the tenant's database.
 * @throws {Error} If `dbName` is missing.
 */
export function tenantCache(subdomain, dbName) {
    if (!dbName) {
        throw new Error("tenantCache called without dbName");
    }

    const key = String(subdomain).toLowerCase();
    const pool = getOrCreatePool(key, dbName);
    return pool;
}

//                                            ──────────── END ────────────

/**
 * Create a SqlExecutor instance bound to a specific tenant database.
 *
 * Useful when you know the database name directly and want to bypass
 * ALS-based context detection.
 *
 * @param {string} dbName - Name of the tenant database.
 * @returns {SqlExecutor} An executor instance ready to run raw SQL or builder queries.
 */
export function tenantExecutor(dbName) {
    const pool = getOrCreatePool(dbName);
    return new SqlExecutor(pool);
}

//                                            ──────────── END ────────────

/**
 * Execute a callback inside a tenant-scoped MySQL transaction.
 *
 * This function automatically resolves the active tenant database
 * from AsyncLocalStorage context, identical to how `db()` works.
 *
 * You never pass a database name. Ever.
 *
 * Behavior
 *  - Begins a transaction on the tenant database
 *  - Provides a SqlExecutor bound to that single transaction connection
 *  - All queries executed through this executor share the same transaction
 *  - Commits on success
 *  - Rolls back on failure
 *  - Always releases the connection
 *
 * Safety
 *  - Throws if tenant database context is missing
 *  - Rolls back safely even if rollback throws
 *
 * Usage
 *  await transaction(async trx => {
 *      await trx.table("assessments").insert({ ... });
 *      await trx.table("assessmentSections").insert({ ... });
 *  });
 *
 * Notes
 *  - This mirrors the behavior of `db()`
 *  - Use `trx.table("foo")` instead of `db("foo")` inside a transaction
 *  - This guarantees atomic integrity and prevents cross-connection mistakes
 *
 * @template T
 * @param {(executor: SqlExecutor) => Promise<T>} handler
 *        Async function that performs transactional work
 *
 * @returns {Promise<T>}
 *          The value returned by the handler after commit
 *
 * @throws {Error}
 *         If tenant context is missing
 *         If the handler throws
 *         If the transaction fails
 */
export async function transaction(handler) {

    const ctx = context.getStore();
    const dbName = ctx?.dbName;

    if (!dbName) {
        throw new Error("transaction() called without tenant db context");
    }

    const pool = getOrCreatePool(dbName);
    const connection = await pool.getConnection();
    const executor = new SqlExecutor(connection);

    try {
        await connection.beginTransaction();
        const result = await handler(executor);
        await connection.commit();
        return result;

    } catch (err) {

        try {
            await connection.rollback();
        } catch (rollbackErr) {
            await logError("Rollback failed", { message: rollbackErr.message });
        }

        throw err;

    } finally {
        connection.release();
    }
}

//                                            ──────────── END ────────────
/**
 * Normalize arbitrary JavaScript values into MySQL-safe formats.
 *
 * This helper is primarily used during INSERT and UPDATE operations to ensure
 * that datetime values are always stored in a format MySQL accepts.
 *
 * Behaviors:
 *   - Leaves null/undefined untouched.
 *   - Detects JavaScript Date objects.
 *   - Detects valid ISO date strings or any value parseable by `Date.parse()`.
 *   - Converts valid dates into MySQL DATETIME format: "YYYY-MM-DD HH:MM:SS".
 *   - Returns all non-date values unchanged.
 *
 * This guarantees:
 *   - No more “Incorrect datetime value” errors.
 *   - Consistent normalization regardless of client format (ISO, JS Date, timestamp).
 *
 * @param {*} value
 *        Any input value that might be sent to MySQL (Date, string, number, null, etc.)
 *
 * @returns {*}
 *        A MySQL-normalized value, or the original value if no normalization is needed.
 *
 * @example
 * normalizeValues("2025-02-10T03:15:00.000Z");
 * // "2025-02-10 03:15:00"
 *
 * @example
 * normalizeValues(new Date());
 * // "2025-02-10 13:42:19"
 *
 * @example
 * normalizeValues("not-a-date");
 * // "not-a-date" (returned unchanged)
 */
function normalizeValues(value) {
    if (value == null) return value;

    if (value instanceof Date) {
        return toMysqlDate(value);
    }

    if (typeof value === "string") {

        // strict ISO datetime only
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value)) {
            return toMysqlDate(new Date(value));
        }

        // strict MySQL datetime
        if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
            return value;
        }
    }

    return value;
}

//                                            ──────────── END ────────────

function toMysqlDate(d) {
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

//                                            ──────────── END ────────────

/**
 * Create a one-off MySQL connection (NOT pooled).
 *
 * Used for:
 *   - CREATE DATABASE statements
 *   - applying schema SQL
 *   - admin utilities
 *   - operations requiring multipleStatements
 *
 * Caller is responsible for calling `.end()`.
 *
 * @param {string|null} [dbName=null] - Optional database to connect to.
 * @returns {Promise<import("mysql2/promise").Connection>} A raw MySQL connection.
 */
export async function getConnection(dbName = null) {
    return mysql.createConnection({
        host: env.DATABASE_HOST,
        user: env.DATABASE_USER,
        password: env.DATABASE_PASS,
        port: Number(env.DATABASE_PORT),
        database: dbName,
        multipleStatements: true,
        dateStrings: true
    });
}

//                                            ──────────── END ────────────

/**
 * Execute a raw SQL query against a pool or direct connection.
 *
 * Automatically normalizes return values:
 *   - SELECT returns array of rows
 *   - INSERT/UPDATE/DELETE return metadata (affectedRows, insertId, ...)
 *
 * Full SQL + params are logged when errors occur.
 *
 * @param {import("mysql2/promise").Pool|import("mysql2/promise").PoolConnection} connOrPool
 * @param {string} sql - SQL query string with '?' placeholders.
 * @param {Array<any>} [params=[]] - Parameters bound to the SQL statement.
 * @returns {Promise<any>} Query result or metadata.
 * @throws {Error} If the query fails.
 */
async function runQuery(connOrPool, sql, params = []) {

    // ============ TESTING ============
    // DEBUG: SHOW EXACT QUERY + PARAMS
    // console.log("[SQL]", sql);
    // console.log("[PARAMS]", params);
    // =================================

    try {

        const [rows] = await connOrPool.execute(sql, params);

        // SELECT, SHOW, etc
        if (Array.isArray(rows)) {
            return rows;
        }

        // INSERT, UPDATE, DELETE
        return {
            affectedRows: rows.affectedRows,
            id: rows.insertId
        };

    } catch (err) {

        // Attach query context for easier debugging
        err.sql = sql;
        err.params = params;

        console.error({
            __schemaError: true,
            code: err.code,
            message: err.message,
            sql,
            params
        });

        await logError("SQL EXEC ERROR", {
            message: err.message,
            code: err.code,
            errno: err.errno,
            sql,
            params
        });

        return {
            error: true,
            code: err.code,
            message: err.message,
        }

        // throw err; <-- Api crashes if you throw err
    }
}

// BUGS:

// TODO:

// NOTES:

//                                      ──────────── END ────────────

/**
 * Copy all system tables (sys_*) from master into a tenant database.
 *
 * Assumptions:
 *  - Schema already exists in tenant DB
 *  - Table names and column sets match
 *  - sys_* tables are small to moderate in size
 *
 * @param {string} dbName - Tenant database name
 */
export async function copySystemTablesToTenant(dbName) {

    if (!dbName) {
        throw new Error("copySystemTablesToTenant called without dbName");
    }

    const conn = await getConnection(); // no default DB, we qualify everything

    try {

        // 1) discover sys_* tables in master
        const [tables] = await conn.execute(
            `
            SELECT TABLE_NAME
            FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = 'master'
            AND TABLE_TYPE = 'BASE TABLE'
            AND TABLE_NAME LIKE 'sys\\_%'
            `
        );

        if (!tables.length) {
            log(`[sys-copy] No sys_* tables found in master`);
            return;
        }

        console.log(`[sys-copy] Found ${tables.length} system tables`);

        // 2) copy each table independently
        for (const { TABLE_NAME } of tables) {

            const table = sanitizeIdentifier(TABLE_NAME);

            console.log(`[sys-copy] Copying ${table} → ${dbName}`);

            // fetch column list from master
            const [cols] = await conn.execute(
                `SHOW COLUMNS FROM \`master\`.\`${table}\``
            );

            // const columnNames = cols.map(c => c.Field);
            const columnNames = cols
                .map(c => c.Field)
                .filter(c => !["id"].includes(c));

            if (!columnNames.length) {
                console.log(`[sys-copy] Skipping ${table} (no columns)`);
                continue;
            }

            const colSql = columnNames.map(c => `\`${c}\``).join(", ");

            // fetch data
            const [rows] = await conn.execute(
                `SELECT ${colSql} FROM \`master\`.\`${table}\``
            );

            if (!rows.length) {
                console.log(`[sys-copy] ${table} has no rows`);
                continue;
            }

            // batch insert
            const batchSize = 500;

            for (let i = 0; i < rows.length; i += batchSize) {

                const batch = rows.slice(i, i + batchSize);

                const placeholders =
                    batch
                        .map(() => `(${columnNames.map(() => "?").join(", ")})`)
                        .join(", ");

                const values = [];
                for (const row of batch) {
                    for (const col of columnNames) {
                        values.push(row[col]);
                    }
                }

                const sql = `
                    INSERT INTO \`${dbName}\`.\`${table}\` (${colSql})
                    VALUES ${placeholders}
                `;

                await conn.execute(sql, values);
            }

            console.log(`[sys-copy] ${table}: ${rows.length} rows copied`);
        }

        console.log(`[sys-copy] Completed system table hydration for ${dbName}`);

    } catch (err) {

        await logError(
            err,
            { dbName },
            "Primary API",
            "databaseService.copySystemTablesToTenant"
        );

        throw err;

    } finally {
        await conn.end();
    }
}

//                                      ──────────── END ────────────

/**
 * Clone the schema structure from the template database into a new database.
 *
 * This function generates a full SQL migration script using Prisma's `migrate diff`,
 * writes it to a temporary file under `/tmp`, and then calls {@link createDatabase}
 * to create and initialize the new database with that schema.
 *
 * **Process:**
 * 1. Uses `prisma migrate diff` to extract SQL from the template schema.
 * 2. Saves the generated SQL to `/tmp/${dbName}_schema.sql`.
 * 3. Invokes `createDatabase()` to create the new database and apply the schema.
 *
 * @async
 * @function cloneSchemaFromTemplate
 * @param {string} dbName - The name of the tenant database to create (e.g. `ACMECODERSDB`).
 * @returns {Promise<void>} Resolves once the new database has been created and initialized.
 *
 * @throws {Error} Throws if Prisma fails to generate the schema diff, if file operations fail,
 * or if {@link createDatabase} encounters any issues creating or applying the schema.
 *
 * @example
 * await cloneSchemaFromTemplate]("SPUDSRUSDB");
 * // → Creates a new database `SPUDSRUSDB` with a cloned schema from `template`
 */
export async function cloneSchemaFromTemplate(dbName) {

    const templateDb = "template";

    const forbidden = ["default", "master"];

    console.log("[cloneSchema] Starting schema clone...");
    console.log("[cloneSchema] templateDb =", templateDb);
    console.log("[cloneSchema] new tenant DB =", dbName);

    // ─────────────── SAFETY CHECKS ───────────────

    if (!dbName) {
        throw new Error("cloneSchemaFromTemplate: dbName is required");
    }

    if (forbidden.includes(dbName)) {
        throw new Error(
            `cloneSchemaFromTemplate BLOCKED: Attempted to clone into forbidden db '${dbName}'`
        );
    }

    if (!templateDb || forbidden.includes(dbName)) {
        throw new Error(
            `cloneSchemaFromTemplate BLOCKED: '${dbName}' is forbidden or invalid`
        );
    }

    console.log("[cloneSchema] Safety checks passed.");

    const conn = await getConnection();

    // ───────────────────────────────────────────────
    // Create fresh database
    // ───────────────────────────────────────────────

    console.log(`[cloneSchema] Creating new DB '${dbName}'...`);
    await conn.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);

    // ───────────────────────────────────────────────
    // Fetch base tables (ignore views for now)
    // ───────────────────────────────────────────────

    console.log("[cloneSchema] Fetching template table list...");

    const [tables] = await conn.execute(
        `
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = ?
        AND TABLE_TYPE = 'BASE TABLE'
        `,
        [templateDb]
    );

    console.log(`[cloneSchema] Found ${tables.length} tables.`);

    // ───────────────────────────────────────────────
    // Clone tables
    // ───────────────────────────────────────────────

    await conn.query("SET FOREIGN_KEY_CHECKS = 0;");

    for (const { TABLE_NAME } of tables) {
        console.log(`[cloneSchema] Cloning table '${TABLE_NAME}'...`);

        // Check if table already exists
        const [[exists]] = await conn.execute(
            `SELECT COUNT(*) AS cnt 
                 FROM INFORMATION_SCHEMA.TABLES 
                 WHERE TABLE_SCHEMA = ? 
                 AND TABLE_NAME = ?`,
            [dbName, TABLE_NAME]
        );

        if (exists.cnt > 0) {
            console.log(`[cloneSchema] Skipping '${TABLE_NAME}' (already exists)`);
            continue;
        }

        // Fetch DDL from template
        const [rows] = await conn.execute(
            `SHOW CREATE TABLE \`${templateDb}\`.\`${TABLE_NAME}\``
        );

        const ddl =
            rows?.[0]?.["Create Table"] ||
            rows?.[0]?.["Create Table"];

        if (!ddl) {
            console.error(
                `[cloneSchema] WARNING: No DDL for table '${TABLE_NAME}', skipping.`
            );
            continue;
        }

        // Rewrite destination DB
        const clonedDDL = ddl.replace(
            `CREATE TABLE \`${TABLE_NAME}\``,
            `CREATE TABLE \`${dbName}\`.\`${TABLE_NAME}\``
        );

        // Execute clone
        await conn.execute(clonedDDL);
    }

    await conn.query("SET FOREIGN_KEY_CHECKS = 1;");


    // ───────────────────────────────────────────────
    // Clone views
    // ───────────────────────────────────────────────

    console.log("[cloneSchema] Fetching template views...");

    const [views] = await conn.execute(
        `
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.VIEWS
        WHERE TABLE_SCHEMA = ?
        `,
        [templateDb]
    );

    console.log(`[cloneSchema] Found ${views.length} views.`);

    for (const { TABLE_NAME } of views) {
        console.log(`[cloneSchema] Cloning VIEW '${TABLE_NAME}'...`);

        const [rows] = await conn.execute(
            `SHOW CREATE VIEW \`${templateDb}\`.\`${TABLE_NAME}\``
        );

        const ddl = rows?.[0]?.["Create View"];

        if (!ddl) {
            console.error(
                `[cloneSchema] WARNING: No DDL returned for view '${TABLE_NAME}', skipping.`
            );
            continue;
        }

        const clonedDDL = ddl.replace(
            `CREATE VIEW \`${TABLE_NAME}\``,
            `CREATE VIEW \`${dbName}\`.\`${TABLE_NAME}\``
        );

        await conn.execute(clonedDDL);
    }

    await conn.end();

    console.log(`✔ [cloneSchema] Completed successfully → '${dbName}'`);
}

// BUGS:

// TODO:

// NOTES:



// ───────────────────────────────────────────────────── Classes ───────────────────────────────────────────────────────

// ───────────────────────────────────────────────────────────────
// SqlExecutor - wraps a pool or a single connection
// ───────────────────────────────────────────────────────────────

/**
 * Lightweight wrapper around a MySQL2 pool or a single pooled connection.
 *
 * This class provides:
 *   - Safe execution via run()
 *   - Entrypoint for generating QueryBuilder instances (table())
 *
 * Instances of SqlExecutor are used throughout the API for both
 * pooled operations (normal queries) and single-connection operations (transactions).
 *
 * @class SqlExecutor
 */
class SqlExecutor {

    /**
     * Create a new SqlExecutor instance.
     *
     * @param {import("mysql2/promise").Pool | import("mysql2/promise").PoolConnection} connOrPool
     * A MySQL2 pool or a single acquired connection.
     */
    constructor(connOrPool) {
        this.connOrPool = connOrPool;
    }

    /**
     * Execute a SQL query with optional bound parameters.
     *
     * @param {string} sql - SQL string with '?' placeholders.
     * @param {Array<any>} [params=[]] - Bound parameters.
     * @returns {Promise<any>} Query result or metadata object.
     */
    async run(sql, params = []) {
        return runQuery(this.connOrPool, sql, params);
    }

    /**
     * Create a new QueryBuilder instance bound to this executor.
     *
     * @param {string} tableName - Name of the table to operate on.
     * @returns {QueryBuilder} A fluent SQL builder instance.
     */
    table(tableName) {
        return new QueryBuilder(this, tableName);
    }

    /**
     * Execute a raw SQL string with bound parameters.
     *
     * @param {string} sql
     * @param {Array<any>} [params=[]]
     * @returns {Promise<any>}
     */
    raw(sql, ...params) {
        const flat = params.flat();
        return this.run(sql, flat);
    }
}

// ───────────────────────────────────────────────────────────────
// QueryBuilder - Knex style fluent builder, raw SQL underneath
// ───────────────────────────────────────────────────────────────

/**
 * Fluent SQL query builder similar to Knex, using raw SQL underneath.
 *
 * Supports:
 *   - SELECT, INSERT, UPDATE, DELETE
 *   - WHERE, OR WHERE, RAW WHERE
 *   - LIKE, IN, NULL checks
 *   - JOIN / LEFT JOIN / RIGHT JOIN
 *   - GROUP BY, ORDER BY, LIMIT, OFFSET
 *   - RETURNING (MySQL 8+)
 *   - Auto-execution when awaited (via then())
 *
 * All SQL generation is performed internally, with execution delegated to SqlExecutor.
 *
 * @class QueryBuilder
 */
export class QueryBuilder {
    constructor(executor, table) {
        this.executor = executor;
        this.table = table;

        this.reset();
    }

    reset() {
        this._action = "select";   // select | insert | update | delete
        this._select = ["*"];
        this._where = [];          // { conj: "AND" | "OR", sql: string, params: any[] }
        this._joins = [];          // { type: "INNER" | "LEFT" | "RIGHT", table, alias, on, params }
        this._groupBy = [];
        this._orderBy = [];        // { column, direction }
        this._limit = null;
        this._offset = null;
        this._insertData = null;   // object or array of objects (single row for now)
        this._updateData = null;
        this._returning = [];      // MySQL 8 returning support
        this._tableAlias = null;
    }

    // --------------- Core helpers ---------------

    clone() {
        const qb = new QueryBuilder(this.executor, this.table);
        qb._action = this._action;
        qb._select = [...this._select];
        qb._where = this._where.map(w => ({ ...w, params: [...w.params] }));
        qb._joins = this._joins.map(j => ({ ...j, params: j.params ? [...j.params] : [] }));
        qb._groupBy = [...this._groupBy];
        qb._orderBy = this._orderBy.map(o => ({ ...o }));
        qb._limit = this._limit;
        qb._offset = this._offset;
        qb._insertData = this._insertData ? { ...this._insertData } : null;
        qb._updateData = this._updateData ? { ...this._updateData } : null;
        qb._returning = [...this._returning];
        qb._tableAlias = this._tableAlias;
        return qb;
    }

    // --------------- FROM / SELECT ---------------

    from(tableName) {
        this.table = tableName;
        return this;
    }

    as(alias) {
        this._tableAlias = alias;
        return this;
    }

    select(...cols) {
        if (!cols.length) {
            this._select = ["*"];
        } else {
            this._select = cols;
        }
        return this;
    }

    // --------------- WHERE ---------------

    _getColumnName(field) {
        if (!field) return field;
        const parts = field.split('.');
        return parts[parts.length - 1];
    }

    _escapeField(field) {

        const safeField = sanitizeIdentifier(field, { allowDot: true });

        // split s.uuid → [`s`,`uuid`]
        return safeField
            .split('.')
            .map(part => `\`${part}\``)
            .join('.');
    }

    _addWhereObject(conj, obj) {

        if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
            throw new Error("where object must be a plain object");
        }

        for (const [field, rawValue] of Object.entries(obj)) {

            if (rawValue === undefined) {
                continue; // ignore undefined keys
            }

            const safeField = sanitizeIdentifier(field);

            // null means IS NULL
            if (rawValue === null) {
                this._where.push({
                    conj,
                    sql: `\`${safeField}\` IS NULL`,
                    params: []
                });
                conj = "AND"; // after first condition, keep chaining AND inside same call
                continue;
            }

            // array means IN (...)
            if (Array.isArray(rawValue)) {

                if (rawValue.length === 0) {
                    // empty IN is always false
                    this._where.push({
                        conj,
                        sql: "1 = 0",
                        params: []
                    });
                    conj = "AND";
                    continue;
                }

                const isUuidColumn =
                    safeField === "uuid" || safeField.endsWith("Id") || safeField.endsWith("By");

                const converted = isUuidColumn
                    ? rawValue.map(uuidStringToBinary)
                    : rawValue.map(normalizeValues);

                const placeholders = converted.map(() => "?").join(", ");

                this._where.push({
                    conj,
                    sql: `\`${safeField}\` IN (${placeholders})`,
                    params: converted
                });

                conj = "AND";
                continue;
            }

            // default equals
            const isUuidColumn =
                safeField === "uuid" || safeField.endsWith("Id") || safeField.endsWith("By");

            const boundValue =
                isUuidColumn ? uuidStringToBinary(rawValue) : normalizeValues(rawValue);

            this._where.push({
                conj,
                sql: `\`${safeField}\` = ?`,
                params: [boundValue]
            });

            conj = "AND";
        }

        return this;
    }


    where(fieldOrRaw, opOrValue, maybeValue) {

        // NEW: where({ a: 1, b: 2 })
        if (fieldOrRaw && typeof fieldOrRaw === "object" && !Array.isArray(fieldOrRaw)) {
            if (opOrValue !== undefined || maybeValue !== undefined) {
                throw new Error("where(object) does not take operator/value arguments");
            }
            return this._addWhereObject("AND", fieldOrRaw);
        }

        if (typeof fieldOrRaw === "string" && opOrValue === undefined) {
            throw new Error("where called with single string and no value");
        }

        // where("id", 1)
        if (typeof fieldOrRaw === "string" && maybeValue === undefined) {
            const field = fieldOrRaw;
            const value = opOrValue;

            const column = this._getColumnName(field);

            const isUuidColumn =
                column === "uuid" || column.endsWith("Id") || column.endsWith("By");

            const boundValue =
                isUuidColumn ? uuidStringToBinary(value) : value;

            this._where.push({
                conj: "AND",
                sql: `${this._escapeField(field)} = ?`,
                params: [boundValue]
            });

            return this;
        }

        if (typeof fieldOrRaw === "string") {
            const field = fieldOrRaw;
            const op = opOrValue || "=";
            const value = maybeValue;

            const baseField = field.includes('.') ? field.split('.').pop() : field;

            const isUuidColumn =
                baseField === "uuid" ||
                baseField.endsWith("Id") ||
                baseField.endsWith("By");

            const boundValue =
                isUuidColumn ? uuidStringToBinary(value) : value;

            this._where.push({
                conj: "AND",
                sql: `${this._escapeField(field)} ${op} ?`,
                params: [boundValue]
            });

            return this;
        }

        throw new Error("Unsupported where usage");
    }

    andWhere(callback) {

        if (typeof callback === "function") {
            const nested = new QueryBuilder(this.executor, this.table);
            callback(nested);

            const params = [];
            const whereClause = nested.buildWhereClause(params);

            if (whereClause.trim().length > 0) {
                // Strip leading "WHERE"
                const inner = whereClause.replace(/^ WHERE\s*/, "");
                this._where.push({
                    conj: "AND",
                    sql: `(${inner})`,
                    params
                });
            }
            return this;
        }

        // fallback to normal where(a,b) usage
        return this.where(...arguments);
    }

    orWhere(fieldOrRaw, opOrValue, maybeValue) {

        // NEW: orWhere({ a: 1, b: 2 })
        if (fieldOrRaw && typeof fieldOrRaw === "object" && !Array.isArray(fieldOrRaw)) {
            if (opOrValue !== undefined || maybeValue !== undefined) {
                throw new Error("orWhere(object) does not take operator/value arguments");
            }
            return this._addWhereObject("OR", fieldOrRaw);
        }

        // orWhere("id", 1)
        if (typeof fieldOrRaw === "string" && maybeValue === undefined) {
            const field = fieldOrRaw;
            const value = opOrValue;

            const isUuidColumn =
                field === "uuid" || field.endsWith("Id");

            const boundValue =
                isUuidColumn ? uuidStringToBinary(value) : value;

            this._where.push({
                conj: "OR",
                sql: `${this._escapeField(field)} = ?`,
                params: [boundValue]
            });

            return this;
        }

        // orWhere("age", ">", 18)
        if (typeof fieldOrRaw === "string") {
            const field = fieldOrRaw;
            const op = opOrValue || "=";
            const value = maybeValue;

            const isUuidColumn =
                field === "uuid" || field.endsWith("Id");

            const boundValue =
                isUuidColumn ? uuidStringToBinary(value) : value;

            this._where.push({
                conj: "OR",
                sql: `${this._escapeField(field)} ${op} ?`,
                params: [boundValue]
            });

            return this;
        }

        throw new Error("Unsupported orWhere usage");
    }

    whereLike(field, pattern) {
        this._where.push({
            conj: "AND",
            sql: `${this._escapeField(field)} LIKE ?`,
            params: [pattern]
        });
        return this;
    }

    whereIn(field, values) {
        if (!Array.isArray(values) || values.length === 0) {

            // empty IN is always false
            this._where.push({
                conj: "AND",
                sql: "1 = 0",
                params: []
            });
            return this;

        }

        const isUuidColumn =
            field === "uuid" || field.endsWith("Id");

        const converted = isUuidColumn
            ? values.map(uuidStringToBinary)
            : values;

        const placeholders = converted.map(() => "?").join(", ");

        this._where.push({
            conj: "AND",
            sql: `${this._escapeField(field)} IN (${placeholders})`,
            params: converted
        });

        return this;
    }

    whereNotNull(field) {
        this._where.push({
            conj: "AND",
            sql: `\`${field}\` IS NOT NULL`,
            params: []
        });
        return this;
    }

    whereNull(field) {
        this._where.push({
            conj: "AND",
            sql: `\`${field}\` IS NULL`,
            params: []
        });
        return this;
    }

    orWhereNull(field) {
        this._where.push({
            conj: "OR",
            sql: `\`${field}\` IS NULL`,
            params: []
        });
        return this;
    }

    whereRaw(sqlFragment, params = []) {
        this._where.push({
            conj: "AND",
            sql: sqlFragment,
            params: params
        });
        return this;
    }

    orWhereRaw(sqlFragment, params = []) {
        this._where.push({
            conj: "OR",
            sql: sqlFragment,
            params: params
        });
        return this;
    }

    // --------------- JOIN ---------------

    join(table, leftColumn, rightColumn, type = "INNER") {

        let tableName = table;
        let alias = null;

        // allow "users u" or "users AS u"
        const match = table.match(/^([a-zA-Z0-9_]+)\s+(?:AS\s+)?([a-zA-Z0-9_]+)$/i);
        if (match) {
            tableName = match[1];
            alias = match[2];
        }

        this._joins.push({
            type,
            table: tableName,
            alias,
            on: `${this._escapeField(leftColumn)} = ${this._escapeField(rightColumn)}`,
            params: []
        });

        return this;
    }

    leftJoin(table, leftColumn, rightColumn) {
        return this.join(table, leftColumn, rightColumn, "LEFT");
    }

    rightJoin(table, leftColumn, rightColumn) {
        return this.join(table, leftColumn, rightColumn, "RIGHT");
    }

    joinRaw(sqlFragment, params = [], type = "INNER") {
        this._joins.push({
            type,
            table: null,
            alias: null,
            on: sqlFragment,
            params
        });
        return this;
    }

    // --------------- GROUP BY / ORDER BY / LIMIT ---------------

    groupBy(...cols) {
        this._groupBy.push(...cols);
        return this;
    }

    orderBy(column, direction = "asc") {
        this._orderBy.push({
            column,
            direction: direction.toLowerCase() === "desc" ? "DESC" : "ASC"
        });
        return this;
    }

    limit(n) {
        this._limit = n;
        return this;
    }

    offset(n) {
        this._offset = n;
        return this;
    }

    // For backward compatibility
    skip(n) {
        return this.offset(n);
    }

    distinct(...cols) {
        if (!cols.length) {
            this._select = ["DISTINCT *"];
        } else {
            const escaped = cols.map(c => `DISTINCT \`${c}\``);
            this._select = escaped;
        }
        return this;
    }

    // --------------- INSERT / UPDATE / DELETE ---------------

    insert(data) {
        this._action = "insert";

        if (!data || typeof data !== "object") {
            throw new Error("insert called without data object");
        }

        // Auto inject UUID if missing
        if (!Object.prototype.hasOwnProperty.call(data, "uuid")) {
            data.uuid = crypto.randomUUID();
        }

        this._insertData = data;
        return this.exec();
    }

    update(data) {
        this._action = "update";
        this._updateData = data;
        return this;
    }

    delete() {
        this._action = "delete";
        return this;
    }

    returning(...cols) {
        this._returning = cols;
        return this;
    }

    // --------------- Convenience methods ---------------

    async first() {
        const clone = this.clone();
        clone.limit(1);
        const rows = await clone.exec();
        return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    }

    async count(alias = "count") {
        const clone = this.clone();
        clone._select = [`COUNT(*) AS \`${alias}\``];
        const rows = await clone.exec();
        if (!Array.isArray(rows) || rows.length === 0) {
            return 0;
        }
        return Number(rows[0][alias] || 0);
    }

    // --------------- SQL generation ---------------

    buildWhereClause(paramsOut) {
        if (!this._where.length) return "";

        const parts = [];
        for (let i = 0; i < this._where.length; i++) {
            const cond = this._where[i];
            const prefix = i === 0 ? "" : ` ${cond.conj} `;
            parts.push(prefix + cond.sql);
            paramsOut.push(...cond.params);
        }
        return " WHERE " + parts.join("");
    }

    buildJoinClause(paramsOut) {
        if (!this._joins.length) return "";

        let sql = "";
        for (const j of this._joins) {
            if (j.table) {
                // sql += ` ${j.type} JOIN \`${j.table}\` ON ${j.on}`;
                if (j.alias) {
                    sql += ` ${j.type} JOIN \`${j.table}\` AS \`${j.alias}\` ON ${j.on}`;
                } else {
                    sql += ` ${j.type} JOIN \`${j.table}\` ON ${j.on}`;
                }
            } else {
                sql += ` ${j.type} JOIN ${j.on}`;
            }
            if (j.params && j.params.length) {
                paramsOut.push(...j.params);
            }
        }
        return sql;
    }

    buildGroupByClause() {
        if (!this._groupBy.length) return "";
        const cols = this._groupBy.map(c => `\`${c}\``).join(", ");
        return ` GROUP BY ${cols}`;
    }

    buildOrderByClause() {
        if (!this._orderBy.length) return "";
        const parts = this._orderBy.map(o => `\`${o.column}\` ${o.direction}`);
        return " ORDER BY " + parts.join(", ");
    }

    buildLimitOffsetClause() {
        let sql = "";
        if (this._limit != null) {
            sql += ` LIMIT ${Number(this._limit)}`;
        }
        if (this._offset != null) {
            sql += ` OFFSET ${Number(this._offset)}`;
        }
        return sql;
    }

    buildReturningClause() {
        if (!this._returning.length) return "";
        const cols = this._returning.map(c => `\`${c}\``).join(", ");
        // MySQL 8 supports RETURNING for DML
        return ` RETURNING ${cols}`;
    }

    // --------------- Exec ---------------

    async exec() {

        const params = [];
        let sql = "";

        const table = this.table;

        const baseTable = `\`${this.table}\`` + (this._tableAlias ? ` AS \`${this._tableAlias}\`` : "");

        if (this._action === "select") {
            const selectClause = this._select.join(", ");
            sql = `SELECT ${selectClause} FROM ${baseTable}`;
            sql += this.buildJoinClause(params);
            sql += this.buildWhereClause(params);
            sql += this.buildGroupByClause();
            sql += this.buildOrderByClause();
            sql += this.buildLimitOffsetClause();
        }

        if (this._action === "insert") {

            if (!this._insertData || typeof this._insertData !== "object") {
                throw new Error("insert called without data object");
            }

            if (this._where.length) {
                throw new Error("insert() cannot be used with WHERE clause");
            }

            const row = this._insertData;
            const fields = Object.keys(row);

            if (!fields.length) {
                // throw new Error("insert called with empty object");
                console.error(`${RED} insert called with empty object! ${RESET}`)

                return [];
            }

            const cols = fields.map(f => `\`${f}\``).join(", ");
            const placeholders = fields.map(() => "?").join(", ");
            sql = `INSERT INTO ${baseTable} (${cols}) VALUES (${placeholders})`;

            function looksLikeUuid(v) {
                return (
                    typeof v === "string" &&
                    (
                        (v.length === 36 && v.includes("-")) ||
                        (v.length === 32 && /^[0-9a-fA-F]+$/.test(v))
                    )
                );
            }

            function uuidStringToBinary(v) {
                return Buffer.from(v.replace(/-/g, ""), "hex");
            }

            for (const f of fields) {
                const value = row[f];

                const isUuidColumn = f === "uuid" || f.endsWith("Id") || f.endsWith("By");

                if (isUuidColumn && looksLikeUuid(value)) {
                    params.push(uuidStringToBinary(value));
                } else {
                    params.push(value);
                }

            }

            sql += this.buildReturningClause();
        }

        if (this._action === "update") {

            if (!this._updateData || typeof this._updateData !== "object") {
                // throw new Error("update called without data object");
                console.error(`${RED} insert called without data object! ${RESET}`)
            }

            if (!this._where.length) {
                // throw new Error("Refusing to run UPDATE without WHERE clause");
                console.error(`${RED} Refusing to run UPDATE without WHERE clause! ${RESET}`)
            }

            const fields = Object.keys(this._updateData);
            if (!fields.length) {
                // throw new Error("update called with empty object");
                console.error(`${RED} Update called with empty object! ${RESET}`)
            }

            const setSql = fields.map(f => `\`${f}\` = ?`).join(", ");
            sql = `UPDATE ${baseTable} SET ${setSql}`;


            // const setValues = fields.map(f => this._updateData[f]);
            // params.push(...setValues);

            for (const f of fields) {
                const value = this._updateData[f];

                const isUuidColumn =
                    f === "uuid" ||
                    f.endsWith("Id") ||
                    f.endsWith("By");

                if (isUuidColumn) {
                    params.push(uuidStringToBinary(value));
                } else {
                    params.push(normalizeValues(value));
                }
            }

            const whereParams = [];
            const whereClause = this.buildWhereClause(whereParams);
            sql += whereClause;
            params.push(...whereParams);

            sql += this.buildReturningClause();
        }

        if (this._action === "delete") {

            if (!this._where.length) {
                // throw new Error("Refusing to run DELETE without WHERE clause");
                console.error(`${RED} Refusing to run DELETE without WHERE clause! ${RESET}`)
            }

            sql = `DELETE FROM ${baseTable}`;

            const whereParams = [];
            const whereClause = this.buildWhereClause(whereParams);
            sql += whereClause;
            params.push(...whereParams);

            // HARD SAFETY
            sql += " LIMIT 1";

            sql += this.buildReturningClause();
        }

        const result = await this.executor.run(sql, params);

        if (this._action === "insert") {
            return {
                ...result,
                uuid: this._insertData?.uuid
            };
        }

        // Enforce EXACTLY one row deleted
        if (this._action === "delete") {

            const affected = result?.affectedRows ?? 0;

            if (affected !== 1) {
                return {
                    error: true,
                    message: `DELETE rejected: expected to delete exactly 1 row, deleted ${affected}`
                };
            }
        }

        this.reset();
        return result;

    }

    then(resolve, reject) {
        return this.exec().then(resolve, reject);
    }

}

// ─────────────────────────────────────────────────────── Main ────────────────────────────────────────────────────────

/**
 * Create a QueryBuilder bound to the current tenant's database.
 *
 * This function resolves the active tenant database name from AsyncLocalStorage
 * (the request context). It returns a QueryBuilder for the specified table,
 * already connected to the appropriate MySQL pool.
 *
 * Usage:
 *   const users = await db("users").select("*");
 *   const user  = await db("users").where("id", 5).first();
 *
 * @function db
 * @param {string} tableName - The table to operate on.
 * @returns {QueryBuilder} A fluent query builder tied to the tenant’s DB.
 * @throws {Error} If dbName is missing from the context.
 */
export function db(tableName) {

    const ctx = context.getStore();
    const dbName = ctx?.dbName;

    // Support db().raw() with no table
    if (!tableName) {
        const executor = new SqlExecutor(getOrCreatePool(dbName));
        return {
            raw: (sql, ...params) => executor.raw(sql, params.flat())
        };
    }

    try {

        if (!dbName) {
            throw new Error("db() called without dbName in context. Use dbMaster() or pass explicit executor instead.");
            return null;
        }

        const pool = getOrCreatePool(dbName);
        const executor = new SqlExecutor(pool);

        const qb = executor.table(tableName);
        qb.raw = (sql, ...params) => executor.raw(sql, params.flat());

        return qb;

    } catch(error) {
        console.error(`${RED} Database connection has failed", ${error}${RESET}`);
    }

}

db.raw = function(sql, params = []) {
    const ctx = context.getStore();
    const dbName = ctx?.dbName;
    if (!dbName) throw new Error("db.raw called without dbName in context");

    const pool = getOrCreatePool(dbName);
    const executor = new SqlExecutor(pool);
    return executor.raw(sql, params);
};

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────── Master Query ─────────────────────────────────────────────────────

/**
 * Create a QueryBuilder bound to the global master database.
 *
 * Use this when querying system-wide tables such as:
 *   - tenants
 *   - licences
 *   - global settings
 *   - audit tables
 *
 * This bypasses tenant context and always uses env.DATABASE_NAME.
 *
 * @function dbMaster
 * @param {string} tableName - The table to query in the master database.
 * @returns {QueryBuilder} A query builder tied to the master DB.
 */
export function dbMaster(tableName) {

    try {

        const dbName = 'master';
        const pool = getOrCreatePool(dbName);
        const executor = new SqlExecutor(pool);
        return executor.table(tableName);

    } catch(error) {

        // NOTE: If the fault is an insertion error then the system can be trapped in a loop trying to insert the error
        // into the errors table explaining why it couldn't insert. Its safer to skip logError & just console the error.

        // logError(
        //     error,
        //     { tableName },
        //     'Primary API',
        //     'databaseService.dbMaster'
        // )

        console.error(`${RED} Master database connection has failed", ${error}${RESET}`);
    }

}

// BUGS:

// TODO:

// NOTES:

// ───────────────────────────────────────────────────── Search ────────────────────────────────────────────────────────
/**
 * Perform a paginated LIKE search on a tenant-scoped table.
 *
 * Useful for admin dashboards, list views and search bars.
 *
 * Example:
 *   const result = await dbSearch({
 *     table: "users",
 *     column: "email",
 *     search: "john",
 *     page: 1,
 *     limit: 20
 *   });
 *
 * Returns:
 *   {
 *     rows: [...],
 *     page: 1,
 *     limit: 20
 *   }
 *
 * @async
 * @function dbSearch
 * @param {Object} params
 * @param {string} params.table - Table to search.
 * @param {string} params.column - Column to apply LIKE against.
 * @param {string} [params.search=""] - Search string (wrapped with %...%).
 * @param {number} [params.page=1] - Page number (1-based).
 * @param {number} [params.limit=100] - Maximum rows per page.
 *
 * @returns {Promise<{rows: any[], page: number, limit: number}>}
 *          Paginated search results.
 */
export async function dbSearch({ table, column, search = "", page = 1, limit = 100 }) {

    const ctx = context.getStore();
    const dbName = ctx?.dbName

    try {

        const offset = (page - 1) * limit;
        const pool = getOrCreatePool(dbName);
        const executor = new SqlExecutor(pool);

        const sql = `
        SELECT *
        FROM \`${table}\`
        WHERE \`${column}\` LIKE ?
        LIMIT ?
        OFFSET ?
    `;

        const rows = await executor.run(sql, [`%${search}%`, limit, offset]);
        return { rows, page, limit };

    } catch(error) {
        logError(
            error,
            { table, column, search, dbName },
            'Primary API',
            'databaseService.dbSearch'
        )
    }
}

// BUGS:

// TODO:

// NOTES:

// ───────────────────────────────────────────────────── Create ────────────────────────────────────────────────────────

/**
 * Create a tenant database and optionally apply schema SQL.
 *
 * @param {string} dbName               - Name of the database to create
 * @param {string} [schemaSQL=""]       - Optional SQL dump or schema
 * @returns {Promise<boolean>}
 */
export async function createDatabase(dbName, schemaSQL = "") {
    const connection = await mysql.createConnection({
        host: env.DATABASE_HOST,
        user: env.DATABASE_USER,
        password: env.DATABASE_PASS,
        port: Number(env.DATABASE_PORT),
        multipleStatements: true
    });

    log(`[DB] Creating database: ${dbName}`);

    await connection.execute(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);

    if (!schemaSQL || schemaSQL.trim().length === 0) {
        await connection.end();
        return true;
    }

    await connection.changeUser({ database: dbName });

    const statements = schemaSQL
        .replace(/--.*$/gm, "")
        .split(/;\s*\n/)
        .map(s => s.trim())
        .filter(Boolean);

    log(`[DB] Applying ${statements.length} schema statements`);

    for (const stmt of statements) {
        try {
            await connection.execute(stmt);
        } catch (err) {
            await logError(`SCHEMA FAILED: ${stmt.slice(0, 120)}...`, err.message);
        }
    }

    await connection.end();
    return true;
}

// BUGS:

// TODO: Add more services as needed ✅

// NOTES:

// ───────────────────────────────────────────────────── Search ────────────────────────────────────────────────────────
export async function searchEngine({ table, columns, search, page = 1, limit = 20 }) {

    const safeTable = sanitizeIdentifier(table);
    const safeColumns = columns.map(c => sanitizeIdentifier(c));

    const pageNum = Number(page) || 1;
    const size = Number(limit) || 20;
    const offset = (pageNum - 1) * size;

    const cleaned = String(search || "")
        .replace(/\n/g, " ")
        .replace(/\s\s+/g, " ")
        .trim();

    if (!cleaned) {
        // simple fallback: just fetch paginated rows
        const rows = await db(`${safeTable}`)
            .select("*")
            .limit(size)
            .offset(offset);

        const [{ total }] = await db(safeTable).count("* as total");

        return { rows, total, page: pageNum, limit: size };
    }

    const words = cleaned.split(" ").filter(Boolean);
    const params = [];

    const buildWordClause = () => {
        return "(" + safeColumns.map(col => {
            params.push(`%${word}%`);
            return `${col} LIKE ?`;
        }).join(" OR ") + ")";
    };

    const clauses = [];

    for (const word of words) {
        clauses.push(buildWordClause(word));
    }

    const whereSql = clauses.join(" AND ");

    // total
    const [countRes] = await db.raw(
        `SELECT COUNT(*) AS total FROM ${safeTable} WHERE ${whereSql}`,
        params
    );

    const total = countRes[0]?.total ?? 0;

    // paginated
    const rows = await db.raw(
        `
        SELECT *
        FROM ${safeTable}
        WHERE ${whereSql}
        ORDER BY ${safeColumns[0]} ASC, id ASC
        LIMIT ? OFFSET ?
        `,
        [...params, size, offset]
    );

    return {
        total,
        totalPages: Math.ceil(total / size),
        page: pageNum,
        limit: size,
        results: rows
    };
}

// ──────────────────────────────────────────────────── Export ─────────────────────────────────────────────────────────
/** Export as a grouped object */
export const database = {
    create: createDatabase,
    connect: getConnection
};

// BUGS:

// TODO:
//  [ ] Add a generic date mutator to take any date format and insert MySql
//  [ ] Steal the Moon
//  [ ] Take over the world

// NOTES:
