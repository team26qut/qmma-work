// ───── Dependencies ─────
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const testing = false;

/**
 * Check if the object is an Express Router instance
 * @param {*} obj
 * @returns {boolean}
 */
function isRouter(obj) {
    return obj && typeof obj === 'function' && obj.use && obj.handle;
}

// Add route files you don’t want mounted
const IGNORE = new Set([
    'index.js',
    'template.js',
    'private.js',
    'experimental.js'
]);

/**
 * Dynamically load and mount route files into the Express app
 * @param {import("express").Express | import("express").Router} app
 * @param {string} routesDir
 */
export async function loadRoutes(app, routesDir) {

    // const files = fs.readdirSync(routesDir).filter(f => f.endsWith('.js'));
    const files = fs
        .readdirSync(routesDir)
        .filter(f => f.endsWith('.js') && !IGNORE.has(f));

    for (const file of files) {
        const filePath = path.join(routesDir, file);
        const fileUrl = pathToFileURL(filePath).href;

        if (testing) console.log(`🔎 Inspecting ${file} (${filePath})`);

        let mod;
        try {
            mod = await import(fileUrl);
        } catch (err) {
            console.error(`Failed to import ${file}:`, err);
            continue;
        }

        let router = null;
        let basePath = null;

        if (isRouter(mod?.default)) {
            router = mod.default;
            basePath = mod.basePath || null;
            if (testing) console.log(`   ➡️ Using default export as router`);
        } else if (isRouter(mod?.router)) {
            router = mod.router;
            basePath = mod.basePath || null;
            if (testing) console.log(`   ➡️ Using named export "router"`);
        } else {
            console.warn(`   ⚠️ Skipping ${file} — no usable router export`);
            continue;
        }

        if (!basePath || basePath === '/') {
            basePath = `/${path.basename(file, '.js')}`;
        }

        if (testing) console.log(`Mounting ${file} from ${filePath} → ${basePath}`);
        // app.use(basePath, router);
        app.use(`/api${basePath}`, router);

        // Drill down into the router stack
        try {

            if (testing) {
                console.log(`\n[ ROUTES LOADED FROM ${file} ]`);
                console.log(`Mounted at: ${basePath}`);
            }

            router.stack.forEach(layer => {
                if (!layer.route) return;

                const route = layer.route;
                const methods = Object.keys(route.methods)
                    .filter(m => route.methods[m])
                    .map(m => m.toUpperCase())
                    .join(', ');

                if (testing) console.log(` → ${methods.padEnd(12)}  ${basePath}${route.path}`);
            });

        } catch (e) {
            console.warn(`      ⚠️ Failed to read routes for ${file}: ${e.message}`);
        }
    }

}



