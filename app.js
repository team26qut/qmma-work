// @ts-nocheck
// ───── Environment Setup ─────
import 'dotenv/config';

// ───── Core Imports ─────
import express from 'express';
import fs from 'fs';
import cookieParser from 'cookie-parser';
import { authGuard } from './middleware/authGuard.js';
import { context } from './services/coreServices.js';
import morgan from 'morgan';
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

// ───── App Setup ─────
const app = express();

// ───── CORS ─────
const whiteList = [
    "localhost",
    "127.0.0.1",
    "52.62.120.251",
    "qmma.vsource.dev",
    "portal.maritimemuseum.com.au"
];

export const corsOptions = {
    credentials: true,
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        try {
            const { hostname } = new URL(origin);
            if (whiteList.includes(hostname)) return callback(null, true);
            console.warn(`🚫 [CORS DENY] Blocked origin: ${origin}`);
            return callback(new Error("Not allowed by CORS policy"));
        } catch (err) {
            console.warn(`⚠️ [CORS PARSE ERROR] Invalid origin: ${origin}`);
            return callback(new Error("Invalid origin header"));
        }
    },
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept"],
};

app.use((req, res, next) => {
    if (req.path.startsWith('/socket.io')) return next();
    return cors(corsOptions)(req, res, next);
});

// ───── Core Middleware ─────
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

// ───── Logging Setup ─────
const logDirectory = join(__dirname, 'logs');
if (!fs.existsSync(logDirectory)) fs.mkdirSync(logDirectory);
const accessLogStream = fs.createWriteStream(join(logDirectory, 'access.log'), { flags: 'a' });

const YELLOW = "\x1b[33m";
const GREEN  = "\x1b[32m";
const BLUE   = "\x1b[34m";
const ORANGE = "\x1b[33m";
const RED    = "\x1b[31m";
const RESET  = "\x1b[0m";

morgan.token("tenant", (req) => {
    const text = req.subdomain || "www";
    return `[${YELLOW}${text}${RESET}]`;
});

morgan.token("statusColor", (req, res) => {
    const status = res.statusCode;
    if (status >= 200 && status < 300) return `${GREEN}${status}${RESET}`;
    if (status >= 300 && status < 400) return `${BLUE}${status}${RESET}`;
    if (status >= 400 && status < 500) return `${ORANGE}${status}${RESET}`;
    return `${RED}${status}${RESET}`;
});

const silentEndpoints = ['/health', '/data/populate', '/system/heartbeat'];
const skipNoisyEndpoints = (req) => {
    const url = req.originalUrl || '';
    return silentEndpoints.some(endpoint => url.startsWith(endpoint));
};

app.use(morgan(":method :tenant :url :statusColor :response-time ms", { skip: skipNoisyEndpoints }));
app.use(morgan('combined', { stream: accessLogStream, skip: skipNoisyEndpoints }));

// ───── Health (no auth) ─────
app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// ───── Swagger (no auth) ─────
const docPath = new URL('./documentation/swagger-output.json', import.meta.url);
const swaggerDocument = JSON.parse(fs.readFileSync(docPath, 'utf8'));
const doc = swaggerDocument?.swagger ? swaggerDocument : swaggerDocument?.default || swaggerDocument;
app.use('/docs', swaggerUI.serve, swaggerUI.setup(doc));

// ───── API: Context + Auth Guard (scoped to /api only) ─────
app.use('/api', (req, res, next) => {
    context.run({}, () => next());
});

app.use('/api', (req, res, next) => {
    if (req.path.startsWith('/socket.io')) return next();
    return authGuard(req, res, next);
});

// ───── View Engine ─────
app.set('views', join(__dirname, 'views'));
app.set('view engine', 'pug');

export async function registerRoutes() {
    await loadRoutes(app, join(__dirname, 'routes'));

    // API 404
    app.all('/api/*', (req, res) => {
        res.status(404).json({ error: true, message: 'API route not found' });
    });

    // React static files
    const reactPath = join(__dirname, 'public/react-mini');
    app.use(express.static(reactPath));

    // React catch-all
    app.get('*', (req, res) => {
        res.sendFile(join(reactPath, 'index.html'));
    });

    // Error handlers (must be last)
    app.use(/** @type {import('express').ErrorRequestHandler} */ ((
        err, req, res, next
    ) => {
        if (err.status === 404) {
            res.status(404).json({ error: true, message: 'Route not found on this server' });
        } else {
            next(err);
        }
    }));

    app.use(/** @type {import('express').ErrorRequestHandler} */ ((
        err, req, res, next
    ) => {
        if (err?.code === "ERR_HTTP_HEADERS_SENT") {
            console.warn("⚠️ Double response attempt blocked");
            return;
        }
        console.error("Unhandled error:", err);
        if (res.headersSent) return next(err);
        return res.status(err.status || 500).json({ error: true, message: "Internal server error" });
    }));
}

// ───── API Routes (loaded async — see server.js) ─────
// export async function registerRoutes() {
//     await loadRoutes(app, join(__dirname, 'routes'));
//
//     // ───── API 404 (must come after all /api routes are mounted) ─────
//     app.all('/api/*', (req, res) => {
//         res.status(404).json({ error: true, message: 'API route not found' });
//     });
//
//     // ───── React Static Files ─────
//     const reactPath = join(__dirname, 'public/react-mini');
//     app.use(express.static(reactPath));
//
//     // ───── React Catch-All (serves index.html for client-side routing) ─────
//     app.get('*', (req, res) => {
//         res.sendFile(join(reactPath, 'index.html'));
//     });
// }

// ───── Error Handlers ─────

// /** 404 Handler */
// app.use(/** @type {import('express').ErrorRequestHandler} */ ((
//     err, req, res, next
// ) => {
//     if (err.status === 404) {
//         res.status(404).json({ error: true, message: 'Route not found on this server' });
//     } else {
//         next(err);
//     }
// }));
//
// /** Global Error Handler */
// app.use(/** @type {import('express').ErrorRequestHandler} */ ((
//     err, req, res, next
// ) => {
//     if (err?.code === "ERR_HTTP_HEADERS_SENT") {
//         console.warn("⚠️ Double response attempt blocked");
//         return;
//     }
//
//     console.error("Unhandled error:", err);
//
//     if (res.headersSent) return next(err);
//
//     return res
//         .status(err.status || 500)
//         .json({ error: true, message: "Internal server error" });
// }));

// ───── Export ─────
export { app };


