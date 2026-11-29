import os
import sys
import time
import cv2

if sys.stdout.encoding != "utf-8":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass


def test_rtsp_connection(ip: str, user: str, password: str, timeout_ms: int = 5000):
    timeout_us = max(timeout_ms, 1000) * 1000
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = (
        f"rtsp_transport;tcp|stimeout;{timeout_us}|rw_timeout;{timeout_us}|timeout;{timeout_us}"
    )

    print(f"[*] Testing RTSP connection to Camera at {ip}...")
    urls = [
        ("Sub-stream (AI Optimized)", f"rtsp://{user}:{password}@{ip}:554/cam/realmonitor?channel=1&subtype=1"),
        ("Main-stream (High Res)", f"rtsp://{user}:{password}@{ip}:554/cam/realmonitor?channel=1&subtype=0"),
        ("Generic Live Stream", f"rtsp://{user}:{password}@{ip}:554/live"),
    ]

    success = False
    for label, url in urls:
        masked_url = url.replace(f":{password}@", ":***@") if password else url
        print(f"\n[+] Probing stream: {label}")
        print(f"    URL: {masked_url}")

        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if not cap.isOpened():
            print("    [-] Failed to open RTSP stream (Authentication or Timeout).")
            cap.release()
            continue

        t0 = time.time()
        ret, frame = cap.read()
        elapsed = time.time() - t0
        cap.release()

        if ret and frame is not None:
            h, w, c = frame.shape
            print(f"    [OK] Frame decoded in {elapsed:.2f}s ({w}x{h}, channels={c})")
            output_filename = "camera_test_snapshot.jpg"
            cv2.imwrite(output_filename, frame)
            print(f"    [OK] Snapshot saved to: {output_filename}")
            success = True
            break
        print("    [-] Stream opened but failed to decode frame.")

    if success:
        print("\n===> RESULT: CAMERA CONNECTED SUCCESSFULLY!")
    else:
        print("\n===> RESULT: Unable to decode stream. Verify IP, port, path, or credentials.")
        sys.exit(1)


if __name__ == "__main__":
    target_ip = sys.argv[1] if len(sys.argv) > 1 else os.getenv("RTSP_HOST", "192.168.1.102")
    rtsp_user = sys.argv[2] if len(sys.argv) > 2 else os.getenv("RTSP_USER", "admin")
    rtsp_password = sys.argv[3] if len(sys.argv) > 3 else os.getenv("RTSP_PASSWORD", "")

    if not rtsp_password:
        print("Usage: python test_camera_connection.py <ip> [user] <password>")
        print("   Or set RTSP_PASSWORD environment variable (never hardcode credentials).")
        sys.exit(2)

    test_rtsp_connection(ip=target_ip, user=rtsp_user, password=rtsp_password)
