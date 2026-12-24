# Waveroom (working name)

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

