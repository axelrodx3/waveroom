# Waveroom

[Open the shared site](https://axelrodx3.github.io/waveroom/)

GitHub Pages serves the same index.html as the desktop edition. Static hosting runs browser.js, engine.js and inference.js on your device. Use a current desktop browser with ample free memory. Processing can use much more memory than the file size, especially when exporting video. Try short files first. The 500 MiB input limit is not a guarantee that a device can finish a job.

Direct audio links must allow cross-origin HTTPS reads, without redirects, authentication or streaming-page extraction. Only process media you have permission to use. Local uploads are processed on your device. GitHub, jsDelivr, Hugging Face and hosts of pasted links receive normal web requests. No analytics or API keys are configured.

## Browser dependencies

- [FFmpeg.wasm core 0.12.10](https://github.com/ffmpegwasm/ffmpeg.wasm) via jsDelivr, single-thread WASM, approximately 32 MB. GPL-2.0-or-later core with included codec licenses. Canvas handles still image edits. Browser resampling and audio analysis can differ from desktop. The tempo estimator uses energy changes and the key estimator uses pitch-class profiles.
- [Transformers.js 3.8.1](https://github.com/huggingface/transformers.js) (Apache-2.0) loads [Whisper Tiny ONNX](https://huggingface.co/onnx-community/whisper-tiny) on demand for English speech recognition. Whisper can invent words or mistake sounds for speech.
- [Demucs Web 1.0.2](https://github.com/timcsy/demucs-web) (MIT) with [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime) (MIT) loads [HTDemucs ONNX](https://huggingface.co/timcsy/demucs-web-onnx) on demand. Expect possible stem bleed and high CPU use. Both models are beta with a five-minute limit. Models are fetched from their hosts and are not bundled here.

## Desktop edition
Run Start.cmd and visit http://127.0.0.1:8765/ on this PC. Close the launcher console to stop a manual run. Requires Python 3, Pillow, and ffmpeg on PATH. No package installation or outbound requests at startup. Keep this local development server on loopback.

Use trusted media only. Audio links must point directly to an authorized HTTPS audio file served with a browser-readable CORS policy and audio or binary MIME type. No redirects, authentication, site extraction, playlists or DRM. The browser contacts the host and buffers the response. Files are limited to 500 MiB per request. Very large exports can use significant memory. The server uses a temporary directory per job. Downloads are saved by the browser. The project itself is in OneDrive and may sync under existing settings.

## Credits and engineering notes

- https://github.com/FFmpeg/FFmpeg — local Gyan 8.1 full executable, GPL v3 or later per ffmpeg -L. Invoked as a separate process for conversion, trim, loudnorm, fades, showwaves and zoompan. No third-party executables bundled.
- https://github.com/python-pillow/Pillow — Pillow 13 MIT-CMU per installed metadata. Used for center crops, title drawing, Lanczos resizing and color key transparency.
- Original interface, icons and ribbon. Design references https://bgremoverfree.com/ and https://cobalt.tools/ . No copied project assets or remote processing services.
- https://support.spotify.com/pw/artists/article/canvas-guidelines/ — six-second vertical MP4. No upload or platform acceptance testing. Preview crops before use.

## Analysis and remaining dependencies

BPM and key estimation is now beta. analysis.py uses NumPy 2.3.5 (BSD 3-Clause) from an existing local Codex Python runtime if the system Python lacks NumPy. The runtime path may change after updates. The estimator uses spectral flux, autocorrelation and Krumhansl-Kessler pitch profiles. It examines up to 120 seconds. No analysis model is required. Use at least 20 seconds of steady music. Silent, short, noisy or nonmusical material can return uncertain or spurious results.

## Candidates only

- https://github.com/openai/whisper and https://github.com/ggml-org/whisper.cpp — MIT. Installed FFmpeg has the whisper filter. Supply a compatible multilingual ggml-base.bin model and implement text export. Test lyrics separately from speech.
- https://github.com/facebookresearch/demucs — MIT code, archived upstream. Use an isolated compatible Python environment with PyTorch, torchaudio, Demucs and HTDemucs weights. Check model terms and provenance first. GPU optional. Community discussion of separate model runtimes at https://discourse.ardour.org/t/ai-stem-source-separation-in-ardour/112808
- https://github.com/librosa/librosa — ISC. Use beat tracking and chroma with NumPy, SciPy and package dependencies. Add major/minor profile matching and validate half-time ambiguity. No model required. Alternative https://github.com/mixxxdj/libkeyfinder GPL v3+ requires native integration and license review before distribution.
- Existing image tools use conventional algorithms. No AI detail reconstruction or subject segmentation. No dependencies, models or third-party code downloaded for this prototype.


