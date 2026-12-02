import net from 'net';
import path from 'path';
import fs from 'fs';
import os from 'os';

let localServerInstance: net.Server | null = null;
let pgliteDbInstance: any = null;
let isStarting = false;

export function getLocalPgDataDir(): string {
  if (process.env.PGDATA_DIR) {
    return path.resolve(process.env.PGDATA_DIR);
  }
  return path.join(os.tmpdir(), 'cafefinder_pgdata_v10');
}

export const LOCAL_PG_PORT = 5445;
export const LOCAL_PG_HOST = '127.0.0.1';
export const LOCAL_DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${LOCAL_PG_PORT}/cloud_sql_development_database?sslmode=disable&pgbouncer=true&connect_timeout=15&connection_limit=5&pool_timeout=20&statement_cache_size=0`;

const IDENT_TO_MESSAGE_NAME: Record<number, string> = {
  ['B'.charCodeAt(0)]: 'Bind',
  ['C'.charCodeAt(0)]: 'Close',
  ['f'.charCodeAt(0)]: 'CopyFail',
  ['d'.charCodeAt(0)]: 'CopyData',
  ['c'.charCodeAt(0)]: 'CopyDone',
  ['D'.charCodeAt(0)]: 'Describe',
  ['E'.charCodeAt(0)]: 'Execute',
  ['H'.charCodeAt(0)]: 'Flush',
  ['F'.charCodeAt(0)]: 'FunctionCall',
  ['P'.charCodeAt(0)]: 'Parse',
  ['p'.charCodeAt(0)]: 'PasswordMessage',
  ['Q'.charCodeAt(0)]: 'Query',
  ['S'.charCodeAt(0)]: 'Sync',
  ['X'.charCodeAt(0)]: 'Terminate',
};

function parseWireMessage(buffer: Buffer): { name: string; length: number; buffer: Buffer } {
  if (buffer.length < 5) {
    return { name: 'InsufficientData', length: 0, buffer: Buffer.alloc(0) };
  }

  // 1. If byte 0 matches a known wire protocol message type ('B', 'P', 'E', 'Q', 'S', etc.), parse as typed message
  const name = IDENT_TO_MESSAGE_NAME[buffer[0]];
  if (name) {
    const length = buffer.readUInt32BE(1) + 1;
    if (buffer.length < length) {
      return { name: 'InsufficientData', length: 0, buffer: Buffer.alloc(0) };
    }
    return { name, length, buffer: Buffer.from(buffer.subarray(0, length)) };
  }

  // 2. Only if byte 0 is not a typed message, check for connection handshake packets (StartupMessage, SSLRequest, etc.)
  if (buffer.length >= 8) {
    const b4 = buffer[4];
    const b5 = buffer[5];
    const b6 = buffer[6];
    const b7 = buffer[7];
    let specialName: string | null = null;
    if (b4 === 4 && b5 === 210 && b6 === 22 && b7 === 46) specialName = 'CancelRequest';
    else if (b4 === 4 && b5 === 210 && b6 === 22 && b7 === 48) specialName = 'GSSENCRequest';
    else if (b4 === 4 && b5 === 210 && b6 === 22 && b7 === 47) specialName = 'SSLRequest';
    else if (b4 === 0 && b5 === 3 && b6 === 0 && b7 === 0) specialName = 'StartupMessage';

    if (specialName) {
      const len = buffer.readUInt32BE(0);
      if (buffer.length < len) {
        return { name: 'InsufficientData', length: 0, buffer: Buffer.alloc(0) };
      }
      return { name: specialName, length: len, buffer: Buffer.from(buffer.subarray(0, len)) };
    }
  }

  if (buffer.length < 8) {
    return { name: 'InsufficientData', length: 0, buffer: Buffer.alloc(0) };
  }
  return { name: 'Unknown', length: buffer.length, buffer: Buffer.alloc(0) };
}

function buildParamStatus(key: string, value: string): Buffer {
  const keyBuf = Buffer.from(key, 'utf8');
  const valBuf = Buffer.from(value, 'utf8');
  const totalLen = 4 + keyBuf.length + 1 + valBuf.length + 1;
  const buf = Buffer.alloc(1 + totalLen);
  buf.write('S', 0);
  buf.writeUInt32BE(totalLen, 1);
  keyBuf.copy(buf, 5);
  buf[5 + keyBuf.length] = 0;
  valBuf.copy(buf, 6 + keyBuf.length);
  buf[6 + keyBuf.length + valBuf.length] = 0;
  return buf;
}

function buildStartupResponse(): Buffer {
  const authOk = Buffer.alloc(9);
  authOk.write('R', 0);
  authOk.writeUInt32BE(8, 1);
  authOk.writeUInt32BE(0, 5);

  const params = buildParamStatus('server_version', 'pglite');

  const backendKey = Buffer.alloc(13);
  backendKey.write('K', 0);
  backendKey.writeUInt32BE(12, 1);
  backendKey.writeUInt32BE(1, 5);
  backendKey.writeUInt32BE(2, 9);

  const ready = Buffer.alloc(6);
  ready.write('Z', 0);
  ready.writeUInt32BE(5, 1);
  ready.write('I', 5);

  return Buffer.concat([authOk, params, backendKey, ready]);
}

function buildErrorResponse(
  message: string,
  code = 'XX000',
  txStatus: 'I' | 'T' | 'E' = 'I'
): Buffer {
  const fields = [
    { type: 'S', value: 'ERROR' },
    { type: 'V', value: 'ERROR' },
    { type: 'C', value: code },
    { type: 'M', value: message },
  ];
  let payloadLen = 1; // ending null byte
  for (const f of fields) {
    payloadLen += 1 + Buffer.byteLength(f.value, 'utf8') + 1;
  }
  const totalMsgLen = 4 + payloadLen;
  const errBuf = Buffer.alloc(1 + totalMsgLen);
  errBuf.write('E', 0);
  errBuf.writeUInt32BE(totalMsgLen, 1);
  let pos = 5;
  for (const f of fields) {
    errBuf.write(f.type, pos);
    pos += 1;
    const len = errBuf.write(f.value, pos, 'utf8');
    pos += len;
    errBuf[pos] = 0;
    pos += 1;
  }
  errBuf[pos] = 0;

  const ready = Buffer.alloc(6);
  ready.write('Z', 0);
  ready.writeUInt32BE(5, 1);
  ready.write(txStatus, 5);

  return Buffer.concat([errBuf, ready]);
}

const STARTUP_RESPONSE_BUFFER = buildStartupResponse();
const NO_RESPONSE_BUFFER = Buffer.from('N');

const FLUSH_BOUNDARY_MESSAGES = new Set([
  'Sync',
  'Flush',
  'Query',
  'StartupMessage',
  'SSLRequest',
  'GSSENCRequest',
  'PasswordMessage',
  'Terminate',
  'CancelRequest',
  'CopyDone',
  'CopyFail',
  'FunctionCall',
  'Unknown',
]);

function findCompleteBatchBoundary(buffer: Buffer): number {
  let offset = 0;
  let lastBoundaryEnd = 0;

  while (offset < buffer.length) {
    const slice = buffer.subarray(offset);
    const msg = parseWireMessage(slice);
    if (msg.name === 'InsufficientData' || msg.length <= 0) {
      break;
    }
    offset += msg.length;
    if (FLUSH_BOUNDARY_MESSAGES.has(msg.name)) {
      lastBoundaryEnd = offset;
    }
  }

  return lastBoundaryEnd;
}

/**
 * Namespaces non-empty prepared statement names per TCP socket inside a PostgreSQL v3
 * wire batch ('P'=Parse, 'B'=Bind, 'D'=Describe 'S', 'C'=Close 'S') so concurrent
 * Prisma pool connections and processes never overwrite or close each other's statements.
 */
function rewriteBatchStatementsForSocket(batchBuffer: Buffer, socketPrefix: string): Buffer {
  const prefixBuf = Buffer.from(socketPrefix, 'utf8');
  const frames: Buffer[] = [];
  let changed = false;
  let offset = 0;

  while (offset < batchBuffer.length) {
    if (offset + 5 > batchBuffer.length) {
      frames.push(batchBuffer.subarray(offset));
      break;
    }
    const typeByte = batchBuffer[offset];
    if (!IDENT_TO_MESSAGE_NAME[typeByte]) {
      frames.push(batchBuffer.subarray(offset));
      break;
    }
    const msgLen = batchBuffer.readUInt32BE(offset + 1);
    const totalLen = 1 + msgLen;
    if (msgLen < 4 || offset + totalLen > batchBuffer.length) {
      frames.push(batchBuffer.subarray(offset));
      break;
    }

    const frameEnd = offset + totalLen;
    let rewrittenFrame: Buffer | null = null;

    if (typeByte === 0x50 /* 'P' Parse */) {
      const stmtEnd = batchBuffer.indexOf(0, offset + 5);
      if (stmtEnd > offset + 5 && stmtEnd < frameEnd) {
        const payloadAfterStmt = batchBuffer.subarray(stmtEnd, frameEnd);
        const stmtName = batchBuffer.subarray(offset + 5, stmtEnd);
        const newPayloadLen = prefixBuf.length + stmtName.length + payloadAfterStmt.length;
        const out = Buffer.allocUnsafe(5 + newPayloadLen);
        out[0] = typeByte;
        out.writeUInt32BE(4 + newPayloadLen, 1);
        prefixBuf.copy(out, 5);
        stmtName.copy(out, 5 + prefixBuf.length);
        payloadAfterStmt.copy(out, 5 + prefixBuf.length + stmtName.length);
        rewrittenFrame = out;
      }
    } else if (typeByte === 0x42 /* 'B' Bind */) {
      const portalEnd = batchBuffer.indexOf(0, offset + 5);
      if (portalEnd >= offset + 5 && portalEnd + 1 < frameEnd) {
        const stmtEnd = batchBuffer.indexOf(0, portalEnd + 1);
        if (stmtEnd > portalEnd + 1 && stmtEnd < frameEnd) {
          const beforeStmt = batchBuffer.subarray(offset + 5, portalEnd + 1);
          const stmtName = batchBuffer.subarray(portalEnd + 1, stmtEnd);
          const afterStmt = batchBuffer.subarray(stmtEnd, frameEnd);
          const newPayloadLen =
            beforeStmt.length + prefixBuf.length + stmtName.length + afterStmt.length;
          const out = Buffer.allocUnsafe(5 + newPayloadLen);
          out[0] = typeByte;
          out.writeUInt32BE(4 + newPayloadLen, 1);
          beforeStmt.copy(out, 5);
          prefixBuf.copy(out, 5 + beforeStmt.length);
          stmtName.copy(out, 5 + beforeStmt.length + prefixBuf.length);
          afterStmt.copy(out, 5 + beforeStmt.length + prefixBuf.length + stmtName.length);
          rewrittenFrame = out;
        }
      }
    } else if (
      (typeByte === 0x44 /* 'D' Describe */ || typeByte === 0x43 /* 'C' Close */) &&
      offset + 6 < frameEnd &&
      batchBuffer[offset + 5] === 0x53 /* 'S' Statement */
    ) {
      const nameEnd = batchBuffer.indexOf(0, offset + 6);
      if (nameEnd > offset + 6 && nameEnd < frameEnd) {
        const stmtName = batchBuffer.subarray(offset + 6, nameEnd);
        const afterName = batchBuffer.subarray(nameEnd, frameEnd);
        const newPayloadLen = 1 + prefixBuf.length + stmtName.length + afterName.length;
        const out = Buffer.allocUnsafe(5 + newPayloadLen);
        out[0] = typeByte;
        out.writeUInt32BE(4 + newPayloadLen, 1);
        out[5] = 0x53;
        prefixBuf.copy(out, 6);
        stmtName.copy(out, 6 + prefixBuf.length);
        afterName.copy(out, 6 + prefixBuf.length + stmtName.length);
        rewrittenFrame = out;
      }
    }

    if (rewrittenFrame) {
      changed = true;
      frames.push(rewrittenFrame);
    } else {
      frames.push(batchBuffer.subarray(offset, frameEnd));
    }
    offset = frameEnd;
  }

  return changed ? Buffer.concat(frames) : batchBuffer;
}

function extractReadyForQueryStatus(resBuffer: Buffer): 'I' | 'T' | 'E' | null {
  let offset = 0;
  let lastStatus: 'I' | 'T' | 'E' | null = null;
  while (offset + 5 <= resBuffer.length) {
    const typeByte = resBuffer[offset];
    const msgLen = resBuffer.readUInt32BE(offset + 1);
    if (msgLen < 4 || offset + 1 + msgLen > resBuffer.length) break;
    if (typeByte === 0x5a /* 'Z' ReadyForQuery */ && msgLen === 5 && offset + 5 < resBuffer.length) {
      const ch = String.fromCharCode(resBuffer[offset + 5]);
      if (ch === 'I' || ch === 'T' || ch === 'E') {
        lastStatus = ch;
      }
    }
    offset += 1 + msgLen;
  }
  return lastStatus;
}

/**
 * Creates a PostgreSQL wire-protocol TCP server around a single PGlite instance
 * with strict batch + transaction serialization and per-socket prepared-statement
 * namespacing so concurrent sockets never interleave transactions or collide on
 * prepared statement names.
 */
function createSerializedPgliteServer(db: any): net.Server {
  let dbQueue: Promise<void> = Promise.resolve();
  let nextSocketId = 0;
  let activeTxSocket: net.Socket | null = null;
  let currentTxStatus: 'I' | 'T' | 'E' = 'I';
  let txWaiters: Array<() => void> = [];
  let txWatchdogTimer: NodeJS.Timeout | null = null;

  const runExclusive = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = dbQueue.then(fn, fn);
    dbQueue = next.then(() => undefined, () => undefined);
    return next;
  };

  const releaseTxLock = () => {
    if (txWatchdogTimer) {
      clearTimeout(txWatchdogTimer);
      txWatchdogTimer = null;
    }
    activeTxSocket = null;
    currentTxStatus = 'I';
    if (txWaiters.length > 0) {
      const waiters = txWaiters;
      txWaiters = [];
      for (const wake of waiters) {
        wake();
      }
    }
  };

  const armTxWatchdog = (ownerSocket: net.Socket) => {
    if (txWatchdogTimer) clearTimeout(txWatchdogTimer);
    txWatchdogTimer = setTimeout(() => {
      if (activeTxSocket === ownerSocket) {
        void runExclusive(async () => {
          if (activeTxSocket === ownerSocket) {
            try {
              await db.exec('ROLLBACK;');
            } catch (_) {}
            releaseTxLock();
          }
        });
      }
    }, 30000);
    if (typeof txWatchdogTimer.unref === 'function') {
      txWatchdogTimer.unref();
    }
  };

  const waitForTxOwnership = async (socket: net.Socket): Promise<void> => {
    while (activeTxSocket !== null && activeTxSocket !== socket && !socket.destroyed) {
      await new Promise<void>((resolve) => {
        txWaiters.push(resolve);
      });
    }
  };

  return net.createServer((socket) => {
    socket.setNoDelay(true);
    const socketPrefix = `p${++nextSocketId}_`;
    let clientBuffer: Buffer = Buffer.alloc(0);
    let socketQueue: Promise<void> = Promise.resolve();

    const enqueueSocketTask = (fn: () => Promise<void>) => {
      const next = socketQueue.then(fn, fn);
      socketQueue = next.then(() => undefined, () => undefined);
      return next;
    };

    const cleanupDroppedTxIfOwned = () => {
      if (activeTxSocket === socket) {
        void runExclusive(async () => {
          if (activeTxSocket === socket) {
            try {
              await db.exec('ROLLBACK;');
            } catch (_) {}
            releaseTxLock();
          }
        });
      }
    };

    socket.on('data', (data: Buffer) => {
      clientBuffer = Buffer.concat([clientBuffer, data]);

      const boundaryEnd = findCompleteBatchBoundary(clientBuffer);
      if (boundaryEnd === 0) {
        return;
      }

      const batchBuffer = Buffer.from(clientBuffer.subarray(0, boundaryEnd));
      clientBuffer = Buffer.from(clientBuffer.subarray(boundaryEnd));

      void enqueueSocketTask(async () => {
        if (socket.destroyed) return;

        const firstMsg = parseWireMessage(batchBuffer);
        if (firstMsg.name === 'CancelRequest' || firstMsg.name === 'Terminate') {
          cleanupDroppedTxIfOwned();
          socket.end();
          return;
        }

        if (firstMsg.name === 'SSLRequest' || firstMsg.name === 'GSSENCRequest') {
          socket.write(NO_RESPONSE_BUFFER);
          return;
        }

        if (firstMsg.name === 'StartupMessage') {
          socket.write(STARTUP_RESPONSE_BUFFER);
          return;
        }

        const rewrittenBatch = rewriteBatchStatementsForSocket(batchBuffer, socketPrefix);

        while (!socket.destroyed) {
          await waitForTxOwnership(socket);
          if (socket.destroyed) return;

          const executed = await runExclusive(async () => {
            if (socket.destroyed) return true;

            if (activeTxSocket !== null && activeTxSocket !== socket) {
              return false;
            }

            try {
              const res = await db.execProtocol(rewrittenBatch);
              const resBuf = res?.data?.byteLength > 0 ? Buffer.from(res.data) : null;
              const rqStatus = resBuf ? extractReadyForQueryStatus(resBuf) : null;

              if (rqStatus === 'T') {
                activeTxSocket = socket;
                currentTxStatus = 'T';
                armTxWatchdog(socket);
              } else if (rqStatus === 'E') {
                if (activeTxSocket === socket) {
                  currentTxStatus = 'E';
                  armTxWatchdog(socket);
                } else {
                  try {
                    await db.exec('ROLLBACK;');
                  } catch (_) {}
                  currentTxStatus = 'I';
                }
              } else if (rqStatus === 'I') {
                if (activeTxSocket === socket) {
                  releaseTxLock();
                } else {
                  currentTxStatus = 'I';
                }
              }

              if (resBuf && !socket.destroyed) {
                socket.write(resBuf);
              }
            } catch (err: any) {
              console.error('[LocalPostgres]: Error executing batch protocol:', err?.message || err);
              const pgCode =
                typeof err?.code === 'string' && err.code.length === 5 ? err.code : 'XX000';
              let reportedStatus: 'I' | 'T' | 'E' = 'I';

              if (activeTxSocket === socket) {
                currentTxStatus = 'E';
                reportedStatus = 'E';
                armTxWatchdog(socket);
              } else {
                try {
                  await db.exec('ROLLBACK;');
                } catch (_) {}
                currentTxStatus = 'I';
                reportedStatus = 'I';
              }

              if (!socket.destroyed) {
                socket.write(
                  buildErrorResponse(
                    err instanceof Error ? err.message : 'Protocol execution error',
                    pgCode,
                    reportedStatus
                  )
                );
              }
            }

            return true;
          });

          if (executed) break;
        }
      }).catch((err) => {
        console.error('[LocalPostgres]: Unhandled buffer error:', err);
        cleanupDroppedTxIfOwned();
        if (!socket.destroyed) socket.end();
      });
    });

    socket.on('close', cleanupDroppedTxIfOwned);
    socket.on('end', cleanupDroppedTxIfOwned);

    socket.on('error', (err: any) => {
      cleanupDroppedTxIfOwned();
      if (err?.code !== 'ECONNRESET' && err?.code !== 'EPIPE') {
        console.error('[LocalPostgres]: Socket error:', err.message || err);
      }
    });
  });
}

function checkPortListening(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
    socket.connect(port, host);
  });
}

function ensurePostgresDirectories(dataDir: string) {
  // Only maintain subdirectories if the PostgreSQL cluster was already initialized
  // (PG_VERSION file exists). If PG_VERSION does not exist, creating directory skeletons beforehand
  // tricks PGlite into skipping initdb and failing with catalog errors such as "cache lookup failed for type 16400".
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    return;
  }

  const requiredDirs = [
    'base',
    'global',
    'pg_commit_ts',
    'pg_dynshmem',
    'pg_logical',
    'pg_logical/mappings',
    'pg_logical/snapshots',
    'pg_multixact',
    'pg_multixact/members',
    'pg_multixact/offsets',
    'pg_notify',
    'pg_replslot',
    'pg_serial',
    'pg_snapshots',
    'pg_stat',
    'pg_stat_tmp',
    'pg_subtrans',
    'pg_tblspc',
    'pg_twophase',
    'pg_wal',
    'pg_xact'
  ];
  for (const dir of requiredDirs) {
    const full = path.join(dataDir, dir);
    if (!fs.existsSync(full)) {
      try {
        fs.mkdirSync(full, { recursive: true });
      } catch (_) {}
    }
  }

  // Remove stale postmaster.pid only if it is older than 15 seconds (unclean shutdown)
  const pidFile = path.join(dataDir, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    try {
      const stat = fs.statSync(pidFile);
      if (Date.now() - stat.mtimeMs > 15000) {
        fs.unlinkSync(pidFile);
        console.log(`[LocalPostgres]: Removed stale postmaster.pid from ${dataDir}`);
      }
    } catch (_) {}
  }
}

/**
 * Starts the embedded PostgreSQL server using PGlite if not already running.
 */
export async function startLocalPostgresServer(): Promise<string> {
  if (localServerInstance && localServerInstance.listening) {
    return LOCAL_DATABASE_URL;
  }

  // Check if port is already active from an existing process
  const alreadyListening = await checkPortListening(LOCAL_PG_PORT);
  if (alreadyListening) {
    console.log(`[LocalPostgres]: Port ${LOCAL_PG_PORT} is already active and accepting connections.`);
    return LOCAL_DATABASE_URL;
  }

  // Purge legacy workspace data directory so directory scanners and deployers never encounter active relation filenodes
  const legacyWorkspaceDir = path.resolve(process.cwd(), 'prisma/pgdata_v10');
  if (fs.existsSync(legacyWorkspaceDir)) {
    try {
      fs.rmSync(legacyWorkspaceDir, { recursive: true, force: true });
    } catch (_) {}
  }

  const dataDir = getLocalPgDataDir();
  const pidFile = path.join(dataDir, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    try {
      const stat = fs.statSync(pidFile);
      if (Date.now() - stat.mtimeMs < 15000) {
        // Another process may be actively initializing PGlite; poll port briefly before starting a second instance
        for (let i = 0; i < 15; i++) {
          await new Promise(r => setTimeout(r, 300));
          if (await checkPortListening(LOCAL_PG_PORT)) {
            console.log(`[LocalPostgres]: Port ${LOCAL_PG_PORT} became active from another process.`);
            return LOCAL_DATABASE_URL;
          }
        }
      }
    } catch (_) {}
  }

  if (isStarting) {
    console.log('[LocalPostgres]: Already starting, waiting...');
    while (isStarting) {
      await new Promise(r => setTimeout(r, 100));
    }
    return LOCAL_DATABASE_URL;
  }

  isStarting = true;
  console.log('[LocalPostgres]: Starting embedded PostgreSQL service...');
  try {
    const { PGlite } = await import('@electric-sql/pglite');
    console.log(`[LocalPostgres]: Using data directory: ${dataDir}`);

    // If dataDir exists but PG_VERSION is missing, it's a corrupted/incomplete initialization skeleton.
    if (fs.existsSync(dataDir) && !fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
      console.log('[LocalPostgres]: Incomplete cluster directory found without PG_VERSION, clearing directory before initdb...');
      fs.rmSync(dataDir, { recursive: true, force: true });
    }

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    } else {
      ensurePostgresDirectories(dataDir);
    }

    console.log('[LocalPostgres]: Initializing PGlite...');
    try {
      pgliteDbInstance = new PGlite(dataDir);
      await pgliteDbInstance.waitReady;
      await pgliteDbInstance.query('SELECT 1');
      await pgliteDbInstance.query(`SELECT to_regclass('public.cafes') AS reg;`);
    } catch (pgErr: any) {
      console.warn('[LocalPostgres]: PGlite failed with existing dataDir, resetting corrupted directory:', pgErr.message || pgErr);
      try {
        if (pgliteDbInstance) {
          try { await pgliteDbInstance.close(); } catch (_) {}
          pgliteDbInstance = null;
        }
        fs.rmSync(dataDir, { recursive: true, force: true });
        pgliteDbInstance = new PGlite(dataDir);
        await pgliteDbInstance.waitReady;
        await pgliteDbInstance.query('SELECT 1');
      } catch (resetErr: any) {
        console.warn('[LocalPostgres]: Disk PGlite reset failed, falling back to in-memory PGlite:', resetErr.message || resetErr);
        pgliteDbInstance = new PGlite();
        await pgliteDbInstance.waitReady;
      }
    }
    console.log('[LocalPostgres]: PGlite ready.');

    // Check if initial schema needs to be applied
    let hasCafesTable = false;
    try {
      const checkRes = await pgliteDbInstance.query(`SELECT to_regclass('public.cafes') AS reg;`);
      hasCafesTable = Boolean(checkRes?.rows?.[0]?.reg);
      if (!hasCafesTable) {
        const fullSchemaPath = path.resolve(process.cwd(), 'prisma/full_schema.sql');
        if (fs.existsSync(fullSchemaPath)) {
          console.log('[LocalPostgres]: Applying full_schema.sql to initialize database...');
          const fullSql = fs.readFileSync(fullSchemaPath, 'utf8');
          await pgliteDbInstance.exec(fullSql);
          console.log('[LocalPostgres]: Full schema initialized successfully.');
          hasCafesTable = true;
        }
      }
    } catch (initErr: any) {
      console.warn('[LocalPostgres]: Notice during full schema check:', initErr.message || initErr);
    }

    // Ensure Stage 40 & 41 schema tables, columns, and enums exist in local PGlite instance if not loaded
    try {
      const inqCheck = await pgliteDbInstance.query(`SELECT to_regclass('public.cafe_inquiries') AS reg;`);
      if (!inqCheck?.rows?.[0]?.reg) {
        await pgliteDbInstance.exec(`
        DO $$ BEGIN
          CREATE TYPE "InquiryCategory" AS ENUM ('GENERAL', 'HOURS', 'MENU', 'RESERVATION', 'EVENT', 'SPECIAL', 'WIFI', 'AMENITIES', 'PRIVATE_EVENT', 'ACCESSIBILITY', 'OTHER');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'READ', 'IN_PROGRESS', 'RESPONDED', 'CLOSED', 'SPAM');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "InquiryPriority" AS ENUM ('NORMAL', 'HIGH');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "InquirySource" AS ENUM ('CAFE_PROFILE', 'EVENT', 'SPECIAL', 'EXPLORE', 'OTHER');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "InquirySenderRole" AS ENUM ('OWNER', 'CUSTOMER', 'ADMIN');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'INQUIRY_SUBMITTED';
        EXCEPTION WHEN others THEN null; END $$;

        ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "followerCount" INTEGER NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS "cafe_follows" (
          "id" TEXT NOT NULL,
          "userId" TEXT NOT NULL,
          "cafeId" TEXT NOT NULL,
          "eventsEnabled" BOOLEAN NOT NULL DEFAULT true,
          "specialsEnabled" BOOLEAN NOT NULL DEFAULT true,
          "announcementsEnabled" BOOLEAN NOT NULL DEFAULT true,
          "menuUpdatesEnabled" BOOLEAN NOT NULL DEFAULT true,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_follows_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_follows_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE
        );

        CREATE UNIQUE INDEX IF NOT EXISTS "cafe_follows_userId_cafeId_key" ON "cafe_follows"("userId", "cafeId");
        CREATE INDEX IF NOT EXISTS "cafe_follows_userId_idx" ON "cafe_follows"("userId");
        CREATE INDEX IF NOT EXISTS "cafe_follows_cafeId_idx" ON "cafe_follows"("cafeId");
        CREATE INDEX IF NOT EXISTS "cafe_follows_userId_createdAt_idx" ON "cafe_follows"("userId", "createdAt");
        CREATE INDEX IF NOT EXISTS "cafe_follows_cafeId_createdAt_idx" ON "cafe_follows"("cafeId", "createdAt");

        CREATE TABLE IF NOT EXISTS "cafe_inquiries" (
          "id" TEXT NOT NULL,
          "cafeId" TEXT NOT NULL,
          "userId" TEXT,
          "guestName" TEXT,
          "guestEmail" TEXT,
          "subject" VARCHAR(150) NOT NULL,
          "message" TEXT NOT NULL,
          "category" "InquiryCategory" NOT NULL DEFAULT 'GENERAL',
          "status" "InquiryStatus" NOT NULL DEFAULT 'NEW',
          "priority" "InquiryPriority" NOT NULL DEFAULT 'NORMAL',
          "source" "InquirySource" NOT NULL DEFAULT 'CAFE_PROFILE',
          "eventId" TEXT,
          "specialId" TEXT,
          "hasUnreadResponse" BOOLEAN NOT NULL DEFAULT false,
          "ipAddressHash" VARCHAR(64),
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "readAt" TIMESTAMP(3),
          "respondedAt" TIMESTAMP(3),
          "closedAt" TIMESTAMP(3),
          CONSTRAINT "cafe_inquiries_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_inquiries_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_inquiries_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
          CONSTRAINT "cafe_inquiries_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "cafe_events"("id") ON DELETE SET NULL ON UPDATE CASCADE,
          CONSTRAINT "cafe_inquiries_specialId_fkey" FOREIGN KEY ("specialId") REFERENCES "cafe_specials"("id") ON DELETE SET NULL ON UPDATE CASCADE
        );

        CREATE INDEX IF NOT EXISTS "cafe_inquiries_cafeId_idx" ON "cafe_inquiries"("cafeId");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_userId_idx" ON "cafe_inquiries"("userId");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_status_idx" ON "cafe_inquiries"("status");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_category_idx" ON "cafe_inquiries"("category");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_priority_idx" ON "cafe_inquiries"("priority");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_createdAt_idx" ON "cafe_inquiries"("createdAt");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_cafeId_status_idx" ON "cafe_inquiries"("cafeId", "status");
        CREATE INDEX IF NOT EXISTS "cafe_inquiries_userId_status_idx" ON "cafe_inquiries"("userId", "status");

        CREATE TABLE IF NOT EXISTS "cafe_inquiry_responses" (
          "id" TEXT NOT NULL,
          "inquiryId" TEXT NOT NULL,
          "responderUserId" TEXT NOT NULL,
          "senderRole" "InquirySenderRole" NOT NULL DEFAULT 'OWNER',
          "message" TEXT NOT NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_inquiry_responses_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_inquiry_responses_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "cafe_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_inquiry_responses_responderUserId_fkey" FOREIGN KEY ("responderUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
        );

        CREATE INDEX IF NOT EXISTS "cafe_inquiry_responses_inquiryId_idx" ON "cafe_inquiry_responses"("inquiryId");
        CREATE INDEX IF NOT EXISTS "cafe_inquiry_responses_responderUserId_idx" ON "cafe_inquiry_responses"("responderUserId");
        CREATE INDEX IF NOT EXISTS "cafe_inquiry_responses_createdAt_idx" ON "cafe_inquiry_responses"("createdAt");

        DO $$ BEGIN
          CREATE TYPE "LoyaltyProgramStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'SUSPENDED', 'ENDED');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "LoyaltyAccountStatus" AS ENUM ('ACTIVE', 'LEFT', 'SUSPENDED');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "LoyaltyTransactionType" AS ENUM ('EARN', 'REDEEM', 'ADJUSTMENT', 'EXPIRE', 'REVERSAL');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "LoyaltyRewardStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "LoyaltyRedemptionStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'REDEEMED', 'CANCELLED', 'EXPIRED');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          CREATE TYPE "CheckInStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        DO $$ BEGIN
          ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'LOYALTY_ENROLLED';
        EXCEPTION WHEN others THEN null; END $$;

        DO $$ BEGIN
          ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'REWARD_REDEEMED';
        EXCEPTION WHEN others THEN null; END $$;

        CREATE TABLE IF NOT EXISTS "cafe_loyalty_programs" (
          "id" TEXT NOT NULL,
          "cafeId" TEXT NOT NULL,
          "name" VARCHAR(120) NOT NULL,
          "description" TEXT,
          "status" "LoyaltyProgramStatus" NOT NULL DEFAULT 'DRAFT',
          "pointsEnabled" BOOLEAN NOT NULL DEFAULT true,
          "pointsPerVisit" INTEGER NOT NULL DEFAULT 10,
          "minimumRedemptionPoints" INTEGER NOT NULL DEFAULT 50,
          "maxPointsPerDay" INTEGER NOT NULL DEFAULT 50,
          "checkInCooldownHours" INTEGER NOT NULL DEFAULT 12,
          "termsAndConditions" TEXT,
          "startsAt" TIMESTAMP(3),
          "endsAt" TIMESTAMP(3),
          "moderationNotes" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_loyalty_programs_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_loyalty_programs_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "cafe_loyalty_programs_cafeId_key" ON "cafe_loyalty_programs"("cafeId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_programs_cafeId_idx" ON "cafe_loyalty_programs"("cafeId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_programs_status_idx" ON "cafe_loyalty_programs"("status");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_programs_startsAt_idx" ON "cafe_loyalty_programs"("startsAt");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_programs_endsAt_idx" ON "cafe_loyalty_programs"("endsAt");

        CREATE TABLE IF NOT EXISTS "cafe_loyalty_accounts" (
          "id" TEXT NOT NULL,
          "programId" TEXT NOT NULL,
          "userId" TEXT NOT NULL,
          "status" "LoyaltyAccountStatus" NOT NULL DEFAULT 'ACTIVE',
          "pointsBalance" INTEGER NOT NULL DEFAULT 0,
          "lifetimePointsEarned" INTEGER NOT NULL DEFAULT 0,
          "lifetimePointsRedeemed" INTEGER NOT NULL DEFAULT 0,
          "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "leftAt" TIMESTAMP(3),
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_loyalty_accounts_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_loyalty_accounts_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_loyalty_accounts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "cafe_loyalty_accounts_programId_userId_key" ON "cafe_loyalty_accounts"("programId", "userId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_accounts_programId_idx" ON "cafe_loyalty_accounts"("programId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_accounts_userId_idx" ON "cafe_loyalty_accounts"("userId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_accounts_status_idx" ON "cafe_loyalty_accounts"("status");

        CREATE TABLE IF NOT EXISTS "cafe_loyalty_transactions" (
          "id" TEXT NOT NULL,
          "accountId" TEXT NOT NULL,
          "type" "LoyaltyTransactionType" NOT NULL,
          "points" INTEGER NOT NULL,
          "balanceAfter" INTEGER NOT NULL,
          "description" TEXT NOT NULL,
          "reason" TEXT,
          "referenceType" VARCHAR(64),
          "referenceId" VARCHAR(64),
          "idempotencyKey" VARCHAR(128),
          "createdByUserId" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_loyalty_transactions_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_loyalty_transactions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_loyalty_transactions_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "cafe_loyalty_transactions_idempotencyKey_key" ON "cafe_loyalty_transactions"("idempotencyKey");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_transactions_accountId_idx" ON "cafe_loyalty_transactions"("accountId");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_transactions_type_idx" ON "cafe_loyalty_transactions"("type");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_transactions_createdAt_idx" ON "cafe_loyalty_transactions"("createdAt");
        CREATE INDEX IF NOT EXISTS "cafe_loyalty_transactions_referenceType_referenceId_idx" ON "cafe_loyalty_transactions"("referenceType", "referenceId");

        CREATE TABLE IF NOT EXISTS "cafe_rewards" (
          "id" TEXT NOT NULL,
          "programId" TEXT NOT NULL,
          "name" VARCHAR(120) NOT NULL,
          "description" TEXT NOT NULL,
          "pointsCost" INTEGER NOT NULL,
          "status" "LoyaltyRewardStatus" NOT NULL DEFAULT 'ACTIVE',
          "stockLimit" INTEGER,
          "redeemedCount" INTEGER NOT NULL DEFAULT 0,
          "maxPerCustomer" INTEGER,
          "startsAt" TIMESTAMP(3),
          "endsAt" TIMESTAMP(3),
          "termsAndConditions" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_rewards_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_rewards_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE
        );
        CREATE INDEX IF NOT EXISTS "cafe_rewards_programId_idx" ON "cafe_rewards"("programId");
        CREATE INDEX IF NOT EXISTS "cafe_rewards_status_idx" ON "cafe_rewards"("status");
        CREATE INDEX IF NOT EXISTS "cafe_rewards_pointsCost_idx" ON "cafe_rewards"("pointsCost");
        CREATE INDEX IF NOT EXISTS "cafe_rewards_endsAt_idx" ON "cafe_rewards"("endsAt");

        CREATE TABLE IF NOT EXISTS "cafe_reward_redemptions" (
          "id" TEXT NOT NULL,
          "rewardId" TEXT NOT NULL,
          "accountId" TEXT NOT NULL,
          "pointsSpent" INTEGER NOT NULL,
          "status" "LoyaltyRedemptionStatus" NOT NULL DEFAULT 'REQUESTED',
          "redemptionCodeHash" VARCHAR(128),
          "codeHint" VARCHAR(16),
          "notes" TEXT,
          "rejectionReason" TEXT,
          "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "approvedAt" TIMESTAMP(3),
          "redeemedAt" TIMESTAMP(3),
          "cancelledAt" TIMESTAMP(3),
          "expiresAt" TIMESTAMP(3),
          "processedByUserId" TEXT,
          CONSTRAINT "cafe_reward_redemptions_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_reward_redemptions_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "cafe_rewards"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_reward_redemptions_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_reward_redemptions_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
        );
        CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_rewardId_idx" ON "cafe_reward_redemptions"("rewardId");
        CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_accountId_idx" ON "cafe_reward_redemptions"("accountId");
        CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_status_idx" ON "cafe_reward_redemptions"("status");
        CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_requestedAt_idx" ON "cafe_reward_redemptions"("requestedAt");
        CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_expiresAt_idx" ON "cafe_reward_redemptions"("expiresAt");

        CREATE TABLE IF NOT EXISTS "cafe_visit_check_ins" (
          "id" TEXT NOT NULL,
          "programId" TEXT NOT NULL,
          "accountId" TEXT NOT NULL,
          "status" "CheckInStatus" NOT NULL DEFAULT 'PENDING',
          "visitNotes" TEXT,
          "ownerNotes" TEXT,
          "pointsAwarded" INTEGER NOT NULL DEFAULT 0,
          "processedByUserId" TEXT,
          "processedAt" TIMESTAMP(3),
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "cafe_visit_check_ins_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "cafe_visit_check_ins_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_visit_check_ins_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "cafe_loyalty_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "cafe_visit_check_ins_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
        );
        CREATE INDEX IF NOT EXISTS "cafe_visit_check_ins_programId_idx" ON "cafe_visit_check_ins"("programId");
        CREATE INDEX IF NOT EXISTS "cafe_visit_check_ins_accountId_idx" ON "cafe_visit_check_ins"("accountId");
        CREATE INDEX IF NOT EXISTS "cafe_visit_check_ins_status_idx" ON "cafe_visit_check_ins"("status");
        CREATE INDEX IF NOT EXISTS "cafe_visit_check_ins_createdAt_idx" ON "cafe_visit_check_ins"("createdAt");

        DO $$ BEGIN
          CREATE TYPE "DeploymentStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SUCCESS', 'FAILED', 'ROLLED_BACK');
        EXCEPTION WHEN duplicate_object THEN null; END $$;

        CREATE TABLE IF NOT EXISTS "deployment_records" (
          "id" TEXT NOT NULL,
          "deploymentId" TEXT NOT NULL,
          "version" TEXT NOT NULL,
          "environment" TEXT NOT NULL DEFAULT 'production',
          "status" "DeploymentStatus" NOT NULL DEFAULT 'PENDING',
          "migrationStatus" TEXT,
          "healthStatus" TEXT,
          "rollbackStatus" TEXT,
          "details" JSONB,
          "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "completedAt" TIMESTAMP(3),
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "deployment_records_pkey" PRIMARY KEY ("id")
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "deployment_records_deploymentId_key" ON "deployment_records"("deploymentId");
        CREATE INDEX IF NOT EXISTS "deployment_records_status_idx" ON "deployment_records"("status");
        CREATE INDEX IF NOT EXISTS "deployment_records_startedAt_idx" ON "deployment_records"("startedAt");
      `);
      }
    } catch (schemaErr: any) {
      console.warn('[LocalPostgres]: Non-fatal notice during schema sync:', schemaErr.message || schemaErr);
    }

    // Ensure Stage 44 Gift Cards schema tables, columns, and enums exist in local PGlite instance
    try {
      const gcCheck = await pgliteDbInstance.query(`SELECT to_regclass('public.cafe_gift_card_products') AS reg;`);
      if (!gcCheck?.rows?.[0]?.reg) {
        console.log('[LocalPostgres]: cafe_gift_card_products not found. Applying Stage 44 Gift Cards migration SQL...');
        const migrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261104000000_cafe_gift_cards_vouchers/migration.sql');
        if (fs.existsSync(migrationPath)) {
          const migrationSql = fs.readFileSync(migrationPath, 'utf8');
          await pgliteDbInstance.exec(migrationSql);
          console.log('[LocalPostgres]: Stage 44 Gift Cards migration applied successfully.');
        } else {
          console.warn('[LocalPostgres]: Stage 44 migration file not found at:', migrationPath);
        }
      } else {
        // Table exists; ensure codeHint column is at least VARCHAR(16) for ****-XXXX format
        try {
          await pgliteDbInstance.exec('ALTER TABLE "cafe_gift_cards" ALTER COLUMN "codeHint" TYPE VARCHAR(16);');
        } catch (_) {}
      }
    } catch (gcErr: any) {
      console.warn('[LocalPostgres]: Notice during Stage 44 schema sync:', gcErr.message || gcErr);
    }

    // Ensure Stage 45 Store & Merchandise schema tables exist in local PGlite instance
    try {
      const storeCheck = await pgliteDbInstance.query(`SELECT to_regclass('public.cafe_products') AS reg;`);
      if (!storeCheck?.rows?.[0]?.reg) {
        console.log('[LocalPostgres]: cafe_products not found. Applying Stage 45 Store & Merchandise migration SQL...');
        const migrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261112000000_cafe_store_merchandise/migration.sql');
        if (fs.existsSync(migrationPath)) {
          const migrationSql = fs.readFileSync(migrationPath, 'utf8');
          await pgliteDbInstance.exec(migrationSql);
          console.log('[LocalPostgres]: Stage 45 Store & Merchandise migration applied successfully.');
        } else {
          console.warn('[LocalPostgres]: Stage 45 migration file not found at:', migrationPath);
        }
      }
    } catch (storeErr: any) {
      console.warn('[LocalPostgres]: Notice during Stage 45 schema sync:', storeErr.message || storeErr);
    }

    // Ensure acceptedPayments column exists on cafes & cafe_submissions in local PGlite instance
    try {
      await pgliteDbInstance.exec(`
        ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[];
        ALTER TABLE "cafe_submissions" ADD COLUMN IF NOT EXISTS "acceptedPayments" TEXT[] NOT NULL DEFAULT ARRAY['ALL_EWALLETS', 'ALL_CARDS', 'OVER_THE_COUNTER']::TEXT[];
        ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "isOpen247" BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE "cafe_submissions" ADD COLUMN IF NOT EXISTS "isOpen247" BOOLEAN NOT NULL DEFAULT false;
        CREATE INDEX IF NOT EXISTS "cafes_isOpen247_idx" ON "cafes"("isOpen247");
      `);
    } catch (payColErr: any) {
      console.warn('[LocalPostgres]: Notice during acceptedPayments / isOpen247 schema sync:', payColErr.message || payColErr);
    }

    // Ensure Sandbox Payment tables exist in local PGlite instance
    try {
      const sbxCheck = await pgliteDbInstance.query(`SELECT to_regclass('public.cafe_sandbox_payment_configs') AS reg;`);
      if (!sbxCheck?.rows?.[0]?.reg) {
        const sbxMigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261117000000_cafe_sandbox_payments/migration.sql');
        if (fs.existsSync(sbxMigrationPath)) {
          const sbxSql = fs.readFileSync(sbxMigrationPath, 'utf8');
          await pgliteDbInstance.exec(sbxSql);
          console.log('[LocalPostgres]: Sandbox payments migration applied successfully.');
        }
      }
    } catch (sbxErr: any) {
      console.warn('[LocalPostgres]: Notice during sandbox payments schema sync:', sbxErr.message || sbxErr);
    }

    // Ensure Stage 46 Fulfillment, Delivery Tracking, Returns & Refunds tables exist in local PGlite instance
    try {
      const st46Check = await pgliteDbInstance.query(`SELECT to_regclass('public.cafe_return_requests') AS reg;`);
      if (!st46Check?.rows?.[0]?.reg) {
        const st46MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261119000000_stage46_fulfillment_returns/migration.sql');
        if (fs.existsSync(st46MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 46 Fulfillment & Returns migration SQL...');
          const st46Sql = fs.readFileSync(st46MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st46Sql);
          console.log('[LocalPostgres]: Stage 46 migration applied successfully.');
        }
      }
    } catch (st46Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 46 schema sync:', st46Err.message || st46Err);
    }

    // Ensure Stage 47 Support & Disputes Center tables exist in local PGlite instance
    try {
      const st47Check = await pgliteDbInstance.query(`SELECT to_regclass('public.support_cases') AS reg;`);
      if (!st47Check?.rows?.[0]?.reg) {
        const st47MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261120000000_stage47_support_disputes/migration.sql');
        if (fs.existsSync(st47MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 47 Support & Disputes migration SQL...');
          const st47Sql = fs.readFileSync(st47MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st47Sql);
          console.log('[LocalPostgres]: Stage 47 migration applied successfully.');
        }
      }
    } catch (st47Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 47 schema sync:', st47Err.message || st47Err);
    }

    // Ensure Stage 48 Marketing, Campaigns, Coupons & Promotions tables exist in local PGlite instance
    try {
      const st48Check = await pgliteDbInstance.query(`SELECT to_regclass('public.promotional_campaigns') AS reg;`);
      if (!st48Check?.rows?.[0]?.reg) {
        const st48MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261121000000_stage48_marketing_promotions/migration.sql');
        if (fs.existsSync(st48MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 48 Marketing & Promotions migration SQL...');
          const st48Sql = fs.readFileSync(st48MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st48Sql);
          console.log('[LocalPostgres]: Stage 48 migration applied successfully.');
        }
      }
    } catch (st48Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 48 schema sync:', st48Err.message || st48Err);
    }

    // Ensure Stage 49 Cafe Advertising & Sponsored Listings tables exist in local PGlite instance
    try {
      const st49Check = await pgliteDbInstance.query(`SELECT to_regclass('public.advertising_placements') AS reg;`);
      if (!st49Check?.rows?.[0]?.reg) {
        const st49MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261122000000_stage49_cafe_advertising/migration.sql');
        if (fs.existsSync(st49MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 49 Cafe Advertising migration SQL...');
          const st49Sql = fs.readFileSync(st49MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st49Sql);
          console.log('[LocalPostgres]: Stage 49 migration applied successfully.');
        }
      }
    } catch (st49Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 49 schema sync:', st49Err.message || st49Err);
    }

    // Ensure Stage 50 BI Analytics & Reporting tables exist in local PGlite instance
    try {
      const st50Check = await pgliteDbInstance.query(`SELECT to_regclass('public.analytics_reports') AS reg;`);
      if (!st50Check?.rows?.[0]?.reg) {
        const st50MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261123000000_stage50_bi_analytics/migration.sql');
        if (fs.existsSync(st50MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 50 BI Analytics migration SQL...');
          const st50Sql = fs.readFileSync(st50MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st50Sql);
          console.log('[LocalPostgres]: Stage 50 migration applied successfully.');
        }
      }
    } catch (st50Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 50 schema sync:', st50Err.message || st50Err);
    }

    // Ensure Stage 51 Multi-Branch Organizations tables exist in local PGlite instance
    try {
      const st51Check = await pgliteDbInstance.query(`SELECT to_regclass('public.business_organizations') AS reg;`);
      if (!st51Check?.rows?.[0]?.reg) {
        const st51MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261124000000_stage51_multi_branch_organizations/migration.sql');
        if (fs.existsSync(st51MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 51 Multi-Branch Organizations migration SQL...');
          const st51Sql = fs.readFileSync(st51MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st51Sql);
          console.log('[LocalPostgres]: Stage 51 migration applied successfully.');
        }
      }
    } catch (st51Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 51 schema sync:', st51Err.message || st51Err);
    }

    // Ensure Stage 52 Workforce Management & Branch Operations tables exist in local PGlite instance
    try {
      const st52Check = await pgliteDbInstance.query(`SELECT to_regclass('public.staff_branch_assignments') AS reg;`);
      if (!st52Check?.rows?.[0]?.reg) {
        const st52MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261125000000_stage52_workforce_operations/migration.sql');
        if (fs.existsSync(st52MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 52 Workforce & Branch Operations migration SQL...');
          const st52Sql = fs.readFileSync(st52MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st52Sql);
          console.log('[LocalPostgres]: Stage 52 migration applied successfully.');
        }
      }
    } catch (st52Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 52 schema sync:', st52Err.message || st52Err);
    }

    // Ensure Stage 53 Multi-Branch Procurement tables exist in local PGlite instance
    try {
      const st53Check = await pgliteDbInstance.query(`SELECT to_regclass('public.suppliers') AS reg;`);
      if (!st53Check?.rows?.[0]?.reg) {
        const st53MigrationPath = path.resolve(process.cwd(), 'prisma/migrations/20261126000000_stage53_multi_branch_procurement/migration.sql');
        if (fs.existsSync(st53MigrationPath)) {
          console.log('[LocalPostgres]: Applying Stage 53 Multi-Branch Procurement migration SQL...');
          const st53Sql = fs.readFileSync(st53MigrationPath, 'utf8');
          await pgliteDbInstance.exec(st53Sql);
          console.log('[LocalPostgres]: Stage 53 migration applied successfully.');
        }
      }
    } catch (st53Err: any) {
      console.warn('[LocalPostgres]: Notice during Stage 53 schema sync:', st53Err.message || st53Err);
    }

    console.log('[LocalPostgres]: Creating serialized wire-protocol server...');
    localServerInstance = createSerializedPgliteServer(pgliteDbInstance);

    await new Promise<void>((resolve, reject) => {
      localServerInstance!.once('error', async (err: any) => {
        if (err.code === 'EADDRINUSE') {
          console.warn(`[LocalPostgres]: Port ${LOCAL_PG_PORT} was already in use. Checking connectivity...`);
          if (pgliteDbInstance) {
            try {
              await pgliteDbInstance.close();
            } catch (_) {}
            pgliteDbInstance = null;
          }
          localServerInstance = null;
          const isAlive = await checkPortListening(LOCAL_PG_PORT);
          if (isAlive) {
            console.log(`[LocalPostgres]: Port ${LOCAL_PG_PORT} is accessible. Continuing with existing instance.`);
            resolve();
          } else {
            reject(err);
          }
        } else {
          console.error(`[LocalPostgres]: Server error:`, err);
          reject(err);
        }
      });
      localServerInstance!.listen(LOCAL_PG_PORT, '127.0.0.1', () => {
        console.log(`[LocalPostgres]: Embedded PostgreSQL service listening on 127.0.0.1:${LOCAL_PG_PORT}`);
        resolve();
      });
    });

    return LOCAL_DATABASE_URL;
  } catch (err: any) {
    console.error('[LocalPostgres]: Failed to start embedded PostgreSQL:', err);
    throw err;
  } finally {
    isStarting = false;
  }
}

export async function stopLocalPostgresServer(): Promise<void> {
  if (localServerInstance) {
    await new Promise<void>((resolve) => {
      localServerInstance!.close(() => resolve());
    });
    localServerInstance = null;
  }
  if (pgliteDbInstance) {
    try {
      await pgliteDbInstance.close();
    } catch (_) {}
    pgliteDbInstance = null;
  }
}
