import{bm as u}from"./index.js";/**
 * @license lucide-react v0.378.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const b=u("Download",[["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",key:"ih7n3h"}],["polyline",{points:"7 10 12 15 17 10",key:"2ggqvy"}],["line",{x1:"12",x2:"12",y1:"15",y2:"3",key:"1vk2je"}]]);function g(n,t,e){if(!t.length&&!e)return;const o=e??Object.keys(t[0]??{}).map(a=>({key:a,label:a})),l=o.map(a=>p(String(a.label))).join(","),r=t.map(a=>o.map(m=>p(String(a[m.key]??""))).join(",")),i="\uFEFF",s=new Blob([i+[l,...r].join(`
`)],{type:"text/csv;charset=utf-8;"}),d=URL.createObjectURL(s),c=document.createElement("a");c.href=d,c.download=n,document.body.appendChild(c),c.click(),document.body.removeChild(c),URL.revokeObjectURL(d)}function y(n){const t=n.replace(/^\uFEFF/,""),e=[];let o=[],l="",r=!1;for(let i=0;i<t.length;i++){const s=t[i];r?s==='"'&&t[i+1]==='"'?(l+='"',i++):s==='"'?r=!1:l+=s:s==='"'?r=!0:s===","?(o.push(l),l=""):s===`
`||s==="\r"?(s==="\r"&&t[i+1]===`
`&&i++,o.push(l),l="",o.some(d=>d.trim())&&e.push(o),o=[]):l+=s}return o.push(l),o.some(i=>i.trim())&&e.push(o),e}function p(n){return/[",\n]/.test(n)?`"${n.replace(/"/g,'""')}"`:n}function x(n,t){const e=window.open("","_blank","width=900,height=700");e&&(e.document.write(`<!doctype html><html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <title>${f(n)}</title>
  <style>
    body { font-family: 'IBM Plex Sans Arabic', system-ui, sans-serif; padding: 24px; color: #111827; }
    h1, h2, h3 { margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    th, td { border-bottom: 1px solid #E5E7EB; padding: 8px 10px; text-align: start; font-size: 13px; }
    th { background: #F8F9FC; font-weight: 600; }
    .muted { color: #6B7280; font-size: 12px; }
    .right { text-align: end; }
    @media print { @page { margin: 12mm; } }
  </style>
</head>
<body>${t}</body></html>`),e.document.close(),e.onload=()=>{setTimeout(()=>{e.focus(),e.print()},250)})}function f(n){return n.replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t])}export{b as D,x as a,g as d,y as p};
