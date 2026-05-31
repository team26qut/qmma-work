/** @file storageService.js
 * S3 wrapper for bucket-based operations
 */

import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
    ListObjectsV2Command,
    CreateBucketCommand,
    DeleteBucketCommand, PutBucketPolicyCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {db} from "./databaseService.js";
import {log} from "./coreServices.js";

/**
 * @typedef {Object} UploadResult
 * @property {string} ETag - Unique identifier for the uploaded object
 */

/**
 * @typedef {Object} ListResult
 * @property {import("@aws-sdk/client-s3").Object[]} [Contents] - File objects
 * @property {import("@aws-sdk/client-s3").CommonPrefix[]} [CommonPrefixes] - "Folders"
 */

// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────

async function resolveDuplicateName(bucket, key) {

    const lastSlash = key.lastIndexOf("/");
    const dir = key.substring(0, lastSlash + 1);
    const filename = key.substring(lastSlash + 1);

    const dot = filename.lastIndexOf(".");
    const base = dot >= 0 ? filename.substring(0, dot) : filename;
    const ext  = dot >= 0 ? filename.substring(dot) : "";

    // get all objects in that directory
    const res = await s3Client.send(new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: dir
    }));

    const existing = new Set(
        (res.Contents || []).map(o => o.Key.substring(dir.length))
    );

    // original name free?
    if (!existing.has(filename)) {
        return key;
    }

    // find next available (n)
    let n = 1;
    let newName;

    do {
        newName = `${base} (${n})${ext}`;
        n++;
    } while (existing.has(newName));

    return dir + newName;
}

//                                            ──────────── END ────────────

/** Create a single S3 client instance */
export const s3Client = new S3Client({
    region: process.env.S3_REGION,
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY,
        secretAccessKey: process.env.S3_SECRET_KEY,
    },
});

//                                            ──────────── END ────────────

export async function getPrefixSize(bucket, prefix) {

    let total = 0;
    let token = undefined;

    do {
        const cmd = new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: token
        });

        const res = await s3Client.send(cmd);

        const objects = res.Contents || [];

        for (const obj of objects) {
            total += obj.Size || 0;
        }

        token = res.IsTruncated ? res.NextContinuationToken : undefined;

    } while (token);

    return total;
}

//                                            ──────────── END ────────────

/**
 * Build a deterministic filesystem directory identifier for a user.
 *
 * The directory is derived from the associated student + user identity
 * and is designed to produce stable human-recognisable storage paths
 * without exposing UUIDs.
 *
 * Format:
 *   FFFLLLDDMMYYYY
 *
 * Where:
 *   FFF = first 3 characters of firstName (A-Z only, padded with X)
 *   LLL = first 3 characters of lastName (A-Z only, padded with X)
 *   DDMMYYYY = date of birth
 *
 * Example:
 *   firstName: "V"
 *   lastName:  "Developer"
 *   dob:       1990-04-02
 *
 *   → VXXDEV02041990
 *
 * Important:
 *   mysql2 returns MySQL DATE/DATETIME values as JavaScript Date objects.
 *   These must be formatted using Date methods and never string-split.
 *
 * @author V
 *
 * @param {string} userId UUID of the student record
 * @returns {Promise<string>} Stable directory identifier safe for S3 keys
 */
export async function userDir(userId) {

    /**
     * Convert a date value into DDMMYYYY format.
     *
     * @param {Date|string|null} date
     * @returns {string}
     */
    function formatDOB(date) {

        if (!date) return '00000000';

        const d = date instanceof Date ? date : new Date(date);
        if (isNaN(d)) return '00000000';

        const day   = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year  = d.getFullYear();

        return `${day}${month}${year}`;
    }

    /**
     * Produce 3-character uppercase name fragment
     */
    function pad3(value) {
        if (!value) return 'XXX';

        return value
            .replace(/[^a-z]/gi, '')
            .substring(0, 3)
            .toUpperCase()
            .padEnd(3, 'X');
    }

    const user = await db('users')
        .select('firstName', 'lastName', 'dob')
        .where('uuid', userId)
        .first()

    if (!user) return 'UNKNOWN00000000';

    // log({user})

    const first = pad3(user?.firstName);
    const last  = pad3(user?.lastName);
    const dob   = formatDOB(user?.dob);

    return `${first}${last}${dob}`;
}


// ─────────────────────────────────────────────────────── Main ────────────────────────────────────────────────────────

/**
 * BucketWrapper: chainable API for bucket operations
 */
export class BucketWrapper {

    /**
     * @param {string} bucket - Bucket name
     */
    constructor(bucket) {
        /** @type {string} */
        this.bucket = bucket;
    }

    //                                            ──────────── END ────────────

    /**
     * Create this bucket
     *
     * @returns {Promise<void>}
     */
    async create() {
        const cmd = new CreateBucketCommand({
            Bucket: this.bucket
        });

        return await s3Client.send(cmd);
    }

    //                                            ──────────── END ────────────

    /**
     * Delete this bucket (must be empty)
     *
     * @returns {Promise<void>}
     */
    async deleteBucket() {
        const cmd = new DeleteBucketCommand({
            Bucket: this.bucket
        });

        return await s3Client.send(cmd);
    }

    //                                            ──────────── END ────────────

    /**
     * Upload a file into the bucket.
     *
     * This method is the primary storage entry point and automatically:
     *   - Sanitizes filenames
     *   - Prevents overwrites using "(n)" suffixing
     *   - Supports express-fileupload objects
     *   - Supports raw buffers
     *   - Supports [file, overrideName]
     *   - Optionally scopes uploads under a user namespace
     *
     * Final object identity:
     *   The S3 object key becomes the permanent identifier of the file.
     *
     * If userId is provided the final key structure becomes:
     *
     *   users/{derivedUserDir}/{userId}/{path}/{filename}
     *
     * Examples:
     *   await s3(bucket).upload("branding", file)
     *   await s3(bucket).upload("certificates", file, userId)
     *   await s3(bucket).upload("reports/report.pdf", Buffer)
     *
     * @param {string} path
     *        Directory path relative to bucket root.
     *        Must NOT begin with "/".
     *
     * @param {Buffer|object|Array} payload
     *        Either:
     *          - express-fileupload file object
     *          - [file, overrideName]
     *          - raw Buffer
     *
     * @param {string|null} [userId=null]
     *        Optional owner. Enables per-user namespace.
     *
     * @param {string|null} [contentType=null]
     *        MIME type override for raw buffers.
     *
     * @returns {Promise<{ key: string, etag?: string }>}
     *        Returns the final object key used to store the file.
     */
    async upload(path, payload, userId = null, contentType = null) {

        let key;
        let body;
        let type = contentType || "application/octet-stream";

        // normalize directory
        let cleanPath = path.replace(/^\/+|\/+$/g, "");

        // apply user namespace if provided
        if (userId) {
            const dir = await userDir(userId);
            cleanPath = `users/${dir}/${userId}/${cleanPath}`;
        }

        // -------------------------------
        // Case 1: Express file object
        // -------------------------------
        if (payload?.data && payload?.name) {

            const file = payload;

            // sanitize filename
            const safeName = file.name.replace(/[^\w.\-]/g, "_");

            key = `${cleanPath}/${safeName}`;

            //CRITICAL: always force Buffer
            body = Buffer.isBuffer(file.data)
                ? file.data
                : Buffer.from(file.data);

            type = file.mimetype || type;
        }

            // -------------------------------
            // Case 2: [file, overrideName]
        // -------------------------------
        else if (Array.isArray(payload)) {

            const [file, overrideName] = payload;

            if (!file?.data) {
                throw new Error("Invalid file payload");
            }

            const safeName = (overrideName || file.name)
                .replace(/[^\w.\-]/g, "_");

            key = `${cleanPath}/${safeName}`;

            body = Buffer.isBuffer(file.data)
                ? file.data
                : Buffer.from(file.data);

            type = file.mimetype || type;
        }

            // -------------------------------
            // Case 3: Raw buffer
        // -------------------------------
        else {

            if (!cleanPath.includes(".")) {
                throw new Error("Raw upload requires filename in path");
            }

            key = cleanPath;

            body = Buffer.isBuffer(payload)
                ? payload
                : Buffer.from(payload);
        }

        // Prevent overwriting
        key = await resolveDuplicateName(this.bucket, key);

        const cmd = new PutObjectCommand({
            Bucket: this.bucket,
            Key: key,
            Body: body,
            ContentType: type
        });

        // return s3Client.send(cmd);

        const result = await s3Client.send(cmd);
        return { key, etag: result?.ETag };

    }

    //                                            ──────────── END ────────────

    /**
     * Upload raw data or a file object into a directory
     *
     * @param {string} path - Full key or directory path
     * @param {any} payload - Buffer OR [fieldName, fileObject]
     * @param {string} [contentType]
     */
    async uploadPost(path, payload, contentType) {

        let key;
        let body;
        let type = contentType || "application/octet-stream";

        // Case 1: express-fileupload style entry
        if (Array.isArray(payload)) {
            const [field, file] = payload;

            if (!file?.data) {
                throw new Error("Invalid file payload");
            }

            const ext = file.name?.includes(".")
                ? file.name.split(".").pop()
                : "";

            const cleanPath = path.replace(/^\/+|\/+$/g, "");

            key = ext
                ? `${cleanPath}/${field}.${ext}`
                : `${cleanPath}/${field}`;

            body = file.data;
            type = file.mimetype || type;

            // Case 2: raw upload (existing behavior)
        } else {
            key = path.replace(/^\/+/, "");
            body = payload;
        }

        const cmd = new PutObjectCommand({
            Bucket: this.bucket,
            Key: key,
            Body: body,
            ContentType: type
        });

        return s3Client.send(cmd);
    }

    //                                            ──────────── END ────────────

    /**
     * Read a file (stream)
     * @param {string} key - Object key
     * @returns {Promise<NodeJS.ReadableStream>}
     */

    async read(key) {
        const cmd = new GetObjectCommand({
            Bucket: this.bucket,
            Key: key,
        });

        const res = await s3Client.send(cmd);

        return {
            stream: res.Body,
            contentType: res.ContentType,
            contentLength: res.ContentLength
        };
    }

    //                                            ──────────── END ────────────

    async getSignedUrl(key, expiresIn = 300) {
        const cmd = new GetObjectCommand({
            Bucket: this.bucket,
            Key: key,
        });

        return await getSignedUrl(s3Client, cmd, {
            expiresIn,
        });
    }

    //                                            ──────────── END ────────────


    /**
     * List files and folders under a prefix.
     *
     * This provides a virtual filesystem view over S3 object storage.
     * Folders are inferred from key prefixes and are not real objects.
     *
     * The returned "name" values are relative to the provided prefix
     * and are safe to display to users.
     *
     * The combination of:
     *   prefix + file.name
     * forms the object's permanent storage identifier.
     *
     * @param {string} [prefix=""]
     *        Directory to list. Empty string lists bucket root.
     *
     * @param {object} [opts]
     * @param {boolean} [opts.recursive=false]
     *        If true returns all nested files instead of folder view.
     *
     * @param {boolean} [opts.includeFolderSize=false]
     *        If true calculates aggregate size of each folder.
     *
     * @returns {Promise<{
     *   path: string,
     *   folders: Array<{ name: string, size?: number }>,
     *   files: Array<{ name: string, size: number, lastModified: Date }>
     * }>}
     */
    async list(prefix = "", opts = {}) {

        const {
            recursive = false,
            includeFolderSize = false
        } = opts;

        // normalize prefix
        const cleanPrefix = prefix
            ? `${prefix.replace(/^\/+|\/+$/g, "")}/`
            : "";

        const cmd = new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: cleanPrefix,
            ...(recursive ? {} : { Delimiter: "/" })
        });

        const result = await s3Client.send(cmd);

        // ---- FOLDERS ----
        const folders = await Promise.all(
            (result.CommonPrefixes || []).map(async p => {

                const name = p.Prefix
                    .replace(cleanPrefix, "")
                    .replace(/\/$/, "");

                if (!includeFolderSize) {
                    return { name };
                }

                const size = await getPrefixSize(this.bucket, p.Prefix);

                return { name, size };
            })
        );

        // ---- FILES ----
        const files = (result.Contents || [])
            .filter(o => !!o.Key && o.Key !== cleanPrefix)
            .map(o => ({
                name: o.Key.replace(cleanPrefix, ""),
                size: o.Size,
                lastModified: o.LastModified
            }));

        return {
            path: cleanPrefix,
            folders,
            files
        };
    }

    //                                            ──────────── END ────────────

    /**
     * Delete an object
     * @param {string} key - Object key
     * @returns {Promise<void>}
     */
    async delete(key) {
        const cmd = new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: key,
        });
        return s3Client.send(cmd);
    }


}

// BUGS:

// TODO:

// NOTES:

// ──────────────────────────────────────────────────── Create ─────────────────────────────────────────────────────────


/**
 * Create a bucket if it doesn't exist
 * @param {string} bucketName
 * @returns {Promise<void>}
 */
export async function createBucket(bucketName) {
    if (!bucketName) throw new Error("Bucket name required");

    const cmd = new CreateBucketCommand({
        Bucket: bucketName,
    });

    await s3Client.send(cmd);
}

// BUGS:

// TODO: Send error message to FE regarding bucket creation

// NOTES:

// ────────────────────────────────────────────────────── Delete ───────────────────────────────────────────────────────

/**
 * Delete an entire bucket (must be empty first)
 * @param {string} bucketName
 * @returns {Promise<void>}
 */
export async function deleteBucket(bucketName) {
    if (!bucketName) throw new Error("Bucket name required");

    const cmd = new DeleteBucketCommand({
        Bucket: bucketName,
    });
    await s3Client.send(cmd);
}

// BUGS:

// TODO:

// NOTES:

// ────────────────────────────────────────────────────── Export ───────────────────────────────────────────────────────

/**
 * Factory function returning a bucket wrapper.
 * Provides IntelliSense for `.upload()`, `.read()`, `.list()`, `.delete()`.
 *
 * @param {string} bucket - Bucket name
 * @returns {BucketWrapper}
 *
 * @example
 * const files = await s3("tpfileserver").list();
 * await s3("tpfileserver").upload("foo.txt", Buffer.from("hi"));
 */
export function s3(bucket) {
    if (!bucket) throw new Error("Bucket name required");
    return new BucketWrapper(bucket);
}
