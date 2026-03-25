
document.addEventListener('DOMContentLoaded', () => {
    class VideoPlayer {
        constructor() {
            this.initializeDOMElements();
            this.initializeVariables();
            this.addEventListeners();
        }

        initializeDOMElements() {
            // Player
            this.videoPlayer = document.getElementById('video-player');
            this.videoContainer = document.getElementById('video-container');
            
            // File Info
            this.selectFolderBtn = document.getElementById('select-folder-btn');
            this.selectFilesBtn = document.getElementById('select-files-btn');
            this.fileInput = document.getElementById('file-input');
            this.filesInput = document.getElementById('files-input');
            this.videoCounter = document.getElementById('video-counter');
            this.fileNameDisplay = document.getElementById('file-info-top-left');

            // Navigation
            this.prevVideoBtn = document.getElementById('prev-video-btn');
            this.nextVideoBtn = document.getElementById('next-video-btn');

            // Controls
            this.controlsBar = document.querySelector('.controls-bar');
            this.playPauseBtn = document.getElementById('play-pause-btn');
            this.playPauseImg = this.playPauseBtn.querySelector('img');
            this.rewindBtn = document.getElementById('rewind-btn');
            this.forwardBtn = document.getElementById('forward-btn');
            this.seekBar = document.getElementById('seek-bar');
            this.timeDisplay = document.getElementById('time-display');
            this.muteBtn = document.getElementById('mute-btn');
            this.volumeBar = document.getElementById('volume-bar');
            this.speedBtn = document.getElementById('speed-btn');
            this.fullscreenBtn = document.getElementById('fullscreen-btn');

            // Seek Preview
            this.seekPreview = document.getElementById('seek-preview');
            this.seekPreviewCanvas = document.getElementById('seek-preview-canvas');
            this.seekPreviewTime = document.getElementById('seek-preview-time');
            this.previewVideo = document.createElement('video');
            this.previewVideo.muted = true;
            this.previewCtx = this.seekPreviewCanvas.getContext('2d');

            // Audio Highlight
            this.audioHighlightBar = document.getElementById('audio-highlight-bar');
            this.audioHighlightCanvas = document.getElementById('audio-highlight-canvas');
            this.audioHighlightCtx = this.audioHighlightCanvas.getContext('2d');
        }

        initializeVariables() {
            this.videoFiles = [];
            this.currentVideoIndex = -1;
            this.controlsTimeout = null;
            this.seekPreviewTimeout = null;
            this.lastVolume = 1;
            this.SKIP_TIME = 10;
            this.CONTROLS_TIMEOUT_MS = 3000;
            this.SEEK_PREVIEW_DELAY_MS = 100;

            // Audio Highlight
            this.audioLoudnessData = null;
            this.isSeekBarDragging = false;
            this.LOUDNESS_SEGMENTS = 200;
        }

        addEventListeners() {
            // File Loading
            this.selectFolderBtn.addEventListener('click', () => this.fileInput.click());
            this.selectFilesBtn.addEventListener('click', () => this.filesInput.click());
            this.fileInput.addEventListener('change', (e) => this.handleFileSelection(e, true));
            this.filesInput.addEventListener('change', (e) => this.handleFileSelection(e, false));

            // Navigation
            this.nextVideoBtn.addEventListener('click', () => this.playNextVideo());
            this.prevVideoBtn.addEventListener('click', () => this.playPrevVideo());
            this.videoContainer.addEventListener('wheel', (e) => this.handleWheelNavigation(e));

            // Playback Controls
            this.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
            this.videoPlayer.addEventListener('click', () => this.togglePlayPause());
            this.videoPlayer.addEventListener('play', () => this.updatePlayPauseIcon(true));
            this.videoPlayer.addEventListener('pause', () => this.updatePlayPauseIcon(false));
            this.videoPlayer.addEventListener('ended', () => this.playNextVideo());
            this.forwardBtn.addEventListener('click', () => this.skip(this.SKIP_TIME));
            this.rewindBtn.addEventListener('click', () => this.skip(-this.SKIP_TIME));

            // Seek Bar
            this.videoPlayer.addEventListener('loadedmetadata', () => this.initializeSeekBar());
            this.videoPlayer.addEventListener('timeupdate', () => this.updateTimeAndSeekBar());
            this.seekBar.addEventListener('input', () => this.seekVideo());

            // Audio Highlight (show on drag)
            this.seekBar.addEventListener('mousedown', () => this.onSeekBarDragStart());
            document.addEventListener('mouseup', () => this.onSeekBarDragEnd());
            this.seekBar.addEventListener('touchstart', () => this.onSeekBarDragStart(), { passive: true });
            document.addEventListener('touchend', () => this.onSeekBarDragEnd());

            // Seek Preview
            this.seekBar.addEventListener('mousemove', (e) => this.handleSeekPreview(e));
            this.seekBar.addEventListener('mouseleave', () => this.hideSeekPreview());
            this.previewVideo.addEventListener('seeked', () => this.drawPreviewFrame());

            // Volume
            this.muteBtn.addEventListener('click', () => this.toggleMute());
            this.volumeBar.addEventListener('input', (e) => this.setVolume(e.target.value));
            this.videoPlayer.addEventListener('volumechange', () => this.updateVolumeUI());

            // Speed
            this.speedBtn.addEventListener('click', () => this.toggleSpeed());

            // Fullscreen
            this.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());

            // Keyboard Shortcuts
            document.addEventListener('keydown', (e) => this.handleKeydown(e));

            // Controls Bar Visibility
            this.videoContainer.addEventListener('mousemove', () => this.showControlsTemporarily());
            this.videoContainer.addEventListener('mouseleave', () => this.hideControls());
            this.videoPlayer.addEventListener('pause', () => this.showControlsPermanently());
            this.videoPlayer.addEventListener('play', () => this.showControlsTemporarily(500));
        }

        // --- File Handling ---
        handleFileSelection(event, isDirectory) {
            const files = Array.from(event.target.files);
            const videoExtensions = ['.mp4', '.mov', '.webm', '.avi'];
            const videoFiles = files.filter(file => 
                videoExtensions.some(ext => file.name.toLowerCase().endsWith(ext))
            );

            if (videoFiles.length === 0) {
                this.videoCounter.textContent = '対応する動画ファイルが見つかりませんでした。';
                return;
            }

            this.videoFiles.forEach(video => URL.revokeObjectURL(video.url));
            
            // isDirectory and webkitRelativePath are used for folder selection
            if (isDirectory) {
                videoFiles.sort((a, b) => a.webkitRelativePath.localeCompare(b.webkitRelativePath, undefined, { numeric: true, sensitivity: 'base' }));
            } else {
                // For file selection, sort by name
                videoFiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
            }
            
            this.videoFiles = videoFiles.map(file => ({
                url: URL.createObjectURL(file),
                path: isDirectory ? file.webkitRelativePath : file.name
            }));

            this.loadVideo(0);
            this.updateNavUI();
        }

        loadVideo(index) {
            if (index < 0 || index >= this.videoFiles.length) return;
            
            this.currentVideoIndex = index;
            const video = this.videoFiles[this.currentVideoIndex];
            this.videoPlayer.src = video.url;
            this.previewVideo.src = video.url;
            this.videoPlayer.play().catch(e => console.error("Autoplay was prevented:", e));

            const pathParts = video.path.split('/');
            const fileName = pathParts[pathParts.length - 1];
            const folderName = pathParts.length > 1 ? pathParts[pathParts.length - 2] : '動画ビューア';
            document.title = folderName;
            this.fileNameDisplay.textContent = fileName;
            
            this.updateCounter();

            // Analyze audio loudness for highlight visualization
            this.audioLoudnessData = null;
            this.analyzeAudioLoudness(video.url);
        }

        updateNavUI() {
            const hasVideos = this.videoFiles.length > 0;
            const displayStyle = hasVideos ? 'block' : 'none';
            this.prevVideoBtn.style.display = displayStyle;
            this.nextVideoBtn.style.display = displayStyle;
        }
        
        updateCounter() {
            if (this.videoFiles.length > 0) {
                this.videoCounter.textContent = `${this.currentVideoIndex + 1} / ${this.videoFiles.length}`;
            } else {
                this.videoCounter.textContent = '動画が読み込まれていません';
            }
        }

        // --- Navigation ---
        playNextVideo() {
            if (this.videoFiles.length === 0) return;
            const nextIndex = (this.currentVideoIndex + 1) % this.videoFiles.length;
            this.loadVideo(nextIndex);
        }

        playPrevVideo() {
            if (this.videoFiles.length === 0) return;
            const prevIndex = (this.currentVideoIndex - 1 + this.videoFiles.length) % this.videoFiles.length;
            this.loadVideo(prevIndex);
        }

        handleWheelNavigation(e) {
            if (this.videoFiles.length === 0) return;
            e.preventDefault();
            if (e.deltaY > 0) {
                this.playNextVideo();
            } else {
                this.playPrevVideo();
            }
        }

        // --- Playback ---
        togglePlayPause() {
            if (!this.videoPlayer.src) return;
            if (this.videoPlayer.paused) {
                this.videoPlayer.play();
            } else {
                this.videoPlayer.pause();
            }
        }

        updatePlayPauseIcon(isPlaying) {
            this.playPauseImg.src = isPlaying ? 'images/stop.png' : 'images/resume.png';
            this.playPauseImg.alt = isPlaying ? '一時停止' : '再生';
        }

        skip(seconds) {
            this.videoPlayer.currentTime += seconds;
        }

        // --- Seek Bar & Time ---
        initializeSeekBar() {
             this.seekBar.max = this.videoPlayer.duration;
        }

        updateTimeAndSeekBar() {
            this.seekBar.value = this.videoPlayer.currentTime;
            this.timeDisplay.textContent = `${this.formatTime(this.videoPlayer.currentTime)} / ${this.formatTime(this.videoPlayer.duration || 0)}`;
        }

        seekVideo() {
            this.videoPlayer.currentTime = this.seekBar.value;
            // Update highlight playhead while dragging
            if (this.isSeekBarDragging && this.audioLoudnessData) {
                this.drawAudioHighlightWithPlayhead();
            }
        }

        formatTime(seconds) {
            const min = Math.floor(seconds / 60);
            const sec = Math.floor(seconds % 60);
            return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
        }

        // --- Seek Preview ---
        handleSeekPreview(e) {
            if (!this.videoPlayer.duration) return;

            const rect = this.seekBar.getBoundingClientRect();
            const hoverTime = (e.clientX - rect.left) / rect.width * this.videoPlayer.duration;

            this.seekPreviewTime.textContent = this.formatTime(hoverTime);
            
            const previewLeft = e.clientX - rect.left - (this.seekPreview.offsetWidth / 2);
            const minLeft = 0;
            const maxLeft = rect.width - this.seekPreview.offsetWidth;
            this.seekPreview.style.left = `${Math.max(minLeft, Math.min(previewLeft, maxLeft))}px`;
            this.seekPreview.style.display = 'flex';

            clearTimeout(this.seekPreviewTimeout);
            this.seekPreviewTimeout = setTimeout(() => {
                this.previewVideo.currentTime = hoverTime;
            }, this.SEEK_PREVIEW_DELAY_MS);
        }

        drawPreviewFrame() {
            this.previewCtx.drawImage(this.previewVideo, 0, 0, this.seekPreviewCanvas.width, this.seekPreviewCanvas.height);
        }

        hideSeekPreview() {
            this.seekPreview.style.display = 'none';
            clearTimeout(this.seekPreviewTimeout);
        }

        // --- Audio Highlight (見どころ) ---
        async analyzeAudioLoudness(videoUrl) {
            try {
                // Show loading state
                this.showHighlightLoading();

                const response = await fetch(videoUrl);
                const arrayBuffer = await response.arrayBuffer();
                const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                await audioContext.close();

                const numChannels = audioBuffer.numberOfChannels;
                const sampleRate = audioBuffer.sampleRate;
                const totalSamples = audioBuffer.length;
                const segmentSize = Math.floor(totalSamples / this.LOUDNESS_SEGMENTS);

                // Merge all channels into one array
                const merged = new Float32Array(totalSamples);
                for (let ch = 0; ch < numChannels; ch++) {
                    const channelData = audioBuffer.getChannelData(ch);
                    for (let i = 0; i < totalSamples; i++) {
                        merged[i] += channelData[i];
                    }
                }
                // Average across channels
                if (numChannels > 1) {
                    for (let i = 0; i < totalSamples; i++) {
                        merged[i] /= numChannels;
                    }
                }

                // Calculate RMS for each segment
                const rmsValues = new Float32Array(this.LOUDNESS_SEGMENTS);
                let maxRms = 0;
                for (let seg = 0; seg < this.LOUDNESS_SEGMENTS; seg++) {
                    const start = seg * segmentSize;
                    const end = Math.min(start + segmentSize, totalSamples);
                    let sumOfSquares = 0;
                    for (let i = start; i < end; i++) {
                        sumOfSquares += merged[i] * merged[i];
                    }
                    const rms = Math.sqrt(sumOfSquares / (end - start));
                    rmsValues[seg] = rms;
                    if (rms > maxRms) maxRms = rms;
                }

                // Normalize to 0~1
                if (maxRms > 0) {
                    for (let i = 0; i < this.LOUDNESS_SEGMENTS; i++) {
                        rmsValues[i] /= maxRms;
                    }
                }

                this.audioLoudnessData = rmsValues;
                // Pre-draw so it's ready when user drags
                this.drawAudioHighlight();
            } catch (e) {
                console.warn('Audio loudness analysis failed:', e);
                this.audioLoudnessData = null;
            }
        }

        showHighlightLoading() {
            const canvas = this.audioHighlightCanvas;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = canvas.clientWidth * dpr;
            canvas.height = canvas.clientHeight * dpr;
            const ctx = this.audioHighlightCtx;
            ctx.scale(dpr, dpr);
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.font = '11px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('音量解析中...', w / 2, h / 2);
        }

        drawAudioHighlight() {
            if (!this.audioLoudnessData) return;

            const canvas = this.audioHighlightCanvas;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = canvas.clientWidth * dpr;
            canvas.height = canvas.clientHeight * dpr;
            const ctx = this.audioHighlightCtx;
            ctx.scale(dpr, dpr);
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            const segments = this.audioLoudnessData.length;
            const barWidth = w / segments;

            ctx.clearRect(0, 0, w, h);

            for (let i = 0; i < segments; i++) {
                const value = this.audioLoudnessData[i];
                // Color: blue (low) -> yellow -> red (high)
                const hue = (1 - value) * 240; // 240=blue, 0=red
                const lightness = 20 + value * 35; // brighter when louder
                ctx.fillStyle = `hsl(${hue}, 90%, ${lightness}%)`;
                // Draw bar from bottom, height proportional to value
                const barHeight = Math.max(1, value * h);
                ctx.fillRect(i * barWidth, h - barHeight, barWidth + 0.5, barHeight);
            }
        }

        drawAudioHighlightWithPlayhead() {
            this.drawAudioHighlight();
            if (!this.audioLoudnessData || !this.videoPlayer.duration) return;

            const canvas = this.audioHighlightCanvas;
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            const ctx = this.audioHighlightCtx;

            // Draw playhead line
            const progress = this.videoPlayer.currentTime / this.videoPlayer.duration;
            const x = progress * w;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
        }

        onSeekBarDragStart() {
            this.isSeekBarDragging = true;
            if (this.audioLoudnessData) {
                this.audioHighlightBar.style.display = 'block';
                this.drawAudioHighlightWithPlayhead();
            }
        }

        onSeekBarDragEnd() {
            if (!this.isSeekBarDragging) return;
            this.isSeekBarDragging = false;
            this.audioHighlightBar.style.display = 'none';
        }

        // --- Volume ---
        toggleMute() {
            if (this.videoPlayer.muted) {
                this.videoPlayer.muted = false;
                this.videoPlayer.volume = this.lastVolume;
            } else {
                this.lastVolume = this.videoPlayer.volume;
                this.videoPlayer.muted = true;
                this.videoPlayer.volume = 0;
            }
        }

        setVolume(value) {
            this.videoPlayer.volume = value;
            this.videoPlayer.muted = value == 0;
        }

        updateVolumeUI() {
            if (!this.videoPlayer.muted) {
                this.lastVolume = this.videoPlayer.volume;
            }
            this.volumeBar.value = this.videoPlayer.muted ? 0 : this.videoPlayer.volume;
            this.muteBtn.textContent = this.videoPlayer.muted || this.videoPlayer.volume === 0 ? 'ミュート解除' : '音量';
        }

        // --- Speed ---
        toggleSpeed() {
            const rates = [1.0, 1.5, 2.0, 0.5, 0.75];
            const currentRate = this.videoPlayer.playbackRate;
            let nextRateIndex = rates.indexOf(currentRate) + 1;
            if (nextRateIndex >= rates.length) {
                nextRateIndex = 0;
            }
            this.videoPlayer.playbackRate = rates[nextRateIndex];
            this.speedBtn.textContent = `${this.videoPlayer.playbackRate.toFixed(2)}x`;
        }

        // --- Fullscreen ---
        toggleFullscreen() {
            if (!document.fullscreenElement) {
                this.videoContainer.requestFullscreen().catch(err => {
                    alert(`Error attempting to enable full-screen mode: ${err.message} (${err.name})`);
                });
            } else {
                document.exitFullscreen();
            }
        }

        // --- Controls Visibility ---
        showControlsTemporarily(delay = 0) {
            setTimeout(() => {
                this.controlsBar.classList.add('visible');
                this.fileNameDisplay.style.opacity = 1;
                clearTimeout(this.controlsTimeout);
                this.controlsTimeout = setTimeout(() => {
                    if (!this.videoPlayer.paused) {
                        this.hideControls();
                    }
                }, this.CONTROLS_TIMEOUT_MS);
            }, delay);
        }

        hideControls() {
            this.controlsBar.classList.remove('visible');
            this.fileNameDisplay.style.opacity = 0;
        }

        showControlsPermanently() {
            this.controlsBar.classList.add('visible');
            this.fileNameDisplay.style.opacity = 1;
            clearTimeout(this.controlsTimeout);
        }

        // --- Keyboard Shortcuts ---
        handleKeydown(e) {
            if (e.target.tagName === 'INPUT' || e.target.isContentEditable) return;
            
            switch (e.code) {
                case 'Space':
                    e.preventDefault();
                    this.togglePlayPause();
                    break;
                case 'ArrowRight':
                case 'L':
                    this.skip(this.SKIP_TIME);
                    break;
                case 'ArrowLeft':
                case 'J':
                    this.skip(-this.SKIP_TIME);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    this.setVolume(Math.min(1, this.videoPlayer.volume + 0.1));
                    break;
                case 'ArrowDown':
                    e.preventDefault();
                    this.setVolume(Math.max(0, this.videoPlayer.volume - 0.1));
                    break;
                case 'M':
                    this.toggleMute();
                    break;
                case 'F':
                    this.toggleFullscreen();
                    break;
                case 'Period':
                     if(e.shiftKey) this.toggleSpeed();
                    break;
                case 'Comma':
                    // TODO: Previous frame?
                    break;
            }
        }
    }

    new VideoPlayer();
});
