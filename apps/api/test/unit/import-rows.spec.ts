import * as ExcelJS from "exceljs";

import {
  csvToTable,
  decodeCsv,
  excelCellText,
  MAX_IMPORT_ROWS,
  parseStudentRows,
  zipUnpackedSize,
} from "../../src/students/import-rows";

describe("csvToTable", () => {
  it("guesses the delimiter and keeps quoted commas and newlines", () => {
    expect(csvToTable("\uFEFFa,b\r\n\"c, d\",e")).toEqual([["a", "b"], ["c, d", "e"]]);
    expect(csvToTable("a;b;c\n1;2;3")).toEqual([["a", "b", "c"], ["1", "2", "3"]]);
    expect(csvToTable("أحمد\tمحمد\n")).toEqual([["أحمد", "محمد"]]);
    expect(csvToTable('"say ""hi""",x')).toEqual([['say "hi"', "x"]]);
  });
});

describe("parseStudentRows", () => {
  it("finds the columns by their titles, in Arabic or English", () => {
    const out = parseStudentRows([
      ["هاتف ولي الأمر", "اسم الطالب", "اسم ولي الأمر"],
      ["0999 111 222", "أحمد محمد", "محمد"],
    ]);
    expect(out.rows).toEqual([{ name: "أحمد محمد", guardianName: "محمد", guardianPhone: "0999 111 222" }]);
  });

  it("without a header reads name, guardian, phone in that order", () => {
    const out = parseStudentRows([["علي خالد", "خالد", "+963 999"], ["", ""], ["سعيد"]]);
    expect(out.rows).toEqual([{ name: "علي خالد", guardianName: "خالد", guardianPhone: "+963 999" }, { name: "سعيد" }]);
  });

  it("skips too-short names and drops phones that aren't phone numbers", () => {
    const out = parseStudentRows([["name", "phone"], ["أ", "0999"], ["Omar Ali", "call me"]]);
    expect(out.rows).toEqual([{ name: "Omar Ali" }]);
    expect(out.skipped).toEqual([{ line: 2, reason: "name" }]);
    expect(out.droppedPhones).toEqual([3]);
  });

  it("stops at the most students one import may add", () => {
    const table = Array.from({ length: MAX_IMPORT_ROWS + 2 }, (_, i) => [`طالب ${i}`]);
    const out = parseStudentRows(table);
    expect(out.rows).toHaveLength(MAX_IMPORT_ROWS);
    expect(out.skipped.filter((s) => s.reason === "tooMany")).toHaveLength(2);
  });

  it("doesn't take a first student whose name holds اسم (باسم, قاسم) for a header", () => {
    const out = parseStudentRows([["باسم أحمد", "أحمد", "0999111222"], ["قاسم علي", "", ""]]);
    expect(out.rows.map((r) => r.name)).toEqual(["باسم أحمد", "قاسم علي"]);
  });

  it("doesn't read a serial-number column as the guardian's phone", () => {
    const out = parseStudentRows([
      ["الرقم", "اسم الطالب", "رقم ولي الأمر"],
      ["1", "طالب أول", "0999111222"],
    ]);
    expect(out.rows[0]).toEqual({ name: "طالب أول", guardianPhone: "0999111222" });
  });
});

describe("zipUnpackedSize", () => {
  it("unpacks an .xlsx to measure it, stops past the cap, and refuses what isn't a zip", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("s").addRow(["name"]);
    const xlsx = Buffer.from(await workbook.xlsx.writeBuffer());
    const size = zipUnpackedSize(xlsx, 5_000_000);
    expect(size).toBeGreaterThan(xlsx.length);
    expect(zipUnpackedSize(xlsx, 100)).toBe(101);
    expect(zipUnpackedSize(Buffer.from("hello, this is not a zip file at all"), 100)).toBeNull();
  });
});

describe("decodeCsv", () => {
  it("reads UTF-8, and Arabic Windows text from a plain Excel CSV", () => {
    expect(decodeCsv(Buffer.from("اسم,هاتف", "utf8"))).toBe("اسم,هاتف");
    expect(decodeCsv(Buffer.from([0xc7, 0xd3, 0xe3]))).toBe("اسم");
  });
});

describe("parseStudentRows headers", () => {
  it("reads الطالب and الإسم as the name column", () => {
    expect(parseStudentRows([["الطالب", "ولي الأمر"], ["طالب أول", "أبوه"]]).rows).toEqual([
      { name: "طالب أول", guardianName: "أبوه" },
    ]);
    expect(parseStudentRows([["الإسم"], ["طالب تاني"]]).rows).toEqual([{ name: "طالب تاني" }]);
  });

  it("takes a row naming only the guardian and phone as a header, not a student", () => {
    expect(parseStudentRows([["الاسم الكامل", "ولي الأمر", "الهاتف"], ["طالب", "أبوه", "0999111222"]]).rows).toHaveLength(1);
    expect(parseStudentRows([["المشارك", "ولي الأمر", "الهاتف"], ["طالب", "أبوه", "0999111222"]]).rows).toEqual([
      { name: "طالب", guardianName: "أبوه", guardianPhone: "0999111222" },
    ]);
  });
});

describe("excelCellText", () => {
  it("puts back the leading zero Excel drops from a phone typed as a number", () => {
    expect(excelCellText(999123456, "999123456")).toBe("0999123456");
    expect(excelCellText(12, "12")).toBe("12");
    expect(excelCellText("0999123456", "0999123456")).toBe("0999123456");
  });
});

describe("parseStudentRows without a header", () => {
  it("doesn't take a first student named ولي الدين for a header", () => {
    const out = parseStudentRows([["ولي الدين أحمد", "محمد أحمد", "0999123456"], ["طالب تاني", "", ""]]);
    expect(out.rows[0]).toEqual({ name: "ولي الدين أحمد", guardianName: "محمد أحمد", guardianPhone: "0999123456" });
    expect(parseStudentRows([["ولي الدين", "أبوه"]]).rows).toEqual([{ name: "ولي الدين", guardianName: "أبوه" }]);
  });
});
