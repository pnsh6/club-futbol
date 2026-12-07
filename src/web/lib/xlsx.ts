import { formatRut, normalizeRut } from '../../shared/rut';
import { searchKey } from '../../shared/search';
import type { ImportRow, Position, RosterResponse } from '../../shared/types';
import { formatDate } from '../labels';

export const TEMPLATE_HEADERS = [
  'RUT', 'Nombres', 'Apellidos', 'Fecha de nacimiento', 'Fecha de ingreso', 'Teléfono', 'Correo', 'Posición principal', 'Apoderado', 'Teléfono apoderado', 'Parentesco apoderado', 'Instagram',
];
const FIELD_BY_HEADER: Record<string, keyof ImportRow> = {
  rut: 'rut', nombres: 'firstNames', apellidos: 'lastNames', 'fecha de nacimiento': 'birthDate', 'fecha de ingreso': 'joinedOn',
  telefono: 'phone', correo: 'email', 'posicion principal': 'primaryPosition', apoderado: 'guardianName',
  'telefono apoderado': 'guardianPhone', 'parentesco apoderado': 'guardianRelation', instagram: 'instagram',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Fecha de Excel (número de serie, Date o texto) → AAAA-MM-DD. Si no se reconoce, devuelve el texto tal cual. */
export function toIsoDate(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  if (typeof v === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${pad(Number(m[2]))}-${pad(Number(m[3]))}`;
  return s;
}

const text = (v: unknown) => (v === null || v === undefined ? '' : v instanceof Date ? toIsoDate(v) : String(v).trim());

/** Hoja como arreglo 2D (primera fila = encabezados) → filas para importar. Omite filas vacías. */
export function sheetToImportRows(data: unknown[][], positions: Position[]): ImportRow[] {
  if (!data.length) return [];
  const fields = data[0].map((h) => FIELD_BY_HEADER[searchKey(text(h))]);
  const byName = new Map(positions.flatMap((p) => [[searchKey(p.name), p.code], [searchKey(p.code), p.code]]));
  const rows: ImportRow[] = [];
  data.slice(1).forEach((raw, idx) => {
    if (!raw || raw.every((c) => text(c) === '')) return;
    const row: Record<string, string | number> = {};
    fields.forEach((f, i) => {
      if (!f) return;
      const v = raw[i];
      row[f] = f === 'birthDate' || f === 'joinedOn' ? toIsoDate(v) : text(v);
    });
    if (row.primaryPosition) row.primaryPosition = byName.get(searchKey(String(row.primaryPosition))) ?? row.primaryPosition;
    for (const k of Object.keys(row)) if (row[k] === '') delete row[k];
    row.sourceRow = idx + 2;
    rows.push(row as unknown as ImportRow);
  });
  return rows;
}

export async function readImportFile(file: File, positions: Position[]): Promise<ImportRow[]> {
  const { readSheet } = await import('read-excel-file/browser');
  const data = (await readSheet(file)) as unknown[][];
  return sheetToImportRows(data, positions);
}

export function rosterToSheet(r: RosterResponse): (string | number | null)[][] {
  return [
    [`Nómina ${r.category.name} · Temporada ${r.season.name}`],
    [],
    ['Dorsal', 'Nombre', 'RUT', 'Fecha de nacimiento', 'N° inscripción', 'Tipo'],
    ...r.rows.map((x) => [x.shirtNumber, x.fullName, normalizeRut(x.rut) ? formatRut(x.rut) : x.rut, formatDate(x.birthDate), x.leagueRegistrationNo, x.role === 'principal' ? 'Principal' : 'Adicional']),
  ];
}

async function save(data: unknown[][], fileName: string) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await (writeExcelFile as any)(data).toFile(fileName);
}

export const downloadRoster = (r: RosterResponse) => save(rosterToSheet(r), `nomina-${searchKey(r.category.name).replace(/ /g, '-')}-${r.season.name}.xlsx`);
export const downloadTemplate = () =>
  save([TEMPLATE_HEADERS, ['12.345.678-5', 'Juan', 'Pérez Soto', '10-04-1998', '01-03-2024', '+56911111111', 'juan@correo.cl', 'Delantero centro', '', '', '', '@juanperez']], 'plantilla-jugadores.xlsx');
