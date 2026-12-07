import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCSV, csvLine } from "../lib/csv";
test("CSV parses BOM, CRLF, quoted commas, multiline cells and escaped quotes", () => {
  assert.deepEqual(
    parseCSV('\uFEFFname,notes\r\n"Ali, Ahmed","Line 1\r\n""Quoted"""\r\n'),
    [{ name: "Ali, Ahmed", notes: 'Line 1\r\n"Quoted"' }],
  );
  assert.deepEqual(parseCSV("name,section\nAli,\n"), [
    { name: "Ali", section: "" },
  ]);
});
test("CSV rejects ambiguous headers, malformed quotes and mismatched columns", () => {
  for (const input of [
    "a,a\n1,2",
    "a,b\n1",
    'a\n"open',
    'a\n"closed"bad',
    'a\na"b',
  ])
    assert.throws(() => parseCSV(input));
});
test("CSV export escapes cells and neutralizes spreadsheet formulas", () => {
  assert.equal(
    csvLine(["=1+1", "a,b", 'a"b', null]),
    '"\'=1+1","a,b","a""b",""\r\n',
  );
  assert.deepEqual(
    parseCSV(csvLine(["name", "notes"]) + csvLine(["Ali", "line\n2"])),
    [{ name: "Ali", notes: "line\n2" }],
  );
});
