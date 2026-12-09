function f(t,e,n){if(!e.length)return;const o=Object.keys(e[0]??{}).map(l=>({key:l,label:l})),r=o.map(l=>p(String(l.label))).join(","),a=e.map(l=>o.map(m=>p(String(l[m.key]??""))).join(",")),s="\uFEFF",i=new Blob([s+[r,...a].join(`
`)],{type:"text/csv;charset=utf-8;"}),d=URL.createObjectURL(i),c=document.createElement("a");c.href=d,c.download=t,document.body.appendChild(c),c.click(),document.body.removeChild(c),URL.revokeObjectURL(d)}function h(t){const e=t.replace(/^\uFEFF/,""),n=[];let o=[],r="",a=!1;for(let s=0;s<e.length;s++){const i=e[s];a?i==='"'&&e[s+1]==='"'?(r+='"',s++):i==='"'?a=!1:r+=i:i==='"'?a=!0:i===","?(o.push(r),r=""):i===`
`||i==="\r"?(i==="\r"&&e[s+1]===`
`&&s++,o.push(r),r="",o.some(d=>d.trim())&&n.push(o),o=[]):r+=i}return o.push(r),o.some(s=>s.trim())&&n.push(o),n}function p(t){return/[",\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t}function b(t,e){const n=window.open("","_blank","width=900,height=700");n&&(n.document.write(`<!doctype html><html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <title>${u(t)}</title>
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
<body>${e}</body></html>`),n.document.close(),n.onload=()=>{setTimeout(()=>{n.focus(),n.print()},250)})}function u(t){return t.replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e])}export{b as a,f as d,h as p};
