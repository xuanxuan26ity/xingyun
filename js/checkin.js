/* 查岗功能：对方发送消息时极小概率触发，180秒内上传照片 */
(function() {
    'use strict';

    var CHECKIN_CHANCE = 0.002;       // 触发概率 0.2%（原 2% 缩小十倍）
    var CHECKIN_TIMEOUT = 180;        // 倒计时秒数
    var _checkinActive = false;
    var _checkinTimer = null;
    var _countdownInterval = null;

    function getCheckinModal() {
        return document.getElementById('checkin-modal');
    }

    function getCheckinOverlay() {
        return document.getElementById('checkin-overlay');
    }

    function showCheckinCard() {
        if (_checkinActive) return;
        var modal = getCheckinModal();
        var overlay = getCheckinOverlay();
        if (!modal || !overlay) return;

        _checkinActive = true;
        overlay.style.display = 'flex';
        modal.style.display = 'flex';

        var timerEl = document.getElementById('checkin-timer');
        var barEl = document.getElementById('checkin-progress-bar');
        var secondsLeft = CHECKIN_TIMEOUT;

        if (timerEl) timerEl.textContent = secondsLeft + 's';
        if (barEl) barEl.style.width = '100%';

        _countdownInterval = setInterval(function() {
            secondsLeft -= 1;
            if (timerEl) timerEl.textContent = secondsLeft + 's';
            if (barEl) barEl.style.width = (secondsLeft / CHECKIN_TIMEOUT * 100) + '%';
            if (secondsLeft <= 0) {
                clearInterval(_countdownInterval);
                onCheckinTimeout();
            }
        }, 1000);

        _checkinTimer = setTimeout(function() {
            onCheckinTimeout();
        }, CHECKIN_TIMEOUT * 1000);
    }

    function closeCheckinCard() {
        var modal = getCheckinModal();
        var overlay = getCheckinOverlay();
        if (modal) modal.style.display = 'none';
        if (overlay) overlay.style.display = 'none';
        _checkinActive = false;
        if (_checkinTimer) {
            clearTimeout(_checkinTimer);
            _checkinTimer = null;
        }
        if (_countdownInterval) {
            clearInterval(_countdownInterval);
            _countdownInterval = null;
        }
    }

    function onCheckinTimeout() {
        if (!_checkinActive) return;
        closeCheckinCard();
        if (typeof showNotification === 'function') {
            showNotification('查岗失败：超时未上传照片', 'error', 3000);
        }
    }

    function onCheckinSuccess(imageDataUrl) {
        if (!_checkinActive) return;
        closeCheckinCard();

        // 将照片作为用户消息发送
        if (typeof addMessage === 'function') {
            addMessage({
                id: Date.now(),
                sender: 'user',
                text: '',
                timestamp: new Date(),
                image: imageDataUrl,
                status: 'sent',
                favorited: false,
                note: null,
                type: 'normal'
            });
        }

        if (typeof showNotification === 'function') {
            showNotification('查岗完成：照片已上传', 'success', 3000);
        }
    }

    function handleFileSelect(input) {
        if (!input || !input.files || !input.files[0]) return;
        var file = input.files[0];
        if (!file.type.startsWith('image/')) {
            if (typeof showNotification === 'function') {
                showNotification('请选择图片文件', 'error', 2000);
            }
            return;
        }
        var reader = new FileReader();
        reader.onload = function(e) {
            onCheckinSuccess(e.target.result);
        };
        reader.onerror = function() {
            if (typeof showNotification === 'function') {
                showNotification('图片读取失败，请重试', 'error', 2000);
            }
        };
        reader.readAsDataURL(file);
        input.value = '';
    }

    function maybeTriggerCheckIn() {
        if (_checkinActive) return;
        if (Math.random() >= CHECKIN_CHANCE) return;
        // 避免在其他模态框打开时触发
        var anyModalOpen = false;
        var modals = document.querySelectorAll('.modal');
        for (var i = 0; i < modals.length; i++) {
            var m = modals[i];
            if (m.id === 'checkin-modal') continue;
            var style = window.getComputedStyle(m);
            if (style.display !== 'none' && style.visibility !== 'hidden') {
                anyModalOpen = true;
                break;
            }
        }
        if (anyModalOpen) return;
        showCheckinCard();
    }

    function init() {
        var albumBtn = document.getElementById('checkin-album-btn');
        var cameraBtn = document.getElementById('checkin-camera-btn');
        var albumInput = document.getElementById('checkin-album-input');
        var cameraInput = document.getElementById('checkin-camera-input');

        if (albumBtn && albumInput) {
            albumBtn.addEventListener('click', function() { albumInput.click(); });
            albumInput.addEventListener('change', function() { handleFileSelect(albumInput); });
        }
        if (cameraBtn && cameraInput) {
            cameraBtn.addEventListener('click', function() { cameraInput.click(); });
            cameraInput.addEventListener('change', function() { handleFileSelect(cameraInput); });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.checkInSystem = {
        trigger: maybeTriggerCheckIn,
        isActive: function() { return _checkinActive; }
    };
})();
