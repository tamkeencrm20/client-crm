import * as XLSX from 'xlsx-js-style';
import dayjs from 'dayjs';
import { bilingual, formatNumber } from './format.js';

/**
 * One salesperson's report, as an Excel workbook.
 *
 * Five sheets rather than one long dump of leads. The first answers "how did
 * they do" at a glance; the rest are the evidence behind it, each a plain
 * table a manager can sort, filter and paste into a message. The previous
 * version was a single sheet of raw lead rows with the agent's name repeated
 * on every line, which is a database export, not a report.
 *
 * Written with xlsx-js-style rather than plain `xlsx`: the community build of
 * SheetJS writes values and widths but silently drops every font, fill and
 * border, so a styled header there comes out as unformatted text.
 */

/* ---- the look, in one place so every sheet matches ---- */

const BRAND = '006473';
const INK = '0F172A';
const MUTED = '64748B';
const LINE = 'E2E8F0';
const BAND = 'F8FAFC';
const BAD = 'E11D48';

const border = (colour = LINE) => {
  const side = { style: 'thin', color: { rgb: colour } };
  return { top: side, bottom: side, left: side, right: side };
};

const TITLE = {
  font: { name: 'Calibri', sz: 16, bold: true, color: { rgb: INK } },
  alignment: { horizontal: 'right', vertical: 'center' },
};

const SUBTITLE = {
  font: { name: 'Calibri', sz: 10, color: { rgb: MUTED } },
  alignment: { horizontal: 'right', vertical: 'center' },
};

const HEAD = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: BRAND } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: border(BRAND),
};

const CELL = {
  font: { name: 'Calibri', sz: 11, color: { rgb: INK } },
  alignment: { horizontal: 'right', vertical: 'center' },
  border: border(),
};

const CELL_BAND = { ...CELL, fill: { patternType: 'solid', fgColor: { rgb: BAND } } };

const NUM = { ...CELL, alignment: { horizontal: 'center', vertical: 'center' } };
const NUM_BAND = { ...CELL_BAND, alignment: { horizontal: 'center', vertical: 'center' } };

const LATE = {
  ...NUM,
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: BAD } },
};

const SECTION = {
  font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: BRAND } },
  fill: { patternType: 'solid', fgColor: { rgb: 'EAF2F3' } },
  alignment: { horizontal: 'right', vertical: 'center' },
  border: border(),
};

const KPI_LABEL = {
  font: { name: 'Calibri', sz: 11, color: { rgb: MUTED } },
  alignment: { horizontal: 'right', vertical: 'center' },
  border: border(),
};

const KPI_VALUE = {
  font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: BRAND } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border: border(),
};

/** Excel's own date format, so the cell sorts and filters as a date. */
const DATE_FMT = 'yyyy-mm-dd hh:mm';

/** A real Date cell, not text — text dates cannot be sorted or compared. */
const dateCell = (value, style) =>
  value ? { v: dayjs(value).toDate(), t: 'd', z: DATE_FMT, s: style } : { v: '—', t: 's', s: style };

/**
 * Turn rows of {value, style} into a sheet, with the header frozen, a filter
 * on the header row, and alternating row shading.
 */
function sheetFrom({ title, subtitle, columns, rows, filter = true }) {
  const aoa = [];
  const styled = [];

  const push = (cells) => {
    aoa.push(cells.map((c) => (c && typeof c === 'object' && 'v' in c ? c.v : c)));
    styled.push(cells);
  };

  push([{ v: title, s: TITLE }]);
  if (subtitle) push([{ v: subtitle, s: SUBTITLE }]);
  push([]);

  const headerRow = aoa.length;
  push(columns.map((c) => ({ v: c.label, s: HEAD })));
  rows.forEach((cells, i) => push(cells.map((c) => applyBand(c, i))));

  const ws = XLSX.utils.aoa_to_sheet(aoa.map((r) => r.map((v) => (v === undefined ? '' : v))));

  // aoa_to_sheet drops the style objects; put them back cell by cell.
  styled.forEach((cells, r) => {
    cells.forEach((cell, c) => {
      if (!cell || typeof cell !== 'object') return;
      const ref = XLSX.utils.encode_cell({ r, c });
      const target = ws[ref];
      if (!target) return;
      if (cell.s) target.s = cell.s;
      if (cell.t) target.t = cell.t;
      if (cell.z) target.z = cell.z;
      if (cell.t === 'd') target.v = cell.v;
    });
  });

  ws['!cols'] = columns.map((c) => ({ wch: c.width ?? 16 }));
  ws['!rows'] = aoa.map((_, i) => ({ hpt: i === 0 ? 24 : i === headerRow ? 22 : 18 }));
  // The title spans the table so it reads as one heading, not a stray cell.
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, columns.length - 1) } }];
  if (subtitle) ws['!merges'].push({ s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, columns.length - 1) } });

  /*
    Sort and filter handles on the header row. Freezing it as well would be
    the obvious companion, but frozen panes are a paid SheetJS feature and
    neither `!freeze` nor `!views` does anything in this build — so there is
    no line here pretending to set one.
  */
  if (filter && rows.length > 0) {
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range(
        { r: headerRow, c: 0 },
        { r: headerRow + rows.length, c: columns.length - 1 },
      ),
    };
  }

  return ws;
}

/** Every other row shaded, so a wide line is still readable across. */
function applyBand(cell, index) {
  if (!cell || typeof cell !== 'object' || index % 2 === 0) return cell;
  if (cell.s === CELL) return { ...cell, s: CELL_BAND };
  if (cell.s === NUM) return { ...cell, s: NUM_BAND };
  return cell;
}

/**
 * Build and download the workbook.
 *
 * The download starts immediately; nothing is returned.
 */
export function downloadAgentWorkbook({ data, range, locale, t }) {
  const { agent, totals, series, bySource, waiting } = data;
  const period = `${range.from} — ${range.to}`;
  const who = [t(`roles.${agent.role}`, agent.role), agent.branch && bilingual(agent.branch.name, locale)]
    .filter(Boolean)
    .join(' · ');

  const wb = XLSX.utils.book_new();

  /* ---- 1. the summary ---- */
  const kpi = (label, value) => [
    { v: label, s: KPI_LABEL },
    { v: value, s: KPI_VALUE },
  ];

  /*
    Two groups, and the sheet says which is which.

    The first six are for the chosen period. The last three are the backlog
    as it stands right now and do not move with the filter — reading "12
    late" as "12 late last March" is exactly the misunderstanding a flat list
    of nine numbers would invite.
  */
  const summary = sheetFrom({
    title: agent.name,
    subtitle: `${who}  ·  ${period}`,
    // Nine fixed metrics: nothing to sort or filter.
    filter: false,
    columns: [
      { label: t('agent.metric'), width: 30 },
      { label: t('agent.value'), width: 18 },
    ],
    rows: [
      [{ v: t('agent.forPeriod', { period }), s: SECTION }, { v: '', s: SECTION }],
      kpi(t('dashboard.totalLeads'), totals.leads),
      kpi(t('dashboard.enrolled'), totals.enrolled),
      kpi(t('agent.conversion'), `${formatNumber(totals.conversion, 'en')}%`),
      kpi(t('status.contacted'), totals.contacted),
      kpi(t('dashboard.avgResponse'), `${totals.avgResponseMinutes} ${t('common.min')}`),
      kpi(t('dashboard.revenue'), totals.revenue),
      [{ v: t('agent.asOfNow'), s: SECTION }, { v: '', s: SECTION }],
      kpi(t('agent.lateLeads'), waiting.counts.late),
      kpi(t('agent.overdueFollowUps'), waiting.counts.followUps),
      kpi(t('dashboard.openLeads'), waiting.counts.open),
    ],
  });
  XLSX.utils.book_append_sheet(wb, summary, t('agent.sheetSummary'));

  /* ---- 2. day by day ---- */
  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom({
      title: t('agent.overTime'),
      subtitle: period,
      columns: [
        { label: t('agent.date'), width: 14 },
        { label: t('agent.leadsCount'), width: 12 },
        { label: t('dashboard.enrolled'), width: 12 },
      ],
      rows: series.map((d) => [
        { v: d.date, s: CELL },
        { v: d.leads, s: NUM },
        { v: d.enrolled, s: NUM },
      ]),
    }),
    t('agent.sheetDaily'),
  );

  /* ---- 3. where the leads came from ---- */
  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom({
      title: t('agent.bySource'),
      subtitle: period,
      columns: [
        { label: t('leads.source'), width: 22 },
        { label: t('agent.leadsCount'), width: 12 },
        { label: t('dashboard.enrolled'), width: 12 },
        { label: t('agent.conversion'), width: 14 },
      ],
      rows: bySource.map((s) => [
        { v: t(`source.${s.source}`, s.source), s: CELL },
        { v: s.leads, s: NUM },
        { v: s.enrolled, s: NUM },
        { v: s.leads ? Math.round((s.enrolled / s.leads) * 1000) / 10 / 100 : 0, s: NUM, z: '0.0%' },
      ]),
    }),
    t('agent.sheetBySource'),
  );

  /* ---- 4 & 5. what is still waiting ---- */
  const asOfNow = t('agent.asOfNow');

  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom({
      title: `${t('agent.lateLeads')} (${waiting.counts.late})`,
      subtitle: asOfNow,
      columns: [
        { label: t('team.name'), width: 26 },
        { label: t('leads.phone'), width: 20 },
        { label: t('leads.source'), width: 18 },
        { label: t('agent.assignedAt'), width: 20 },
        { label: t('agent.waitingHours'), width: 14 },
      ],
      rows: waiting.late.map((l) => [
        { v: l.fullName || '—', s: CELL },
        { v: l.phone || '—', s: CELL },
        { v: t(`source.${l.source}`, l.source), s: CELL },
        dateCell(l.assignedAt, CELL),
        { v: hoursSince(l.assignedAt), s: LATE, z: '0.0' },
      ]),
    }),
    t('agent.sheetLate'),
  );

  XLSX.utils.book_append_sheet(
    wb,
    sheetFrom({
      title: `${t('agent.overdueFollowUps')} (${waiting.counts.followUps})`,
      subtitle: asOfNow,
      columns: [
        { label: t('team.name'), width: 26 },
        { label: t('leads.phone'), width: 20 },
        { label: t('leads.status'), width: 18 },
        { label: t('agent.dueAt'), width: 20 },
        { label: t('agent.overdueDays'), width: 14 },
      ],
      rows: waiting.followUps.map((l) => [
        { v: l.fullName || '—', s: CELL },
        { v: l.phone || '—', s: CELL },
        { v: t(`status.${l.status}`, l.status), s: CELL },
        dateCell(l.nextFollowUpAt, CELL),
        { v: daysSince(l.nextFollowUpAt), s: LATE, z: '0.0' },
      ]),
    }),
    t('agent.sheetFollowUps'),
  );

  // Arabic opens right-to-left: the first column lands under the right edge,
  // where a reader of this file expects it.
  wb.Workbook = { Views: [{ RTL: locale === 'ar' }] };

  /*
    The period goes in the file name, not the download date.

    Everything in this workbook except the two "waiting" sheets is whatever
    range was on screen when the button was pressed — pick last month and
    that is what comes out. Two reports pulled on the same day for different
    months would otherwise land in Downloads with the same name, one
    overwriting the other, and nothing inside the file visible from the
    folder to tell them apart.
  */
  const safeName = agent.name.replace(/[\\/:*?"<>|]/g, '').trim();
  XLSX.writeFile(wb, `${safeName} ${range.from}_${range.to}.xlsx`, { compression: true });


}

const hoursSince = (d) => (d ? Math.round(dayjs().diff(dayjs(d), 'minute') / 6) / 10 : 0);
const daysSince = (d) => (d ? Math.round(dayjs().diff(dayjs(d), 'hour') / 2.4) / 10 : 0);
