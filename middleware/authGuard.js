// @ts-nocheck
import jwt from "jsonwebtoken";
import {
    env,
    context,
    responseCodes,
    print,log,logError
} from "../services/coreServices.js";

const API_KEY = env.API_KEY;

// Only /api paths need to be whitelisted here now —
// non-API paths (health, docs, assets, favicon) never reach the guard.
const WHITELIST_EXACT = new Set([
    "/system/health",
]);

const WHITELIST_PREFIX = [
    "/user/register",
    "/user/login",
    "/system/heartbeat",
    "/errors/logError",
];

export async function authGuard(req, res, next) {

    const testing = false

    if (testing) console.log('🔍 AUTH HIT:', req.method, req.path);
    if (testing) console.log('Request Body at Auth: ', req.body)

    const origin = req.get("origin");
    let subdomain = req.body?.subdomain || "www";

    try {
        subdomain = new URL(origin || "").hostname.split(".")[0] || subdomain
    } catch {}

    if (testing) log({ origin, subdomain })

    req.subdomain = subdomain;
    req.userId = null;

    const clientTs = req.body?.timestamp;
    const serverTs = {
        now: Date.now(),
        date: new Date().getDate(),
        day: new Date().getDay(),
        utcString: new Date().toUTCString(),
        UTC: new Date()
    }

    delete req.body?.timestamp

    req.timestamp =
        Number.isFinite(clientTs)
            ? clientTs
            : serverTs.now;

    if (testing) console.log('Request Body after Auth: ', req.body)

    // ───────────────────────────────────────────────
    // WHITELISTED ROUTES
    // ───────────────────────────────────────────────

    if (WHITELIST_EXACT.has(req.path) || WHITELIST_PREFIX.some(p => req.path.startsWith(p))) {
        return context.run({ dbName: env.DATABASE_NAME, userId: null, req }, next);
    }

    // if (WHITELIST.some(path => req.path.startsWith(path))) {
    //     return context.run(
    //         {
    //             dbName: env.DATABASE_NAME,
    //             userId: null,
    //             req
    //         },
    //         next
    //     );
    // }

    // ───────────────────────────────────────────────
    // AUTHENTICATED ROUTES
    // ───────────────────────────────────────────────

    const authHeader = req.headers["authorization"];
    const cookieToken = req.cookies?.securityToken;

    let token = null;


    if (authHeader?.startsWith("Bearer ")) {
        token = authHeader.slice(7);
    } else if (authHeader === `API_Key: ${API_KEY}`) {

        return next();

    } else if (cookieToken) {

        token = cookieToken;

    }

    if (!token) {
        return res.status(401).json({
            error: true,
            message: "Unauthorised: Missing bearer token or valid API key"
        });
    }

    // VERIFY TOKEN + VALIDATE TENANT
    try {

        const decoded = jwt.verify(token, env.TOKEN_SECRET);
        const userId = decoded?.fingerprint?.userId || null;

        if (testing) {
            log({
                decoded,
                userId,
            })
        }

        if (!decoded) {

            res.clearCookie("token", {
                httpOnly: true,
                secure: true,
                sameSite: "strict",
                path: "/"
            });

            return res.status(403).json({
                error: true,
                message: `Tenant not found)`
            });
        }

        req.userId = userId;
        req.bucket = 'qmma-demo-bucket'

        // NOTE: We inject the database name into the context here so that it can be accessed in any service or
        //  controller down the line without needing to pass it through each function. This is especially useful for
        //  multi-tenant applications where the database might be determined dynamically based on the request. In this
        //  instance though we are just using a single db injected into context for multi tenancy future-proofing.
        return context.run(
            {
                dbName: env.DATABASE_NAME,
                userId: req.userId,
                req
            },
            next
        );

    } catch (error) {
        await logError(error, { req }, "Primary API", "authGuard");
        return res.status(400).json({
            error: true,
            message: "Invalid token or authentication failure"
        });
    }
}
