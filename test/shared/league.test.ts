import { describe, expect, it } from 'vitest';
import { crestFor, groupLabel, parseLeague, teamKey, teamLabel } from '../../src/shared/league';

const PH = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
const U = 'https://liganorte.cl/wp-content/uploads/2025/05/';
const row = (pos: number, team: string, slug: string, crest: string, nums: number[], gfgc: string, form: string) => `
<tr > <td class="jsalcenter" >${pos}</td> <td class="jsNoWrap jsalignleft"> <a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103"><img alt="${team}" class="img-thumbnail lazyload" data-src="${U}${crest}" style="max-width: 20px" title="${team}" width="20" src="${PH}"></a><a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103">${team}</a> </td>
${nums.slice(0, 5).map((n) => `<td class="jsalcenter jsNoWrap"> ${n} </td>`).join(' ')} <td class="jsalcenter jsNoWrap"> ${gfgc} </td> <td class="jsalcenter jsNoWrap"> ${nums[5]} </td>
<td class="jsalcenter jsNoWrap"> <img alt="OTRO SSR" data-src="${U}OTRO.png" src="${PH}"> </td>
<td class="jsalcenter jsNoWrap"> ${form} </td> </tr>`;
const HEAD = '<thead> <tr> <th>Posición</th> <th>Equipos</th> <th>Pts</th> <th>PJ</th> <th>PG</th> <th>PE</th> <th>PP</th> <th>GF-GC</th> <th>Dg</th> <th>Next Match</th> <th>Últimos resultados</th> </tr> </thead>';
const E = '<a class="jstooltip" href="#" title="3:3"><span class="jsform_none match_draw">E</span></a><span class="jsform_none match_quest">?</span>';
const W = '<a class="jstooltip" href="#"><span class="jsform_none match_win">V</span></a><a class="jstooltip" href="#"><span class="jsform_none match_loose">D</span></a>';
const HTML = `<h3>TABLA DE POSICIONES LNF SSR A</h3><div id="joomsport-container">
<h2 class="groups">FINAL DEL AÑO SSR A</h2> <div class="table-responsive"> <table class="table table-striped cansorttbl jsStandings" id="jstable_1"> ${HEAD} <tbody>
${row(1, 'ATL STGO NORTE SSR', 'atl-stgo-norte-ssr', 'ATLSTGONORTEPNG-1.png', [3, 2, 1, 0, 1, 2], '4 - 2', W)}
</tbody> </table> </div>
<h2 class="groups">DECENSOS PARTIDOS IDA</h2> <div class="table-responsive"> <table class="table table-striped cansorttbl jsStandings" id="jstable_5"> ${HEAD} <tbody>
${row(1, 'AGUILAS SSR', 'aguilas-ssr', 'AGUILASPNG-1.png', [1, 1, 0, 1, 0, 0], '3 - 3', E)}
${row(2, 'JUDICIALES SSR', 'judiciales-ssr', 'JUDICIALESPNG-2-150x150.png', [1, 1, 0, 1, 0, 0], '3 - 3', E)}
</tbody> </table> </div></div>
<table class="tablepress"><thead><tr><th>JUGADOR</th></tr></thead><tbody><tr><td>X</td></tr></tbody></table>`;

describe('parseLeague', () => {
  it('lee cada grupo de la tabla con sus equipos, números, escudo y últimos resultados', () => {
    const d = parseLeague(HTML);
    expect(d.groups.map((g) => g.name)).toEqual(['FINAL DEL AÑO SSR A', 'DECENSOS PARTIDOS IDA']);
    expect(d.groups[0].rows[0]).toEqual({ pos: 1, team: 'ATL STGO NORTE SSR', crest: `${U}ATLSTGONORTEPNG-1.png`, pts: 3, pj: 2, pg: 1, pe: 0, pp: 1, gf: 4, gc: 2, dg: 2, form: ['G', 'P'] });
    const [a, j] = d.groups[1].rows;
    expect(a).toMatchObject({ pos: 1, team: 'AGUILAS SSR', pts: 1, pj: 1, pe: 1, gf: 3, gc: 3, dg: 0, form: ['E'] });
    expect(j.crest).toBe(`${U}JUDICIALESPNG-2-150x150.png`);
  });
  it('junta los escudos de todos los equipos por nombre, ignorando el marcador vacío', () => {
    const d = parseLeague(HTML);
    expect(d.crests['AGUILAS SSR']).toBe(`${U}AGUILASPNG-1.png`);
    expect(d.crests['OTRO SSR']).toBe(`${U}OTRO.png`);
    expect(Object.values(d.crests).some((u) => u.startsWith('data:'))).toBe(false);
  });
  it('sin tabla devuelve grupos vacíos', () => {
    expect(parseLeague('<html></html>')).toEqual({ groups: [], crests: {} });
  });
});

describe('nombres de equipos', () => {
  it('compara sin tildes ni sufijo de serie', () => {
    expect(teamKey('AGUILAS SSR')).toBe(teamKey('Águilas'));
    expect(teamLabel('ATL STGO NORTE SSR')).toBe('Atl Stgo Norte');
    expect(groupLabel('DECENSOS PARTIDOS IDA')).toBe('Decensos partidos ida');
  });
  it('encuentra el escudo del rival escrito a mano', () => {
    const c = { 'JUDICIALES SSR': 'j.png', 'REAL ESTOCOLMO SSR': 'r.png' };
    expect(crestFor(c, 'Judiciales')).toBe('j.png');
    expect(crestFor(c, 'Real Estocolmo')).toBe('r.png');
    expect(crestFor(c, 'Bomberos')).toBeNull();
    expect(crestFor(c, '')).toBeNull();
  });
});
