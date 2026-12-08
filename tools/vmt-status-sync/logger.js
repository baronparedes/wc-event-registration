import fs from 'node:fs';
import path from 'node:path';

export function formatRunTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
}

export function createRunLogger({ logFilePath = null } = {}) {
  let fileReady = false;

  function appendLine(level, message) {
    if (!logFilePath) return;
    try {
      if (!fileReady) {
        fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
        fileReady = true;
      }
      fs.appendFileSync(
        logFilePath,
        `[${new Date().toISOString()}] [${level}] ${message}\n`,
        'utf-8',
      );
    } catch {
      // Never fail a sync run due to local log file write errors
    }
  }

  return {
    logFilePath,
    info(message) {
      console.log(message);
      appendLine('INFO', message);
    },
    warn(message) {
      console.warn(message);
      appendLine('WARN', message);
    },
    error(message) {
      console.error(message);
      appendLine('ERROR', message);
    },
  };
}
