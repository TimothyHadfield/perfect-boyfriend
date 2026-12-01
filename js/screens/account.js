// Account: sign up / sign in / sign out only. App settings live in Settings.
import { esc, topbar, banner, help, openEditor, closeEditor } from '../ui.js';
import { hasData } from '../logic/backup.js';
import { download } from './settings.js';

function render({ S }) {
  const i = S.info;
  let status;
  if (i.status === 'connecting') status = 'Connecting…';
  else if (!i.uid) status = 'Not connected.';
  else if (i.anonymous) status = `Guest ${help('Sign up so your data stays safe if this phone is lost.')}`;
  else status = `Signed in as <b>${esc(i.email)}</b>`;
  const form = i.uid && !i.anonymous
    ? `<button class="btn" id="acct-signout">Sign out</button>`
    : `<form class="form" id="acct-form" autocomplete="on">
        <label class="field"><span>Email</span><input id="acct-email" type="email" autocomplete="username" inputmode="email" required></label>
        <label class="field"><span>Password</span><input id="acct-pass" type="password" autocomplete="current-password" minlength="6" required></label>
        <div class="btn-row">
          <button class="btn btn-primary" type="submit" data-mode="up">Sign up</button>
          <button class="btn" type="submit" data-mode="in">Sign in</button>
        </div>
      </form>`;
  return `${topbar('Account', '', true)}${banner(i)}
    <div class="pane"><div class="narrow">
      <p class="acct-status">${status}</p>
      ${form}
      <p class="form-msg" id="acct-msg" role="status"></p>
    </div></div>`;
}

// Signing in switches to another account and leaves the guest one behind, so a guest with data is asked first.
function askFirst(S, backend, go) {
  openEditor(`<header class="editor-head">
      <button type="button" class="link-btn" data-cancel>Cancel</button>
      <h2>Sign in</h2>
      <span class="acct-head-gap"></span>
    </header>
    <div class="form">
      <p class="acct-ask">Your guest data won't come with you. Save a backup, then restore it in Settings after you sign in.</p>
      <div class="btn-col">
        <button type="button" class="btn btn-primary" data-ask-save>Save a backup</button>
        <button type="button" class="btn" data-ask-go>Continue</button>
      </div>
      <p class="form-msg" data-ask-msg role="status"></p>
    </div>`, (wrap) => {
    wrap.querySelector('[data-ask-save]').onclick = () => {
      let t;
      try { t = download(S, backend) || ''; } catch (err) { t = "Couldn't make the file."; console.warn(err); }
      wrap.querySelector('[data-ask-msg]').textContent = t;
    };
    wrap.querySelector('[data-ask-go]').onclick = () => { closeEditor(); go(); };
  });
}

// Wait a moment for a slow first load; if it still isn't here, ask anyway (an unread account isn't an empty one).
async function guestAtRisk(S, backend) {
  const loaded = () => S.datesLoaded && S.profileLoaded && backend.listsLoaded();
  for (let i = 0; i < 30 && S.info.anonymous && !hasData(S, backend.LISTS) && !loaded(); i++) await new Promise((r) => setTimeout(r, 100));
  return !!(S.info.uid && S.info.anonymous) && (hasData(S, backend.LISTS) || !loaded());
}

function bind(root, { S, backend }) {
  const msg = root.querySelector('#acct-msg');
  const out = root.querySelector('#acct-signout');
  if (out) out.onclick = async () => {
    try { await backend.signOut(); } catch (err) { msg.textContent = backend.friendlyError(err); }
  };
  const form = root.querySelector('#acct-form');
  if (!form) return;
  let mode = 'up';
  form.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { mode = b.dataset.mode; }; });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const email = form.querySelector('#acct-email').value.trim();
    const pass = form.querySelector('#acct-pass').value;
    const how = mode;
    const say = (t, bad) => { const m = document.getElementById('acct-msg'); if (m) { m.textContent = t; m.classList.toggle('is-error', !!bad); } };
    say(how === 'up' ? 'Signing up…' : 'Signing in…');
    const run = async () => {
      say(how === 'up' ? 'Signing up…' : 'Signing in…');
      try {
        if (how === 'up') await backend.signUp(email, pass);
        else await backend.signIn(email, pass);
        // the shell re-renders on the sign-in change
      } catch (err) { say(backend.friendlyError(err), true); }
    };
    if (how === 'in' && await guestAtRisk(S, backend)) { say(''); askFirst(S, backend, run); } else await run();
  };
}

export default { key: 'account', title: 'Account', sub: true, render, bind };
