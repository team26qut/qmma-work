#!/usr/bin/env node

import 'dotenv/config';
import http from 'http';
import https from 'https';
import fs from 'fs';

import debugLib from 'debug';
import { app, registerRoutes } from '../app.js';

const debug = debugLib('tp-api:server');

// process.env.TZ = 'UTC';
// console.log('Timezone:', Intl.DateTimeFormat().resolvedOptions().timeZone);

const port = normalizePort(process.env.PORT || '3001');
app.set('port', port);

// HTTPS support (toggle with USE_HTTPS=true in .env) - Development Use Only
let server;
let protocol = 'http';
if (process.env.USE_HTTPS === 'true') {
  const credentials = {
    key: fs.readFileSync(new URL('../ssl/server.key', import.meta.url), 'utf8'),
    cert: fs.readFileSync(new URL('../ssl/server.crt', import.meta.url), 'utf8')
  };
  server = https.createServer(credentials, app);
  protocol = 'https';
} else {
  server = http.createServer(app);
}

// async function start() {
//     server.listen(port);
//     server.on('error', onError);
//     server.on('listening', onListening);
// }

async function start() {
    await registerRoutes();
    server.listen(port);
    server.on('error', onError);
    server.on('listening', onListening);
}

start().catch(err => {
    console.error('Startup failed:', err);
    process.exit(1);
});

process.on('SIGTERM', shutdownGracefully);
process.on('SIGINT', shutdownGracefully);

function shutdownGracefully() {
  console.log('Gracefully shutting down...');
  server.close(() => {
    console.log('Server closed, exiting process.');
    process.exit(0);
  });
}

function normalizePort(val) {
  const parsed = parseInt(val, 10);
  if (isNaN(parsed)) return val; // named pipe
  if (parsed >= 0) return parsed; // port number
  return false;
}

function onError(error) {
  if (error.syscall !== 'listen') throw error;

  const bind = typeof port === 'string' ? `Pipe ${port}` : `Port ${port}`;

  switch (error.code) {
    case 'EACCES':
      console.error(`${bind} requires elevated privileges`);
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(`${bind} is already in use`);
      process.exit(1);
      break;
    default:
      throw error;
  }
}

function onListening() {
  const addr = server.address();
  const bind = typeof addr === 'string' ? `pipe ${addr}` : `port ${addr.port}`;
  debug(`Listening on ${bind}`);

  console.log(`Server is running on ${protocol}://localhost:${addr.port}`);

}
