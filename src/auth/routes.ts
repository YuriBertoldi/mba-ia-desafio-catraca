import type { FastifyInstance } from 'fastify';
import { html } from '../lib/html.js';
import { field, sendHtml } from '../lib/http.js';
import { layout } from '../lib/layout.js';
import { createSession, deleteSession, SESSION_COOKIE, SESSION_TTL_MS } from './session.js';
import { createUser, EmailTakenError, findUserByEmail, type User } from './users.js';
import { verifyPassword } from '../lib/password.js';

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function signupPage(user: User | null, values: { name: string; email: string }, errors: string[] = []) {
  return layout({
    title: 'Criar conta',
    user,
    body: html`<h1>Criar conta de participante</h1>
      ${errors.length ? html`<ul class="error" id="errors">${errors.map((e) => html`<li>${e}</li>`)}</ul>` : ''}
      <form method="post" action="/signup">
        <label>Nome <input name="name" value="${values.name}" required></label>
        <label>E-mail <input name="email" type="email" value="${values.email}" required></label>
        <label>Senha (mínimo ${MIN_PASSWORD} caracteres) <input name="password" type="password" required></label>
        <button type="submit">Criar conta</button>
      </form>
      <p>Já tem conta? <a href="/login">Entrar</a></p>`,
  });
}

function loginPage(user: User | null, email: string, error?: string) {
  return layout({
    title: 'Entrar',
    user,
    body: html`<h1>Entrar</h1>
      ${error ? html`<p class="error" id="error">${error}</p>` : ''}
      <form method="post" action="/login">
        <label>E-mail <input name="email" type="email" value="${email}" required></label>
        <label>Senha <input name="password" type="password" required></label>
        <button type="submit">Entrar</button>
      </form>
      <p>Não tem conta? <a href="/signup">Cadastre-se</a></p>`,
  });
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const startSession = async (reply: import('fastify').FastifyReply, user: User) => {
    const token = await createSession(user.id);
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
    });
    return reply.redirect(user.role === 'organizer' ? '/organizer/events' : '/', 303);
  };

  app.get('/signup', async (request, reply) => sendHtml(reply, signupPage(request.user, { name: '', email: '' })));

  app.post('/signup', async (request, reply) => {
    const name = field(request.body, 'name');
    const email = field(request.body, 'email');
    const password = field(request.body, 'password');
    const errors: string[] = [];
    if (!name) errors.push('Informe o nome');
    if (!EMAIL_PATTERN.test(email)) errors.push('Informe um e-mail válido');
    if (password.length < MIN_PASSWORD) errors.push(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres`);
    if (errors.length) return sendHtml(reply, signupPage(request.user, { name, email }, errors), 422);
    try {
      const user = await createUser({ name, email, password, role: 'participant' });
      return startSession(reply, user);
    } catch (error) {
      if (error instanceof EmailTakenError) {
        return sendHtml(reply, signupPage(request.user, { name, email }, ['E-mail já cadastrado']), 422);
      }
      throw error;
    }
  });

  app.get('/login', async (request, reply) => sendHtml(reply, loginPage(request.user, '')));

  app.post('/login', async (request, reply) => {
    const email = field(request.body, 'email');
    const password = field(request.body, 'password');
    const user = email ? await findUserByEmail(email) : null;
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return sendHtml(reply, loginPage(request.user, email, 'E-mail ou senha inválidos'), 401);
    }
    return startSession(reply, { id: user.id, name: user.name, email: user.email, role: user.role });
  });

  app.post('/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await deleteSession(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.redirect('/', 303);
  });
}
