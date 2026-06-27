const apiBase = window.location.protocol === 'file:' ? 'http://localhost:3000' : '';

function setMessage(elementId, message, type) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.classList.remove('error', 'success');
  if (type) {
    el.classList.add(type);
  }
}

function toggleForm() {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  if (loginForm && registerForm) {
    loginForm.classList.toggle('active');
    registerForm.classList.toggle('active');

    setMessage('loginMessage', '', '');
    setMessage('registerMessage', '', '');

    if (loginForm.classList.contains('active')) {
      document.getElementById('loginUsername').focus();
    } else {
      document.getElementById('registerUsername').focus();
    }
  }
}

function storeSession(token, username) {
  localStorage.setItem('token', token);
  localStorage.setItem('username', username);

  localStorage.setItem('turnwiseAuthToken', token);
  localStorage.setItem('turnwiseAuthUser', username);
}

async function login() {
  const username = String(document.getElementById('loginUsername')?.value || '').trim();
  const password = String(document.getElementById('loginPassword')?.value || '').trim();

  setMessage('loginMessage', '', '');

  if (!username || !password) {
    setMessage('loginMessage', 'Enter username and password.', 'error');
    return;
  }

  try {
    const response = await fetch(`${apiBase}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}`);
    }

    storeSession(data.token, data.user.username);
    window.location.href = 'index.html';
  } catch (error) {
    setMessage('loginMessage', error.message || 'Login failed.', 'error');
  }
}

async function register() {
  const username = String(document.getElementById('registerUsername')?.value || '').trim();
  const password = String(document.getElementById('registerPassword')?.value || '').trim();

  setMessage('registerMessage', '', '');

  if (!username || !password) {
    setMessage('registerMessage', 'Enter username and password.', 'error');
    return;
  }

  try {
    const response = await fetch(`${apiBase}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}`);
    }

    setMessage('registerMessage', 'Registration successful. You can login now.', 'success');
    const loginUser = document.getElementById('loginUsername');
    if (loginUser && !loginUser.value) {
      loginUser.value = username;
    }
  } catch (error) {
    setMessage('registerMessage', error.message || 'Registration failed.', 'error');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const loginBtn = document.getElementById('loginBtn');
  const registerBtn = document.getElementById('registerBtn');

  if (loginBtn) {
    loginBtn.addEventListener('click', login);
  }

  if (registerBtn) {
    registerBtn.addEventListener('click', register);
  }

  const savedUser = localStorage.getItem('username') || localStorage.getItem('turnwiseAuthUser') || '';
  const loginUserInput = document.getElementById('loginUsername');
  if (savedUser && loginUserInput && !loginUserInput.value) {
    loginUserInput.value = savedUser;
  }
});
