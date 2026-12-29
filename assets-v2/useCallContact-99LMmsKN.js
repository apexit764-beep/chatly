import{bl as a,cu as c,cy as r}from"./index.js";import{x as u,o as p}from"./useNumbersStore-BmPBGkL7.js";/**
 * @license lucide-react v0.378.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const h=a("ArrowDownUp",[["path",{d:"m3 16 4 4 4-4",key:"1co6wj"}],["path",{d:"M7 20V4",key:"1yoxec"}],["path",{d:"m21 8-4-4-4 4",key:"1c9v7m"}],["path",{d:"M17 4v16",key:"7dpous"}]]),m=o=>`+${o.replace(/\D/g,"")}`;function l(){const o=c().has("numbers.use"),n=u(e=>e.numbers.some(s=>p(s)&&s.caps.includes("voice"))),t=r(e=>e.openPhone);return!o||!n?null:e=>t({to:m(e),tab:"keypad"})}export{h as A,l as u};
