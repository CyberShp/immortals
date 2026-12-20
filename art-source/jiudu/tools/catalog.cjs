const path = require('node:path');
const read = (f) => require(path.join(__dirname, '..', f + '.json'));
function catalog() {
  const extend = (prefix, records) =>
    records.map((v) => ({ ...v, style: 'D', file: prefix + '/' + v.file }));
  return {
    style: read('library/style'),
    clips: [
      ...read('library/core').clips,
      ...extend('library/actors', read('library/actors/index').clips),
    ],
    items: extend('library/props', read('library/props/index').items),
    scenes: read('scenes/act-one').scenes,
    usage: read('scenes/usage').scenes,
    maps: read('scenes/maps').maps,
  };
}
module.exports = { catalog };
