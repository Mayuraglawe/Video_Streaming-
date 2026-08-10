/**
 * auth.js — JWT Session Auth Module for Stream Draft
 * Connects frontend to auth-service running at localhost:8085
 *
 * Storage strategy: sessionStorage (token lives for browser tab lifetime)
 * Keys:
 *   jwt_token    – raw JWT string
 *   jwt_username – display name from auth response
 *   jwt_expires  – expiry timestamp in ms (Date.now() style)
 */

const AUTH_API = 'http://localhost:8085/auth';

const Auth = (() => {

    // ── Storage helpers ──────────────────────────────────────────────────────

    function saveSession(data) {
        const expiresAt = Date.now() + data.expiresIn;
        sessionStorage.setItem('jwt_token',    data.token);
        sessionStorage.setItem('jwt_username', data.username);
        sessionStorage.setItem('jwt_expires',  expiresAt);
    }

    function clearSession() {
        sessionStorage.removeItem('jwt_token');
        sessionStorage.removeItem('jwt_username');
        sessionStorage.removeItem('jwt_expires');
    }

    function getToken() {
        return sessionStorage.getItem('jwt_token');
    }

    function getUsername() {
        return sessionStorage.getItem('jwt_username');
    }

    function isExpired() {
        const exp = sessionStorage.getItem('jwt_expires');
        if (!exp) return true;
        return Date.now() > parseInt(exp, 10);
    }

    function isLoggedIn() {
        return !!getToken() && !isExpired();
    }

    // ── API calls ────────────────────────────────────────────────────────────

    async function login(email, password) {
        const res = await fetch(`${AUTH_API}/login`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ email, password }),
        });

        if (!res.ok) {
            const msg = res.status === 401 ? 'Invalid email or password.' : `Auth error (${res.status}).`;
            throw new Error(msg);
        }

        const data = await res.json();
        saveSession(data);
        return data;
    }

    async function register(username, email, password) {
        const res = await fetch(`${AUTH_API}/register`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ username, email, password }),
        });

        if (!res.ok) {
            const text = await res.text().catch(() => '');
            const msg  = res.status === 400
                ? (text || 'Username or email already exists.')
                : `Registration failed (${res.status}).`;
            throw new Error(msg);
        }

        const data = await res.json();
        saveSession(data);
        return data;
    }

    async function fetchMe() {
        const token = getToken();
        if (!token) return null;

        const res = await fetch(`${AUTH_API}/me`, {
            headers: { 'Authorization': `Bearer ${token}` },
        });

        if (!res.ok) return null;
        return res.json();
    }

    function logout() {
        clearSession();
        window.location.href = 'login.html';
    }

    // ── Navbar auto-wiring ───────────────────────────────────────────────────

    function wireNavbar() {
        const navLinks  = document.querySelector('.nav-links');
        const actionsDiv = document.querySelector('.navbar .actions');
        if (!navLinks) return;

        const loginNavLink = Array.from(navLinks.querySelectorAll('.nav-link'))
            .find(a => a.textContent.trim() === 'Login');

        if (isLoggedIn()) {
            const username = getUsername() || 'User';

            if (loginNavLink) {
                loginNavLink.textContent  = `\u{1F464} ${username}`;
                loginNavLink.href         = '#';
                loginNavLink.style.color      = 'var(--color-primary-fixed)';
                loginNavLink.style.fontWeight = 'bold';
                loginNavLink.title = 'Click to logout';
                loginNavLink.addEventListener('click', (e) => {
                    e.preventDefault();
                    clearSession();
                    window.location.reload();
                });
            }

            if (actionsDiv) {
                const ctaBtn = actionsDiv.querySelector('a');
                if (ctaBtn) {
                    ctaBtn.textContent = 'LOGOUT';
                    ctaBtn.href        = '#';
                    ctaBtn.style.backgroundColor = 'var(--color-surface-variant)';
                    ctaBtn.style.color            = 'var(--color-on-surface)';
                    ctaBtn.addEventListener('click', (e) => {
                        e.preventDefault();
                        logout();
                    });
                }
            }
        } else {
            if (loginNavLink) {
                loginNavLink.textContent = 'Login';
                loginNavLink.href = 'login.html';
            }
        }
    }

    return { login, register, fetchMe, logout, isLoggedIn, getToken, getUsername, wireNavbar };
})();


// ── Page-specific init ───────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {

    Auth.wireNavbar();

    // ── Login page ──────────────────────────────────────────────────────────
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        if (Auth.isLoggedIn()) window.location.href = 'index.html';

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            // The HTML input id is "username" but the backend expects email
            const emailEl    = document.getElementById('username');
            const passwordEl = document.getElementById('password');
            const errorDiv   = document.getElementById('login-error');
            const btn        = loginForm.querySelector('.btn-submit');
            const btnSpan    = btn.querySelector('span');

            btnSpan.textContent  = 'Authenticating\u2026';
            btn.disabled         = true;
            errorDiv.textContent = '';
            errorDiv.style.display = 'none';

            try {
                await Auth.login(emailEl.value.trim(), passwordEl.value);

                btnSpan.textContent  = '\u2713 Access Granted';
                btn.style.background = 'var(--color-primary-fixed)';
                btn.style.color      = 'var(--color-on-primary-fixed)';

                setTimeout(() => window.location.href = 'index.html', 700);

            } catch (err) {
                errorDiv.textContent   = err.message;
                errorDiv.style.display = 'block';
                btnSpan.textContent    = 'Authenticate';
                btn.disabled           = false;
                btn.style.background   = '';
                btn.style.color        = '';
            }
        });
    }

    // ── Register page ───────────────────────────────────────────────────────
    const registerForm = document.getElementById('register-form');
    if (registerForm) {
        if (Auth.isLoggedIn()) window.location.href = 'index.html';

        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const usernameEl = document.getElementById('reg-username');
            const emailEl    = document.getElementById('reg-email');
            const passwordEl = document.getElementById('reg-password');
            const errorDiv   = document.getElementById('register-error');
            const successDiv = document.getElementById('register-success');
            const btn        = registerForm.querySelector('.btn-submit');
            const btnSpan    = btn.querySelector('span');

            btnSpan.textContent  = 'Drafting Account\u2026';
            btn.disabled         = true;
            errorDiv.textContent = '';
            errorDiv.style.display   = 'none';
            successDiv.style.display = 'none';

            try {
                await Auth.register(
                    usernameEl.value.trim(),
                    emailEl.value.trim(),
                    passwordEl.value
                );

                successDiv.textContent   = '\u2713 Account created! Redirecting\u2026';
                successDiv.style.display = 'block';
                btnSpan.textContent      = '\u2713 Welcome to the Crew!';

                setTimeout(() => window.location.href = 'index.html', 1000);

            } catch (err) {
                errorDiv.textContent   = err.message;
                errorDiv.style.display = 'block';
                btnSpan.textContent    = 'Draft Account';
                btn.disabled           = false;
            }
        });
    }

    // ── Index / home page ───────────────────────────────────────────────────
    const startWatchingBtn = document.querySelector('.btn-large');
    if (startWatchingBtn) {
        startWatchingBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = Auth.isLoggedIn() ? '#content' : 'login.html';
        });
    }

    const viewArchiveBtn = document.querySelector('.view-all-link');
    if (viewArchiveBtn) {
        viewArchiveBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (!Auth.isLoggedIn()) {
                window.location.href = 'login.html';
            } else {
                alert('Loading full catalog archive\u2026');
            }
        });
    }

    // ── Interactive scribble background ─────────────────────────────────────
    const canvas = document.createElement('canvas');
    canvas.id = 'scribble-canvas';
    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d');
    let width, height;

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width  = width;
        canvas.height = height;
    }

    window.addEventListener('resize', resize);
    resize();

    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    window.addEventListener('mousemove', (e) => {
        if (!isDrawing) {
            isDrawing = true;
            lastX = e.clientX;
            lastY = e.clientY;
            return;
        }

        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(e.clientX, e.clientY);
        ctx.strokeStyle = `rgba(0, 251, 251, ${Math.random() * 0.4 + 0.1})`;
        ctx.lineWidth   = Math.random() * 2 + 1;
        ctx.stroke();

        lastX = e.clientX;
        lastY = e.clientY;
    });

    setInterval(() => {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';
    }, 50);

    console.log('[Stream Draft] Auth module loaded. Scribble canvas active.');
});
