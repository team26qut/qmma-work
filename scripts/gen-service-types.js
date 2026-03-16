
// scripts/gen-service-types.js
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const servicesDir = path.resolve('./services');
const outFile = path.resolve('./types/services.d.ts');

// which files NOT to include
const ignore = new Set(['index.js', 'coreServices.js']);

async function main() {
    const files = fs.readdirSync(servicesDir).filter(f =>
        f.endsWith('.js') && !ignore.has(f)
    );

    let out = `// AUTO-GENERATED. DO NOT EDIT BY HAND.\n`;
    out += `// Run \`node scripts/gen-service-types.js\` to update.\n\n`;
    out += `//@ts-nocheck\n`;

    // generate imports
    for (const f of files) {
        let base = path.basename(f, '.js');
        // handle collisions or invalid identifiers
        if (['ai', 'fs', 'path', 'db'].includes(base)) {
            base = `${base}ServiceMod`;
        }

        out += `import * as ${base} from '../services/${f}';\n`;
    }

    out += `\nexport interface Services {\n`;

    // introspect exports of each service
    for (const f of files) {
        const base = path.basename(f, '.js');
        const fullPath = pathToFileURL(path.join(servicesDir, f)).href;
        const mod = await import(fullPath);

        for (const [exportName, value] of Object.entries(mod)) {
            if (typeof value === 'function') {
                out += `  ${exportName}: typeof ${base}.${exportName};\n`;
                // out += `  ${exportName}: any;\n`;
            }
        }
    }

    out += `}\n`;

    fs.writeFileSync(outFile, out);
    console.log(`Wrote ${outFile}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
