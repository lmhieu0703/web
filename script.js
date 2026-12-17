// ======================================================
// 1. CẤU HÌNH SUPABASE (CHỈ DÁN KEY Ở DÒNG 5)
// ======================================================
const SUPABASE_URL = 'https://ynoxcdthrytccnacpnaa.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_N6EbRbX5gTo4nQlmi8gYmg_z7niC8Ik';

// ======================================================
// 2. KHÓA TỰ ĐỘNG NHỚ ĐĂNG NHẬP
// ======================================================
const USER_REMEMBER_KEY = 'mc_user_logged_in';

// ======================================================
// 3. KHỞI TẠO KẾT NỐI SUPABASE
// ======================================================
let supabaseClient = null;
let currentPlayer = null;

function isKeyReady() {
    const key = (SUPABASE_PUBLISHABLE_KEY || '').trim();
    return key.length > 20 && !key.includes('DAN_KEY');
}

function initSupabase() {
    if (!isKeyReady()) {
        setServerStatus('Chưa dán Publishable Key vào dòng 5 file script.js', false);
        return null;
    }

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        setServerStatus('Không tải được thư viện Supabase JS', false);
        return null;
    }

    if (!supabaseClient) {
        supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY.trim()
        );
    }

    setServerStatus('Đã kết nối máy chủ maychu', true);
    return supabaseClient;
}

// ======================================================
// 4. CHUYỂN ĐỔI ĐĂNG KÝ / ĐĂNG NHẬP
// ======================================================
function toggleAuth(event, type) {
    if (event) event.preventDefault();

    const regBox = document.getElementById('box-register');
    const loginBox = document.getElementById('box-login');

    setMsg('reg-msg', '', '');
    setMsg('login-msg', '', '');

    if (type === 'login') {
        if (regBox) regBox.style.display = 'none';
        if (loginBox) loginBox.style.display = 'flex';
    } else {
        if (loginBox) loginBox.style.display = 'none';
        if (regBox) regBox.style.display = 'flex';
    }
}

// BẮT BUỘC NHẬP TÊN ĐĂNG NHẬP TRƯỚC KHI NHẤN QUÊN MẬT KHẨU
function showForgotMsg(event) {
    if (event) event.preventDefault();

    const loginUserInput = document.getElementById('login-username');
    const username = loginUserInput ? loginUserInput.value.trim() : '';

    if (!username) {
        setMsg('login-msg', 'Vui lòng nhập tên tài khoản trước rồi mới nhấn Quên mật khẩu!', 'error');
        if (loginUserInput) loginUserInput.focus();
        return;
    }

    setMsg('login-msg', '', '');
    openSupportModal('send', username);

    const supportMsgInput = document.getElementById('support-message');
    if (supportMsgInput) {
        supportMsgInput.value = `Tôi bị quên mật khẩu của tài khoản "${username}". Nhờ Admin kiểm tra và gửi lại giúp!`;
    }
}

// ======================================================
// 5. ĐĂNG KÝ (KHÔNG DÙNG EMAIL - NHẬP TÊN GÌ CŨNG ĐƯỢC)
// ======================================================
async function handleRegister(event) {
    if (event) event.preventDefault();

    const client = initSupabase();
    if (!client) {
        setMsg('reg-msg', 'Chưa dán Publishable Key vào dòng 5 script.js!', 'error');
        return;
    }

    const username = document.getElementById('reg-username')?.value.trim() || '';
    const password = document.getElementById('reg-password')?.value || '';
    const btn = document.getElementById('btn-register');

    if (!username) {
        setMsg('reg-msg', 'Vui lòng nhập tên tài khoản.', 'error');
        return;
    }

    if (password.length < 6) {
        setMsg('reg-msg', 'Mật khẩu phải từ 6 ký tự trở lên.', 'error');
        return;
    }

    if (btn) btn.disabled = true;
    setMsg('reg-msg', 'Đang tạo tài khoản...', '');

    try {
        // Kiểm tra trùng tên (không phân biệt hoa/thường)
        const { data: existing, error: checkError } = await client
            .from('players')
            .select('id, username')
            .eq('username', username)
            .maybeSingle();

        if (checkError) {
            setMsg('reg-msg', 'Lỗi kiểm tra máy chủ: ' + checkError.message, 'error');
            return;
        }

        if (existing) {
            setMsg('reg-msg', 'Tên tài khoản này đã tồn tại! Hãy chọn tên khác.', 'error');
            return;
        }

        // Lưu thẳng vào bảng players (không cần email)
        const newPlayer = {
            username,
            password,
            display_name: username,
            coins: 0,
            role: 'player',
            is_online: true,
            is_banned: false,
        };

        const { data: inserted, error: insertError } = await client
            .from('players')
            .insert([newPlayer])
            .select()
            .maybeSingle();

        if (insertError) {
            if (insertError.code === '23505') {
                setMsg('reg-msg', 'Tên tài khoản này đã tồn tại!', 'error');
            } else {
                setMsg('reg-msg', 'Lỗi tạo tài khoản: ' + insertError.message, 'error');
            }
            return;
        }

        const playerRecord = inserted || newPlayer;
        currentPlayer = playerRecord;
        localStorage.setItem(USER_REMEMBER_KEY, username);

        setMsg('reg-msg', 'Tạo tài khoản thành công!', 'success');
        showMenuScreen(playerRecord);
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ======================================================
// 6. ĐĂNG NHẬP (KIỂM TRA THẲNG BẢNG players)
// ======================================================
async function handleLogin(event) {
    if (event) event.preventDefault();

    const client = initSupabase();
    if (!client) {
        setMsg('login-msg', 'Chưa dán Publishable Key vào dòng 5 script.js!', 'error');
        return;
    }

    const username = document.getElementById('login-username')?.value.trim() || '';
    const password = document.getElementById('login-password')?.value || '';
    const btn = document.getElementById('btn-login');

    if (!username || !password) {
        setMsg('login-msg', 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.', 'error');
        return;
    }

    if (btn) btn.disabled = true;
    setMsg('login-msg', 'Đang kiểm tra tài khoản...', '');

    try {
        const { data: player, error } = await client
            .from('players')
            .select('*')
            .eq('username', username)
            .maybeSingle();

        if (error) {
            setMsg('login-msg', 'Lỗi kết nối máy chủ: ' + error.message, 'error');
            return;
        }

        if (!player || player.password !== password) {
            setMsg('login-msg', 'Sai tên tài khoản hoặc mật khẩu!', 'error');
            return;
        }

        if (player.is_banned) {
            localStorage.removeItem(USER_REMEMBER_KEY);
            setMsg('login-msg', 'Tài khoản của cậu đã bị Admin khóa!', 'error');
            return;
        }

        if (player.id) {
            await client
                .from('players')
                .update({ is_online: true })
                .eq('id', player.id);
        }

        player.is_online = true;
        currentPlayer = player;
        localStorage.setItem(USER_REMEMBER_KEY, username);

        setMsg('login-msg', '', '');
        showMenuScreen(player);
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ======================================================
// 7. ĐĂNG XUẤT (XÓA TỰ NHỚ & ĐẶT OFFLINE)
// ======================================================
async function handleLogout() {
    if (supabaseClient && currentPlayer && currentPlayer.id) {
        await supabaseClient
            .from('players')
            .update({ is_online: false })
            .eq('id', currentPlayer.id);
    }

    localStorage.removeItem(USER_REMEMBER_KEY);
    currentPlayer = null;

    const authScreen = document.getElementById('auth-screen');
    const menuScreen = document.getElementById('menu-screen');
    const loginForm = document.getElementById('box-login');
    const regForm = document.getElementById('box-register');

    if (loginForm) loginForm.reset();
    if (regForm) regForm.reset();
    if (menuScreen) menuScreen.style.display = 'none';
    if (authScreen) authScreen.style.display = 'flex';
    toggleAuth(null, 'login');
}

// ======================================================
// 8. HIỂN THỊ MÀN HÌNH SAU ĐĂNG NHẬP
// ======================================================
function showMenuScreen(player) {
    const authScreen = document.getElementById('auth-screen');
    const menuScreen = document.getElementById('menu-screen');
    const adminBtn = document.getElementById('admin-link-btn');

    setText('current-user-name', player.display_name || player.username || 'Người chơi');
    setText('current-user-coins', Number(player.coins || 0));
    setText('current-user-role', player.role === 'admin' ? 'Admin' : 'Người chơi');

    if (adminBtn) {
        adminBtn.style.display = player.role === 'admin' ? 'inline-flex' : 'none';
    }

    if (authScreen) authScreen.style.display = 'none';
    if (menuScreen) menuScreen.style.display = 'flex';
}

// ======================================================
// 9. HỘP THƯ HỖ TRỢ: GỬI QUÊN MK & XEM THƯ ADMIN TRẢ LỜI
// ======================================================
function openSupportModal(tab = 'send', prefillUsername = '') {
    const modal = document.getElementById('support-modal');
    if (!modal) return;

    const loginUser = document.getElementById('login-username')?.value.trim() || '';
    const defaultUser =
        prefillUsername ||
        (currentPlayer && currentPlayer.username) ||
        loginUser ||
        '';

    const sendUserInput = document.getElementById('support-username');
    const inboxUserInput = document.getElementById('inbox-username');

    if (sendUserInput && defaultUser) sendUserInput.value = defaultUser;
    if (inboxUserInput && defaultUser) inboxUserInput.value = defaultUser;

    setMsg('support-send-msg', '', '');
    switchSupportTab(tab);
    modal.style.display = 'flex';

    if (tab === 'inbox' && defaultUser) {
        loadPlayerInbox(null);
    }
}

function closeSupportModal() {
    const modal = document.getElementById('support-modal');
    if (modal) modal.style.display = 'none';
}

function switchSupportTab(tab) {
    const tabSend = document.getElementById('modal-tab-send');
    const tabInbox = document.getElementById('modal-tab-inbox');
    const panelSend = document.getElementById('support-send-panel');
    const panelInbox = document.getElementById('support-inbox-panel');

    if (tab === 'inbox') {
        tabSend?.classList.remove('active');
        panelSend?.classList.remove('active');
        tabInbox?.classList.add('active');
        panelInbox?.classList.add('active');
    } else {
        tabInbox?.classList.remove('active');
        panelInbox?.classList.remove('active');
        tabSend?.classList.add('active');
        panelSend?.classList.add('active');
    }
}

async function submitSupportRequest(event) {
    if (event) event.preventDefault();

    const client = initSupabase();
    if (!client) {
        setMsg('support-send-msg', 'Chưa dán Publishable Key vào dòng 5 script.js!', 'error');
        return;
    }

    const username = document.getElementById('support-username')?.value.trim() || '';
    const message = document.getElementById('support-message')?.value.trim() || '';
    const btn = document.getElementById('btn-send-support');

    if (!username) {
        setMsg('support-send-msg', 'Vui lòng nhập tên tài khoản để Admin biết bạn là ai!', 'error');
        return;
    }

    if (!message) {
        setMsg('support-send-msg', 'Vui lòng nhập nội dung cần hỗ trợ!', 'error');
        return;
    }

    if (btn) btn.disabled = true;
    setMsg('support-send-msg', 'Đang gửi yêu cầu sang Admin...', '');

    try {
        const { error } = await client.from('support_messages').insert([
            {
                username,
                message,
                status: 'pending',
                admin_reply: '',
            },
        ]);

        if (error) {
            setMsg('support-send-msg', 'Lỗi gửi yêu cầu: ' + error.message, 'error');
            return;
        }

        const inboxUserInput = document.getElementById('inbox-username');
        if (inboxUserInput) inboxUserInput.value = username;

        const msgInput = document.getElementById('support-message');
        if (msgInput) msgInput.value = '';

        setMsg(
            'support-send-msg',
            'Đã gửi cho Admin! Mở tab "Xem thư trả lời" để nhận mật khẩu khi Admin phản hồi.',
            'success'
        );
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function loadPlayerInbox(event) {
    if (event) event.preventDefault();

    const listEl = document.getElementById('inbox-list');
    if (!listEl) return;

    const client = initSupabase();
    if (!client) {
        listEl.innerHTML = '<p class="inbox-empty">Chưa dán Publishable Key vào script.js!</p>';
        return;
    }

    const username = document.getElementById('inbox-username')?.value.trim() || '';
    if (!username) {
        listEl.innerHTML = '<p class="inbox-empty">Vui lòng nhập đúng tên tài khoản để xem thư.</p>';
        return;
    }

    listEl.innerHTML = '<p class="inbox-empty">Đang kiểm tra hộp thư...</p>';

    const { data, error } = await client
        .from('support_messages')
        .select('*')
        .eq('username', username)
        .order('created_at', { ascending: false });

    if (error) {
        listEl.innerHTML = `<p class="inbox-empty" style="color: #ff6b81;">Lỗi tải hộp thư: ${escapeHtml(error.message)}</p>`;
        return;
    }

    if (!data || data.length === 0) {
        listEl.innerHTML = `<p class="inbox-empty">Chưa có thư nào cho tài khoản <b>${escapeHtml(username)}</b>.</p>`;
        return;
    }

    listEl.innerHTML = data
        .map((item) => {
            const isReplied = item.status === 'replied';
            const statusClass = isReplied ? 'replied' : 'pending';
            const statusLabel = isReplied ? 'Đã trả lời' : 'Đang chờ Admin';
            const timeText = item.created_at
                ? new Date(item.created_at).toLocaleString('vi-VN')
                : '-';

            const replyHtml = isReplied
                ? `<div class="inbox-reply-box"><b>Admin trả lời:</b><br>${escapeHtml(item.admin_reply || '')}</div>`
                : '<p class="inbox-time">Chờ Admin kiểm tra và phản hồi...</p>';

            return `
                <div class="inbox-item">
                    <div class="inbox-item-header">
                        <span class="inbox-status ${statusClass}">${statusLabel}</span>
                        <span class="inbox-time">${timeText}</span>
                    </div>
                    <p class="inbox-request-text"><b>Bạn gửi:</b> ${escapeHtml(item.message || '')}</p>
                    ${replyHtml}
                </div>
            `;
        })
        .join('');
}

// ======================================================
// 10. HÀM HỖ TRỢ
// ======================================================
function setMsg(id, text, type) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = type ? `auth-msg ${type}` : 'auth-msg';
}

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
}

function setServerStatus(text, ok) {
    const el = document.getElementById('server-status');
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? '#4ade80' : '#f87171';
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&' + 'amp;')
        .replace(/</g, '&' + 'lt;')
        .replace(/>/g, '&' + 'gt;')
        .replace(/"/g, '&' + 'quot;')
        .replace(/'/g, '&' + '#39;');
}

// ======================================================
// 11. TỰ ĐỘNG NHỚ ĐĂNG NHẬP KHI MỞ LẠI TRANG
// ======================================================
window.addEventListener('DOMContentLoaded', async () => {
    const modal = document.getElementById('support-modal');
    if (modal) {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) closeSupportModal();
        });
    }

    const client = initSupabase();
    if (!client) return;

    const rememberedUsername = localStorage.getItem(USER_REMEMBER_KEY);
    if (!rememberedUsername) return;

    const { data: player } = await client
        .from('players')
        .select('*')
        .eq('username', rememberedUsername)
        .maybeSingle();

    if (!player || player.is_banned) {
        localStorage.removeItem(USER_REMEMBER_KEY);
        return;
    }

    currentPlayer = player;
    showMenuScreen(player);
});