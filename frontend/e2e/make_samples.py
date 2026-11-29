"""E2E 테스트용 샘플 영상/오디오 생성.

sample-a.webm : 9:16, 3.0초, 30fps  — 파란 배경 + 움직이는 주황 사각형 + 큰 프레임 숫자
sample-b.webm : 9:16, 2.5초, 30fps  — 초록 배경 + 흰 원 + 큰 프레임 숫자
tone.wav      : 4초 440Hz 사인 (오디오 레이어 테스트)

Playwright 번들 ffmpeg 는 mjpeg → vp8 만 넣을 수 있어 JPEG 프레임을 pipe 로 보낸다.
"""
import io
import math
import os
import struct
import subprocess
import wave

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures")
FFMPEG = os.path.expanduser("~/.cache/ms-playwright/ffmpeg-1010/ffmpeg-linux")
W, H, FPS = 540, 960, 30


def font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def make_video(name, seconds, bg, fg, frames=None):
    total = int(seconds * FPS)
    proc = subprocess.Popen(
        [FFMPEG, "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS),
         "-vcodec", "mjpeg", "-i", "pipe:0", "-c:v", "libvpx", "-b:v", "900k",
         "-pix_fmt", "yuv420p", os.path.join(OUT, name)],
        stdin=subprocess.PIPE,
    )
    big = font(180)
    small = font(56)
    for i in range(total):
        img = Image.new("RGB", (W, H), bg)
        d = ImageDraw.Draw(img)
        # 움직이는 사각형 (프레임마다 위치가 다르다 → 재생 여부를 픽셀로 확인)
        x = int((W - 120) * (i / max(1, total - 1)))
        d.rectangle([x, H // 2 - 60, x + 120, H // 2 + 60], fill=fg)
        d.text((W // 2, H // 6), str(i).zfill(3), font=big, fill=(255, 255, 255), anchor="mm")
        d.text((W // 2, H - 90), name, font=small, fill=(255, 255, 255), anchor="mm")
        # 초 표시 막대
        d.rectangle([0, H - 20, int(W * (i + 1) / total), H], fill=(255, 255, 255))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=88)
        proc.stdin.write(buf.getvalue())
    proc.stdin.close()
    proc.wait()
    print("wrote", os.path.join(OUT, name))


def make_tone(name, seconds=4.0, freq=440.0):
    path = os.path.join(OUT, name)
    with wave.open(path, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(44100)
        total = int(44100 * seconds)
        frames = bytearray()
        for i in range(total):
            env = min(1.0, i / 4000, (total - i) / 4000)
            frames += struct.pack("<h", int(12000 * env * math.sin(2 * math.pi * freq * i / 44100)))
        f.writeframes(bytes(frames))
    print("wrote", path)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    make_video("sample-a.webm", 3.0, (24, 40, 110), (255, 150, 40))
    make_video("sample-b.webm", 2.5, (20, 90, 60), (250, 250, 250))
    make_tone("tone.wav")
