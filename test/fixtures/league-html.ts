// HTML mínimo con la forma real de liganorte.cl (JoomSport + TablePress).
const PH = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=';
export const U = 'https://liganorte.cl/wp-content/uploads/2025/05/';
const row = (pos: number, team: string, slug: string, crest: string, nums: number[], gfgc: string, form: string) => `
<tr > <td class="jsalcenter" >${pos}</td> <td class="jsNoWrap jsalignleft"> <a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103"><img alt="${team}" class="img-thumbnail lazyload" data-src="${U}${crest}" style="max-width: 20px" title="${team}" width="20" src="${PH}"></a><a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103">${team}</a> </td>
${nums.slice(0, 5).map((n) => `<td class="jsalcenter jsNoWrap"> ${n} </td>`).join(' ')} <td class="jsalcenter jsNoWrap"> ${gfgc} </td> <td class="jsalcenter jsNoWrap"> ${nums[5]} </td>
<td class="jsalcenter jsNoWrap"> <img alt="OTRO SSR" data-src="${U}OTRO.png" src="${PH}"> </td>
<td class="jsalcenter jsNoWrap"> ${form} </td> </tr>`;
const HEAD = '<thead> <tr> <th>Posición</th> <th>Equipos</th> <th>Pts</th> <th>PJ</th> <th>PG</th> <th>PE</th> <th>PP</th> <th>GF-GC</th> <th>Dg</th> <th>Next Match</th> <th>Últimos resultados</th> </tr> </thead>';
const E = '<a class="jstooltip" href="#" title="3:3"><span class="jsform_none match_draw">E</span></a><span class="jsform_none match_quest">?</span>';
const W = '<a class="jstooltip" href="#"><span class="jsform_none match_win">V</span></a><a class="jstooltip" href="#"><span class="jsform_none match_loose">D</span></a>';
export const HTML = `<h3>TABLA DE POSICIONES LNF SSR A</h3><div id="joomsport-container">
<h2 class="groups">FINAL DEL AÑO SSR A</h2> <div class="table-responsive"> <table class="table table-striped cansorttbl jsStandings" id="jstable_1"> ${HEAD} <tbody>
${row(1, 'ATL STGO NORTE SSR', 'atl-stgo-norte-ssr', 'ATLSTGONORTEPNG-1.png', [3, 2, 1, 0, 1, 2], '4 - 2', W)}
</tbody> </table> </div>
<h2 class="groups">DECENSOS PARTIDOS IDA</h2> <div class="table-responsive"> <table class="table table-striped cansorttbl jsStandings" id="jstable_5"> ${HEAD} <tbody>
${row(1, 'AGUILAS SSR', 'aguilas-ssr', 'AGUILASPNG-1.png', [1, 1, 0, 1, 0, 0], '3 - 3', E)}
${row(2, 'JUDICIALES SSR', 'judiciales-ssr', 'JUDICIALESPNG-2-150x150.png', [1, 1, 0, 1, 0, 0], '3 - 3', E)}
</tbody> </table> </div></div>
<table class="tablepress"><thead><tr><th>JUGADOR</th></tr></thead><tbody><tr><td>X</td></tr></tbody></table>`;

const H3 = (t: string) => `<div class="gdlr-item-title-head"><h3 class="gdlr-item-title gdlr-skin-title gdlr-skin-border">${t}</h3><div class="clear"></div></div>`;
const team = (cls: string, name: string, slug: string) => `<td class="tdminwdt ${cls}"> <div> <div class="tdminembl"> <a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103"><img alt="${name}" data-src="${U}${slug}.png" width="20"></a> </div> <div class="js_div_particName"><a href="https://liganorte.cl/joomsport_team/${slug}/?sid=5103">${name}</a></div> </div> </td>`;
const match = (time: string | null, home: [string, string], score: string, away: [string, string], slug: string, venue: string | null) => `<tr> ${time ? `<td class="jsmatchtime"> <span>${time}</span> </td>` : '<td class="jsmatchtime"> </td>'} ${team('jstdhometeam', ...home)} <td class="jsvalignmdl jscenter jsNoWrap"> <div class="jsScoreDiv " data-toggle2="tooltip"><a class="" href="https://liganorte.cl/joomsport_match/${slug}/">${score}</a></div> </td> ${team('jstdawayteam', ...away)} <td class="jsmatchvenue"> ${venue ? `<div> <div> <a href="https://liganorte.cl/joomsport_venue/cancha-${venue}/"> <span>C${venue}</span> <img> </a> </div> </div>` : ''} </td> </tr> <tr> <td class="jsseason-container" colspan="5"> </td> </tr>`;
const dateRow = (d: string) => `<tr> <td colspan="5"> <div class="jsmatchdate"> ${d} </div> </td> </tr>`;
const AG: [string, string] = ['AGUILAS SSR', 'aguilas-ssr'], JU: [string, string] = ['JUDICIALES SSR', 'judiciales-ssr'], AP: [string, string] = ['APLICACION SSR', 'aplicacion-ssr'], DR: [string, string] = ['DRUIDA SSR', 'druida-a-ssr'];
const tp = (id: number, head: string[], rows: string[][]) => `<table id="tablepress-${id}" class="tablepress"> <thead> <tr class="row-1">${head.map((h) => `<th>${h}</th>`).join('')}</tr> </thead> <tbody class="row-striping">${rows.map((r, i) => `<tr class="row-${i + 2}">${r.map((c, j) => `<td class="column-${j + 1}">${c}</td>`).join('')}</tr>`).join('')}</tbody> </table>`;
export const FULL = `${H3('TABLA DE POSICIONES LNF SSR A')}${HTML}
${H3('RESULTADOS')}<div class="jsmatchcont"><table><tr><td><div class="jsmatchdate"> 01-01-2026 10:00 </div></td></tr></table></div>
${H3('FIXTURE')}<div id="joomsport-container"><div class="jsmatchcont"><table width="100%">
${dateRow('05-12-2026')}${match('09:50', JU, '3 - 3', AG, 'liga-norte-ssr-a-judiciales-ssr-vs-aguilas-ssr', '2')}${match('09:50', DR, '2 - 2', AP, 'druida-vs-aplicacion', '8')}
${dateRow('19-12-2026')}${match('10:50', AG, ' v ', JU, 'liga-norte-ssr-a-aguilas-ssr-vs-judiciales-ssr', '7')}${match(null, AP, ' v ', DR, 'aplicacion-vs-druida', null)}
</table></div></div>
${H3('GOLEADORES')}<div>${tp(16, ['JUGADOR', 'EQUIPO', 'GOLES'], [['RODRIGO CASTRO F', 'DISIDENTES SSR', '19'], ['GONZALO NUÑEZ R', 'AGUILAS SSR', '4']])}</div>
${H3('AMARILLAS')}<div>${tp(17, ['JUGADOR', 'EQUIPO', 'TA'], [['EDUARDO MANZO R', 'AGUILAS SSR', '1'], ['⁠FELIPE DÍAZ F', 'DRUIDA SSR', '1']])}</div>
${H3('EXPULSADOS')}<div>${tp(18, ['JUGADOR', 'EQUIPO', 'CASTIGO', 'FECHA TR', 'REGRESO', 'ESTADO', 'MOTIVO'], [['MARIO LAGOS V', 'AGUILAS SSR', '2', '13', '16', 'EXPULSADO', 'Expulsado en fecha 13: Doble amarilla.'], ['JORGE CARO V.', 'REAL ESTOCOLMO SSR', '900', '12', '913', 'EXPULSADO', 'EXPULSADO DE LA LIGA']])}</div>
${H3('PROGRAMACION')}<div class="jsmatchcont"><table>${dateRow('05-12-2026')}${match('09:50', JU, '3 - 3', AG, 'dup', '2')}</table></div>`;

