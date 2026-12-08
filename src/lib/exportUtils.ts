export interface ExportColumn<T> {
  header: string;
  accessor: (row: T) => string | number;
}

function escapeXml(value: string | number): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportToExcel<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  sheetName: string,
  fileName: string
): void {
  const headerCells = columns
    .map(
      (col) =>
        `<Cell ss:StyleID="header"><Data ss:Type="String">${escapeXml(col.header)}</Data></Cell>`
    )
    .join('');

  const dataRows = rows
    .map((row) => {
      const cells = columns
        .map((col) => {
          const val = col.accessor(row);
          const isNum = typeof val === 'number' && Number.isFinite(val);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(val)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const safeSheet = escapeXml(sheetName.slice(0, 31) || 'Report');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F2942" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob(['\uFEFF', xml], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printReportAsPdf(title: string, subtitle: string, htmlTable: string): void {
  const printArea = document.getElementById('wms-print-root');
  if (!printArea) {
    window.print();
    return;
  }
  printArea.innerHTML = `
    <div style="font-family: 'Sarabun', sans-serif; padding: 24px; color: #0F172A;">
      <div style="border-bottom: 2px solid #0F2942; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end;">
        <div>
          <div style="font-size: 12px; color: #475569; font-weight: 600;">69319100018.Test — ระบบจัดการสต็อกและคลังสินค้า</div>
          <h1 style="font-size: 20px; font-weight: 700; margin: 4px 0 0 0; color: #0F2942;">${title}</h1>
        </div>
        <div style="font-size: 12px; color: #475569;">${subtitle}</div>
      </div>
      ${htmlTable}
    </div>
  `;
  window.print();
}
