// Before anything goes live: is the game whole, does it stand on its own, and does every link lead somewhere?   node .github/check.mjs
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const HOME = 'https://dionnedeh.github.io/Iris-Signs/', ZIP = 'docs/iris-signs.zip', MB = 1048576
const wrong = [], hash = text => createHash('sha256').update(text).digest('base64'), read = f => existsSync(f) ? readFileSync(f, 'utf8') : (wrong.push(f + ' is missing'), '')
const game = read('docs/play/index.html'), front = read('docs/index.html'), style = read('docs/style.css'), readme = read('README.md'), licences = read('docs/LICENSES.txt')

// The game: whole, locked to its own script, and silent towards other sites
const policy = game.match(/Content-Security-Policy" content="([^"]*)"/)?.[1] ?? '', from = game.lastIndexOf('\n<script>') + 9, to = game.indexOf('</script>', from), script = game.slice(from, to)
if (from < 9 || to < 0 || !policy.includes(`script-src 'sha256-${hash(script)}'`)) wrong.push('the security policy does not fit the script, so the game would be dead')
if (!policy.startsWith("default-src 'none'") || /connect-src|https?:|\*|unsafe/.test(policy)) wrong.push('the security policy lets the game reach other sites')
if (!/<\/body>\s*<\/html>\s*$/.test(game)) wrong.push('the game is cut short')
const packs = [...game.matchAll(/<script type="text\/plain" data-pack="([a-z]+)" data-part="\d+">([A-Za-z0-9+/=]*)<\/script>/g)]; if (new Set(packs.map(p => p[1])).size < 8 || packs.some(p => p[2].length % 4 || !p[2].length)) wrong.push('the game has lost some of its scans')
const around = (game.slice(0, from) + game.slice(to)).replace(/<script type="text\/plain"[^>]*>[^<]*/g, ''); if (/<(script|img|link|iframe|video|audio)[^>]+(src|href)=["']?(https?:)?\/\//i.test(around)) wrong.push('the game loads something from another site')
if (/\b__(qa|QA__|bake)\b|\/home\/\w|\/Users\/\w|\/tmp\/|[A-Z]:\\+Users|\bH\d+_C\b/.test(around + script)) wrong.push("something for testing, or a path from somebody's computer, is inside the game")
const version = game.match(/<meta name="version" content="(\d+\.\d+\.\d+)">/)?.[1]; if (!version) wrong.push('the game does not say which version it is'); else if (!readme.includes(`version ${version} `) || !front.includes(`Version ${version}. `)) wrong.push(`README.md and the front page have to name version ${version}`)
for (const who of ['three.js authors', 'Mapbox', 'Garrett Johnson', 'David Hoskins', 'Amazon', 'Old Standard Project Authors', 'B612 Project Authors', 'Poly Haven']) if (!licences.includes(who)) wrong.push('docs/LICENSES.txt does not name ' + who)

// The front page: no script, one style sheet, nothing from elsewhere, and what a shared link shows
if (/<script|<style|\sstyle=|\son[a-z]+=/i.test(front)) wrong.push('the front page should hold no script and no style of its own')
if (!front.includes(`Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; media-src 'self'; font-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'"`)) wrong.push('the front page has another security policy')
for (const [, link] of front.matchAll(/(?:src|srcset|poster)="([^"]+)"/g)) if (/^([a-z]+:|\/\/)/i.test(link)) wrong.push(`the front page loads ${link} from elsewhere`)
for (const [, link] of style.matchAll(/url\(([^)]+)\)/g)) if (/^["']?([a-z]+:|\/\/)/i.test(link) || !existsSync(join('docs', link))) wrong.push(`style.css asks for ${link}, which is not here`)
for (const tag of ['og:title', 'og:description', 'og:image:alt']) if (!front.includes(`property="${tag}"`)) wrong.push('the front page has no ' + tag)
if (!front.includes(`property="og:url" content="${HOME}"`) || !front.includes(`rel="canonical" href="${HOME}"`) || !front.includes(`property="og:image" content="${HOME}cover.jpg"`)) wrong.push('the front page names another address than its own')

// The trailer: both sizes last as long as the page says, and begin to play before they are loaded
const said = front.match(/aria-label="The trailer, (\d+) seconds"/)?.[1]; if (!said || !front.includes(`>${said} seconds, `)) wrong.push('the front page has to say twice, and alike, how long the trailer is')
for (const f of ['docs/trailer.mp4', 'docs/trailer-small.mp4']) {
  if (!existsSync(f)) { wrong.push(f + ' is missing'); continue } const film = readFileSync(f), at = film.indexOf('mvhd'), long = at < 0 || film[at + 4] ? 0 : film.readUInt32BE(at + 20) / film.readUInt32BE(at + 16)
  if (Math.round(long) !== +said) wrong.push(`${f} lasts ${long.toFixed(1)} seconds, and the front page says ${said}`); if (film.indexOf('moov') > film.indexOf('mdat')) wrong.push(f + ' has to be loaded whole before it plays (ffmpeg -movflags +faststart)')
}

// Every link to a file. The ZIP is packed after this check
for (const [file, text] of [['README.md', readme], ['docs/index.html', front]]) for (const [, a, b] of text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href|poster)="([^"]+)"/g)) {
  const [bare, mark] = (a || b).split('#'); let f = bare.replace(/\?.*/, '')
  if (f.startsWith(HOME)) f = 'docs/' + f.slice(HOME.length); else if (/^[a-z]+:/i.test(f)) continue; else f = f ? join(dirname(file), f) : file
  if (f === ZIP) continue; if (f.endsWith('/')) f += 'index.html'
  if (!existsSync(f) || statSync(f).isDirectory()) wrong.push(`${file} points at ${f}, which is not here`); else if (mark && f.endsWith('.html') && !read(f).includes(`id="${mark}"`)) wrong.push(`${file} points at #${mark}, which ${f} does not have`)
}
let all = 0; for (const f of readdirSync('.', { recursive: true })) if (!f.startsWith('.git/') && statSync(f).isFile()) { const { size } = statSync(f); if (f.startsWith('docs/')) all += size; if (size > 95 * MB) wrong.push(f + ' is too large for GitHub') }

if (wrong.length) { console.error('Not ready:\n- ' + [...new Set(wrong)].join('\n- ')); process.exit(1) }
console.log(`Ready: version ${version} is whole, loads nothing from elsewhere, every link leads somewhere, and docs/ holds ${Math.round(all / MB)} MB`)
