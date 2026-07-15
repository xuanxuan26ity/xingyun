/**
 * 良缘 - 扩展功能
 * 锁屏壁纸 / 每日来信 / 亲密度 / 续火花
 */
(function() {
    'use strict';

    var STORAGE_PREFIX = 'LY_EXT_';
    var DAY_MS = 24 * 60 * 60 * 1000;

    // ========== 默认配置 ==========
    var extConfig = {
        lockBg: '',
        sparkDays: 0,              // 火花天数
        sparkLastDate: '',         // 最后聊天日期
        sparkCustomDays: 0,        // 用户自定义火花天数偏移
        intimacy: 0,               // 亲密度
        companionStartDate: '',    // 陪伴开始日期
        dailyLetterEnabled: false,
        dailyLetterLastDate: '',
        dailyLetterNextTime: 0
    };

    var dailyLetterTimer = null;

    // ========== 加载配置 ==========
    function loadExtConfig() {
        try {
            var saved = localStorage.getItem(STORAGE_PREFIX + 'config');
            if (saved) {
                var parsed = JSON.parse(saved);
                for (var k in parsed) {
                    if (extConfig.hasOwnProperty(k)) extConfig[k] = parsed[k];
                }
            }
        } catch(e) {}
    }
    function saveExtConfig() {
        try {
            localStorage.setItem(STORAGE_PREFIX + 'config', JSON.stringify(extConfig));
        } catch(e) {}
    }

    // ========== 1. 锁屏壁纸 ==========
    function applyLockScreen() {
        var bg = extConfig.lockBg;
        var overlay = document.getElementById('lock-screen-overlay');
        if (!overlay) return;
        if (bg) {
            overlay.style.backgroundImage = 'url(' + bg + ')';
            overlay.style.backgroundSize = 'cover';
            overlay.style.backgroundPosition = 'center';
        } else {
            overlay.style.backgroundImage = '';
        }
    }

    function setLockScreenBg(dataUrl) {
        extConfig.lockBg = dataUrl;
        saveExtConfig();
        applyLockScreen();
    }

    function clearLockScreenBg() {
        extConfig.lockBg = '';
        saveExtConfig();
        applyLockScreen();
        var lockPreview = document.getElementById('ext-lock-preview');
        if (lockPreview) {
            lockPreview.style.backgroundImage = '';
            lockPreview.style.display = 'none';
        }
    }

    // ========== 2. 每日来信 ==========
    function getDailyLetterPool() {
        var pool = [];
        if (typeof customReplies !== 'undefined' && Array.isArray(customReplies) && customReplies.length > 0) {
            customReplies.forEach(function(r) {
                var text = typeof r === 'string' ? r : (r && r.reply ? r.reply : '');
                if (text && text.trim()) pool.push(text.trim());
            });
        }
        return pool;
    }

    function generateDailyLetterContent() {
        var pool = getDailyLetterPool();
        if (pool.length === 0) return null;
        var maxCount = Math.min(50, pool.length);
        var minCount = Math.min(10, maxCount);
        var count = Math.floor(Math.random() * (maxCount - minCount + 1)) + minCount;
        var shuffled = pool.slice().sort(function() { return Math.random() - 0.5; });
        var picked = shuffled.slice(0, count);
        return picked.join('\n');
    }

    function midnightOf(dateStr) {
        var d = new Date(dateStr);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    }

    function todayStr() {
        return new Date().toISOString().split('T')[0];
    }

    function randomTimeInDay(dateStr) {
        return midnightOf(dateStr) + Math.floor(Math.random() * DAY_MS);
    }

    function scheduleDailyLetter() {
        if (dailyLetterTimer) { clearTimeout(dailyLetterTimer); dailyLetterTimer = null; }
        if (!extConfig.dailyLetterEnabled) return;

        var today = todayStr();
        var now = Date.now();

        // 今天已投递，安排明天
        if (extConfig.dailyLetterLastDate === today) {
            var tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);
            var nextTime = randomTimeInDay(tomorrow.toISOString().split('T')[0]);
            extConfig.dailyLetterNextTime = nextTime;
            saveExtConfig();
            dailyLetterTimer = setTimeout(deliverDailyLetter, Math.max(0, nextTime - now));
            return;
        }

        // 今天未投递，使用已安排的今日时间
        var todayMidnight = midnightOf(today);
        var scheduled = extConfig.dailyLetterNextTime;
        var isTodayScheduled = scheduled >= todayMidnight && scheduled < todayMidnight + DAY_MS;

        if (isTodayScheduled && scheduled > now) {
            dailyLetterTimer = setTimeout(deliverDailyLetter, scheduled - now);
        } else {
            // 时间已过或尚未安排，立即投递
            deliverDailyLetter();
        }
    }

    function deliverDailyLetter() {
        var content = generateDailyLetterContent();
        if (content && typeof envelopeData !== 'undefined' && Array.isArray(envelopeData.inbox)) {
            var letter = {
                id: 'daily_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
                content: content,
                receivedTime: Date.now(),
                isNew: true,
                type: 'daily'
            };
            envelopeData.inbox.push(letter);
            if (typeof saveEnvelopeData === 'function') saveEnvelopeData();
            if (typeof renderEnvelopeLists === 'function') renderEnvelopeLists();
            if (typeof showNotification === 'function') {
                showNotification('你收到了一封来自对方的每日来信 ✉️', 'success', 4000);
            }
        }

        extConfig.dailyLetterLastDate = todayStr();
        var tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        extConfig.dailyLetterNextTime = randomTimeInDay(tomorrow.toISOString().split('T')[0]);
        saveExtConfig();
        scheduleDailyLetter();
    }

    function setDailyLetterEnabled(enabled) {
        extConfig.dailyLetterEnabled = !!enabled;
        saveExtConfig();
        scheduleDailyLetter();
        if (typeof showNotification === 'function') {
            showNotification(enabled ? '已开启每日随机来信' : '已关闭每日随机来信', 'success', 2000);
        }
    }

    window.syncDailyLetterToggle = function() {
        var cb = document.getElementById('env-daily-letter-toggle');
        if (cb) cb.checked = extConfig.dailyLetterEnabled;
    };

    // ========== 3. 亲密度 & 火花 ==========
    function initCompanionDate() {
        if (!extConfig.companionStartDate) {
            extConfig.companionStartDate = new Date().toISOString().split('T')[0];
            saveExtConfig();
        }
    }

    function getCompanionDays() {
        if (!extConfig.companionStartDate) return 0;
        var start = new Date(extConfig.companionStartDate);
        var now = new Date();
        return Math.floor((now - start) / (1000 * 60 * 60 * 24)) + 1;
    }

    function onUserSendMessage() {
        var today = new Date().toISOString().split('T')[0];
        if (extConfig.sparkLastDate !== today) {
            extConfig.sparkLastDate = today;
            extConfig.sparkDays += 1;
            extConfig.intimacy += 1;
            saveExtConfig();
        }
        updateSparkUI();
        updateIntimacyUI();
    }

    function checkSparkExpiry() {
        updateSparkUI();
    }

    function updateSparkUI() {
        var today = new Date().toISOString().split('T')[0];
        var totalDays = extConfig.sparkDays + extConfig.sparkCustomDays;
        var isLit = extConfig.sparkLastDate === today;

        var displayEl = document.getElementById('ext-spark-display');
        if (displayEl) {
            displayEl.textContent = totalDays;
            displayEl.style.color = isLit ? '#ff4757' : 'var(--text-secondary)';
        }
        var statusEl = document.getElementById('ext-spark-status');
        if (statusEl) {
            statusEl.innerHTML = isLit
                ? '<span style="color:#ff4757;">🔥 火花点燃中 · ' + totalDays + ' 天</span>'
                : '<span style="color:var(--text-secondary);">🔥 火花已熄灭</span>';
        }

        var headerSpark = document.getElementById('header-spark');
        var headerSparkDays = document.getElementById('header-spark-days');
        var headerSparkIcon = document.getElementById('spark-icon');
        if (headerSpark) {
            headerSpark.title = isLit ? '火花点燃中 · ' + totalDays + ' 天' : '火花已熄灭';
        }
        if (headerSparkDays) {
            headerSparkDays.textContent = totalDays > 0 ? totalDays : '0';
            headerSparkDays.className = isLit ? 'spark-lit' : 'spark-dead';
        }
        if (headerSparkIcon) {
            headerSparkIcon.className = isLit ? 'spark-lit' : 'spark-dead';
        }

        var el = document.getElementById('spark-indicator');
        if (el) {
            if (isLit) {
                el.innerHTML = '<span style="color:#ff4757;font-size:14px;margin-left:4px;animation:sparkPulse 1.5s infinite;filter:grayscale(0%);">🔥</span>';
                el.title = totalDays + ' 天';
            } else {
                el.innerHTML = '<span style="color:var(--text-secondary);font-size:14px;margin-left:4px;filter:grayscale(100%);opacity:0.6;">🔥</span>';
                el.title = '火花已熄灭';
            }
        }
        var daysEl = document.getElementById('spark-days');
        if (daysEl) {
            daysEl.textContent = totalDays > 0 ? totalDays + '天' : '';
            daysEl.style.color = isLit ? '#ff4757' : 'var(--text-secondary)';
        }
    }

    function updateIntimacyUI() {
        var days = getCompanionDays();

        var daysEl = document.getElementById('ext-companion-days');
        if (daysEl) daysEl.textContent = days;
        var intimacyEl = document.getElementById('ext-intimacy-value');
        if (intimacyEl) intimacyEl.textContent = extConfig.intimacy;

        var el = document.getElementById('intimacy-display');
        if (el) el.textContent = '陪伴 ' + days + ' 天 · 亲密度 ' + extConfig.intimacy;
    }

    // ========== 设置面板 ==========
    function openExtSettings() {
        var modal = document.getElementById('ext-settings-modal');
        if (!modal) return;

        var lockPreview = document.getElementById('ext-lock-preview');
        if (lockPreview && extConfig.lockBg) {
            lockPreview.style.backgroundImage = 'url(' + extConfig.lockBg + ')';
            lockPreview.style.display = 'block';
        } else if (lockPreview) {
            lockPreview.style.display = 'none';
        }

        var sparkDays = document.getElementById('ext-spark-days');
        if (sparkDays) sparkDays.value = extConfig.sparkCustomDays;

        updateSparkUI();
        updateIntimacyUI();
        if (typeof showModal === 'function') {
            showModal(modal);
        } else {
            modal.style.display = 'flex';
        }
    }

    function closeExtSettings() {
        var modal = document.getElementById('ext-settings-modal');
        if (!modal) return;
        if (typeof hideModal === 'function') {
            hideModal(modal);
        } else {
            modal.style.display = 'none';
        }
    }

    function saveExtSettings() {
        var sparkDays = document.getElementById('ext-spark-days');
        if (sparkDays) extConfig.sparkCustomDays = parseInt(sparkDays.value) || 0;

        saveExtConfig();
        updateSparkUI();
        updateIntimacyUI();
        closeExtSettings();
        if (typeof showNotification === 'function') {
            showNotification('设置已保存', 'success', 2000);
        }
    }

    // ========== 初始化 ==========
    function init() {
        loadExtConfig();
        initCompanionDate();
        updateSparkUI();
        updateIntimacyUI();
        checkSparkExpiry();
        applyLockScreen();

        // 每天检查一次火花过期
        setInterval(checkSparkExpiry, 60 * 60 * 1000);

        // 每日来信绑定
        var dailyToggle = document.getElementById('env-daily-letter-toggle');
        if (dailyToggle) {
            dailyToggle.checked = extConfig.dailyLetterEnabled;
            dailyToggle.addEventListener('change', function() {
                setDailyLetterEnabled(this.checked);
            });
        }

        // 加载信封数据后安排每日来信
        if (typeof loadEnvelopeData === 'function') {
            loadEnvelopeData().then(function() {
                scheduleDailyLetter();
            }).catch(function(e) {
                console.warn('[daily-letter] 信封数据加载失败', e);
            });
        } else {
            scheduleDailyLetter();
        }

        // 暴露全局方法
        window.extFeatures = {
            setLockScreenBg: setLockScreenBg,
            clearLockScreenBg: clearLockScreenBg,
            onUserSendMessage: onUserSendMessage,
            openExtSettings: openExtSettings,
            closeExtSettings: closeExtSettings,
            saveExtSettings: saveExtSettings,
            extConfig: extConfig,
            updateSparkUI: updateSparkUI,
            updateIntimacyUI: updateIntimacyUI,
            getCompanionDays: getCompanionDays,
            setDailyLetterEnabled: setDailyLetterEnabled,
            scheduleDailyLetter: scheduleDailyLetter,
            deliverDailyLetter: deliverDailyLetter
        };
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
