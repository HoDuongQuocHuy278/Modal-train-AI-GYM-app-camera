import sys
import cv2
import time

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

def test_rtsp_connection(ip="192.168.1.102", user="admin", password=""):
    print(f"[*] Testing RTSP connection to Imou Camera at {ip}...")
    urls = [
        ("Sub-stream (Tối ưu cho AI)", f"rtsp://{user}:{password}@{ip}:554/cam/realmonitor?channel=1&subtype=1"),
        ("Main-stream (Độ phân giải cao)", f"rtsp://{user}:{password}@{ip}:554/cam/realmonitor?channel=1&subtype=0"),
        ("Dahua Live stream", f"rtsp://{user}:{password}@{ip}:554/live")
    ]
    
    success = False
    for label, url in urls:
        masked_url = url.replace(f":{password}@", ":******@") if password else url
        print(f"\n[+] Thử nghiệm luồng: {label}")
        print(f"    URL: {masked_url}")
        
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if not cap.isOpened():
            print(f"    [-] Không thể mở luồng (Authentication hoặc Timeout).")
            continue
            
        t0 = time.time()
        ret, frame = cap.read()
        elapsed = time.time() - t0
        
        if ret and frame is not None:
            h, w, c = frame.shape
            fps = cap.get(cv2.CAP_PROP_FPS) or 25
            print(f"    [OK] Đọc frame thành công sau {elapsed:.2f}s!")
            print(f"    [OK] Độ phân giải: {w}x{h}, Kênh màu: {c}, FPS: {fps}")
            
            output_filename = "camera_test_snapshot.jpg"
            cv2.imwrite(output_filename, frame)
            print(f"    [OK] Đã lưu ảnh chụp thực tế từ camera vào file: {output_filename}")
            success = True
            cap.release()
            break
        else:
            print(f"    [-] Kết nối mở được nhưng không nhận được frame dữ liệu.")
            cap.release()
            
    if success:
        print("\n===> KẾT QUẢ: KẾT NỐI CAMERA THÀNH CÔNG VỚI SPACELENS!")
    else:
        print("\n===> KẾT QUẢ: Chưa lấy được luồng video. Vui lòng kiểm tra lại IP hoặc Mật khẩu.")

if __name__ == "__main__":
    pwd = sys.argv[1] if len(sys.argv) > 1 else "huy2782005"
    target_ip = sys.argv[2] if len(sys.argv) > 2 else "192.168.1.102"
    test_rtsp_connection(ip=target_ip, password=pwd)
