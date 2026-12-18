(function () {
    const AUTH_API = '/api/v1/admin/auth';
    let appLoaded = false;
    let recoveryCodesCache = [];

    function showCard(cardId) {
        ['auth-loading', 'auth-login-card', 'auth-2fa-setup-card', 'auth-2fa-verify-card'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('hidden', id !== cardId);
        });
    }

    function setError(elId, msg) {
        const el = document.getElementById(elId);
        if (!el) return;
        if (msg) {
            el.innerText = msg;
            el.classList.remove('hidden');
        } else {
            el.innerText = '';
            el.classList.add('hidden');
        }
    }

    window.authCancelToLogin = async function () {
        await fetch(`${AUTH_API}/logout`, { method: 'POST', credentials: 'same-origin' }).catch(() => {});
        setError('login-error', '');
        setError('setup-error', '');
        setError('verify-error', '');
        const pw = document.getElementById('login-password');
        if (pw) pw.value = '';
        const sc = document.getElementById('setup-totp-code');
        if (sc) sc.value = '';
        const vc = document.getElementById('verify-totp-code');
        if (vc) vc.value = '';
        document.getElementById('admin-app-shell')?.classList.add('hidden');
        document.getElementById('auth-gate')?.classList.remove('hidden');
        showCard('auth-login-card');
    };

    function bootAuthenticatedApp(user) {
        document.getElementById('auth-gate')?.classList.add('hidden');
        document.getElementById('admin-app-shell')?.classList.remove('hidden');

        if (appLoaded && typeof window.initAdminConsole === 'function') {
            window.initAdminConsole(user);
            return;
        }

        const script = document.createElement('script');
        script.src = `app.js?v=23.0&t=${Date.now()}`;
        script.onload = () => {
            appLoaded = true;
            if (typeof window.initAdminConsole === 'function') {
                window.initAdminConsole(user);
            }
        };
        script.onerror = () => {
            showCard('auth-login-card');
            setError('login-error', 'Failed to load console. Please sign in again.');
            document.getElementById('admin-app-shell')?.classList.add('hidden');
            document.getElementById('auth-gate')?.classList.remove('hidden');
        };
        document.body.appendChild(script);
    }

    async function load2FASetup() {
        setError('setup-error', '');
        showCard('auth-2fa-setup-card');
        try {
            const res = await fetch(`${AUTH_API}/2fa/setup`, {
                method: 'POST',
                credentials: 'same-origin'
            });
            const data = await res.json();
            if (!res.ok) {
                setError('setup-error', data.error || 'Unable to start 2FA setup.');
                return;
            }
            document.getElementById('totp-qr-img').src = data.qrCodeDataUri || '';
            document.getElementById('totp-secret-text').innerText = data.secret || '';
            recoveryCodesCache = data.recoveryCodes || [];
            const grid = document.getElementById('recovery-codes-grid');
            grid.innerHTML = recoveryCodesCache.map(code =>
                `<div class="bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-center">${code}</div>`
            ).join('');
        } catch (err) {
            setError('setup-error', err.message || 'Network error.');
        }
    }

    async function checkExistingSession() {
        try {
            const res = await fetch(`${AUTH_API}/me`, { credentials: 'same-origin' });
            if (res.ok) {
                const user = await res.json();
                bootAuthenticatedApp(user);
                return;
            }
        } catch (_) {}
        showCard('auth-login-card');
    }

    document.addEventListener('DOMContentLoaded', () => {
        const togglePw = document.getElementById('toggle-login-pw');
        if (togglePw) {
            togglePw.addEventListener('click', () => {
                const pw = document.getElementById('login-password');
                const icon = togglePw.querySelector('i');
                if (pw.type === 'password') {
                    pw.type = 'text';
                    icon.className = 'fas fa-eye-slash text-sm';
                } else {
                    pw.type = 'password';
                    icon.className = 'fas fa-eye text-sm';
                }
            });
        }

        document.getElementById('copy-totp-secret')?.addEventListener('click', () => {
            const secret = document.getElementById('totp-secret-text').innerText;
            if (secret) navigator.clipboard?.writeText(secret);
        });

        document.getElementById('download-recovery-codes')?.addEventListener('click', () => {
            if (!recoveryCodesCache.length) return;
            const text = [
                'Parvej Group - CarTaxPRO Admin 2FA Recovery Codes',
                'Keep these safe! Each code can be used ONCE.',
                '=================================================',
                ...recoveryCodesCache
            ].join('\n');
            const blob = new Blob([text], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'parvejgroup-cartax-recovery-codes.txt';
            a.click();
            URL.revokeObjectURL(url);
        });

        document.getElementById('login-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            setError('login-error', '');
            const btn = document.getElementById('login-submit');
            btn.disabled = true;
            try {
                const res = await fetch(`${AUTH_API}/login`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        identifier: document.getElementById('login-identifier').value.trim(),
                        password: document.getElementById('login-password').value
                    })
                });
                const data = await res.json();
                if (!res.ok) {
                    setError('login-error', data.error || 'Login failed.');
                    return;
                }
                if (data.status === '2fa_setup_required') {
                    await load2FASetup();
                } else if (data.status === '2fa_required') {
                    document.getElementById('verify-user-label').innerText =
                        `Welcome ${data.user?.fullName || ''}. Enter the 6-digit code from Google Authenticator (or an 8-char backup code).`;
                    setError('verify-error', '');
                    document.getElementById('verify-totp-code').value = '';
                    showCard('auth-2fa-verify-card');
                    document.getElementById('verify-totp-code').focus();
                } else if (data.status === 'ok') {
                    bootAuthenticatedApp(data.user);
                }
            } catch (err) {
                setError('login-error', err.message || 'Network error.');
            } finally {
                btn.disabled = false;
            }
        });

        document.getElementById('setup-2fa-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            setError('setup-error', '');
            const btn = document.getElementById('setup-2fa-submit');
            btn.disabled = true;
            try {
                const res = await fetch(`${AUTH_API}/2fa/enable`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: document.getElementById('setup-totp-code').value.trim() })
                });
                const data = await res.json();
                if (!res.ok) {
                    setError('setup-error', data.error || 'Verification failed.');
                    return;
                }
                bootAuthenticatedApp(data.user);
            } catch (err) {
                setError('setup-error', err.message || 'Network error.');
            } finally {
                btn.disabled = false;
            }
        });

        document.getElementById('verify-2fa-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            setError('verify-error', '');
            const btn = document.getElementById('verify-2fa-submit');
            btn.disabled = true;
            try {
                const res = await fetch(`${AUTH_API}/2fa/verify`, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: document.getElementById('verify-totp-code').value.trim() })
                });
                const data = await res.json();
                if (!res.ok) {
                    setError('verify-error', data.error || 'Invalid code.');
                    return;
                }
                bootAuthenticatedApp(data.user);
            } catch (err) {
                setError('verify-error', err.message || 'Network error.');
            } finally {
                btn.disabled = false;
            }
        });

        checkExistingSession();
    });
})();
