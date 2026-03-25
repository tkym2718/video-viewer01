document.addEventListener('DOMContentLoaded', () => {
    const video = document.getElementById('video');
    const playPauseBtn = document.getElementById('playPauseBtn');
    const seekBar = document.getElementById('seekBar');
    const currentTime = document.getElementById('currentTime');
    const duration = document.getElementById('duration');
    const muteBtn = document.getElementById('muteBtn');
    const volumeBar = document.getElementById('volumeBar');
    const fileInput = document.getElementById('fileInput');
    const videoContainer = document.getElementById('videoContainer');

    const preview = document.getElementById('preview');
    const previewCanvas = document.getElementById('previewCanvas');
    const previewTime = document.getElementById('previewTime');
    const previewCtx = previewCanvas.getContext('2d');

    // 動画メタデータ読み込み時
    video.addEventListener('loadedmetadata', () => {
        duration.textContent = formatTime(video.duration);
        seekBar.max = video.duration;
    });

    // 再生位置変更時
    seekBar.addEventListener('input', () => {
        video.currentTime = seekBar.value;
    });

    // シークバープレビュー機能
    seekBar.addEventListener('mousemove', (e) => {
        if (!video.duration) return;

        const rect = seekBar.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const width = seekBar.clientWidth;
        const hoverTime = (x / width) * video.duration;

        if (hoverTime < 0 || hoverTime > video.duration) return;

        // プレビューの位置を更新
        preview.style.left = `${x}px`;
        preview.style.display = 'block';

        // プレビュー時間を更新
        previewTime.textContent = formatTime(hoverTime);

        // プレビューキャンバスにフレームを描画
        // videoのcurrentTimeを直接変更すると再生に影響するため、
        // seekedイベントを待たずに描画する。
        // 精度は落ちるが、プレビューとしては十分機能する。
        const tempVideo = video.cloneNode(); // 描画用にビデオ要素を複製
        tempVideo.currentTime = hoverTime;
        tempVideo.onseeked = () => {
             // canvasのサイズを動画のアスペクト比に合わせる
            const aspectRatio = tempVideo.videoWidth / tempVideo.videoHeight;
            previewCanvas.width = 160;
            previewCanvas.height = 160 / aspectRatio;
            previewCtx.drawImage(tempVideo, 0, 0, previewCanvas.width, previewCanvas.height);
        };
        // onseekedが発火しない場合もあるため、直接描画も試みる
        try {
            const aspectRatio = video.videoWidth / video.videoHeight;
            previewCanvas.width = 160;
            previewCanvas.height = 160 / aspectRatio;
            const tempCurrentTime = video.currentTime; // 現在の再生時間を保持
            video.currentTime = hoverTime;
            previewCtx.drawImage(video, 0, 0, previewCanvas.width, previewCanvas.height);
            video.currentTime = tempCurrentTime; // 再生時間を元に戻す
        } catch (error) {
            // console.error("Preview draw error:", error);
        }
    });

    seekBar.addEventListener('mouseleave', () => {
        preview.style.display = 'none';
    });

    muteBtn.addEventListener('click', () => {
        video.muted = !video.muted;
        muteBtn.textContent = video.muted ? 'Unmute' : 'Mute';
    });

    volumeBar.addEventListener('input', () => {
        video.volume = volumeBar.value;
    });

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const url = URL.createObjectURL(file);
            video.src = url;
            video.load();
        }
    });

    playPauseBtn.addEventListener('click', () => {
        if (video.paused) {
            video.play();
            playPauseBtn.textContent = 'Pause';
        } else {
            video.pause();
            playPauseBtn.textContent = 'Play';
        }
    });

    // 時間表示フォーマット
    function formatTime(seconds) {
        const date = new Date(seconds * 1000);
        return date.toISOString().substr(11, 8);
    }
});