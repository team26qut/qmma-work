import express from 'express';
import axios from 'axios';
import path from 'path';
import fs from 'fs';
import 'dotenv/config';
import { AsyncLocalStorage } from 'async_hooks';
import { s3 } from './s3Service.js';
import { db } from './databaseService.js';
import { user } from './userService.js';
import { responses} from './responseService.js';
import { responseCodes} from '../types/responseCodes.js';
import { decrypt, encrypt } from './encryptionService.js';
import { logError } from "./errorService.js";
import crypto from "crypto";

export const router = express.Router();
export const context = new AsyncLocalStorage();

export const env = {
    ...process.env
};

export const color = {
    // Core accents
    purple: s => `\x1b[38;5;140m${s}\x1b[0m`,
    orange: s => `\x1b[38;5;214m${s}\x1b[0m`,
    blue:   s => `\x1b[38;5;75m${s}\x1b[0m`,
    green:  s => `\x1b[38;5;114m${s}\x1b[0m`,
    yellow: s => `\x1b[38;5;220m${s}\x1b[0m`,
    red:    s => `\x1b[38;5;196m${s}\x1b[0m`,
    pink:   s => `\x1b[38;5;205m${s}\x1b[0m`,

    // Modifiers
    dim:    s => `\x1b[2m${s}\x1b[0m`,
    bold:   s => `\x1b[1m${s}\x1b[0m`,
    underline: s => `\x1b[4m${s}\x1b[0m`
};

function getCallerLocation(skip = 2) {
    const err = new Error();
    const stack = err.stack?.split("\n") || [];

    const line = stack[skip + 1] || "";

    const match =
        line.match(/\((.*?):(\d+):\d+\)/) ||
        line.match(/at\s+(.*?):(\d+):\d+/);

    if (!match) return "";

    const file = path.basename(match[1]);
    const lineNo = match[2];

    return `../${file}: ${lineNo}`;
}

export const print = (value) => {
    const loc = getCallerLocation();
    console.log(
        color.orange(value),
        color.purple(`[${loc}]`),
    );
};

export const log = (vars) => {
    const loc = getCallerLocation();
    const tag = color.purple(`[${loc}] `);

    Object.entries(vars).forEach(([k, v]) => {
        console.log(`${k}:`, v, tag);
    });
};

export function jsonify(obj, fields) {
    const out = { ...obj };
    for (const field of fields) {
        const val = out[field];
        if (typeof val === "string") {
            try {
                out[field] = JSON.parse(val);
            } catch {
                // leave as-is if not valid JSON
            }
        }
    }
    return out;
}


export {
responses as respond,
responseCodes,
logError,
encrypt,
decrypt,
express,
crypto,
axios,
path,
user,
fs,
db,
s3,
};


