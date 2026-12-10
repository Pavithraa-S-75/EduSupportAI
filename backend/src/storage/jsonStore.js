const fs = require('node:fs/promises');
const path = require('node:path');

const dataDirectory = path.resolve(process.env.EDUSUPPORT_DATA_DIR || path.join(__dirname, '../../data'));
const queues = new Map();

function assertCollection(collection) {
  if (!/^[a-z][a-z-]*$/.test(collection)) throw new Error('Invalid storage collection');
}

async function ensureDirectory() {
  await fs.mkdir(dataDirectory, { recursive: true });
}

async function read(collection) {
  assertCollection(collection);
  await ensureDirectory();
  const file = path.join(dataDirectory, `${collection}.json`);
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  let records;
  try {
    records = JSON.parse(raw);
    if (!Array.isArray(records)) throw new SyntaxError('Expected a JSON array');
  } catch (error) {
    const backup = `${file}.corrupt-${Date.now()}`;
    await fs.rename(file, backup);
    throw new Error(`Invalid ${collection} JSON moved to ${path.basename(backup)}: ${error.message}`);
  }
  return records;
}

async function write(collection, records) {
  assertCollection(collection);
  if (!Array.isArray(records)) throw new TypeError('Storage values must be arrays');
  await ensureDirectory();
  const file = path.join(dataDirectory, `${collection}.json`);
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify(records, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true });
    throw error;
  }
}

function update(collection, mutator) {
  const previous = queues.get(collection) || Promise.resolve();
  const current = previous.catch(() => {}).then(async () => {
    const records = await read(collection);
    const result = await mutator(records);
    await write(collection, records);
    return result;
  });
  queues.set(collection, current);
  return current.finally(() => {
    if (queues.get(collection) === current) queues.delete(collection);
  });
}

module.exports = { read, write, update, dataDirectory };
