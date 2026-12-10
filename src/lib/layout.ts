import type { User } from '../auth/users.js';
import { html, type SafeHtml } from './html.js';

const STYLE = `
body{font-family:system-ui,sans-serif;max-width:960px;margin:0 auto;padding:0 16px;color:#1d1d1f}
header{display:flex;gap:16px;align-items:center;border-bottom:1px solid #ddd;padding:12px 0;margin-bottom:16px}
header nav{display:flex;gap:12px;align-items:center;flex:1}
header form{margin:0}
.brand{font-weight:700;text-decoration:none;color:#b3261e}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee}
.error{color:#b3261e}.flash{background:#eef6ee;padding:8px 12px;border-radius:4px}
.sold-out{color:#b3261e;font-weight:600}
section{border:1px solid #e5e5e5;border-radius:6px;padding:12px 16px;margin:12px 0}
label{display:block;margin:6px 0}input{padding:4px 6px}
dl#panel{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}dl#panel div{background:#f7f7f7;padding:8px;border-radius:4px}
dt{font-size:.85em;color:#555}dd{margin:0;font-size:1.3em;font-weight:600}
`;

export function layout(opts: { title: string; user: User | null; body: SafeHtml; flash?: string | null }): SafeHtml {
  const { title, user, body, flash } = opts;
  const nav = user
    ? html`
        ${user.role === 'organizer'
          ? html`<a href="/organizer/events">Área do organizador</a>`
          : html`<a href="/my-tickets">Meus ingressos</a>`}
        <span>Olá, ${user.name}</span>
        <form method="post" action="/logout"><button type="submit">Sair</button></form>`
    : html`<a href="/login">Entrar</a> <a href="/signup">Cadastrar</a>`;
  return html`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Catraca</title>
<style>${STYLE}</style>
</head>
<body>
<header><a class="brand" href="/">Catraca</a><nav><a href="/">Vitrine</a>${nav}</nav></header>
<main>
${flash ? html`<div id="flash" class="flash">${flash}</div>` : ''}
${body}
</main>
</body>
</html>`;
}

export function errorPage(user: User | null, title: string, message: string): SafeHtml {
  return layout({ title, user, body: html`<h1>${title}</h1><p class="error" id="error">${message}</p>` });
}
