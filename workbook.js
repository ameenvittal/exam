import { zipSync, strToU8 } from "fflate";

// Inline strings keep names and registration codes literal, including leading zeros.
const escapeXml = (value) =>
  String(value)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function column(n) {
  let name = "";
  for (n++; n; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
export function workbook(headers, records) {
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const types = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const links = (items) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    items
      .map(
        ([type, target], i) =>
          '<Relationship Id="rId' +
          (i + 1) +
          '" Type="' +
          rel +
          "/" +
          type +
          '" Target="' +
          target +
          '"/>',
      )
      .join("") +
    "</Relationships>";
  const rows = [headers, ...records]
    .map((values, i) => {
      const cells = values
        .map((v, j) => {
          if (v == null) return "";
          const addr = column(j) + (i + 1);
          const date = v instanceof Date;
          const style = i === 0 ? 1 : date ? 2 : 0;
          const numeric = date || typeof v === "number";
          // Excel dates are timezone-free. Shift UTC to IST before converting to days.
          const value = date
            ? (v.getTime() + 330 * 60000) / 86400000 + 25569
            : v;
          return (
            '<c r="' +
            addr +
            '" s="' +
            style +
            '" t="' +
            (numeric ? "n" : "inlineStr") +
            '">' +
            (numeric
              ? "<v>" + value + "</v>"
              : '<is><t xml:space="preserve">' +
                escapeXml(value) +
                "</t></is>") +
            "</c>"
          );
        })
        .join("");
      return (
        '<row r="' +
        (i + 1) +
        '" ht="' +
        (i ? 20 : 28) +
        '" customHeight="1">' +
        cells +
        "</row>"
      );
    })
    .join("");
  const cols = headers
    .map((label, i) => {
      const width = Math.min(
        55,
        Math.max(
          label.length + 6,
          ...records.map((row) =>
            row[i] instanceof Date
              ? 29
              : Array.from(String(row[i] ?? "")).length + 4,
          ),
        ),
      );
      return (
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        width +
        '" customWidth="1"/>'
      );
    })
    .join("");
  const files = {
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      types +
      'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      types +
      'styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
      types +
      'worksheet+xml"/></Types>',
    "_rels/.rels": links([["officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Candidates" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": links([
      ["worksheet", "worksheets/sheet1.xml"],
      ["styles", "styles.xml"],
    ]),
    "xl/styles.xml":
      '<styleSheet xmlns="' +
      ns +
      '"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd mmm yyyy h:mm:ss AM/PM"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB4101E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>' +
      cols +
      "</cols><sheetData>" +
      rows +
      '</sheetData><autoFilter ref="A1:' +
      column(headers.length - 1) +
      (records.length + 1) +
      '"/></worksheet>',
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, text]) => [path, strToU8(text)]),
    ),
  );
}
