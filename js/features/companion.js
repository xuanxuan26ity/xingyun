/**
 * 陪伴功能
 * 参考 channel-ing.github.io/chat 实现
 */
(function() {
    'use strict';

    const STORAGE_KEY = 'liangyuan_companion_v1';

    const MODES = {
        study:    { label: '一起学习', icon: 'fa-book-open',       hint: '正在一起学习 · 加油',        times: [5,10,15,20,25,30], inviteTimes: [15,20,25],     color: '#4a90e2' },
        work:     { label: '一起工作', icon: 'fa-laptop-code',     hint: '正在一起工作 · 专注中',      times: [5,10,15,20,25,30], inviteTimes: [15,20,25,30],  color: '#7b68ee' },
        exercise: { label: '一起运动', icon: 'fa-person-running',  hint: '正在一起运动 · 不要偷懒哦',  times: [5,10,15,20,25,30], inviteTimes: [10,15,20],     color: '#ff6b6b' },
        sleep:    { label: '一起睡觉', icon: 'fa-moon',            hint: '正在一起睡觉 · 好梦',        times: [10,20,30,60,'rest'], inviteTimes: [30,60,'rest'], color: '#2c3e50' },
    };

    const NOISE_TYPES = {
        silent: { label: '无声', icon: 'fa-volume-mute' },
        rain:   { label: '雨天', icon: 'fa-cloud-rain' },
        fire:   { label: '篝火', icon: 'fa-fire' },
    };

    let data = loadData();
    let state = {
        active: false,
        mode: null,
        totalSec: 0,
        startTime: 0,
        elapsed: 0,
        isCountdown: true,
        messages: [],
        noiseType: 'silent',
        audioCtx: null,
        noiseSource: null,
        musicAudio: null,
        replyTimer: null,
        endHandled: false,
    };

    function getPartnerName() {
        return (typeof settings !== 'undefined' && settings.partnerName) ? settings.partnerName : '梦角';
    }
    function getMyName() {
        return (typeof settings !== 'undefined' && settings.myName) ? settings.myName : '我';
    }
    function getPartnerAvatar() {
        const img = document.querySelector('#partner-avatar img');
        return img ? img.src : null;
    }

    function loadData() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) return JSON.parse(raw);
        } catch(e) { console.error('加载陪伴数据失败', e); }
        return {
            backgrounds: {},
            noises: { study: 'rain', work: 'silent', exercise: 'silent', sleep: 'silent' },
            musics: {},
            diary: [],
        };
    }
    function saveData() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch(e) {}
    }

    function setContentClass(cls) {
        const content = document.getElementById('companion-modal-content');
        if (!content) return;
        content.className = 'companion-modal-content' + (cls ? ' ' + cls : '');
        requestAnimationFrame(() => content.classList.add('active'));
    }

    function closeCompanionModal() {
        const modal = document.getElementById('companion-modal');
        const content = document.getElementById('companion-modal-content');
        if (content) content.classList.remove('active');
        if (modal && typeof hideModal === 'function') hideModal(modal);
    }

    // ─── 入口 ───────────────────────────────────────────────────────────────
    function openCompanionModal() {
        state.mode = null;
        renderModeSelection();
        const modal = document.getElementById('companion-modal');
        if (modal && typeof showModal === 'function') showModal(modal);
    }
    window.openCompanionModal = openCompanionModal;

    function renderModeSelection() {
        const body = document.getElementById('companion-body');
        if (!body) return;
        setContentClass('');
        body.innerHTML = `
            <div class="companion-grid">
                ${Object.entries(MODES).map(([key, m]) => `
                    <div class="companion-mode-card" data-mode="${key}" style="--mode-color:${m.color}">
                        <i class="fas ${m.icon}"></i>
                        <span>${m.label}</span>
                    </div>
                `).join('')}
            </div>
            <div class="companion-diary-link" onclick="window.openCompanionDiary()">
                <i class="fas fa-book"></i> 查看陪伴日记
            </div>
        `;
        body.querySelectorAll('.companion-mode-card').forEach(card => {
            card.addEventListener('click', () => renderDurationSelection(card.dataset.mode));
        });
    }

    function renderDurationSelection(mode) {
        state.mode = mode;
        const m = MODES[mode];
        const body = document.getElementById('companion-body');
        setContentClass('companion-time-content');
        body.innerHTML = `
            <div class="companion-back" onclick="window.openCompanionModal()">
                <i class="fas fa-arrow-left"></i> 返回
            </div>
            <div class="companion-scene-title"><i class="fas ${m.icon}" style="color:${m.color}"></i> ${m.label}</div>
            <p class="companion-scene-sub">这次陪你多久？</p>
            <div class="companion-time-grid">
                ${m.times.map(t => `
                    <button class="companion-time-btn" data-sec="${t}">
                        ${t === 'rest' ? '好好休息' : t + ' 分钟'}
                    </button>
                `).join('')}
            </div>
            <div class="companion-settings-link" onclick="window.openCompanionSettings('${mode}')">
                <i class="fas fa-cog"></i> 场景设置
            </div>
        `;
        body.querySelectorAll('.companion-time-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const sec = btn.dataset.sec;
                startInvitation(mode, sec === 'rest' ? 'rest' : parseInt(sec, 10) * 60);
            });
        });
    }
    window.openCompanionDuration = renderDurationSelection;

    function startInvitation(mode, seconds) {
        const pn = getPartnerName();
        const overlay = document.createElement('div');
        overlay.id = 'companion-inviting-overlay';
        overlay.innerHTML = `
            <div class="companion-inviting-content">
                <div class="companion-inviting-avatar-wrap">
                    <div class="companion-inviting-avatar">
                        ${getPartnerAvatar() ? `<img src="${getPartnerAvatar()}" alt="">` : '<i class="fas fa-user"></i>'}
                    </div>
                    <span class="companion-pulse-ring"></span>
                    <span class="companion-pulse-ring outer"></span>
                </div>
                <p class="companion-inviting-text">正在等待 ${pn} 的回应</p>
                <div class="companion-inviting-dots">
                    <span></span><span></span><span></span>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        const delay = 1500 + Math.random() * 1500;
        setTimeout(() => {
            overlay.remove();
            if (Math.random() < 0.65) {
                enterCompanion(mode, seconds);
            } else {
                renderDurationSelection(mode);
                const body = document.getElementById('companion-body');
                if (!body) return;
                const reject = document.createElement('div');
                reject.className = 'companion-waiting-reject';
                reject.innerHTML = `
                    <div class="companion-reject-icon"><i class="fas fa-face-frown-open"></i></div>
                    <p>${pn} 今天好像不太方便呢…</p>
                    <button class="companion-retry-btn" onclick="window.openCompanionDuration('${mode}')">再试一次</button>
                `;
                body.appendChild(reject);
            }
        }, delay);
    }

    // ─── 进入陪伴页面前的过渡 ────────────────────────────────────────────────
    function showTransitionOverlay(onDone) {
        const overlay = document.createElement('div');
        overlay.id = 'companion-transition-overlay';
        overlay.innerHTML = `
            <div class="stars"></div>
            <div class="stars stars-2"></div>
            <div class="glow"></div>
            <div class="glow glow-2"></div>
            <div class="message" id="companion-transition-message">✦ ${getPartnerName()} 正在赶来 ✦</div>
        `;
        document.body.appendChild(overlay);

        requestAnimationFrame(() => {
            const msg = document.getElementById('companion-transition-message');
            if (msg) msg.classList.add('active');
        });

        setTimeout(() => overlay.classList.add('fade-out'), 3500);
        setTimeout(() => {
            overlay.remove();
            if (onDone) onDone();
        }, 4500);
    }

    // ─── 陪伴中页面 ──────────────────────────────────────────────────────────
    function enterCompanion(mode, seconds) {
        state.active = true;
        state.mode = mode;
        state.totalSec = seconds === 'rest' ? 0 : seconds;
        state.isCountdown = seconds !== 'rest';
        state.startTime = 0;
        state.elapsed = 0;
        state.messages = [];
        state.endHandled = false;

        closeCompanionModal();
        showTransitionOverlay(() => buildCompanionPage());
    }
    window.companionEnter = enterCompanion;

    function buildCompanionPage() {
        const mode = state.mode;
        const m = MODES[mode];
        const bg = data.backgrounds[mode];
        const hasBg = !!bg;
        const isVideo = bg && /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(bg);
        const page = document.getElementById('companion-page');
        if (!page) return;

        page.className = hasBg ? '' : 'companion-light-bg';
        page.innerHTML = `
            <div id="companion-bg-container">
                ${bg ? (isVideo
                    ? `<video class="companion-bg-media" autoplay loop muted playsinline><source src="${bg}" type="video/mp4"></video>`
                    : `<img class="companion-bg-media" src="${bg}" alt="">`)
                    : ''}
            </div>
            <div class="companion-overlay"></div>

            <button class="companion-exit-corner" onclick="window.companionAskExit()" title="退出"><i class="fas fa-times"></i></button>

            <div class="companion-timer-glass">
                <div class="companion-timer-display" id="companion-timer">${formatTime(state.isCountdown ? state.totalSec : 0)}</div>
                <div class="companion-timer-label">${mode.toUpperCase()}</div>
            </div>

            <div class="companion-hint-bottom" id="companion-hint">${m.hint}</div>

            <button class="companion-noise-corner" onclick="window.companionToggleNoiseMenu()" title="背景音"><i class="fas fa-music"></i></button>
            <button class="companion-history-corner" onclick="window.companionToggleChat()" title="本次对话"><i class="fas fa-comment-dots"></i></button>

            <div class="companion-noise-menu" id="companion-noise-menu" style="display:none;">
                ${Object.entries(NOISE_TYPES).map(([k, n]) => `
                    <div class="companion-noise-item ${(data.noises[mode] || 'silent') === k ? 'active' : ''}" data-noise="${k}" onclick="window.companionSetNoise('${k}')">
                        <i class="fas ${n.icon}"></i> ${n.label}
                    </div>
                `).join('')}
                <div class="companion-noise-item" onclick="window.companionUploadMusic()">
                    <i class="fas fa-upload"></i> 上传音乐
                </div>
            </div>

            <div class="companion-chat-panel" id="companion-chat-panel" style="display:none;">
                <div class="companion-chat-header">本次对话 <span onclick="window.companionToggleChat()">×</span></div>
                <div class="companion-chat-list" id="companion-chat-list"></div>
            </div>

            <div class="companion-input-bar" id="companion-input-bar" style="display:none;">
                <input type="text" id="companion-input-text" placeholder="和 ${getPartnerName()} 说点什么…">
                <button onclick="window.companionSendText()"><i class="fas fa-paper-plane"></i></button>
            </div>
        `;

        page.classList.add('active');
        page.onclick = onActiveClick;

        const input = document.getElementById('companion-input-text');
        if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') window.companionSendText(); });

        state.startTime = Date.now();

        const defaultNoise = data.noises[mode] || 'silent';
        if (defaultNoise !== 'silent') companionSetNoise(defaultNoise);
        if (data.musics[mode]) playMusic(data.musics[mode]);

        startTimer();
        scheduleRandomReplies();

        if (typeof addMessage === 'function') {
            addMessage({ id: Date.now(), sender: 'system', text: `${getPartnerName()} 接受了你的${m.label}邀请 ✦`, timestamp: new Date(), type: 'system' });
        }
    }

    function onActiveClick(e) {
        if (e.target.closest('.companion-exit-corner, .companion-timer-glass, .companion-noise-corner, .companion-history-corner, .companion-noise-menu, .companion-chat-panel, .companion-input-bar, .companion-exit-confirm')) return;
        createRipple(e.clientX, e.clientY);
        if (Math.random() < 0.3) partnerReply();
    }

    function createRipple(x, y) {
        const make = (delay) => {
            setTimeout(() => {
                const r = document.createElement('span');
                r.className = 'companion-ripple';
                r.style.left = x + 'px';
                r.style.top = y + 'px';
                document.documentElement.appendChild(r);
                setTimeout(() => r.remove(), 900);
            }, delay);
        };
        make(0);
        make(150);
    }

    function startTimer() {
        state.timerId = setInterval(() => {
            if (!state.active) return;
            const now = Date.now();
            state.elapsed = Math.floor((now - state.startTime) / 1000);
            updateTimerDisplay();
            if (state.isCountdown && state.elapsed >= state.totalSec) {
                onTimeUp();
            }
        }, 1000);
    }

    function updateTimerDisplay() {
        const el = document.getElementById('companion-timer');
        if (!el) return;
        if (state.isCountdown) {
            const remain = Math.max(0, state.totalSec - state.elapsed);
            el.textContent = formatTime(remain);
        } else {
            el.textContent = formatTime(state.elapsed);
        }
    }

    function formatTime(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function onTimeUp() {
        if (state.endHandled) return;
        state.endHandled = true;
        clearInterval(state.timerId);
        stopNoise();
        stopMusic();
        clearTimeout(state.replyTimer);
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);

        const page = document.getElementById('companion-page');
        if (!page) return;
        const overlay = document.createElement('div');
        overlay.className = 'companion-timeup-overlay';
        overlay.innerHTML = `
            <div class="companion-timeup-content">
                <div class="companion-timeup-icon"><i class="fas fa-bell"></i></div>
                <p>时间到啦 ✦</p>
                <div class="companion-timeup-actions">
                    <button class="companion-timeup-primary" onclick="window.companionAskExtend()">再陪一会儿</button>
                    <button class="companion-timeup-secondary" onclick="window.companionFinish()">下次见</button>
                </div>
            </div>
        `;
        page.appendChild(overlay);
    }

    function companionAskExit() {
        if (!state.active) return;
        const page = document.getElementById('companion-page');
        if (!page) return;
        let confirm = page.querySelector('.companion-exit-confirm');
        if (confirm) return;
        confirm = document.createElement('div');
        confirm.className = 'companion-exit-confirm';
        confirm.innerHTML = `
            <div class="companion-exit-box">
                <p>确定要退出本次陪伴吗？</p>
                <div class="companion-exit-actions">
                    <button class="secondary" onclick="this.closest('.companion-exit-confirm').remove()">继续陪伴</button>
                    <button onclick="window.companionFinish()">退出</button>
                </div>
            </div>
        `;
        page.appendChild(confirm);
        requestAnimationFrame(() => confirm.classList.add('active'));
    }
    window.companionAskExit = companionAskExit;

    function finishSession(reason) {
        if (!state.active) return;
        state.active = false;
        clearInterval(state.timerId);
        stopNoise();
        stopMusic();
        clearTimeout(state.replyTimer);

        const actualSec = state.elapsed;
        const mode = state.mode;
        const page = document.getElementById('companion-page');
        if (page) {
            page.classList.remove('active');
            setTimeout(() => {
                page.innerHTML = '';
            }, 400);
        }

        if (actualSec >= 30) {
            const note = prompt('给这次陪伴写个备注吧（可选）：') || '';
            addDiaryEntry({
                id: 'comp_' + Date.now(),
                mode: mode,
                label: MODES[mode].label,
                durationSec: state.isCountdown ? state.totalSec : actualSec,
                actualSec: actualSec,
                startTime: state.startTime,
                endTime: Date.now(),
                source: 'me',
                note: note,
                partnerNote: pickPartnerNote(),
            });
        }

        closeCompanionModal();
        showNotification(reason === 'manual' ? '已结束陪伴' : '陪伴完成 ✦', 'success');
    }
    window.companionFinish = () => finishSession('completed');

    function companionAskExtend() {
        const mode = state.mode;
        const m = MODES[mode];
        const timeup = document.querySelector('.companion-timeup-overlay');
        if (timeup) timeup.remove();
        state.endHandled = false;
        const already = state.elapsed;

        const body = document.getElementById('companion-body');
        if (!body) return;
        const modal = document.getElementById('companion-modal');
        if (modal && typeof showModal === 'function') showModal(modal);
        setContentClass('companion-time-content');
        body.innerHTML = `
            <div class="companion-back" onclick="window.companionContinueActive()">
                <i class="fas fa-arrow-left"></i> 返回
            </div>
            <div class="companion-scene-title"><i class="fas ${m.icon}" style="color:${m.color}"></i> ${m.label}</div>
            <p class="companion-scene-sub">还要再陪多久？</p>
            <div class="companion-time-grid">
                ${m.times.filter(t => t !== 'rest').map(t => `
                    <button class="companion-time-btn" data-sec="${t}">${t} 分钟</button>
                `).join('')}
            </div>
        `;
        body.querySelectorAll('.companion-time-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const addSec = parseInt(btn.dataset.sec, 10) * 60;
                extendCompanion(addSec, already);
            });
        });
    }
    window.companionAskExtend = companionAskExtend;

    function extendCompanion(addSec, alreadyElapsed) {
        state.totalSec = alreadyElapsed + addSec;
        state.isCountdown = true;
        state.startTime = Date.now() - alreadyElapsed * 1000;
        state.endHandled = false;
        closeCompanionModal();
        startTimer();
        scheduleRandomReplies();
        showNotification('陪伴时间已延长 ✦', 'success');
    }

    function companionContinueActive() {
        const modal = document.getElementById('companion-modal');
        if (modal && typeof hideModal === 'function') hideModal(modal);
    }
    window.companionContinueActive = companionContinueActive;

    // ─── 聊天与回复 ──────────────────────────────────────────────────────────
    function companionToggleChat() {
        const panel = document.getElementById('companion-chat-panel');
        if (!panel) return;
        panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
        if (panel.style.display === 'flex') renderSessionMessages();
    }
    window.companionToggleChat = companionToggleChat;

    function companionToggleInput() {
        const bar = document.getElementById('companion-input-bar');
        if (!bar) return;
        bar.style.display = bar.style.display === 'none' ? 'flex' : 'none';
        if (bar.style.display === 'flex') setTimeout(() => document.getElementById('companion-input-text').focus(), 100);
    }
    window.companionToggleInput = companionToggleInput;

    function companionSendText() {
        const input = document.getElementById('companion-input-text');
        if (!input) return;
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        addSessionMessage('me', text, 'text');
        setTimeout(() => partnerReply(), 800 + Math.random() * 1500);
    }
    window.companionSendText = companionSendText;

    function addSessionMessage(sender, content, type) {
        state.messages.push({ sender, content, type, time: Date.now() });
        renderSessionMessages();
    }

    function renderSessionMessages() {
        const list = document.getElementById('companion-chat-list');
        if (!list) return;
        const pn = getPartnerName();
        const mn = getMyName();
        list.innerHTML = state.messages.map(msg => {
            const isMe = msg.sender === 'me';
            return `<div class="companion-chat-msg ${isMe ? 'me' : 'partner'}">
                <div class="companion-chat-bubble">${escapeHtml(msg.content)}</div>
                <div class="companion-chat-name">${isMe ? mn : pn}</div>
            </div>`;
        }).join('');
        list.scrollTop = list.scrollHeight;
    }

    function partnerReply() {
        const text = getRandomReplyText(2, 4);
        addSessionMessage('partner', text, 'text');
        showNotification(`${getPartnerName()} 发来了一条陪伴消息 ✦`, 'info', 2000);
    }

    function scheduleRandomReplies() {
        if (!state.active) return;
        const delay = 120000 + Math.random() * 180000;
        state.replyTimer = setTimeout(() => {
            if (state.active) {
                partnerReply();
                scheduleRandomReplies();
            }
        }, delay);
    }

    function getRandomReplyText(min, max) {
        const pool = (typeof customReplies !== 'undefined' && customReplies.length > 0)
            ? customReplies
            : (typeof CONSTANTS !== 'undefined' && CONSTANTS.REPLY_MESSAGES ? CONSTANTS.REPLY_MESSAGES : ['想你', '加油', '我一直都在', '别太累了']);
        const count = min + Math.floor(Math.random() * (max - min + 1));
        const shuffled = [...pool].sort(() => Math.random() - 0.5);
        return shuffled.slice(0, Math.min(count, shuffled.length)).join('，') + '。';
    }

    function pickPartnerNote() {
        return getRandomReplyText(1, 2);
    }

    // ─── 音效 ────────────────────────────────────────────────────────────────
    function companionToggleNoiseMenu() {
        const menu = document.getElementById('companion-noise-menu');
        if (!menu) return;
        menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    }
    window.companionToggleNoiseMenu = companionToggleNoiseMenu;

    function companionSetNoise(type) {
        data.noises[state.mode] = type;
        saveData();
        stopNoise();
        if (type === 'silent') {
            showNotification('已切换为无声', 'info');
        } else {
            playSyntheticNoise(type);
            showNotification(`已切换到${NOISE_TYPES[type].label}`, 'info');
        }
        document.querySelectorAll('.companion-noise-item').forEach(item => {
            item.classList.toggle('active', item.dataset.noise === type);
        });
    }
    window.companionSetNoise = companionSetNoise;

    function initAudioCtx() {
        if (!state.audioCtx) {
            state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
    }

    function playSyntheticNoise(type) {
        initAudioCtx();
        const ctx = state.audioCtx;
        const seconds = 2;
        const bufferSize = ctx.sampleRate * seconds;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const dataArr = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            dataArr[i] = Math.random() * 2 - 1;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const gain = ctx.createGain();
        gain.gain.value = 0.12;

        if (type === 'rain') {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 700;
            source.connect(filter);
            filter.connect(gain);
        } else if (type === 'fire') {
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 300;
            filter.Q.value = 0.8;
            source.connect(filter);
            filter.connect(gain);
        } else {
            source.connect(gain);
        }
        gain.connect(ctx.destination);
        source.start();
        state.noiseSource = source;
        state.noiseGain = gain;
    }

    function stopNoise() {
        if (state.noiseSource) { try { state.noiseSource.stop(); } catch(e) {} state.noiseSource = null; }
    }

    function playMusic(url) {
        stopMusic();
        if (!url) return;
        const audio = new Audio(url);
        audio.loop = true;
        audio.volume = 0.4;
        audio.play().catch(() => {});
        state.musicAudio = audio;
    }

    function stopMusic() {
        if (state.musicAudio) { state.musicAudio.pause(); state.musicAudio = null; }
    }

    function companionUploadMusic() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'audio/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (file.size > 20 * 1024 * 1024) { showNotification('音乐文件不能超过20MB', 'error'); return; }
            const reader = new FileReader();
            reader.onload = (ev) => {
                data.musics[state.mode] = ev.target.result;
                saveData();
                playMusic(ev.target.result);
                showNotification('已上传并播放陪伴音乐', 'success');
            };
            reader.readAsDataURL(file);
        };
        input.click();
    }
    window.companionUploadMusic = companionUploadMusic;

    // ─── 场景设置 ────────────────────────────────────────────────────────────
    function openCompanionSettings(mode) {
        if (!mode || !MODES[mode]) {
            showNotification('请先选择一个陪伴场景', 'warning');
            return;
        }
        state.mode = mode;
        const body = document.getElementById('companion-body');
        const m = MODES[mode];
        setContentClass('companion-setup-content');
        body.innerHTML = `
            <div class="companion-back" onclick="window.openCompanionDuration('${mode}')">
                <i class="fas fa-arrow-left"></i> 返回
            </div>
            <div class="companion-scene-title"><i class="fas ${m.icon}" style="color:${m.color}"></i> ${m.label} 设置</div>
            <div class="companion-setting-card">
                <label>陪伴背景</label>
                <div class="companion-setting-btns">
                    <button onclick="window.companionSetBg('${mode}', 'local')">上传图片/视频</button>
                    <button onclick="window.companionSetBg('${mode}', 'url')">使用链接</button>
                    ${data.backgrounds[mode] ? `<button onclick="window.companionClearBg('${mode}')" class="secondary">清除</button>` : ''}
                </div>
                ${data.backgrounds[mode] ? `<div class="companion-setting-preview"><img src="${data.backgrounds[mode]}"></div>` : ''}
            </div>
            <div class="companion-setting-card">
                <label>默认背景音</label>
                <div class="companion-noise-options">
                    ${Object.entries(NOISE_TYPES).map(([k, n]) => `
                        <button class="${(data.noises[mode] || 'silent') === k ? 'active' : ''}" onclick="window.companionSetDefaultNoise('${mode}', '${k}')">
                            <i class="fas ${n.icon}"></i> ${n.label}
                        </button>
                    `).join('')}
                </div>
            </div>
            <div class="companion-setting-card">
                <label>陪伴音乐（循环播放）</label>
                <div class="companion-setting-btns">
                    <button onclick="window.companionSetMusic('${mode}')">上传音乐</button>
                    ${data.musics[mode] ? `<button onclick="window.companionClearMusic('${mode}')" class="secondary">清除</button>` : ''}
                </div>
                ${data.musics[mode] ? `<div class="companion-setting-music"><i class="fas fa-music"></i> 已设置</div>` : ''}
            </div>
        `;
    }
    window.openCompanionSettings = openCompanionSettings;

    function companionSetBg(mode, source) {
        if (source === 'url') {
            const url = prompt('请输入背景图片或视频链接：');
            if (url && url.trim()) {
                data.backgrounds[mode] = url.trim();
                saveData();
                openCompanionSettings(mode);
                showNotification('背景已设置', 'success');
            }
        } else {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*,video/*';
            input.onchange = (e) => {
                const file = e.target.files[0];
                if (!file) return;
                if (file.size > 30 * 1024 * 1024) { showNotification('文件不能超过30MB', 'error'); return; }
                const reader = new FileReader();
                reader.onload = (ev) => {
                    data.backgrounds[mode] = ev.target.result;
                    saveData();
                    openCompanionSettings(mode);
                    showNotification('背景已设置', 'success');
                };
                reader.readAsDataURL(file);
            };
            input.click();
        }
    }
    window.companionSetBg = companionSetBg;

    function companionClearBg(mode) {
        delete data.backgrounds[mode];
        saveData();
        openCompanionSettings(mode);
    }
    window.companionClearBg = companionClearBg;

    function companionSetDefaultNoise(mode, type) {
        data.noises[mode] = type;
        saveData();
        openCompanionSettings(mode);
    }
    window.companionSetDefaultNoise = companionSetDefaultNoise;

    function companionSetMusic(mode) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'audio/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            if (file.size > 20 * 1024 * 1024) { showNotification('音乐文件不能超过20MB', 'error'); return; }
            const reader = new FileReader();
            reader.onload = (ev) => {
                data.musics[mode] = ev.target.result;
                saveData();
                openCompanionSettings(mode);
                showNotification('陪伴音乐已设置', 'success');
            };
            reader.readAsDataURL(file);
        };
        input.click();
    }
    window.companionSetMusic = companionSetMusic;

    function companionClearMusic(mode) {
        delete data.musics[mode];
        saveData();
        openCompanionSettings(mode);
    }
    window.companionClearMusic = companionClearMusic;

    // ─── 陪伴日记 ────────────────────────────────────────────────────────────
    function openCompanionDiary() {
        renderDiary();
        const modal = document.getElementById('companion-diary-modal');
        if (modal && typeof showModal === 'function') showModal(modal);
        requestAnimationFrame(() => {
            const content = document.getElementById('companion-diary-content');
            if (content) content.classList.add('active');
        });
    }
    window.openCompanionDiary = openCompanionDiary;

    function addDiaryEntry(entry) {
        data.diary.unshift(entry);
        saveData();
    }
    window.addCompanionDiaryEntry = addDiaryEntry;

    function renderDiary() {
        const body = document.getElementById('companion-diary-body');
        if (!body) return;
        const months = [...new Set(data.diary.map(e => formatMonth(e.startTime)).filter(Boolean))];
        const filterHtml = `
            <div class="companion-diary-inner">
                <div class="companion-diary-filters">
                    <select id="companion-filter-month">
                        <option value="">全部月份</option>
                        ${months.map(m => `<option value="${m}">${m}</option>`).join('')}
                    </select>
                    <select id="companion-filter-mode">
                        <option value="">全部种类</option>
                        ${Object.entries(MODES).map(([k, m]) => `<option value="${k}">${m.label}</option>`).join('')}
                    </select>
                    <select id="companion-filter-source">
                        <option value="">全部来源</option>
                        <option value="me">我邀请</option>
                        <option value="partner">梦角邀请</option>
                        <option value="missed">我错过了</option>
                    </select>
                </div>
                <div id="companion-diary-list"></div>
                <div id="companion-diary-stats"></div>
            </div>
        `;
        body.innerHTML = filterHtml;

        const apply = () => {
            const month = document.getElementById('companion-filter-month').value;
            const mode = document.getElementById('companion-filter-mode').value;
            const source = document.getElementById('companion-filter-source').value;
            const list = data.diary.filter(e => {
                if (month && formatMonth(e.startTime) !== month) return false;
                if (mode && e.mode !== mode) return false;
                if (source && e.source !== source) return false;
                return true;
            });
            renderDiaryList(list);
            renderDiaryStats(list);
        };

        ['companion-filter-month', 'companion-filter-mode', 'companion-filter-source'].forEach(id => {
            document.getElementById(id).addEventListener('change', apply);
        });
        apply();
    }

    function renderDiaryList(list) {
        const container = document.getElementById('companion-diary-list');
        if (!container) return;
        if (list.length === 0) {
            container.innerHTML = '<div class="companion-diary-empty">还没有记录，快去开启一次陪伴吧~</div>';
            return;
        }
        container.innerHTML = list.map(e => `
            <div class="companion-diary-item">
                <div class="companion-diary-meta">
                    <span class="companion-diary-mode"><i class="fas ${MODES[e.mode].icon}"></i> ${e.label}</span>
                    <span class="companion-diary-time">${new Date(e.startTime).toLocaleString('zh-CN')}</span>
                </div>
                <div class="companion-diary-duration">陪伴时长：${formatDuration(e.actualSec)}</div>
                ${e.note ? `<div class="companion-diary-note">我的备注：${escapeHtml(e.note)}</div>` : ''}
                ${e.partnerNote ? `<div class="companion-diary-partner-note">${getPartnerName()}：${escapeHtml(e.partnerNote)}</div>` : ''}
            </div>
        `).join('');
    }

    function renderDiaryStats(list) {
        const container = document.getElementById('companion-diary-stats');
        if (!container) return;
        const totalTimes = list.length;
        const totalSec = list.reduce((a, b) => a + b.actualSec, 0);
        const byMode = {};
        list.forEach(e => { byMode[e.mode] = (byMode[e.mode] || 0) + 1; });
        container.innerHTML = `
            <div class="companion-stats-title">统计</div>
            <div class="companion-stats-row">
                <div class="companion-stats-card"><div>${totalTimes}</div><span>陪伴次数</span></div>
                <div class="companion-stats-card"><div>${formatDuration(totalSec)}</div><span>累计时长</span></div>
            </div>
            <div class="companion-stats-modes">
                ${Object.entries(byMode).map(([k, c]) => `
                    <div class="companion-stats-mode">
                        <i class="fas ${MODES[k].icon}" style="color:${MODES[k].color}"></i>
                        <span>${MODES[k].label}</span>
                        <b>${c}</b>
                    </div>
                `).join('')}
            </div>
        `;
    }

    function formatMonth(ts) {
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    function formatDuration(sec) {
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        if (h > 0) return `${h}时${m}分`;
        if (m > 0) return `${m}分${s}秒`;
        return `${s}秒`;
    }

    // ─── 梦角主动邀请 ────────────────────────────────────────────────────────
    function scheduleRandomInvite() {
        const check = () => {
            if (state.active) return;
            if (Math.random() < 0.25) {
                const modes = Object.keys(MODES);
                const mode = modes[Math.floor(Math.random() * modes.length)];
                const m = MODES[mode];
                const times = m.inviteTimes;
                const t = times[Math.floor(Math.random() * times.length)];
                const sec = t === 'rest' ? 'rest' : t * 60;
                showCompanionInvite(mode, sec);
            }
        };
        const loop = () => {
            const delay = 15 * 60 * 1000 + Math.random() * 45 * 60 * 1000;
            setTimeout(() => { check(); loop(); }, delay);
        };
        loop();
    }

    function showCompanionInvite(mode, seconds) {
        const m = MODES[mode];
        const overlay = document.createElement('div');
        overlay.className = 'companion-invite-overlay';
        overlay.innerHTML = `
            <div class="companion-invite-card">
                <div class="companion-invite-avatar">
                    ${getPartnerAvatar() ? `<img src="${getPartnerAvatar()}">` : '<i class="fas fa-user"></i>'}
                </div>
                <p>${getPartnerName()} 想和你${m.label}</p>
                <span>时长：${seconds === 'rest' ? '好好休息' : (seconds / 60) + ' 分钟'}</span>
                <div class="companion-invite-actions">
                    <button class="secondary" onclick="this.closest('.companion-invite-overlay').remove()">拒绝</button>
                    <button onclick="window.companionAcceptInvite('${mode}', ${JSON.stringify(seconds)}); this.closest('.companion-invite-overlay').remove();">接受</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        setTimeout(() => { if (overlay.parentNode) overlay.remove(); }, 15000);
    }

    window.companionAcceptInvite = function(mode, seconds) {
        openCompanionModal();
        enterCompanion(mode, seconds);
        const originalAdd = addDiaryEntry;
        addDiaryEntry = function(entry) {
            entry.source = 'partner';
            originalAdd(entry);
            addDiaryEntry = originalAdd;
        };
    };

    // ─── 工具 ────────────────────────────────────────────────────────────────
    function escapeHtml(str) {
        if (str == null) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    // ─── 初始化 ───────────────────────────────────────────────────────────────
    function initCompanion() {
        const entry = document.createElement('div');
        entry.className = 'settings-item';
        entry.id = 'companion-function';
        entry.innerHTML = '<i class="fas fa-hand-holding-heart"></i><span>陪伴</span>';
        entry.addEventListener('click', () => {
            const advanced = document.getElementById('advanced-modal');
            if (advanced && typeof hideModal === 'function') hideModal(advanced);
            openCompanionModal();
        });
        const advanced = document.getElementById('advanced-modal');
        const list = advanced ? advanced.querySelector('.settings-item-list') : null;
        if (list) list.appendChild(entry);

        const diaryClose = document.getElementById('companion-diary-close');
        if (diaryClose) {
            diaryClose.addEventListener('click', () => {
                const modal = document.getElementById('companion-diary-modal');
                const content = document.getElementById('companion-diary-content');
                if (content) content.classList.remove('active');
                if (modal && typeof hideModal === 'function') hideModal(modal);
            });
        }

        scheduleRandomInvite();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initCompanion);
    } else {
        setTimeout(initCompanion, 900);
    }
})();
