import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function extract(file, start, end) {
  const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}

const parse = Function("return " + extract("injects/index.js",
  "function parseDownloadHistory(", "let pendingDownloadedFileIds"))();
const mergeSource = extract("assets/index.ts-qnr4TIc5.js",
  "async function mergeDownloadHistory(", "function registerDownloadStorageHandlers()");

function harness(initial) {
  let tail = Promise.resolve();
  const locks = {
    request(name, options, work) {
      assert.equal(name, "storage.local.downloadedFilesId");
      assert.equal(options.mode, "exclusive");
      const result = tail.then(work);
      tail = result.catch(() => {});
      return result;
    },
  };
  const local = {
    ids: initial, writes: 0,
    async get(key) {
      assert.equal(key, "downloadedFilesId");
      if (this.readFailure) throw Error("read");
      return { downloadedFilesId: this.ids };
    },
    async set(values) {
      assert.deepEqual(Object.keys(values), ["downloadedFilesId"]);
      this.writes++;
      if (this.writeFailure) throw Error("quota");
      this.ids = values.downloadedFilesId;
    },
  };
  local.merge = Function(
    "chrome",
    "navigator",
    "createStorageLockName",
    "return " + mergeSource,
  )(
    { storage: { local } },
    { locks },
    (key) => "storage.local." + key,
  );
  return local;
}

test("large history survives overlapping import, concurrent append and replay", async () => {
  const original = Array.from({ length: 300001 }, (_, index) => String(index));
  const backup = JSON.stringify({ count: original.length, ids: original });
  const restored = harness([]);
  assert.equal((await restored.merge(parse(backup, "json"), true)).imported, original.length);
  assert.deepEqual(restored.ids, original);
  const db = harness(original);
  const ids = parse('{"count":5,"ids":[300000,300001,"300001",null,"10_20"]}', "json");
  const [, result] = await Promise.all([db.merge(["300002"]), db.merge(ids, true),
    db.merge(["300001", "300003"], true)]);
  assert.deepEqual(result, { imported: 2, duplicates: 2, invalid: 1, total: 300004 });
  assert.deepEqual(await db.merge(ids, true),
    { imported: 0, duplicates: 4, invalid: 1, total: 300005 });
  assert.deepEqual(db.ids.slice(0, original.length), original);
  assert.deepEqual(db.ids.slice(-4), ["300002", "300001", "10_20", "300003"]);
  assert.equal(db.writes, 3);
});

test("export formats preserve adjacent large integers and leading zeros", async () => {
  const ids = parse('{"count":3,"ids":[9007199254740992,9007199254740993,"007"]}', "json");
  assert.deepEqual(ids, ["9007199254740992", "9007199254740993", "007"]);
  assert.deepEqual(parse('\uFEFFid_json\r\n"9007199254740992"\r\n"9007199254740993"\r\n"""007"""\r\n', "csv"), ids);
  const db = harness([7, "7"]);
  await db.merge([...ids, "7"], true);
  assert.deepEqual(db.ids, [7, ...ids]);
});

test("malformed backups fail before writing and invalid rows are counted", async () => {
  const db = harness(["1", "1"]);
  for (const text of ["", "{", "[]", '{"count":2,"ids":[1]}', '{"ids":"1"}'])
    assert.throws(() => parse(text, "json"));
  for (const text of ["id\n1", 'id_json\n"1"\n"2","3"', 'id_json\n"1"\n"bad"'])
    assert.throws(() => parse(text, "csv"));
  const invalid = parse('{"count":6,"ids":[false,{},null,"",-1,1.5]}', "json");
  assert.deepEqual(await db.merge(invalid, true),
    { imported: 0, duplicates: 0, invalid: 6, total: 2 });
  assert.equal(db.writes, 0);
});

test("failed reads and failed writes preserve history and release the lock", async () => {
  const db = harness(["42"]);
  db.readFailure = true;
  await assert.rejects(db.merge(["43"], true), /read/);
  db.readFailure = false;
  db.writeFailure = true;
  await assert.rejects(db.merge(["43"], true), /quota/);
  await assert.rejects(db.merge(["44"]), /quota/);
  assert.deepEqual(db.ids, ["42"]);
  db.writeFailure = false;
  await db.merge(["45"]);
  assert.deepEqual(db.ids, ["42", "45"]);
});
