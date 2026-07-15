/* TTS 真实语音 · 设置页逻辑 */
(function () {
    'use strict';

    let _lastSavedTtsConfig = null;
    let _ttsConfigDirty = false;
    let _ttsFieldsBound = false;

    const TTS_FIELD_IDS = ['tts-minimax-key', 'tts-group-id', 'tts-model', 'tts-voice-id'];

    function _normalizeTtsConfig(cfg) {
        cfg = cfg || {};
        let speed;
        if (cfg.speed === undefined || cfg.speed === null || cfg.speed === '') {
            speed = 1.0;
        } else {
            speed = Number(cfg.speed);
            if (!isFinite(speed)) speed = 1.0;
        }
        speed = Math.max(0.5, Math.min(2.0, speed));
        return {
            minimaxKey: String(cfg.minimaxKey || '').trim(),
            groupId: String(cfg.groupId || '').trim(),
            model: String(cfg.model || 'speech-02-turbo').trim() || 'speech-02-turbo',
            voiceId: String(cfg.voiceId || '').trim(),
            targetLang: String(cfg.targetLang || 'JA').trim() || 'JA',
            gender: String(cfg.gender || 'male').trim() || 'male',
            styleText: String(cfg.styleText || '').trim(),
            speed: speed
        };
    }

    function _readTtsFormConfig() {
        return _normalizeTtsConfig({
            minimaxKey: document.getElementById('tts-minimax-key')?.value,
            groupId: document.getElementById('tts-group-id')?.value,
            model: document.getElementById('tts-model')?.value,
            voiceId: document.getElementById('tts-voice-id')?.value,
            targetLang: _getSelectedTtsLang(),
            gender: document.querySelector('.tts-gender-btn.active')?.dataset.gender || 'male',
            styleText: (document.getElementById('tts-style-text')?.value || '').trim(),
            speed: document.getElementById('tts-speed')?.value
        });
    }

    function _isSameTtsConfig(a, b) {
        const left = _normalizeTtsConfig(a);
        const right = _normalizeTtsConfig(b);
        return left.minimaxKey === right.minimaxKey &&
            left.groupId === right.groupId &&
            left.model === right.model &&
            left.voiceId === right.voiceId &&
            left.targetLang === right.targetLang &&
            left.gender === right.gender &&
            left.styleText === right.styleText &&
            left.speed === right.speed;
    }

    function _paintTtsLangButtons(selectedLang) {
        document.querySelectorAll('.tts-lang-btn').forEach(btn => {
            const isActive = btn.dataset.lang === selectedLang;
            btn.classList.toggle('active', isActive);
            btn.style.border = isActive ? '1px solid var(--accent-color)' : '1px solid var(--border-color)';
            btn.style.background = isActive ? 'rgba(var(--accent-color-rgb),0.1)' : 'transparent';
            btn.style.color = isActive ? 'var(--accent-color)' : 'var(--text-secondary)';
            btn.style.fontWeight = isActive ? '600' : 'normal';
        });
        // 选原文时隐藏翻译选项
        const translateOpts = document.getElementById('tts-translate-options');
        if (translateOpts) translateOpts.style.display = selectedLang === 'RAW' ? 'none' : '';
    }

    function _getSelectedTtsLang() {
        return document.querySelector('.tts-lang-btn.active')?.dataset.lang || 'JA';
    }

    function _hasSavedTtsConfig() {
        const cfg = _normalizeTtsConfig(_lastSavedTtsConfig || {});
        return !!(cfg.minimaxKey || cfg.groupId || cfg.voiceId || cfg.model !== 'speech-02-turbo' || cfg.targetLang !== 'JA');
    }

    function _applyTtsSaveButtonState(isDirty) {
        const saveBtn = document.getElementById('tts-save-btn');
        if (!saveBtn) return;

        saveBtn.disabled = !isDirty;
        saveBtn.textContent = isDirty ? '保存配置' : (_hasSavedTtsConfig() ? '已保存' : '保存配置');
        saveBtn.style.background = isDirty ? 'var(--accent-color)' : 'var(--border-color)';
        saveBtn.style.color = isDirty ? '#fff' : 'var(--text-secondary)';
        saveBtn.style.cursor = isDirty ? 'pointer' : 'not-allowed';
        saveBtn.style.opacity = isDirty ? '1' : '0.65';
        saveBtn.style.boxShadow = isDirty ? '0 4px 14px rgba(var(--accent-color-rgb),0.24)' : 'none';
        saveBtn.style.transform = 'none';
    }

    function _setTtsDirty(isDirty) {
        _ttsConfigDirty = !!isDirty;
        _applyTtsSaveButtonState(_ttsConfigDirty);
        _updateTtsStatus();
    }

    function _checkTtsDirty() {
        if (!_lastSavedTtsConfig && window.voiceTTS) {
            _lastSavedTtsConfig = _normalizeTtsConfig(window.voiceTTS.getTtsConfig());
        }
        _setTtsDirty(!_isSameTtsConfig(_readTtsFormConfig(), _lastSavedTtsConfig));
    }

    function _bindTtsFieldListeners() {
        if (_ttsFieldsBound) return;
        const fields = TTS_FIELD_IDS
            .map(id => document.getElementById(id))
            .filter(Boolean);
        if (fields.length !== TTS_FIELD_IDS.length) return;

        fields.forEach(el => {
            el.addEventListener('input', _checkTtsDirty);
            el.addEventListener('change', _checkTtsDirty);
        });
        _ttsFieldsBound = true;
    }

    // ─── 初始化：打开聊天设置时填入已保存的值 ───
    function _initTtsFields() {
        if (!window.voiceTTS) return;
        const cfg = _normalizeTtsConfig(window.voiceTTS.getTtsConfig());
        const mKey  = document.getElementById('tts-minimax-key');
        const gId   = document.getElementById('tts-group-id');
        const model = document.getElementById('tts-model');
        const vId   = document.getElementById('tts-voice-id');
        const styleText = document.getElementById('tts-style-text');
        const styleCount = document.getElementById('tts-style-count');
        const speedEl   = document.getElementById('tts-speed');
        const speedInput = document.getElementById('tts-speed-value');
        if (mKey)  mKey.value  = cfg.minimaxKey;
        if (gId)   gId.value   = cfg.groupId;
        if (model) model.value = cfg.model;
        if (vId)   vId.value   = cfg.voiceId;
        if (styleText) { styleText.value = cfg.styleText || ''; }
        if (styleCount) styleCount.textContent = (cfg.styleText || '').length;
        if (speedEl)    speedEl.value = String(cfg.speed);
        if (speedInput) speedInput.value = cfg.speed.toFixed(2);
        // 说话风格 textarea：实时字数 + dirty 检测（只绑一次）
        if (styleText && !styleText.dataset.bound) {
            styleText.dataset.bound = '1';
            styleText.addEventListener('input', () => {
                if (styleCount) styleCount.textContent = (styleText.value || '').length;
                _checkTtsDirty();
            });
        }
        // 滑块 ↔ 输入框双向同步 + dirty 检测（只绑一次）
        if (speedEl && !speedEl.dataset.bound) {
            speedEl.dataset.bound = '1';
            speedEl.addEventListener('input', () => {
                // 拖滑块 → 同步到输入框
                if (speedInput) speedInput.value = Number(speedEl.value).toFixed(2);
                _checkTtsDirty();
            });
        }
        if (speedInput && !speedInput.dataset.bound) {
            speedInput.dataset.bound = '1';
            speedInput.addEventListener('input', () => {
                const v = Number(speedInput.value);
                if (isFinite(v) && speedEl) {
                    speedEl.value = String(Math.max(0.5, Math.min(2, v)));
                }
                _checkTtsDirty();
            });
            const clampInput = () => {
                let v = Number(speedInput.value);
                if (!isFinite(v) || speedInput.value === '') v = 1.0;
                v = Math.max(0.5, Math.min(2, v));
                v = Math.round(v * 100) / 100;
                speedInput.value = v.toFixed(2);
                if (speedEl) speedEl.value = String(v);
                _checkTtsDirty();
            };
            speedInput.addEventListener('change', clampInput);
            speedInput.addEventListener('blur', clampInput);
            speedInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    clampInput();
                    speedInput.blur();
                }
            });
        }
        _lastSavedTtsConfig = cfg;
        _paintTtsLangButtons(cfg.targetLang);
        // 性别按钮高亮
        const savedGender = cfg.gender || 'male';
        document.querySelectorAll('.tts-gender-btn').forEach(btn => {
            const isActive = btn.dataset.gender === savedGender;
            btn.classList.toggle('active', isActive);
            btn.style.border = isActive ? '1px solid var(--accent-color)' : '1px solid var(--border-color)';
            btn.style.background = isActive ? 'rgba(var(--accent-color-rgb),0.1)' : 'transparent';
            btn.style.color = isActive ? 'var(--accent-color)' : 'var(--text-secondary)';
            btn.style.fontWeight = isActive ? '600' : 'normal';
        });
        _bindTtsFieldListeners();
        _setTtsDirty(false);
    }

    function _updateTtsStatus() {
        const el = document.getElementById('tts-status');
        if (!el || !window.voiceTTS) return;
        if (_ttsConfigDirty) {
            el.style.color = 'var(--accent-color)';
            el.textContent = '配置有修改，点击保存配置后才会生效';
            return;
        }
        if (window.voiceTTS.isTtsReady()) {
            el.style.color = '#4CAF50';
            el.textContent = '✓ 配置已保存，真实语音已启用';
        } else {
            el.style.color = 'var(--text-secondary)';
            el.textContent = '填写 MiniMax API Key、Group ID 和 Voice ID 后保存即可启用';
        }
    }

    // ─── 语言切换 ───
    window._setTtsLang = function(lang) {
        const nextLang = lang || 'JA';
        _paintTtsLangButtons(nextLang);
        _checkTtsDirty();
    };

    // ─── 性别切换 ───
    window._setTtsGender = function(gender, btn) {
        document.querySelectorAll('.tts-gender-btn').forEach(b => {
            const isActive = b === btn;
            b.classList.toggle('active', isActive);
            b.style.border = isActive ? '1px solid var(--accent-color)' : '1px solid var(--border-color)';
            b.style.background = isActive ? 'rgba(var(--accent-color-rgb),0.1)' : 'transparent';
            b.style.color = isActive ? 'var(--accent-color)' : 'var(--text-secondary)';
            b.style.fontWeight = isActive ? '600' : 'normal';
        });
        _checkTtsDirty();
    };

    // ─── 风格预设 ───
    window._setTtsStylePreset = function(btn) {
        const styleText = document.getElementById('tts-style-text');
        const styleCount = document.getElementById('tts-style-count');
        if (styleText) {
            styleText.value = btn.dataset.style || '';
            if (styleCount) styleCount.textContent = styleText.value.length;
        }
        _checkTtsDirty();
    };

    // ─── 保存配置 ───
    window._saveTtsConfig = function () {
        if (!window.voiceTTS || !_ttsConfigDirty) return;
        const cfg = _readTtsFormConfig();
        window.voiceTTS.saveTtsConfig(cfg.minimaxKey, cfg.groupId, cfg.voiceId, cfg.model, cfg.targetLang, cfg.gender, cfg.styleText, cfg.speed);
        _lastSavedTtsConfig = cfg;
        _setTtsDirty(false);
        if (window.voiceTTS.clearMemoryCache) window.voiceTTS.clearMemoryCache();
        if (typeof showNotification === 'function') {
            showNotification('配置已保存，语音缓存已重置', 'success');
        }
    };

    // ─── 试听：用当前表单状态合成测试句，按滑块语速本地播放 ───
    let _speedPreviewAudio = null;
    window._previewTts = async function () {
        if (!window.voiceTTS) return;
        const btn   = document.getElementById('tts-preview-btn');
        const label = document.getElementById('tts-preview-label');
        const speedEl = document.getElementById('tts-speed');

        if (_speedPreviewAudio && !_speedPreviewAudio.paused) {
            try { _speedPreviewAudio.pause(); } catch (_) {}
            _speedPreviewAudio = null;
            if (label) label.textContent = '试听';
            return;
        }

        const cfg = _readTtsFormConfig();
        if (!cfg.minimaxKey || !cfg.groupId || !cfg.voiceId) {
            if (typeof showNotification === 'function') {
                showNotification('请先填写 MiniMax Key、Group ID 和 Voice ID', 'error');
            }
            return;
        }

        if (btn) btn.disabled = true;
        if (label) label.textContent = '生成中…';

        try {
            const audioUrl = await window.voiceTTS.previewWithConfig(cfg);
            const audio = new Audio(audioUrl);
            const currentSpeed = speedEl ? Number(speedEl.value) : cfg.speed;
            window.voiceTTS.applyPlaybackSettings(audio, currentSpeed);
            _speedPreviewAudio = audio;
            if (label) label.textContent = '播放中';
            audio.onended = () => {
                if (label) label.textContent = '试听';
                if (_speedPreviewAudio === audio) _speedPreviewAudio = null;
            };
            audio.onerror = () => {
                if (label) label.textContent = '试听';
                if (_speedPreviewAudio === audio) _speedPreviewAudio = null;
                if (typeof showNotification === 'function') showNotification('试听播放失败', 'error');
            };
            await audio.play();
        } catch (err) {
            console.error('[tts-preview]', err);
            if (label) label.textContent = '试听';
            if (typeof showNotification === 'function') {
                showNotification('试听失败：' + (err.message || '未知错误'), 'error');
            }
        } finally {
            if (btn) btn.disabled = false;
        }
    };

    // 拖动滑块或输入数字时，如果正在播放试听，实时改变播放速度（即时反馈）
    document.addEventListener('input', (e) => {
        if (!_speedPreviewAudio || !window.voiceTTS) return;
        if (e.target && (e.target.id === 'tts-speed' || e.target.id === 'tts-speed-value')) {
            const v = Number(e.target.value);
            if (isFinite(v)) {
                window.voiceTTS.applyPlaybackSettings(_speedPreviewAudio, Math.max(0.5, Math.min(2, v)));
            }
        }
    });

    // ─── 聊天设置打开时初始化 ───
    const chatModal = document.getElementById('chat-modal');
    if (chatModal) {
        const observer = new MutationObserver(() => {
            if (chatModal.classList.contains('active')) {
                setTimeout(_initTtsFields, 50);
            }
        });
        observer.observe(chatModal, { attributes: true, attributeFilter: ['class'] });
    }

    // ─── 页面加载时也回填一次（防止刷新后显示空白）───
    document.addEventListener('DOMContentLoaded', () => setTimeout(_initTtsFields, 300));
    setTimeout(_initTtsFields, 500);

    // ============================================
    // 声音克隆 Modal 控制
    // ============================================
    let _clonedVoiceId = null;
    let _previewAudio  = null;

    window._openVoiceCloneModal = function () {
        const modal = document.getElementById('voice-clone-modal');
        if (!modal) return;
        _resetCloneModal();
        if (typeof showModal === 'function') {
            showModal(modal);
        } else {
            modal.classList.add('active');
            document.body.classList.add('modal-open');
        }
    };

    window._closeVoiceCloneModal = function () {
        const modal = document.getElementById('voice-clone-modal');
        if (!modal) return;
        if (typeof hideModal === 'function') {
            hideModal(modal);
        } else {
            modal.classList.remove('active');
            document.body.classList.remove('modal-open');
        }
        if (_previewAudio) { _previewAudio.pause(); _previewAudio = null; }
    };

    function _resetCloneModal() {
        _clonedVoiceId = null;
        if (_previewAudio) { _previewAudio.pause(); _previewAudio = null; }
        const s1 = document.getElementById('voice-clone-step1');
        const s2 = document.getElementById('voice-clone-step2');
        const loading = document.getElementById('voice-clone-loading');
        const preview = document.getElementById('voice-clone-preview');
        const status  = document.getElementById('voice-clone-step1-status');
        const label   = document.getElementById('voice-clone-upload-label');
        const fileInput = document.getElementById('voice-clone-file-input');
        if (s1) s1.style.display = '';
        if (s2) s2.style.display = 'none';
        if (loading) loading.style.display = '';
        if (preview) preview.style.display = 'none';
        if (status)  status.textContent = '';
        if (label)   label.textContent  = '点击选择音频文件';
        if (fileInput) fileInput.value  = '';
    }

    window._retryVoiceClone = _resetCloneModal;

    // 文件选择后更新标签
    document.addEventListener('DOMContentLoaded', function () {
        const fileInput = document.getElementById('voice-clone-file-input');
        if (fileInput) {
            fileInput.addEventListener('change', function () {
                const label = document.getElementById('voice-clone-upload-label');
                if (label && fileInput.files[0]) {
                    label.textContent = '已选择：' + fileInput.files[0].name;
                }
            });
        }
    });

    // ─── 开始克隆 ───
    window._startVoiceClone = async function () {
        if (!window.voiceTTS) return;
        const fileInput = document.getElementById('voice-clone-file-input');
        const file = fileInput && fileInput.files[0];
        const status = document.getElementById('voice-clone-step1-status');
        if (!file) {
            if (status) { status.style.color = '#e57373'; status.textContent = '请先选择音频文件'; }
            return;
        }
        // 简单校验：格式 + 大小（MiniMax 通常要求 mp3/wav/m4a，且文件不宜过大）
        const allowedTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/m4a', 'audio/webm', 'audio/ogg'];
        const extOk = /\.(mp3|wav|m4a|mp4|webm|ogg)$/i.test(file.name);
        if (!allowedTypes.includes(file.type) && !extOk) {
            if (status) { status.style.color = '#e57373'; status.textContent = '不支持的音频格式，请上传 mp3、wav、m4a 等常见格式'; }
            return;
        }
        if (file.size > 50 * 1024 * 1024) {
            if (status) { status.style.color = '#e57373'; status.textContent = '音频文件过大，请上传 50MB 以内的文件'; }
            return;
        }
        const name = (document.getElementById('voice-clone-name')?.value || '').trim() || '梦角';

        const s1 = document.getElementById('voice-clone-step1');
        const s2 = document.getElementById('voice-clone-step2');
        if (s1) s1.style.display = 'none';
        if (s2) s2.style.display = '';

        try {
            _clonedVoiceId = await window.voiceTTS.cloneVoice(file, name);
            const loading = document.getElementById('voice-clone-loading');
            const preview = document.getElementById('voice-clone-preview');
            if (loading) loading.style.display = 'none';
            if (preview) preview.style.display = '';
        } catch (err) {
            console.error('[voice-clone]', err);
            if (s1) s1.style.display = '';
            if (s2) s2.style.display = 'none';
            const status = document.getElementById('voice-clone-step1-status');
            if (status) {
                status.style.color = '#e57373';
                status.textContent = '克隆失败：' + (err.message || '请检查 API Key 和网络');
            }
        }
    };

    // ─── 试听 ───
    window._playVoicePreview = async function () {
        if (!_clonedVoiceId || !window.voiceTTS) return;
        const btn = document.getElementById('voice-clone-play-preview');
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> 生成中…'; }

        const cfg = window.voiceTTS.getTtsConfig();
        const origId = cfg.voiceId;
        let restored = false;
        function restoreVoiceId() {
            if (restored) return;
            restored = true;
            window.voiceTTS.saveTtsConfig(cfg.minimaxKey, cfg.groupId, origId, cfg.model, cfg.targetLang, cfg.gender, cfg.styleText, cfg.speed);
        }

        try {
            // 临时切换到克隆的声音生成试听
            window.voiceTTS.saveTtsConfig(cfg.minimaxKey, cfg.groupId, _clonedVoiceId, cfg.model, cfg.targetLang, cfg.gender, cfg.styleText, cfg.speed);

            const audioUrl = await window.voiceTTS.previewClonedVoice(_clonedVoiceId);
            if (_previewAudio) _previewAudio.pause();
            _previewAudio = new Audio(audioUrl);
            _previewAudio.play();
            _previewAudio.onended = () => {
                if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> 再听一次'; }
            };
            _previewAudio.onerror = () => {
                if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> 试听效果'; }
            };
        } catch (err) {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> 试听效果'; }
            if (typeof showNotification === 'function') {
                showNotification('试听失败：' + (err.message || ''), 'error');
            }
        } finally {
            restoreVoiceId();
        }
    };

    // ─── 确认使用克隆的声音 ───
    window._confirmVoiceClone = function () {
        if (!_clonedVoiceId || !window.voiceTTS) return;

        const vIdInput = document.getElementById('tts-voice-id');
        if (vIdInput) vIdInput.value = _clonedVoiceId;
        _checkTtsDirty();

        window._closeVoiceCloneModal();
        if (typeof showNotification === 'function') {
            showNotification('声音 ID 已填入，请点击保存配置后生效', 'success');
        }
    };

})();
