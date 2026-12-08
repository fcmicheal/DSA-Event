import { login, signup } from '../api.js';

const forms = [
  { form: document.querySelector('#login-form'), submit: login },
  { form: document.querySelector('#signup-form'), submit: signup }
];

function destination(role) {
  return role === 'organizer' ? '/organizer.html' : '/tickets.html';
}

for (const { form, submit } of forms) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const message = form.querySelector('[role="alert"]');
    const formData = new FormData(form);
    const body = Object.fromEntries(formData.entries());
    message.textContent = '';
    button.disabled = true;
    button.textContent = 'Please wait…';
    try {
      const session = await submit(body);
      window.location.assign(destination(session.user.role));
    } catch (error) {
      message.textContent = error.message || 'Unable to complete your request.';
    } finally {
      button.disabled = false;
      button.textContent = submit === login ? 'Log in' : 'Sign up';
    }
  });
}
