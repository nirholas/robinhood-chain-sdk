// Preloaded by `npm run docs:api` (node --import) so TypeDoc runs on minimatch 11.
//
// minimatch is overridden to 11.x because GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4
// have no 10.x fix, but TypeDoc 0.28 still calls Minimatch#matchOne, which minimatch 11
// made private. TypeDoc only uses it to ask "could this directory hold a match?" for
// each parsed row of a pattern, which the public match(path, partial = true) answers
// across all rows at once. TypeDoc forks its CLI with the parent's exec args, so this
// preload reaches the child process too.
import { Minimatch } from 'minimatch'

if (typeof Minimatch.prototype.matchOne !== 'function') {
  Object.defineProperty(Minimatch.prototype, 'matchOne', {
    configurable: true,
    writable: true,
    value(fileParts, _row, partial = false) {
      return this.match(fileParts.join('/'), partial)
    },
  })
}
