import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = __dirname;
const IGNORE = new Set([
    'index.js',
    'coreServices.js',
    'databaseService.js',
    'storageService.js',
    'templateService.js',
    'userService.js'

]);

const ORIGIN = Symbol('origin');

// ───── Util: Ensure service keys are unique ─────
function assertUnique(target, key, fullPath, originFile) {
    if (Object.prototype.hasOwnProperty.call(target, key)) {
        const where = target[key]?.__origin || 'unknown';
        const err = new Error(
            `Duplicate export "${key}" from ${originFile}.js collides with ${where}. ` +
            `Either rename the function, or access via services.$files.${originFile}.${key}`
        );
        err.code = 'SERVICE_EXPORT_COLLISION';
        throw err;
    }
}


// ───── Async Import Wrapper ─────
async function loadModule(filePath) {
    try {
        const fileUrl = pathToFileURL(filePath).href;
        const mod = await import(fileUrl);
        return mod?.default || mod;
    } catch (err) {
        console.error(`Failed to import ${filePath}:`, err);
        return null;
    }
}

// ───── Directory Scanner ─────

async function loadDir(dir) {
    const filesNS = {};
    const flat = {};


    const entries = fs.readdirSync(dir, { withFileTypes: true });


    for (const entry of entries) {
        const name = entry.name;
        if (name.startsWith('.') || IGNORE.has(name)) continue;


        const full = path.join(dir, name);


        if (entry.isDirectory()) {
            const nsName = name;
            const child = await loadDir(full);
            if (Object.keys(child.$files).length || Object.keys(child).length > 1) {
                filesNS[nsName] = child;
            }

            for (const [k, v] of Object.entries(child)) {
                if (k === '$files') continue;
                assertUnique(flat, k, full, `${nsName}/*`);

                if (typeof v === 'function' && !v[ORIGIN]) {
                    v[ORIGIN] = `${nsName}/${k}`;
                }

                flat[k] = v;
            }
            continue;
        }

        if (!name.endsWith('.js')) continue;

        const fileBase = name.slice(0, -3);
        const mod = await loadModule(full);
        if (!mod) continue;

        filesNS[fileBase] = mod;

        if (typeof mod === 'function') {
            assertUnique(flat, fileBase, full, fileBase);

            if (!mod[ORIGIN]) {
                mod[ORIGIN] = fileBase;
            }

            flat[fileBase] = mod;
        } else if (typeof mod === 'object') {
            for (const [k, v] of Object.entries(mod)) {
                if (typeof v !== 'function') continue;
                assertUnique(flat, k, full, fileBase);

                if (!v[ORIGIN]) {
                    v[ORIGIN] = `${fileBase}.${k}`;
                }

                flat[k] = v;
            }
        }

    }


    return Object.freeze({ $files: Object.freeze(filesNS), ...flat });
}

// ───── Load Everything and Export ─────
const services = await loadDir(ROOT);
export default services;
