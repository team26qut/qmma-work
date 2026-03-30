// @ts-nocheck

// ───── Environment Setup ─────
import 'dotenv/config';

// ───── Core Imports ─────
import express from 'express';
import fs from 'fs';
import cookieParser from 'cookie-parser';
import { authGuard } from './middleware/authGuard.js';
import { context } from './services/coreServices.js'
import logger from 'morgan';
import morgan from 'morgan'
import swaggerUI from 'swagger-ui-express';
import fileUpload from 'express-fileupload';
import cors from 'cors';
import bodyParser from 'body-parser';


// ───── ESM-Specific Utils ─────
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import { loadRoutes } from './routes/index.js';

// ───── Job Scheduler ─────
// import './cron/jobs.js';

// ───── App & DB Setup ─────
const app = express();

// app.use((req, res, next) => {
//     if (req.path.startsWith('/socket.io')) {
//         console.log('HIT SOCKET.IO PATH', req.method, req.originalUrl);
//     }
//     next();
// });

// Explicit whitelisted domain CORS approval with wildcard subdomains
const whiteList = [
    "localhost",
    "127.0.0.1",
    "52.62.120.251",
    "qmma.vsource.dev",
    "portal.maritimemuseum.com.au"
    // Add any explicit domains or IPs you want fully allowed
];

export const corsOptions = {
    credentials: true,
    origin: (origin, callback) => {
        // No origin (e.g. Postman, curl) → allow
        if (!origin) return callback(null, true);

        try {
            const { hostname } = new URL(origin);

            // Direct whitelist match
            if (whiteList.includes(hostname)) {
                return callback(null, true);
            }

            // Everything else — blocked and logged
            console.warn(`🚫 [CORS DENY] Blocked origin: ${origin}`);
            return callback(new Error("Not allowed by CORS policy"));
        } catch (err) {
            console.warn(`⚠️ [CORS PARSE ERROR] Invalid origin: ${origin}`);
            return callback(new Error("Invalid origin header"));
        }
    },
    methods: ["GET", "POST"],
    allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "Accept"
    ],
};

app.use((req, res, next) => {

    // Let socket.io handle its own CORS and preflight
    if (req.path.startsWith('/socket.io')) {
        return next();
    }

    return cors(corsOptions)(req, res, next);
});

// ───── Swagger Setup ─────
// resolve relative to module
const docPath = new URL('./documentation/swagger-output.json', import.meta.url);
const swaggerDocument = JSON.parse(fs.readFileSync(docPath, 'utf8'));

const doc = swaggerDocument?.swagger ? swaggerDocument : swaggerDocument?.default || swaggerDocument;

app.use('/docs', swaggerUI.serve, swaggerUI.setup(doc));

// ───── View Engine ─────

app.set('views', join(__dirname, 'views'));
app.set('view engine', 'pug');

// ───── Static Files and React Endpoints ─────
// app.use(express.static(join(__dirname, 'public')));
// app.use('/qmma', express.static(join(__dirname, 'public/react-mini')));
//
// // If the user hits /qmma (or any subroute), send back React's index.html
// app.get('/*', (req, res) => {
//     res.sendFile(join(__dirname, 'public/react-mini/index.html'));
// });

// ===========

// const reactPath = join(__dirname, 'public/react-mini');
//
// // Serve static assets
// app.use(express.static(reactPath));
//
// // Healthcheck endpoint for container orchestration
// app.get("/health", (req, res) => {
//     res.status(200).json({
//         status: "ok",
//         uptime: process.uptime(),
//         timestamp: new Date().toISOString()
//     });
// });

// ───── Dynamic Public Routes Loader ─────
// // void loadRoutes(app, join(__dirname, 'routes'));
// const apiRouter = express.Router();
// await loadRoutes(apiRouter, join(__dirname, 'routes'));
// app.use('/api', authGuard, apiRouter);

// ===========

const reactPath = join(__dirname, 'public/react-mini');

// 1. Static React assets
app.use(express.static(reactPath));

// 2. Health (no auth)
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// 3. API router
const apiRouter = express.Router();
await loadRoutes(apiRouter, join(__dirname, 'routes'));

// app.use('/api', apiRouter);
app.use('/api', authGuard, apiRouter);

// ───── Context ─────
app.use((req, res, next) => {
    context.run({}, () => next());
});

// ───── Middleware ─────
app.use(fileUpload({
    createParentPath: true,
    useTempFiles: false,
    tempFileDir: '/tmp/',
    limits: { fileSize: 1000 * 1024 * 1024 }
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());
app.use(bodyParser.json());

// ───── Route Protection ─────
// app.use((req, res, next) => {
//     if (req.path.startsWith('/socket.io')) {
//         return next();
//     }
//     return authGuard(req, res, next);
// });

// ───── Logging Setup ─────
const logDirectory = join(__dirname, 'logs');
if (!fs.existsSync(logDirectory)) fs.mkdirSync(logDirectory);
const accessLogStream = fs.createWriteStream(join(logDirectory, 'access.log'), { flags: 'a' });

morgan.token("subdomain", (req) => req.subdomain || "-");
morgan.token("tenantId", (req) => req.tenantId || "-");

const YELLOW = "\x1b[33m";
const GREEN  = "\x1b[32m";
const BLUE = "\x1b[34m";
const ORANGE = "\x1b[33m";
const RED = "\x1b[31m";
const RESET  = "\x1b[0m";

morgan.token("tenant", (req) => {
    const text = req.subdomain || "www";
    return `[${YELLOW}${text}${RESET}]`;
});

morgan.token("statusColor", (req, res) => {
    const status = res.statusCode;

    if (status >= 200 && status < 300) {
        return `${GREEN}${status}${RESET}`;
    }

    if (status >= 300 && status < 400) {
        return `${BLUE}${status}${RESET}`;
    }

    if (status >= 400 && status < 500) {
        return `${ORANGE}${status}${RESET}`;
    }

    return `${RED}${status}${RESET}`;

});

const devWithColors =
    ":method :tenant :url :statusColor :response-time ms";

const silentEndpoints = [
    '/health',
    '/data/populate',
    '/system/heartbeat'
]

const skipNoisyEndpoints = (req) => {
    const url = req.originalUrl || '';
    return silentEndpoints.some(endpoint => url.startsWith(endpoint));
};

app.use(logger(devWithColors, { skip: skipNoisyEndpoints }));
app.use(
    logger('combined', {
        stream: accessLogStream,
        skip: skipNoisyEndpoints
    })
);

app.get('*', (req, res) => {
    res.sendFile(join(reactPath, 'index.html'));
});

// ───── 404 Handler ─────
/**
 * @param {import('express').ErrorRequestHandler} handler
 */
app.use(/** @type {import('express').ErrorRequestHandler} */ ((
    err,
    req,
    res,
    next
) => {
    if (err.status === 404) {
        res.status(404).json({error: true, message: 'Route not found on this server'});

    } else {
        res.status(err.status || 500).json({ error: true, message: 'Internal server error' });
    }
}));

// ───── Global Error Handler ─────
/**
 * @param {import('express').ErrorRequestHandler} handler
 */
app.use(/** @type {import('express').ErrorRequestHandler} */ ((
    err,
    req,
    res,
    next
) => {

    if (err?.code === "ERR_HTTP_HEADERS_SENT") {
        console.warn("⚠️ Double response attempt blocked");
        return;
    }

    console.error("Unhandled error:", err);

    if (res.headersSent) {
        return next(err);
    }

    return res
        .status(err.status || 500)
        .json({ error: true, message: "Internal server error" });
}));

// ───── Export ─────
export { app };
